// Extractor-service para coletar dados de telemetria da ANA e publicar no Kafka

require("dotenv").config();

const axios = require("axios");
const cron = require("node-cron");
const { Kafka } = require("kafkajs");
const { Pool } = require("pg");
const { createPollingTracker } = require("./utils/polling-tracker");
const { log, createKafkaLogCreator } = require("./utils/logger");

const config = {
    anaBaseUrl: process.env.ANA_BASE_URL,
    anaAuthPath: process.env.ANA_AUTH_PATH || "/EstacoesTelemetricas/OAUth/v1",
    anaTelemetriaPath: process.env.ANA_TELEMETRIA_PATH,
    anaIdentificador: process.env.ANA_IDENTIFICADOR,
    anaSenha: process.env.ANA_SENHA,
    requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS || 30000),
    pollingCron: process.env.POLLING_CRON || "*/5 * * * *",
    kafkaBrokers: (process.env.KAFKA_BROKERS || "localhost:29092")
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean),
    kafkaClientId: process.env.KAFKA_CLIENT_ID || "monitoramt-extractor",
    kafkaTopic: process.env.KAFKA_TOPIC || "ana.telemetria.raw",
    kafkaCreateTopic: String(process.env.KAFKA_CREATE_TOPIC || "true") === "true",
    anaTelemetriaQueryJson: process.env.ANA_TELEMETRIA_QUERY_JSON || "",
};

function assertRequiredConfig() {
    const missing = [];
    if (!config.anaBaseUrl) missing.push("ANA_BASE_URL");
    if (!config.anaIdentificador) missing.push("ANA_IDENTIFICADOR");
    if (!config.anaSenha) missing.push("ANA_SENHA");
    if (!config.kafkaBrokers.length) missing.push("KAFKA_BROKERS");

    if (missing.length) {
        throw new Error(
            `Variaveis obrigatorias ausentes: ${missing.join(", ")}. Verifique o arquivo .env.`
        );
    }
}

function parseOptionalJson(value, fallback = {}) {
    if (!value || !String(value).trim()) return fallback;
    try {
        return JSON.parse(value);
    } catch (error) {
        log("WARN", "ANA_TELEMETRIA_QUERY_JSON invalido. Usando objeto vazio.", {
            error: error.message,
        });
        return fallback;
    }
}

