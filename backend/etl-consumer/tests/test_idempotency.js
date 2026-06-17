// backend/etl-consumer/tests/test_idempotency.js
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { Pool } = require("pg");

const TEST_STATION_CODE = "26033900";

const pool = new Pool({
    host: process.env.PGHOST || "localhost",
    port: Number(process.env.PGPORT || 5433),
    database: process.env.PGDATABASE || "monitoramt",
    user: process.env.PGUSER || "monitoramt_user",
    password: process.env.PGPASSWORD || "monitoramt_pass",
});

// Funções Defensivas Universais (Corrigidas e Prontas para Produção)
function parseAnasNumber(value) {
    if (value === null || value === undefined) return null;
    let str = String(value).trim();
    if (str === "" || str.toLowerCase() === "null") return null;
    
    // Se possuir pontos e vírgulas (padrão brasileiro), remove pontos e troca vírgula por ponto
    if (str.includes(",") && str.includes(".")) {
        if (str.indexOf(".") < str.indexOf(",")) {
            str = str.replace(/\./g, "").replace(",", "."); // PT-BR: 1.234,56 -> 1234.56
        } else {
            str = str.replace(/,/g, ""); // EN-US: 1,234.56 -> 1234.56
        }
    } else {
        str = str.replace(",", "."); // Caso simples de troca de vírgula decimal
    }
    
    const num = parseFloat(str);
    return isNaN(num) ? null : num;
}

function parseAnasTimestamp(dateStr) {
    if (!dateStr) return null;
    const normalized = dateStr.trim().replace(" ", "T");
    
    // REGEX: Verifica se o FINAL da string possui Z, +HH, +HH:MM, -HH ou -HH:MM
    const hasZoneRegex = /(Z|[+-]\d{2}(:\d{2})?)$/;
    const hasZone = hasZoneRegex.test(normalized);
    
    const finalIso = hasZone ? normalized : `${normalized}Z`;
    
    const date = new Date(finalIso);
    return isNaN(date.getTime()) ? null : date.toISOString();
}

// Payloads de Teste (Simulação da Janela Elástica da ANA)
const payload1 = [
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 09:30:00", Cota_Adotada: "593.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 09:45:00", Cota_Adotada: "592.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:00:00", Cota_Adotada: "590.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:15:00", Cota_Adotada: "589.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:30:00", Cota_Adotada: "591.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:45:00", Cota_Adotada: "589.00", Chuva_Adotada: "0.00", Vazao_Adotada: null }
];

const payload2 = [
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 09:45:00", Cota_Adotada: "592.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:00:00", Cota_Adotada: "590.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:15:00", Cota_Adotada: "589.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:30:00", Cota_Adotada: "591.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 10:45:00", Cota_Adotada: "589.00", Chuva_Adotada: "0.00", Vazao_Adotada: null },
    { codigoestacao: TEST_STATION_CODE, Data_Hora_Medicao: "2026-05-27 11:00:00", Cota_Adotada: "587.00", Chuva_Adotada: "0.00", Vazao_Adotada: null }
];

async function prepareScenario(client) {
    await client.query("BEGIN");
    try {
        // Garante a existência da estação com a geometria antes de qualquer operação
        await client.query(`
            INSERT INTO estacoes (codigo, nome, tipo_estacao, latitude, longitude, operando, geom)
            VALUES ($1, 'ESTACAO TESTE IDEMPOTENCIA', 'fluviometrica', -15.601, -56.097, TRUE, ST_SetSRID(ST_MakePoint(-56.097, -15.601), 4326))
            ON CONFLICT (codigo) DO NOTHING;
        `, [TEST_STATION_CODE]);

        // SOLUÇÃO DO COPILOT: Limpa a telemetria do alvo E de todas as possíveis estações gêmeas espelhadas no raio de 500m
        await client.query(`
            DELETE FROM telemetria_series 
            WHERE station_codigo IN (
                SELECT alvo.codigo
                FROM estacoes alvo
                WHERE alvo.codigo = $1
                   OR (
                      alvo.municipio_codigo = (SELECT orig.municipio_codigo FROM estacoes orig WHERE orig.codigo = $1)
                      AND LOWER(TRIM(alvo.nome)) = (SELECT LOWER(TRIM(orig.nome)) FROM estacoes orig WHERE orig.codigo = $1)
                      AND ST_DWithin(alvo.geom::geography, (SELECT orig.geom::geography FROM estacoes orig WHERE orig.codigo = $1), 500)
                   )
            );
        `, [TEST_STATION_CODE]);

        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    }
}

