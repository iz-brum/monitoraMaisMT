// ================================================================================
// SCRIPT DE CARGA RECENTE (24 HORAS) - MONITORA+MT
// ================================================================================
// Objetivo: Povoar telemetria_series com dados das últimas 24 horas
// Estratégia: 10 estações por chamada, 5 lotes simultâneos, bypass Kafka
// Uso: Para atualização rápida ou recuperação de dados recentes
// ================================================================================

require("dotenv").config();

const axios = require("axios");
const { Pool } = require("pg");

const config = {
    anaBaseUrl: process.env.ANA_BASE_URL,
    anaAuthPath: process.env.ANA_AUTH_PATH || "/EstacoesTelemetricas/OAUth/v1",
    anaTelemetriaPath: process.env.ANA_TELEMETRIA_PATH,
    anaIdentificador: process.env.ANA_IDENTIFICADOR,
    anaSenha: process.env.ANA_SENHA,
    requestTimeoutMs: 60000, // 60s suficiente para HORA_24
};

const http = axios.create({
    timeout: config.requestTimeoutMs,
    baseURL: config.anaBaseUrl,
});

const pool = new Pool({
    host: process.env.PGHOST || "localhost",
    port: Number(process.env.PGPORT || 5433),
    database: process.env.PGDATABASE || "monitoramt",
    user: process.env.PGUSER || "monitoramt_user",
    password: process.env.PGPASSWORD || "monitoramt_pass",
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
});

let anaToken = null;
let tokenExpiresAt = 0;
let tokenFetchPromise = null;

function extractTokenFromResponse(payload) {
    if (!payload || typeof payload !== "object") return null;
    if (typeof payload.tokenautenticacao === "string") return payload.tokenautenticacao;
    if (typeof payload.token === "string") return payload.token;

    for (const value of Object.values(payload)) {
        if (Array.isArray(value)) {
            for (const item of value) {
                const nested = extractTokenFromResponse(item);
                if (nested) return nested;
            }
        } else if (value && typeof value === "object") {
            const nested = extractTokenFromResponse(value);
            if (nested) return nested;
        }
    }
    return null;
}

async function fetchAnaToken() {
    if (tokenFetchPromise) {
        return tokenFetchPromise;
    }

    const isRenewal = anaToken !== null;
    console.log(isRenewal ? "[AUTH] Renovando token da ANA..." : "[AUTH] Obtendo token da ANA...");

    tokenFetchPromise = (async () => {
        try {
            const { data } = await http.get(config.anaAuthPath, {
                headers: {
                    accept: "*/*",
                    Identificador: config.anaIdentificador,
                    Senha: config.anaSenha,
                },
            });
            const token = extractTokenFromResponse(data);

            if (!token) {
                throw new Error("Token não encontrado na resposta da ANA");
            }

            anaToken = token;
            tokenExpiresAt = Date.now() + 59 * 60 * 1000;
            console.log(isRenewal ? "[AUTH] Token renovado" : "[AUTH] Token obtido");
            return anaToken;
        } finally {
            tokenFetchPromise = null;
        }
    })();

    return tokenFetchPromise;
}

async function getAnaToken() {
    const MARGEM_RENOVACAO = 5 * 60 * 1000;
    if (!anaToken || Date.now() >= (tokenExpiresAt - MARGEM_RENOVACAO)) {
        return fetchAnaToken();
    }
    return anaToken;
}

async function fetchTelemetriaRecente(codigosEstacoes) {
    const token = await getAnaToken();

    const codigosStr = Array.isArray(codigosEstacoes)
        ? codigosEstacoes.join(",")
        : codigosEstacoes;

    // Data de hoje para buscar últimas 24h
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = String(hoje.getMonth() + 1).padStart(2, '0');
    const dia = String(hoje.getDate()).padStart(2, '0');
    const dataBusca = `${ano}-${mes}-${dia}`;

    const { data } = await http.get(config.anaTelemetriaPath, {
        params: {
            Codigos_Estacoes: codigosStr,
            "Tipo Filtro Data": "DATA_LEITURA",
            "Data de Busca (yyyy-MM-dd)": dataBusca,
            "Range Intervalo de busca": "HORA_24",
        },
        headers: {
            accept: "*/*",
            Authorization: `Bearer ${token}`,
        },
    });

    return data;
}