function extractTokenFromResponse(payload) {
    if (!payload || typeof payload !== "object") return null;

    if (typeof payload.tokenautenticacao === "string") {
        return payload.tokenautenticacao;
    }
    if (typeof payload.token === "string") {
        return payload.token;
    }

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

const http = axios.create({
    timeout: config.requestTimeoutMs,
    baseURL: config.anaBaseUrl,
});

const kafka = new Kafka({
    clientId: config.kafkaClientId,
    brokers: config.kafkaBrokers,
    logCreator: createKafkaLogCreator(),
});

const producer = kafka.producer();
const pool = new Pool({
    host: process.env.PGHOST || process.env.DB_HOST || "localhost",
    port: Number(process.env.PGPORT || process.env.DB_PORT || 5433), // Força a porta 5433 que está no Docker
    database: process.env.PGDATABASE || process.env.DB_NAME || "monitoramt",
    user: process.env.PGUSER || process.env.DB_USER || "monitoramt_user", // Força o usuário do projeto
    password: process.env.PGPASSWORD || process.env.DB_PASS || "monitoramt_pass", // Força a senha
});

let anaToken = null;
let isPollingRunning = false;
let tokenExpiresAt = 0;

function isTokenValid() {
    return Boolean(anaToken) && Date.now() < tokenExpiresAt;
}

async function fetchAnaToken() {
    const { data } = await http.get(config.anaAuthPath, {
        headers: {
            accept: "*/*",
            Identificador: config.anaIdentificador,
            Senha: config.anaSenha,
        },
    });
    const token = extractTokenFromResponse(data);

    if (!token) {
        throw new Error(
            "Token nao encontrado na resposta da ANA. Verifique formato/credenciais."
        );
    }

    anaToken = token;
    tokenExpiresAt = Date.now() + 59 * 60 * 1000;

    log("INFO", "Token da ANA atualizado com sucesso.");
    return anaToken;
}

async function getAnaToken(forceRefresh = false) {
    if (!anaToken || !isTokenValid() || forceRefresh) {
        return fetchAnaToken();
    }
    return anaToken;
}

async function fetchTelemetriaRaw(codigosEstacoes, timeoutOverride = null) {
    const token = await getAnaToken();

    const hoje = new Date();
    const dataBusca = hoje.toISOString().split("T")[0];
    const rangeBusca = "HORA_1"; // Otimizado para alta frequência (cron a cada 10 minutos)

    const timeoutDaChamada = timeoutOverride || config.requestTimeoutMs;

    log("INFO", `Solicitando telemetria ANA. Estacoes: ${codigosEstacoes}. Range: ${rangeBusca} a partir de: ${dataBusca}`);

    const { data } = await http.get(config.anaTelemetriaPath, {
        params: {
            Codigos_Estacoes: codigosEstacoes,
            "Tipo Filtro Data": "DATA_LEITURA",
            "Data de Busca (yyyy-MM-dd)": dataBusca,
            "Range Intervalo de busca": rangeBusca
        },
        headers: {
            "accept": "*/*",
            "Authorization": `Bearer ${token}`,
        },
        timeout: timeoutDaChamada
    });

    return data;
}

function deveExecutarRetry(error) {
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return true;
    if (["ENOTFOUND", "ECONNREFUSED", "EAI_AGAIN"].includes(error.code)) return true;

    if (error.response) {
        const status = error.response.status;
        if (status === 429) return true;
        if (status >= 500 && status <= 599) return true;
    }

    return false;
}

function buildKafkaPayload(raw, codigosConsultados) {
    return {
        metadata: {
            collectedAt: new Date().toISOString(),
            source: "ana.hidrowebservice",
            endpoint: config.anaTelemetriaPath,
            // Armazena a string de códigos consultados (ex: "1059001,1059002,15753900")
            codigosConsultados: codigosConsultados || null,
        },
        data: raw,
    };
}

async function publishRawTelemetry(rawData, codigosConsultados) {
    const payload = buildKafkaPayload(rawData, codigosConsultados);

    await producer.send({
        topic: config.kafkaTopic,
        messages: [
            {
                key: "ana.telemetria",
                value: JSON.stringify(payload),
            },
        ],
    });

    log("INFO", `Payload publicado no topico ${config.kafkaTopic}.`);
}

async function runPollingCycle() {
    if (isPollingRunning) {
        log("WARN", "Um ciclo de polling ja esta em execucao. Ignorando este agendamento para evitar sobrecarga.");
        return;
    }

    try {
        isPollingRunning = true;

        log("INFO", "Iniciando ciclo de polling da ANA...");
        const tracker = createPollingTracker();

        try {
            await getAnaToken();
        } catch (tokenError) {
            // SE FOR 417, TENTA RENOVACAO IMEDIATA
            if (tokenError.response?.status === 417) {
                log("WARN", "Token invalido (417). Forçando renovação...");
                try {
                    await getAnaToken(true); // Tenta buscar um token novo
                    log("INFO", "Token renovado com sucesso. Prosseguindo...");
                } catch (retryError) {
                    log("ERROR", "Falha critica ao renovar token após 417.", { message: retryError.message });
                    return; // Aborta apenas se a renovação também falhar
                }
            } else {
                log("ERROR", "Ciclo de polling abortado por falha na autenticacao.", {
                    message: tokenError.message,
                    responseStatus: tokenError.response?.status,
                });
                return;
            }
        }

        let rows;
        try {
            // NOVA ESTRATÉGIA: Utiliza a coluna codigo_mestre (pré‑calculada pelo script descobrir_mestres.js)
            // para consultar apenas os códigos que a ANA realmente responde, eliminando requisições a códigos "mudos".
            const queryResult = await pool.query(`
                SELECT DISTINCT codigo_mestre AS codigo
                FROM estacoes
                WHERE operando = TRUE 
                AND codigo_mestre IS NOT NULL
                -- Adicione este filtro para buscar apenas quem teve dados recentes
                AND codigo_mestre IN (
                    SELECT station_codigo 
                    FROM telemetria_series 
                    WHERE timestamp >= NOW() - INTERVAL '15 days'
                );
            `);
            rows = queryResult.rows;
        } catch (dbError) {
            log("ERROR", "Falha ao obter codigos de estacoes no banco de dados.", {
                message: dbError.message,
            });
            return;
        }

        const stationCodes = rows
            .map((row) => String(row.codigo).trim())
            .filter(Boolean);

        log("INFO", "Estacoes alvo encontradas para polling.", {
            totalEstacoes: stationCodes.length,
        });

        const chunkSize = 10;
        const stationCodeChunks = [];

        for (let i = 0; i < stationCodes.length; i += chunkSize) {
            stationCodeChunks.push(stationCodes.slice(i, i + chunkSize));
        }

        log("INFO", "Lotes gerados para consulta da ANA v2.", {
            totalLotes: stationCodeChunks.length,
            tamanhoMaximoLote: chunkSize,
        });

        // =========================================================================
        // IMPLEMENTAÇÃO REFINADA DE RESILIÊNCIA & OBSERVABILIDADE COMPLETA (SRE)
        // =========================================================================
        const falhasParaRepescagem = [];

        // Estrutura de métricas expandida para diferenciar tentativas de falhas definitivas
        const metricasErros = {
            tentativas_falhas: 0,
            lotes_falha_definitiva: 0,
            lotes_sem_dados: 0,
            categorias: { timeout: 0, rate_limit_429: 0, erro_servidor_5xx: 0, desconhecido: 0 }
        };

        async function processarLoteComPolitica(chunk, currentBatchNum, totalLotes, isRetry = false, timeoutOverride = null) {
            const codigosString = chunk.join(",");
            const prefixoLog = isRetry ? `[REPESCAGEM]` : `[LOTE ${currentBatchNum}/${totalLotes}]`;
            const maxTentativas = isRetry ? 1 : 2;

            for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
                // Se for repescagem, usa o timeoutOverride (30s), senão mantém a lógica antiga
                const timeoutTentativa = timeoutOverride || (tentativa === 1 ? 10000 : 15000);

                try {
                    const raw = await fetchTelemetriaRaw(codigosString, timeoutTentativa);

                    // Verifica se veio payload e se não é um array vazio
                    if (raw != null && (Array.isArray(raw) ? raw.length > 0 : true)) {
                        // Passamos 'codigosString' para rastreabilidade de estações gêmeas/espelho no Consumer
                        await publishRawTelemetry(raw, codigosString);

                        if (tentativa > 1) {
                            log("INFO", `${prefixoLog} Sucesso obtido apos aplicar Retry Seletivo.`);
                        }
                    } else {
                        metricasErros.lotes_sem_dados++;
                        log("WARN", `${prefixoLog} Resposta da API veio sem registros (vazia) para os codigos: ${codigosString}`);
                    }

                    tracker.trackChunkSuccess(chunk.length);
                    return true;
                } catch (chunkError) {
                    metricasErros.tentativas_falhas++;

                    // Contabilização de Categorias de Erro
                    if (chunkError.code === "ECONNABORTED" || chunkError.code === "ETIMEDOUT") metricasErros.categorias.timeout++;
                    else if (chunkError.response?.status === 429) metricasErros.categorias.rate_limit_429++;
                    else if (chunkError.response?.status >= 500) metricasErros.categorias.erro_servidor_5xx++;
                    else metricasErros.categorias.desconhecido++;

                    const elegivelParaRetry = deveExecutarRetry(chunkError);
                    const timeoutNaPrimeiraTentativa =
                        tentativa === 1 &&
                        (chunkError.code === "ECONNABORTED" || chunkError.code === "ETIMEDOUT");

                    if (timeoutNaPrimeiraTentativa) {
                        if (!isRetry) {
                            falhasParaRepescagem.push({ chunk, currentBatchNum });
                            log("WARN", `${prefixoLog} Timeout na primeira tentativa. Lote movido para repescagem para evitar travamento da fila principal.`);
                        } else {
                            metricasErros.lotes_falha_definitiva++;
                            tracker.trackChunkFailure(chunk.length);
                            log("ERROR", `${prefixoLog} [FALHA DEFINITIVA] Timeout persistiu na repescagem.`);
                        }
                        break;
                    }

                    const retryLocalPermitido =
                        tentativa < maxTentativas &&
                        elegivelParaRetry &&
                        Boolean(chunkError.response?.status);

                    if (retryLocalPermitido) {
                        let delay;

                        if (chunkError.response?.status === 429) {
                            const retryAfterHeader = chunkError.response.headers?.["retry-after"];
                            let delaySugerido = 0;

                            if (retryAfterHeader) {
                                // AJUSTE: Suporta tanto segundos inteiros quanto strings de data HTTP (ex: Wed, 21 Oct 2015 07:28:00 GMT)
                                if (/^\d+$/.test(retryAfterHeader.trim())) {
                                    delaySugerido = parseInt(retryAfterHeader, 10) * 1000;
                                } else {
                                    const parsedDate = Date.parse(retryAfterHeader);
                                    if (!isNaN(parsedDate)) {
                                        delaySugerido = Math.max(0, parsedDate - Date.now());
                                    }
                                }
                            }

                            delay = delaySugerido > 0 ? delaySugerido : (tentativa * 2000) + (Math.random() * 500);
                            log("WARN", `${prefixoLog} Rate Limit (429) detectado. Respeitando Retry-After calculado por ${Math.round(delay)}ms...`);
                        } else {
                            const jitter = Math.random() * 500;
                            delay = (tentativa * 2000) + jitter;
                            log("WARN", `${prefixoLog} Instabilidade detectada (Erro: ${chunkError.code || chunkError.response?.status}). Aplicando retry seletivo em ${Math.round(delay)}ms...`);
                        }

                        await new Promise(resolve => setTimeout(resolve, delay));
                        continue;
                    }

                    // Fallback caso esgote as tentativas locais do lote
                    if (!isRetry) {
                        if (elegivelParaRetry) {
                            falhasParaRepescagem.push({ chunk, currentBatchNum });
                            log("WARN", `${prefixoLog} Lote movido para repescagem final por falha de infraestrutura.`);
                        } else {
                            metricasErros.lotes_falha_definitiva++;
                            tracker.trackChunkFailure(chunk.length);
                            log("ERROR", `${prefixoLog} Falha definitiva por erro impeditivo. Codigo HTTP: ${chunkError.response?.status}`);
                        }
                    } else {
                        metricasErros.lotes_falha_definitiva++;
                        tracker.trackChunkFailure(chunk.length);
                        log("ERROR", `${prefixoLog} [FALHA DEFINITIVA] O lote falhou na repescagem final.`);
                    }
                    break;
                }
            }
            return false;
        }

        // 1. Processamento Sequencial Regular da Carga
        for (let i = 0; i < stationCodeChunks.length; i++) {
            const chunk = stationCodeChunks[i];
            await processarLoteComPolitica(chunk, i + 1, stationCodeChunks.length, false);
            await new Promise((resolve) => setTimeout(resolve, 300));
        }

        // 2. Execução da Fila de Repescagem (Sem descartes, com timeouts generosos)
        if (falhasParaRepescagem.length > 0) {
            log("INFO", `Iniciando fase de repescagem de todos os ${falhasParaRepescagem.length} lote(s) retidos.`);

            // Pausa estratégica antes de tentar novamente
            await new Promise((resolve) => setTimeout(resolve, 3000));

            for (const itemFalha of falhasParaRepescagem) {
                // AUMENTO DO TIMEOUT: Usamos 30s (30000ms) para lotes de repescagem
                // O método processarLoteComPolitica foi ajustado para considerar o timeout

                // Vamos injetar o timeout de 30s especificamente para a repescagem
                const timeoutGeneroso = 30000;

                try {
                    // Chamada manual ou ajuste na sua função para aceitar timeout customizado
                    // Se sua função processarLoteComPolitica já gerencia o timeout, 
                    // apenas altere o valor dentro dela para isRetry = true
                    await processarLoteComPolitica(itemFalha.chunk, itemFalha.currentBatchNum, stationCodeChunks.length, true, timeoutGeneroso);
                } catch (e) {
                    log("ERROR", "Falha persistente mesmo após repescagem de 30s.", { codigo: itemFalha.currentBatchNum });
                }

                await new Promise((resolve) => setTimeout(resolve, 1000));
            }
        }

        // 3. Emissão consolidada do relatório com auditoria de erros integrada
        const trackerSummary = tracker.getSummary(stationCodes.length);
        log("INFO", "Ciclo de polling finalizado.", {
            ...trackerSummary,
            auditoria_erros: metricasErros
        });

    } catch (error) {
        log("ERROR", "Falha no ciclo de polling. O servico continuara ativo.", {
            message: error.message,
            responseStatus: error.response?.status,
            responseData: error.response?.data,
        });
    } finally {
        isPollingRunning = false;
    }
}

