// ================================================================================
// SCRIPT DE CARGA HISTÓRICA INICIAL - MONITORA+MT (OTIMIZADO + PARALELO)
// ================================================================================
// Objetivo: Povoar telemetria_series com dados de 01/01/2026 até 10/06/2026 usando DIAS_30
// Estratégia: 10 estações por chamada, 10 lotes simultâneos, bypass Kafka
// Velocidade: ~100x mais rápido que versão sequencial (paralelismo 10x + lotes 10x)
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
    requestTimeoutMs: 180000, // 180s necessário para DIAS_30 com múltiplas estações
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
    max: 15, // Permite até 15 conexões simultâneas (10 lotes + 5 extras)
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
});

let anaToken = null;
let tokenExpiresAt = 0;
let tokenFetchPromise = null; // Previne múltiplas chamadas simultâneas de token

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
    // Se já existe uma requisição de token em andamento, aguarda ela
    if (tokenFetchPromise) {
        return tokenFetchPromise;
    }

    const isRenewal = anaToken !== null;
    console.log(isRenewal ? "[AUTH] Renovando token da ANA..." : "[AUTH] Obtendo token da ANA...");

    // Cria promise e armazena para compartilhar entre chamadas simultâneas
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
            console.log(isRenewal ? "[AUTH] Token renovado com sucesso" : "[AUTH] Token obtido com sucesso");
            return anaToken;
        } finally {
            // Limpa promise para permitir nova requisição futura
            tokenFetchPromise = null;
        }
    })();

    return tokenFetchPromise;
}

async function getAnaToken() {
    // Renova token se não existe, expirou, ou está próximo de expirar (< 5 minutos restantes)
    const MARGEM_RENOVACAO = 5 * 60 * 1000; // 5 minutos
    if (!anaToken || Date.now() >= (tokenExpiresAt - MARGEM_RENOVACAO)) {
        return fetchAnaToken();
    }
    return anaToken;
}