function normalizeKey(key) {
    return String(key || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]/g, "")
        .toLowerCase();
}

function normalizeObjectKeys(record) {
    if (!record || typeof record !== "object") return {};
    const out = {};
    for (const [k, v] of Object.entries(record)) {
        out[normalizeKey(k)] = v;
    }
    return out;
}

function firstDefined(source, keys) {
    for (const key of keys) {
        if (source[key] !== undefined && source[key] !== null && source[key] !== "") {
            return source[key];
        }
    }
    return null;
}

function toNullableNumber(value) {
    if (value === null || value === undefined) return null;
    const str = String(value).trim();
    if (!str) return null;

    let normalized = str.replace(/\s/g, "").replace(/[^0-9,.-]/g, "");

    const hasDot = normalized.includes(".");
    const hasComma = normalized.includes(",");

    if (hasDot && hasComma) {
        normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else if (!hasDot && hasComma) {
        normalized = normalized.replace(",", ".");
    }

    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
}

function toNullableNumberCmToM(value) {
    const cm = toNullableNumber(value);
    return cm !== null ? cm / 100 : null;
}

function toNullableTimestamp(value) {
    if (!value) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    const direct = Date.parse(raw);
    if (!Number.isNaN(direct)) return new Date(direct).toISOString();

    const normalized = raw.includes(" ") ? raw.replace(" ", "T") : raw;
    const parsed = Date.parse(normalized);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();

    return null;
}

function ensureArrayPayload(payloadData) {
    if (Array.isArray(payloadData)) return payloadData;
    if (!payloadData || typeof payloadData !== "object") return [];

    const directArray = Object.values(payloadData).find((value) => Array.isArray(value));
    if (directArray) return directArray;

    return [payloadData];
}

function parseRecord(rawRecord) {
    const r = normalizeObjectKeys(rawRecord);

    const stationCodigo = firstDefined(r, ["codigoestacao", "codigo", "estacao", "station"]);

    const measuredAt = toNullableTimestamp(
        firstDefined(r, ["datahoramedicao", "datahora", "timestamp", "datamedicao"])
    );

    const apiUpdatedAt = toNullableTimestamp(
        firstDefined(r, ["dataatualizacao", "atualizadoem", "updated"])
    );

    if (!measuredAt || !apiUpdatedAt || !stationCodigo) return null;

    return {
        stationCodigo,
        measuredAt,
        apiUpdatedAt,
        nivelM: toNullableNumberCmToM(firstDefined(r, ["cotaadotada", "nivel", "nivelrio"])),
        chuvaMm: toNullableNumber(firstDefined(r, ["chuvaadotada", "chuva", "pluviometria"])),
        vazaoM3s: toNullableNumber(firstDefined(r, ["vazaoadotada", "vazao", "vazaoinstantanea"])),
        nivelStatus: toNullableNumber(firstDefined(r, ["cotaadotadastatus", "nivelstatus", "cotastatus"])),
        chuvaStatus: toNullableNumber(firstDefined(r, ["chuvaadotadastatus", "chuvastatus", "pluviometriastatus"])),
        vazaoStatus: toNullableNumber(firstDefined(r, ["vazaoadotadastatus", "vazaostatus"])),
    };
}

async function insertBatch(client, records) {
    const parsed = records.map(r => parseRecord(r)).filter(p => p !== null);

    if (parsed.length === 0) {
        return { inserted: 0, skipped: records.length };
    }

    let totalInserted = 0;
    let totalSkipped = records.length - parsed.length;

    const CHUNK_SIZE = 100;
    for (let i = 0; i < parsed.length; i += CHUNK_SIZE) {
        const chunk = parsed.slice(i, i + CHUNK_SIZE);

        try {
            const valuePlaceholders = chunk.map((_, idx) => {
                const base = idx * 10;
                return `($${base + 1}, $${base + 2}::timestamptz, $${base + 3}::timestamptz, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10})`;
            }).join(',');

            const query = `
                INSERT INTO telemetria_series (
                    station_codigo, "timestamp", api_updated_at, nivel_m, chuva_mm, vazao_m3s,
                    nivel_status, chuva_status, vazao_status, collected_at
                )
                VALUES ${valuePlaceholders}
                ON CONFLICT (station_codigo, "timestamp") DO NOTHING;
            `;

            const values = [];
            for (const p of chunk) {
                values.push(
                    p.stationCodigo,
                    p.measuredAt,
                    p.apiUpdatedAt,
                    p.nivelM,
                    p.chuvaMm,
                    p.vazaoM3s,
                    p.nivelStatus,
                    p.chuvaStatus,
                    p.vazaoStatus,
                    new Date().toISOString()
                );
            }

            const result = await client.query(query, values);
            totalInserted += result.rowCount;

        } catch (error) {
            console.error(`[INSERT ERROR] ${error.message}`);
            totalSkipped += chunk.length;
        }
    }

    return { inserted: totalInserted, skipped: totalSkipped };
}

async function processStationBatch(stationCodigos, batchIndex, totalBatches) {
    const qtdEstacoes = stationCodigos.length;
    const batchId = `[LOTE ${batchIndex + 1}/${totalBatches}]`;
    const batchStartTime = Date.now();
    console.log(`${batchId} Iniciando - ${qtdEstacoes} estações (${stationCodigos[0]} a ${stationCodigos[qtdEstacoes - 1]})`);

    const client = await pool.connect();

    try {
        let retries = 0;
        const MAX_RETRIES = 3;
        let success = false;
        let totalInserted = 0;
        let totalSkipped = 0;
        let totalApiRecords = 0;

        while (!success && retries < MAX_RETRIES) {
            try {
                const rawData = await fetchTelemetriaRecente(stationCodigos);
                const records = ensureArrayPayload(rawData);
                totalApiRecords = records.length;

                if (records.length === 0) {
                    console.log(`${batchId} Sem dados da API`);
                    success = true;
                    break;
                }

                console.log(`${batchId} ${records.length} registros recebidos da API`);

                const { inserted, skipped } = await insertBatch(client, records);
                totalInserted = inserted;
                totalSkipped = skipped;

                success = true;

            } catch (error) {
                const status = error.response?.status;

                if (status === 401) {
                    console.log(`${batchId} Token expirado, renovando...`);
                    anaToken = null;
                    tokenExpiresAt = 0;
                    retries++;
                    continue;
                }

                if (status === 429 || status === 503) {
                    retries++;
                    const waitTime = Math.min(5000 * Math.pow(2, retries - 1), 30000);
                    console.log(`${batchId} ERRO ${status} (tentativa ${retries}/${MAX_RETRIES}), aguardando ${waitTime / 1000}s...`);
                    await new Promise(resolve => setTimeout(resolve, waitTime));
                    continue;
                }

                console.error(`${batchId} ERRO: ${error.message}`);
                break;
            }
        }

        if (!success && retries >= MAX_RETRIES) {
            console.error(`${batchId} ⚠️ FALHOU após ${MAX_RETRIES} tentativas`);
        }

        const batchElapsed = ((Date.now() - batchStartTime) / 1000).toFixed(1);
        const duplicados = totalApiRecords - totalInserted - totalSkipped;
        console.log(`${batchId} ✅ Concluído em ${batchElapsed}s - API: ${totalApiRecords} | Novos: ${totalInserted} | Duplicados: ${duplicados} | Ignorados: ${totalSkipped}`);
        
        return { inserted: totalInserted, skipped: totalSkipped };
    } finally {
        client.release();
    }
}

async function main() {
    console.log("================================================================================");
    console.log("CARGA RECENTE (24 HORAS) - MONITORA+MT");
    console.log("Período: Últimas 24 horas");
    console.log("Estratégia: 10 estações/lote, 5 lotes paralelos, bypass Kafka");
    console.log("================================================================================\n");

    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = String(hoje.getMonth() + 1).padStart(2, '0');
    const dia = String(hoje.getDate()).padStart(2, '0');
    console.log(`[CONFIG] Data de busca: ${ano}-${mes}-${dia} (HORA_24)\n`);

    try {
        const client = await pool.connect();
        const { rows } = await client.query(`
            SELECT codigo 
            FROM estacoes 
            WHERE codigo IS NOT NULL AND operando = TRUE
            ORDER BY codigo
        `);
        client.release();

        const stations = rows.map(r => r.codigo);
        console.log(`[DB] ${stations.length} estações ativas encontradas\n`);

        // Lotes maiores para 24h (menos dados que DIAS_30)
        const BATCH_SIZE = 10;
        const batches = [];
        for (let i = 0; i < stations.length; i += BATCH_SIZE) {
            batches.push(stations.slice(i, i + BATCH_SIZE));
        }

        console.log(`[CONFIG] ${batches.length} lotes de até ${BATCH_SIZE} estações criados\n`);

        // Paralelismo moderado para 24h
        const CONCURRENT_BATCHES = 5;
        console.log(`[CONFIG] Paralelismo: ${CONCURRENT_BATCHES} lotes simultâneos\n`);

        let globalInserted = 0;
        let globalSkipped = 0;
        const startTime = Date.now();

        for (let i = 0; i < batches.length; i += CONCURRENT_BATCHES) {
            const chunk = batches.slice(i, i + CONCURRENT_BATCHES);
            const chunkStart = i + 1;
            const chunkEnd = Math.min(i + CONCURRENT_BATCHES, batches.length);

            console.log(`\n${'='.repeat(80)}`);
            console.log(`CHUNK ${Math.floor(i / CONCURRENT_BATCHES) + 1}: Processando lotes ${chunkStart}-${chunkEnd} de ${batches.length} (${chunk.length} lotes em paralelo)`);
            console.log('='.repeat(80));

            const promises = chunk.map((batch, idx) =>
                processStationBatch(batch, i + idx, batches.length)
            );

            try {
                const results = await Promise.all(promises);

                for (const { inserted, skipped } of results) {
                    globalInserted += inserted;
                    globalSkipped += skipped;
                }

                const chunkElapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                console.log(`\n[PROGRESSO] Lotes ${chunkStart}-${chunkEnd} finalizados | Total: ${globalInserted} novos | Tempo: ${chunkElapsed}s\n`);

                // Pausa menor entre chunks (24h tem menos dados)
                if (chunkEnd < batches.length) {
                    console.log('[PAUSA] Aguardando 3s antes do próximo chunk...\n');
                    await new Promise(resolve => setTimeout(resolve, 3000));
                }
            } catch (error) {
                console.error(`[ERRO] Falha no chunk ${chunkStart}-${chunkEnd}: ${error.message}`);
            }
        }

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

        console.log("\n================================================================================");
        console.log("✅ CARGA RECENTE CONCLUÍDA");
        console.log("================================================================================");
        console.log(`Total de registros inseridos: ${globalInserted}`);
        console.log(`Total de registros ignorados: ${globalSkipped}`);
        console.log(`Estações processadas: ${stations.length} (em ${batches.length} lotes de até ${BATCH_SIZE})`);
        console.log(`Tempo total: ${elapsed} segundos`);
        console.log("================================================================================\n");

    } catch (error) {
        console.error(`\n[FATAL] Erro na execução: ${error.message}`);
        console.error(error.stack);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

main().catch(error => {
    console.error(`[FATAL] ${error.message}`);
    process.exit(1);
});