async function ensureTopicIfNeeded() {
    if (!config.kafkaCreateTopic) return;

    const admin = kafka.admin();
    await admin.connect();
    try {
        await admin.createTopics({
            topics: [
                {
                    topic: config.kafkaTopic,
                    numPartitions: 1,
                    replicationFactor: 1,
                },
            ],
            waitForLeaders: true,
        });
    } finally {
        await admin.disconnect();
    }
}

async function start() {
    assertRequiredConfig();

    await producer.connect();
    await ensureTopicIfNeeded();

    cron.schedule(config.pollingCron, async () => {
        await runPollingCycle();
    });

    await runPollingCycle();

    log("INFO", "Extractor-service iniciado.", {
        pollingCron: config.pollingCron,
        kafkaTopic: config.kafkaTopic,
    });
}

async function shutdown(signal) {
    try {
        log("INFO", `Recebido sinal ${signal}. Encerrando extractor-service...`);
        await producer.disconnect();
    } catch (error) {
        log("ERROR", "Erro ao desconectar producer do Kafka.", { message: error.message });
    } finally {
        process.exit(0);
    }
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

start().catch((error) => {
    log("FATAL", "Falha ao iniciar extractor-service.", {
        message: error.message,
        stack: error.stack,
    });
    process.exit(1);
});
