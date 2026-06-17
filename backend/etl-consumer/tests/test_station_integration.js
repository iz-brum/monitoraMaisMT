const path = require("path");
const dotenv = require("dotenv");
const axios = require("axios");

// Prioriza variáveis oficiais do extractor-service para evitar duplicação no etl-consumer.
dotenv.config({ path: path.resolve(__dirname, "../../extractor-service/.env") });
// Fallback opcional para o .env local sem sobrescrever chaves já carregadas.
dotenv.config();

const REQUESTED_STATION_CODE = "1554009";
const FIXED_SEARCH_DATE = "2026-05-27";

const config = {
    anaBaseUrl: process.env.ANA_BASE_URL || "https://www.ana.gov.br/hidrowebservice",
    anaAuthPath: process.env.ANA_AUTH_PATH || "/EstacoesTelemetricas/OAUth/v1",
    anaTelemetriaPath:
        process.env.ANA_TELEMETRIA_PATH ||
        "/EstacoesTelemetricas/HidroinfoanaSerieTelemetricaAdotada/v2",
    anaIdentificador: process.env.ANA_IDENTIFICADOR,
    anaSenha: process.env.ANA_SENHA,
    requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS || 30000),
};

function log(level, message, extra) {
    const ts = new Date().toISOString();
    if (extra) {
        // eslint-disable-next-line no-console
        console.log(`[${ts}] [${level}] ${message}`, extra);
        return;
    }
    // eslint-disable-next-line no-console
    console.log(`[${ts}] [${level}] ${message}`);
}

function assertRequiredConfig() {
    const missing = [];
    if (!config.anaBaseUrl) missing.push("ANA_BASE_URL");
    if (!config.anaIdentificador) missing.push("ANA_IDENTIFICADOR");
    if (!config.anaSenha) missing.push("ANA_SENHA");

    if (missing.length) {
        throw new Error(
            `Variaveis obrigatorias ausentes: ${missing.join(", ")}. ` +
            "Use as chaves oficiais em backend/extractor-service/.env"
        );
    }
}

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

async function getAnaToken() {
    const authUrl = `${config.anaBaseUrl}${config.anaAuthPath}`;

    const { data } = await axios.get(authUrl, {
        headers: {
            accept: "*/*",
            Identificador: config.anaIdentificador,
            Senha: config.anaSenha,
        },
        timeout: config.requestTimeoutMs,
    });

    const token = extractTokenFromResponse(data);
    if (!token) {
        throw new Error("Token nao encontrado na resposta do endpoint de autenticacao ANA.");
    }

    return token;
}

function toNullableNumber(value) {
    if (value === null || value === undefined) return null;

    let raw = String(value).trim();
    if (!raw) return null;

    // Se possui apenas vírgula (Padrão PT-BR puro como "593,00")
    if (raw.includes(",") && !raw.includes(".")) {
        raw = raw.replace(",", ".");
    } else if (raw.includes(",") && raw.includes(".")) {
        raw = raw.replace(/\./g, "").replace(",", ".");
    }

    // Isola estritamente números, pontos decimais e sinais negativos
    const normalized = raw.replace(/[^0-9.-]/g, "");
    const parsed = Number(normalized);

    return Number.isFinite(parsed) ? parsed : null;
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

function extractItems(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== "object") return [];

    if (Array.isArray(payload.items)) return payload.items;

    const firstArray = Object.values(payload).find((value) => Array.isArray(value));
    return Array.isArray(firstArray) ? firstArray : [];
}

function mapTelemetryItem(item) {
    return {
        payloadStationCode:
            item.codigoestacao !== undefined && item.codigoestacao !== null
                ? String(item.codigoestacao).trim()
                : null,
        measuredAt: toNullableTimestamp(item.Data_Hora_Medicao),
        nivelM: toNullableNumber(item.Cota_Adotada),
        chuvaMm: toNullableNumber(item.Chuva_Adotada),
        vazaoM3s: toNullableNumber(item.Vazao_Adotada),
    };
}

async function fetchTelemetry(token) {
    const telemetryUrl = `${config.anaBaseUrl}${config.anaTelemetriaPath}`;

    const { data } = await axios.get(telemetryUrl, {
        params: {
            Codigos_Estacoes: REQUESTED_STATION_CODE,
            "Tipo Filtro Data": "DATA_LEITURA",
            "Data de Busca (yyyy-MM-dd)": FIXED_SEARCH_DATE,
            "Range Intervalo de busca": "HORA_2",
        },
        headers: {
            accept: "*/*",
            Authorization: `Bearer ${token}`,
        },
        timeout: config.requestTimeoutMs,
    });

    return data;
}

async function run() {
    assertRequiredConfig();

    log("INFO", "Iniciando teste analitico de telemetria ANA v2 (sem persistencia em banco).", {
        requestedStationCode: REQUESTED_STATION_CODE,
        authEndpoint: `${config.anaBaseUrl}${config.anaAuthPath}`,
        telemetryEndpoint: `${config.anaBaseUrl}${config.anaTelemetriaPath}`,
    });

    try {
        const token = await getAnaToken();
        log("INFO", "Token obtido com sucesso no endpoint oficial da ANA.");

        const data = await fetchTelemetry(token);
        const items = extractItems(data);

        log("INFO", "Dados retornados com sucesso.", { totalItems: items.length });

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            log("INFO", `[ITEM ${i + 1}] Payload bruto recebido:`, item);

            const mapped = mapTelemetryItem(item);

            if (mapped.payloadStationCode && mapped.payloadStationCode !== REQUESTED_STATION_CODE) {
                log("WARN", `[ALERTA DE CÓDIGO] O código retornado pela ANA (${mapped.payloadStationCode}) difere do solicitado (${REQUESTED_STATION_CODE}).`);
            }

            if (!mapped.measuredAt) {
                log("WARN", `[ITEM ${i + 1}] Ignorado por Data_Hora_Medicao inválida.`);
                continue;
            }

            log("INFO", `[ANALISE] Campos mapeados e tipados para o item ${i + 1}.`, {
                requestedStationCode: REQUESTED_STATION_CODE,
                payloadStationCode: mapped.payloadStationCode,
                timestamp: mapped.measuredAt,
                nivel_m: mapped.nivelM,
                chuva_mm: mapped.chuvaMm,
                vazao_m3s: mapped.vazaoM3s,
            });
        }
    } catch (error) {
        log("ERROR", "Falha na execucao do fluxo analitico automatizado.", {
            message: error.message,
            responseStatus: error.response?.status,
            responseData: error.response?.data,
        });
        process.exitCode = 1;
    } finally {
        log("INFO", "Processo finalizado.");
    }
}

run();