async function insertTelemetryLikeConsumer(client, item) {
    const query = `
        INSERT INTO telemetria_series (station_codigo, "timestamp", nivel_m, chuva_mm, vazao_m3s, raw_payload, collected_at)
        SELECT alvo.codigo, $2::timestamptz, $3, $4, $5, $6::jsonb, $7::timestamptz
        FROM estacoes alvo
        WHERE $2::timestamptz IS NOT NULL AND (
            alvo.codigo = $1
            OR
            (
                alvo.municipio_codigo = (SELECT orig.municipio_codigo FROM estacoes orig WHERE orig.codigo = $1)
                AND LOWER(TRIM(alvo.nome)) = (SELECT LOWER(TRIM(orig.nome)) FROM estacoes orig WHERE orig.codigo = $1)
                AND ST_DWithin(alvo.geom::geography, (SELECT orig.geom::geography FROM estacoes orig WHERE orig.codigo = $1), 500)
            )
        )
        ON CONFLICT (station_codigo, "timestamp") DO UPDATE SET
            chuva_mm = COALESCE(EXCLUDED.chuva_mm, telemetria_series.chuva_mm),
            nivel_m = COALESCE(EXCLUDED.nivel_m, telemetria_series.nivel_m),
            vazao_m3s = COALESCE(EXCLUDED.vazao_m3s, telemetria_series.vazao_m3s),
            raw_payload = EXCLUDED.raw_payload,
            collected_at = EXCLUDED.collected_at
        RETURNING station_codigo, "timestamp", xmax;
    `;

    const timestampIso = parseAnasTimestamp(item.Data_Hora_Medicao);
    const values = [
        item.codigoestacao,
        timestampIso,
        parseAnasNumber(item.Cota_Adotada),
        parseAnasNumber(item.Chuva_Adotada),
        parseAnasNumber(item.Vazao_Adotada),
        JSON.stringify(item),
        new Date().toISOString()
    ];

    const result = await client.query(query, values);
    return result.rows;
}

async function runBatch(client, payload, cycleLabel) {
    for (const record of payload) {
        const rows = await insertTelemetryLikeConsumer(client, record);

        for (const row of rows) {
            const isPureInsert = String(row.xmax) === "0";
            const timestampFormatado = row.timestamp.toISOString().replace("T", " ").substring(0, 19);
            
            const operacaoStatus = isPureInsert ? "INSERT 🟢" : "UPDATE 🟡 (Conflito de Janela Evitado!)";
            console.log(`[${cycleLabel}] ${timestampFormatado} | Estação: ${row.station_codigo} => ${operacaoStatus}`);
        }
    }
}

async function printFinalReport(client) {
    const { rows } = await client.query(
        `SELECT "timestamp", nivel_m FROM telemetria_series WHERE station_codigo = $1 ORDER BY "timestamp" ASC;`,
        [TEST_STATION_CODE]
    );

    console.log(`\nLinhas físicas persistidas no banco para a estação ${TEST_STATION_CODE}: ${rows.length}`);

    if (rows.length !== 7) {
        throw new Error(`Falha de idempotência: Esperava exatamente 7 linhas físicas, mas encontrou ${rows.length}.`);
    }

    console.table(rows.map(row => ({
        "Timestamp da Medição (UTC)": row.timestamp.toISOString(),
        "Nível Adotado (m)": row.nivel_m
    })));
}

async function main() {
    const client = await pool.connect();
    try {
        console.log("=== [START] Iniciando Teste de Resiliência de Janela Elástica ===");
        await prepareScenario(client);

        console.log("\n=== Executando Polling do Primeiro Bloco da ANA ===");
        await runBatch(client, payload1, "CICLO 1");

        console.log("\n=== Executando Polling do Segundo Bloco (Sobreposto) ===");
        await runBatch(client, payload2, "CICLO 2");

        console.log("\n=== Relatório de Auditoria do TimescaleDB ===");
        await printFinalReport(client);

        console.log("\n✅ SUCESSO: O teste atingiu 100% de determinismo e resiliência!");
    } catch (error) {
        console.error("\n❌ FALHA NO TESTE DE INTEGRIDADE:", error.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
}

main();