async function fetchTelemetriaHistorica(codigosEstacoes, dataBusca) {
    const token = await getAnaToken();

    // Aceita array ou string, converte para formato da API (vírgulas)
    const codigosStr = Array.isArray(codigosEstacoes)
        ? codigosEstacoes.join(",")
        : codigosEstacoes;

    const { data } = await http.get(config.anaTelemetriaPath, {
        params: {
            Codigos_Estacoes: codigosStr,
            "Tipo Filtro Data": "DATA_LEITURA",
            "Data de Busca (yyyy-MM-dd)": dataBusca,
            "Range Intervalo de busca": "DIAS_30",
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
    // API retorna Cota_Adotada em centímetros, precisa converter para metros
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

    // Extrai código da estação do próprio registro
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
        nivelM: toNullableNumberCmToM(firstDefined(r, ["cotaadotada", "nivel", "nivelrio"])), // API em cm, converte para m
        chuvaMm: toNullableNumber(firstDefined(r, ["chuvaadotada", "chuva", "pluviometria"])),
        vazaoM3s: toNullableNumber(firstDefined(r, ["vazaoadotada", "vazao", "vazaoinstantanea"])),
        nivelStatus: toNullableNumber(firstDefined(r, ["cotaadotadastatus", "nivelstatus", "cotastatus"])),
        chuvaStatus: toNullableNumber(firstDefined(r, ["chuvaadotadastatus", "chuvastatus", "pluviometriastatus"])),
        vazaoStatus: toNullableNumber(firstDefined(r, ["vazaoadotadastatus", "vazaostatus"])),
    };
}

async function insertBatch(client, records) {
    // Parse todos os registros primeiro (agora com station_codigo extraído de cada registro)
    const parsed = records.map(r => parseRecord(r)).filter(p => p !== null);

    if (parsed.length === 0) {
        return { inserted: 0, skipped: records.length };
    }

    let totalInserted = 0;
    let totalSkipped = records.length - parsed.length;

    // Processa em chunks de 100 registros para evitar queries muito grandes
    const CHUNK_SIZE = 100;
    for (let i = 0; i < parsed.length; i += CHUNK_SIZE) {
        const chunk = parsed.slice(i, i + CHUNK_SIZE);

        try {
            // Monta VALUES para batch insert simples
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
                    p.stationCodigo, // Agora vem do próprio registro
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

async function processStationBatch(stationCodigos, anchorDates, batchIndex, totalBatches) {
    const qtdEstacoes = stationCodigos.length;
    const batchId = `[LOTE ${batchIndex + 1}/${totalBatches}]`;
    const batchStartTime = Date.now();
    console.log(`${batchId} Iniciando - ${qtdEstacoes} estações (${stationCodigos[0]} a ${stationCodigos[qtdEstacoes - 1]})`);

    // Cada lote paralelo usa sua própria conexão do pool
    const client = await pool.connect();

    try {
        let totalInserted = 0;
        let totalSkipped = 0;
        let totalApiRecords = 0;

        for (const [index, anchorDate] of anchorDates.entries()) {
            console.log(`${batchId} Janela ${index + 1}/${anchorDates.length} (${anchorDate})...`);

            let retries = 0;
            const MAX_RETRIES = 3;
            let success = false;

            while (!success && retries < MAX_RETRIES) {
                try {
                    const rawData = await fetchTelemetriaHistorica(stationCodigos, anchorDate);
                    const records = ensureArrayPayload(rawData);
                    totalApiRecords += records.length;

                    if (records.length === 0) {
                        console.log(`${batchId} Janela ${index + 1}/${anchorDates.length}: Sem dados da API`);
                        success = true;
                        break;
                    }
                    console.log(`${batchId} Janela ${index + 1}/${anchorDates.length}: ${records.length} registros recebidos da API`);

                    // Processa registros UMA VEZ (API já identifica estação em cada registro)
                    const { inserted, skipped } = await insertBatch(client, records);
                    totalInserted += inserted;
                    totalSkipped += skipped;

                    success = true;

                } catch (error) {
                    const status = error.response?.status;

                    // Token expirado - renova e tenta novamente
                    if (status === 401) {
                        console.log(`${batchId} Token expirado, renovando...`);
                        anaToken = null;
                        tokenExpiresAt = 0;
                        retries++;
                        continue;
                    }

                    // Rate limit ou Service Unavailable - aguarda e tenta novamente
                    if (status === 429 || status === 503) {
                        retries++;
                        const waitTime = Math.min(5000 * Math.pow(2, retries - 1), 30000); // Exponential backoff: 5s, 10s, 20s, max 30s
                        console.log(`${batchId} ERRO ${status} (tentativa ${retries}/${MAX_RETRIES}), aguardando ${waitTime / 1000}s...`);
                        await new Promise(resolve => setTimeout(resolve, waitTime));
                        continue;
                    }

                    // Outro erro - loga e pula janela
                    console.error(`${batchId} ERRO: ${error.message}`);
                    break;
                }
            }

            if (!success && retries >= MAX_RETRIES) {
                console.error(`${batchId} ⚠️ Janela ${index + 1}/${anchorDates.length} FALHOU após ${MAX_RETRIES} tentativas`);
            }
        }

        const batchElapsed = ((Date.now() - batchStartTime) / 1000).toFixed(1);
        const duplicados = totalApiRecords - totalInserted - totalSkipped;
        console.log(`${batchId} ✅ Concluído em ${batchElapsed}s - API: ${totalApiRecords} | Novos: ${totalInserted} | Duplicados: ${duplicados} | Ignorados: ${totalSkipped}`);
        return { inserted: totalInserted, skipped: totalSkipped };
    } finally {
        client.release();
    }
}

async function processStation(client, stationCodigo, anchorDates) {
    console.log(`\n[ESTAÇÃO ${stationCodigo}] Iniciando carga histórica...`);

    let totalInserted = 0;
    let totalSkipped = 0;

    for (const [index, anchorDate] of anchorDates.entries()) {
        console.log(`[ESTAÇÃO ${stationCodigo}] Janela ${index + 1}/${anchorDates.length}: ${anchorDate}`);

        try {
            const rawData = await fetchTelemetriaHistorica(stationCodigo, anchorDate);
            const records = ensureArrayPayload(rawData);

            if (records.length === 0) {
                console.log(`[ESTAÇÃO ${stationCodigo}] Sem dados para janela ${anchorDate}`);
                continue;
            }

            const { inserted, skipped } = await insertBatch(client, stationCodigo, records);
            totalInserted += inserted;
            totalSkipped += skipped;

            console.log(`[ESTAÇÃO ${stationCodigo}] Janela ${anchorDate}: ${inserted} inseridos, ${skipped} ignorados`);

            // Pausa de 1s entre janelas para não sobrecarregar API
            await new Promise(resolve => setTimeout(resolve, 1000));

        } catch (error) {
            console.error(`[ERRO] Falha na janela ${anchorDate} para estação ${stationCodigo}: ${error.message}`);

            // Se for rate limit (429), aguarda 5s e continua
            if (error.response?.status === 429) {
                console.log(`[RATE LIMIT] Aguardando 5s antes de continuar...`);
                await new Promise(resolve => setTimeout(resolve, 5000));
            }
        }
    }

    console.log(`[ESTAÇÃO ${stationCodigo}] ✅ Concluída: ${totalInserted} registros inseridos, ${totalSkipped} ignorados`);
    return { inserted: totalInserted, skipped: totalSkipped };
}

async function main() {
    console.log("================================================================================");
    console.log("CARGA HISTÓRICA INICIAL - MONITORA+MT (PARALELO)");
    console.log("Período: 01/01/2026 até hoje (janelas de 30 dias)");
    console.log("Estratégia: 10 estações/lote, 10 lotes paralelos, bypass Kafka");
    console.log("================================================================================");

    // Gera janelas de 30 dias desde 01/01/2026 até hoje
    // API busca: tempo_inicial - range, então anchor 31/01 - DIAS_30 = de 01/01 a 31/01
    const dataInicio = new Date('2026-01-01');
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0); // Normaliza para início do dia

    const anchorDates = [];
    let currentAnchor = new Date(dataInicio);
    currentAnchor.setDate(currentAnchor.getDate() + 30); // Primeira âncora: 30 dias depois do início

    while (currentAnchor <= hoje) {
        const ano = currentAnchor.getFullYear();
        const mes = String(currentAnchor.getMonth() + 1).padStart(2, '0');
        const dia = String(currentAnchor.getDate()).padStart(2, '0');
        anchorDates.push(`${ano}-${mes}-${dia}`);

        // Próxima âncora: 30 dias depois
        currentAnchor.setDate(currentAnchor.getDate() + 30);
    }

    // Se a última âncora não cobriu até hoje, adiciona hoje como última âncora
    const ultimaAnchor = new Date(anchorDates[anchorDates.length - 1]);
    if (ultimaAnchor < hoje) {
        const ano = hoje.getFullYear();
        const mes = String(hoje.getMonth() + 1).padStart(2, '0');
        const dia = String(hoje.getDate()).padStart(2, '0');
        anchorDates.push(`${ano}-${mes}-${dia}`);
    }

    console.log(`[CONFIG] Janelas de carga (DIAS_30): ${anchorDates.length} janelas`);
    console.log(`[CONFIG] Âncoras: ${anchorDates.join(", ")}\n`);

    try {
        // Busca todas as estações ativas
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

        // Agrupa estações em lotes menores (DIAS_30 retorna muitos dados)
        const BATCH_SIZE = 3; // Reduzido de 10 para 3 devido ao volume de DIAS_30
        const batches = [];
        for (let i = 0; i < stations.length; i += BATCH_SIZE) {
            batches.push(stations.slice(i, i + BATCH_SIZE));
        }

        console.log(`[CONFIG] ${batches.length} lotes de até ${BATCH_SIZE} estações criados\n`);

        // Paralelismo: processa múltiplos lotes simultaneamente
        // DIAS_30 retorna muito mais dados que HORA_24, então reduzimos paralelismo
        const CONCURRENT_BATCHES = 3; // Processa 3 lotes em paralelo (reduzido para evitar 503)
        console.log(`[CONFIG] Paralelismo: ${CONCURRENT_BATCHES} lotes simultâneos\n`);

        let globalInserted = 0;
        let globalSkipped = 0;
        const startTime = Date.now();

        // Divide batches em chunks para processar em paralelo
        for (let i = 0; i < batches.length; i += CONCURRENT_BATCHES) {
            const chunk = batches.slice(i, i + CONCURRENT_BATCHES);
            const chunkStart = i + 1;
            const chunkEnd = Math.min(i + CONCURRENT_BATCHES, batches.length);

            console.log(`\n${'='.repeat(80)}`);
            console.log(`CHUNK ${Math.floor(i / CONCURRENT_BATCHES) + 1}: Processando lotes ${chunkStart}-${chunkEnd} de ${batches.length} (${chunk.length} lotes em paralelo)`);
            console.log('='.repeat(80));

            // Processa chunk de lotes em paralelo
            const promises = chunk.map((batch, idx) =>
                processStationBatch(batch, anchorDates, i + idx, batches.length)
            );

            try {
                const results = await Promise.all(promises);

                // Acumula resultados
                for (const { inserted, skipped } of results) {
                    globalInserted += inserted;
                    globalSkipped += skipped;
                }

                const chunkElapsed = ((Date.now() - startTime) / 1000 / 60).toFixed(2);
                console.log(`\n[PROGRESSO GERAL] Lotes ${chunkStart}-${chunkEnd} finalizados | Total acumulado: ${globalInserted} novos registros | Tempo decorrido: ${chunkElapsed} min\n`);

                // Pausa entre chunks para não sobrecarregar API
                if (chunkEnd < batches.length) {
                    console.log('[PAUSA] Aguardando 10s antes do próximo chunk...\n');
                    await new Promise(resolve => setTimeout(resolve, 10000)); // 10s de pausa
                }
            } catch (error) {
                console.error(`[ERRO] Falha no chunk ${chunkStart}-${chunkEnd}: ${error.message}`);
                // Continua com próximo chunk mesmo se houver erro
            }
        }

        const elapsed = ((Date.now() - startTime) / 1000 / 60).toFixed(2);

        console.log("\n================================================================================");
        console.log("✅ CARGA HISTÓRICA CONCLUÍDA");
        console.log("================================================================================");
        console.log(`Total de registros inseridos: ${globalInserted}`);
        console.log(`Total de registros ignorados: ${globalSkipped}`);
        console.log(`Estações processadas: ${stations.length} (em ${batches.length} lotes de até ${BATCH_SIZE})`);
        console.log(`Tempo total: ${elapsed} minutos`);
        console.log("================================================================================\n");

    } catch (error) {
        console.error(`\n[FATAL] Erro na execução: ${error.message}`);
        console.error(error.stack);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

// Execução
main().catch(error => {
    console.error(`[FATAL] ${error.message}`);
    process.exit(1);
});
