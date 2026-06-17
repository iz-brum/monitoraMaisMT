// ================================================================================
// DESCOBRIR GEMEAS - Classifica estacoes como transmissora, espelho ou sem dados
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
    requestTimeoutMs: Number(process.env.DISCOVERY_REQUEST_TIMEOUT_MS || 60000),
    discoveryRangeIntervalo: process.env.DISCOVERY_RANGE_INTERVALO || "DIAS_30",
    discoveryDataBusca: process.env.DISCOVERY_DATA_BUSCA || new Date().toISOString().split("T")[0],
    discoveryDelayMs: Number(process.env.DISCOVERY_DELAY_MS || 500),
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
});

let anaToken = null;
let tokenExpiresAt = 0;
let tokenFetchPromise = null;

function assertRequiredConfig() {
    const missing = [];
    if (!config.anaBaseUrl) missing.push("ANA_BASE_URL");
    if (!config.anaTelemetriaPath) missing.push("ANA_TELEMETRIA_PATH");
    if (!config.anaIdentificador) missing.push("ANA_IDENTIFICADOR");
    if (!config.anaSenha) missing.push("ANA_SENHA");
    if (missing.length) {
        throw new Error(`Variaveis obrigatorias ausentes: ${missing.join(", ")}`);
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

async function fetchAnaToken() {
    if (tokenFetchPromise) return tokenFetchPromise;

    tokenFetchPromise = (async () => {
        const { data } = await http.get(config.anaAuthPath, {
            headers: {
                accept: "*/*",
                "User-Agent": "MonitoraMT/1.0",
                Identificador: config.anaIdentificador,
                Senha: config.anaSenha,
            },
        });

        const token = extractTokenFromResponse(data);
        if (!token) throw new Error("Token da ANA nao encontrado");

        anaToken = token;
        tokenExpiresAt = Date.now() + 59 * 60 * 1000;
        tokenFetchPromise = null;
        console.log("[AUTH] Token obtido com sucesso");
        return anaToken;
    })().catch((error) => {
        tokenFetchPromise = null;
        throw error;
    });

    return tokenFetchPromise;
}

async function getAnaToken() {
    if (!anaToken || Date.now() >= tokenExpiresAt - 5 * 60 * 1000) {
        return fetchAnaToken();
    }
    return anaToken;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function getItems(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== "object") return [];
    if (Array.isArray(payload.items)) return payload.items;
    return [];
}

function mostFrequentCode(codes) {
    if (!codes.length) return null;

    const frequency = new Map();
    for (const code of codes) {
        frequency.set(code, (frequency.get(code) || 0) + 1);
    }

    return [...frequency.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

async function fetchTelemetriaCodigo(codigo) {
    const token = await getAnaToken();
    return http.get(config.anaTelemetriaPath, {
        params: {
            Codigos_Estacoes: codigo,
            "Tipo Filtro Data": "DATA_LEITURA",
            "Data de Busca (yyyy-MM-dd)": config.discoveryDataBusca,
            "Range Intervalo de busca": config.discoveryRangeIntervalo,
        },
        headers: {
            accept: "*/*",
            Authorization: `Bearer ${token}`,
        },
    });
}

async function classificarCodigo(codigo) {
    try {
        const response = await fetchTelemetriaCodigo(codigo);
        const payload = response.data;
        const items = getItems(payload);
        const codigosRetornados = items
            .map((item) => item?.codigoestacao)
            .filter((value) => value !== undefined && value !== null && value !== "")
            .map((value) => String(value).trim())
            .filter(Boolean);

        const codigoTransmissor = mostFrequentCode(codigosRetornados);
        let papelTelemetria = "sem_dados";

        if (items.length > 0 && codigoTransmissor) {
            papelTelemetria = codigoTransmissor === codigo ? "transmissora" : "espelho";
        }

        return {
            stationCodigo: codigo,
            papelTelemetria,
            codigoTransmissor,
            codigoRetornado: codigoTransmissor,
            registrosRetornados: items.length,
            codigosRetornados: [...new Set(codigosRetornados)].sort(),
            httpCode: response.status,
            respostaStatus: payload?.status || null,
            respostaMensagem: payload?.message || null,
            erro: null,
            amostraResposta: items.slice(0, 3),
        };
    } catch (error) {
        return {
            stationCodigo: codigo,
            papelTelemetria: "erro",
            codigoTransmissor: null,
            codigoRetornado: null,
            registrosRetornados: 0,
            codigosRetornados: [],
            httpCode: error.response?.status || null,
            respostaStatus: error.response?.data?.status || null,
            respostaMensagem: error.response?.data?.message || null,
            erro: error.message,
            amostraResposta: [],
        };
    }
}

function escolherCodigoGrupo(codigos) {
    return codigos.slice().sort((a, b) => a.localeCompare(b))[0];
}

function escolherMestreDoGrupo(codigos, resultados) {
    const transmissoresProprios = resultados
        .filter((r) => r.papelTelemetria === "transmissora")
        .map((r) => r.stationCodigo)
        .sort((a, b) => a.localeCompare(b));

    if (transmissoresProprios.length > 0) return transmissoresProprios[0];

    const transmissoresDetectados = resultados
        .map((r) => r.codigoTransmissor)
        .filter(Boolean);

    return mostFrequentCode(transmissoresDetectados) || escolherCodigoGrupo(codigos);
}

async function upsertGrupo(client, grupoCodigo, codigos) {
    await client.query(
        `
        INSERT INTO estacao_grupos_gemeas (
            codigo, metodo_deteccao, total_estacoes, geom_centroide, updated_at
        )
        SELECT
            $1,
            'geom_dbscan',
            $3::integer,
            CASE
                WHEN COUNT(geom) > 0 THEN ST_Centroid(ST_Collect(geom))
                ELSE NULL
            END,
            NOW()
        FROM estacoes
        WHERE codigo = ANY($2)
        ON CONFLICT (codigo) DO UPDATE SET
            metodo_deteccao = EXCLUDED.metodo_deteccao,
            total_estacoes = EXCLUDED.total_estacoes,
            geom_centroide = EXCLUDED.geom_centroide,
            updated_at = NOW();
        `,
        [grupoCodigo, codigos, codigos.length]
    );
}

async function registrarResultado(client, grupoCodigo, resultado) {
    await client.query(
        `
        INSERT INTO estacao_gemea_verificacoes (
            station_codigo,
            grupo_codigo,
            data_busca,
            range_intervalo,
            http_code,
            resposta_status,
            resposta_mensagem,
            registros_retornados,
            codigos_retornados,
            codigo_transmissor_detectado,
            papel_telemetria_detectado,
            erro,
            amostra_resposta
        ) VALUES (
            $1, $2, $3::date, $4, $5, $6, $7, $8, $9::text[], $10, $11, $12, $13::jsonb
        );
        `,
        [
            resultado.stationCodigo,
            grupoCodigo,
            config.discoveryDataBusca,
            config.discoveryRangeIntervalo,
            resultado.httpCode,
            resultado.respostaStatus,
            resultado.respostaMensagem,
            resultado.registrosRetornados,
            resultado.codigosRetornados,
            resultado.codigoTransmissor,
            resultado.papelTelemetria,
            resultado.erro,
            JSON.stringify(resultado.amostraResposta),
        ]
    );

    await client.query(
        `
        INSERT INTO estacao_gemea_status (
            station_codigo,
            grupo_codigo,
            papel_telemetria,
            codigo_transmissor,
            codigo_retornado_ultima_consulta,
            registros_retornados_ultima_consulta,
            ultima_consulta_em,
            ultima_consulta_data_busca,
            ultima_consulta_range,
            ultima_resposta_status,
            ultima_resposta_mensagem,
            ultimo_erro,
            updated_at
        ) VALUES (
            $1, $2, $3, $4, $5, $6, NOW(), $7::date, $8, $9, $10, $11, NOW()
        )
        ON CONFLICT (station_codigo) DO UPDATE SET
            grupo_codigo = EXCLUDED.grupo_codigo,
            papel_telemetria = EXCLUDED.papel_telemetria,
            codigo_transmissor = EXCLUDED.codigo_transmissor,
            codigo_retornado_ultima_consulta = EXCLUDED.codigo_retornado_ultima_consulta,
            registros_retornados_ultima_consulta = EXCLUDED.registros_retornados_ultima_consulta,
            ultima_consulta_em = EXCLUDED.ultima_consulta_em,
            ultima_consulta_data_busca = EXCLUDED.ultima_consulta_data_busca,
            ultima_consulta_range = EXCLUDED.ultima_consulta_range,
            ultima_resposta_status = EXCLUDED.ultima_resposta_status,
            ultima_resposta_mensagem = EXCLUDED.ultima_resposta_mensagem,
            ultimo_erro = EXCLUDED.ultimo_erro,
            updated_at = NOW();
        `,
        [
            resultado.stationCodigo,
            grupoCodigo,
            resultado.papelTelemetria,
            resultado.codigoTransmissor,
            resultado.codigoRetornado,
            resultado.registrosRetornados,
            config.discoveryDataBusca,
            config.discoveryRangeIntervalo,
            resultado.respostaStatus,
            resultado.respostaMensagem,
            resultado.erro,
        ]
    );
}

async function atualizarCompatibilidadeEstacoes(client, codigos, codigoMestre, resultados) {
    const codigosApiAtiva = resultados
        .filter((r) => ["transmissora", "espelho"].includes(r.papelTelemetria))
        .map((r) => r.stationCodigo);

    await client.query(
        `
        UPDATE estacoes
        SET
            codigo_mestre = $1,
            api_ativa = codigo = ANY($2),
            updated_at = NOW()
        WHERE codigo = ANY($3);
        `,
        [codigoMestre, codigosApiAtiva, codigos]
    );
}

async function processarGrupo(grupo) {
    const codigos = grupo.codigos.map(String);
    const grupoCodigo = escolherCodigoGrupo(codigos);

    console.log(`\n[GRUPO ${grupoCodigo}] ${codigos.length} codigo(s): ${codigos.join(", ")}`);

    const resultados = [];
    for (const codigo of codigos) {
        const resultado = await classificarCodigo(codigo);
        resultados.push(resultado);

        const transmissor = resultado.codigoTransmissor || "-";
        console.log(
            `  ${codigo}: ${resultado.papelTelemetria} | transmissor=${transmissor} | registros=${resultado.registrosRetornados}`
        );

        await sleep(config.discoveryDelayMs);
    }

    const codigoMestre = escolherMestreDoGrupo(codigos, resultados);
    const client = await pool.connect();

    try {
        await client.query("BEGIN");
        await upsertGrupo(client, grupoCodigo, codigos);

        for (const resultado of resultados) {
            await registrarResultado(client, grupoCodigo, resultado);
        }

        await atualizarCompatibilidadeEstacoes(client, codigos, codigoMestre, resultados);
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }

    console.log(`  Mestre operacional: ${codigoMestre}`);
}

async function classificarSemGeometria() {
    await pool.query(
        `
        INSERT INTO estacao_gemea_status (
            station_codigo,
            grupo_codigo,
            papel_telemetria,
            codigo_transmissor,
            codigo_retornado_ultima_consulta,
            registros_retornados_ultima_consulta,
            ultimo_erro,
            updated_at
        )
        SELECT
            codigo,
            NULL,
            'sem_geometria',
            NULL,
            NULL,
            0,
            NULL,
            NOW()
        FROM estacoes
        WHERE operando = TRUE AND geom IS NULL
        ON CONFLICT (station_codigo) DO UPDATE SET
            grupo_codigo = NULL,
            papel_telemetria = EXCLUDED.papel_telemetria,
            codigo_transmissor = NULL,
            codigo_retornado_ultima_consulta = NULL,
            registros_retornados_ultima_consulta = 0,
            ultimo_erro = NULL,
            updated_at = NOW();

        UPDATE estacoes
        SET codigo_mestre = codigo, api_ativa = FALSE, updated_at = NOW()
        WHERE operando = TRUE AND geom IS NULL;
        `
    );
}

async function main() {
    assertRequiredConfig();

    console.log("[START] Obtendo token da ANA...");
    await getAnaToken();

    console.log("[RESET] Reiniciando flags de compatibilidade.");
    await pool.query(`
        UPDATE estacoes
        SET api_ativa = FALSE, codigo_mestre = NULL, updated_at = NOW()
        WHERE operando = TRUE;
    `);

    const { rows: grupos } = await pool.query(`
        WITH clusters AS (
            SELECT
                codigo,
                ST_ClusterDBSCAN(geom, 0.0005, 1) OVER () AS cluster_id
            FROM estacoes
            WHERE operando = TRUE AND geom IS NOT NULL
        )
        SELECT
            MIN(codigo) AS grupo_codigo,
            ARRAY_AGG(codigo ORDER BY codigo) AS codigos,
            COUNT(*) AS total
        FROM clusters
        GROUP BY cluster_id
        ORDER BY total DESC, MIN(codigo);
    `);

    console.log(`[INFO] ${grupos.length} grupo(s) com geometria encontrados.`);
    console.log(`[INFO] Janela ANA: data=${config.discoveryDataBusca}, range=${config.discoveryRangeIntervalo}`);

    for (const grupo of grupos) {
        await processarGrupo(grupo);
    }

    await classificarSemGeometria();

    console.log("\n[OK] Descoberta concluida.");
    console.log("[OK] Consulte v_estacoes_detalhadas, estacao_gemea_status e estacao_gemea_verificacoes.");
}

main()
    .catch((error) => {
        console.error("[FATAL]", error.message);
        if (error.response) {
            console.error("[FATAL] HTTP status:", error.response.status);
            console.error("[FATAL] Resposta ANA:", JSON.stringify(error.response.data));
        }
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });
