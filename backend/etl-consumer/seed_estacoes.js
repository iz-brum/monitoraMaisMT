require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const INVENTARIO_PATH = path.resolve(__dirname, "../../inventario_ana/estacoes_mt.json");

const pool = new Pool({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
});

function parseText(val) {
    if (val == null) return null;
    const s = String(val).trim();
    return s.length ? s : null;
}

function parseNum(val) {
    if (val == null) return null;
    const n = Number(String(val).trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
}

async function seed() {
    if (!fs.existsSync(INVENTARIO_PATH)) {
        console.error(`Archivo no encontrado: ${INVENTARIO_PATH}`);
        process.exit(1);
    }

    const raw = fs.readFileSync(INVENTARIO_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed?.items) ? parsed.items : [];
    console.log(`[SEED] Iniciando processamento de ${items.length} registros em 3FN.`);

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        for (const item of items) {
            // Identificadores estruturais da ANA
            const codigo = parseText(item?.Codigo ?? item?.codigo ?? item?.CodigoEstacao ?? item?.codigoestacao);

            if (!codigo) continue;

            // 1. Upsert Bacia
            if (item?.Sub_Bacia_Codigo) {
                await client.query(
                    `INSERT INTO bacias (codigo, nome) VALUES ($1, $2) ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome`,
                    [parseText(item.Sub_Bacia_Codigo), parseText(item.Sub_Bacia_Nome || "N/A")]
                );
            }

            // 2. Upsert Rio
            if (item?.Rio_Codigo) {
                await client.query(
                    `INSERT INTO rios (codigo, nome) VALUES ($1, $2) ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome`,
                    [parseText(item.Rio_Codigo), parseText(item.Rio_Nome || "N/A")]
                );
            }

            // 3. Upsert Município
            if (item?.Municipio_Codigo) {
                await client.query(
                    `INSERT INTO municipios (codigo, nome, uf) VALUES ($1, $2, $3) ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome, uf = EXCLUDED.uf`,
                    [parseText(item.Municipio_Codigo), parseText(item.Municipio_Nome || "N/A"), parseText(item.Operadora_Sub_Unidade_UF || "MT")]
                );
            }

            // 4. Upsert Entidade (Operadora)
            if (item?.Operadora_Codigo) {
                await client.query(
                    `INSERT INTO entidades (codigo, sigla) VALUES ($1, $2) ON CONFLICT (codigo) DO UPDATE SET sigla = EXCLUDED.sigla`,
                    [parseText(item.Operadora_Codigo), parseText(item.Operadora_Sigla || "N/A")]
                );
            }

            // 5. Upsert Entidade (Responsável)
            if (item?.Responsavel_Codigo) {
                await client.query(
                    `INSERT INTO entidades (codigo, sigla) VALUES ($1, $2) ON CONFLICT (codigo) DO UPDATE SET sigla = EXCLUDED.sigla`,
                    [parseText(item.Responsavel_Codigo), parseText(item.Responsavel_Sigla || "N/A")]
                );
            }

            // 6. Upsert Estação Principal (Baseado na chave natural única: codigo)
            const lat = parseNum(item?.Latitude);
            const lon = parseNum(item?.Longitude);
            const operando = parseText(item?.Operando) === "1";

            const upsertEstacaoSql = `
                INSERT INTO estacoes (
                    codigo, nome, tipo_estacao, latitude, longitude, operando,
                    municipio_codigo, bacia_codigo, rio_codigo, operadora_codigo, responsavel_codigo, geom, updated_at
                ) VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
                    CASE WHEN $4::double precision IS NOT NULL AND $5::double precision IS NOT NULL 
                         THEN ST_SetSRID(ST_MakePoint($5::double precision, $4::double precision), 4326) ELSE NULL END,
                    NOW()
                ) ON CONFLICT (codigo) DO UPDATE SET
                    nome = EXCLUDED.nome,
                    tipo_estacao = EXCLUDED.tipo_estacao,
                    latitude = EXCLUDED.latitude,
                    longitude = EXCLUDED.longitude,
                    operando = EXCLUDED.operando,
                    municipio_codigo = EXCLUDED.municipio_codigo,
                    bacia_codigo = EXCLUDED.bacia_codigo,
                    rio_codigo = EXCLUDED.rio_codigo,
                    operadora_codigo = EXCLUDED.operadora_codigo,
                    responsavel_codigo = EXCLUDED.responsavel_codigo,
                    geom = CASE WHEN EXCLUDED.latitude IS NOT NULL AND EXCLUDED.longitude IS NOT NULL 
                                THEN ST_SetSRID(ST_MakePoint(EXCLUDED.longitude::double precision, EXCLUDED.latitude::double precision), 4326)
                                ELSE estacoes.geom END,
                    updated_at = NOW();
            `;

            await client.query(upsertEstacaoSql, [
                codigo,
                parseText(item?.Estacao_Nome || "SEM NOME"),
                parseText(item?.Tipo_Estacao),
                lat,
                lon,
                operando,
                parseText(item?.Municipio_Codigo),
                parseText(item?.Sub_Bacia_Codigo),
                parseText(item?.Rio_Codigo),
                parseText(item?.Operadora_Codigo),
                parseText(item?.Responsavel_Codigo)
            ]);
        }

        await client.query("COMMIT");
        console.log("[SEED] Banco de dados normalizado e populado com sucesso em 3FN!");
    } catch (e) {
        await client.query("ROLLBACK");
        console.error("[SEED] Erro grave durante transação:", e.message);
    } finally {
        client.release();
        await pool.end();
    }
}

seed();
