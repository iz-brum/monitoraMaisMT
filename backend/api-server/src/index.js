require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();

const PORT = Number(process.env.PORT || 4000);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";

const pool = new Pool({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
});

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

app.use(
    cors({
        origin: FRONTEND_ORIGIN,
        credentials: true,
    })
);
app.use(express.json());

app.get("/api/health", async (_req, res) => {
    try {
        await pool.query("SELECT 1");
        return res.status(200).json({ status: "ok" });
    } catch (error) {
        return res.status(500).json({ status: "error", message: "database_unavailable" });
    }
});

app.get("/api/estacoes", async (_req, res) => {
    try {
        const sql = `
      SELECT
        e.id,
        e.codigo,
        e.nome,
        r.nome AS rio,
        b.nome AS bacia,
        e.latitude,
        e.longitude,
        lt.timestamp AS ultima_leitura_em,
        lt.nivel_m::double precision AS ultimo_nivel_m,
        lt.chuva_mm::double precision AS ultima_chuva_mm,
        lt.vazao_m3s::double precision AS ultima_vazao_m3s
      FROM estacoes e
      LEFT JOIN rios r ON r.codigo = e.rio_codigo
      LEFT JOIN bacias b ON b.codigo = e.bacia_codigo
      LEFT JOIN LATERAL (
        SELECT
          t.timestamp,
          t.nivel_m,
          t.chuva_mm,
          t.vazao_m3s
        FROM telemetria_series t
        WHERE t.station_codigo = e.codigo
        ORDER BY t.timestamp DESC
        LIMIT 1
      ) lt ON TRUE
      ORDER BY e.nome NULLS LAST, e.id
    `;

        const { rows } = await pool.query(sql);

        const stations = rows.map((row) => ({
            id: row.id,
            codigo: row.codigo,
            nome: row.nome,
            rio: row.rio,
            bacia: row.bacia,
            latitude: row.latitude === null ? null : Number(row.latitude),
            longitude: row.longitude === null ? null : Number(row.longitude),
            ultimaLeitura: {
                timestamp: row.ultima_leitura_em,
                nivelM: row.ultimo_nivel_m,
                chuvaMm: row.ultima_chuva_mm,
                vazaoM3s: row.ultima_vazao_m3s,
            },
        }));

        return res.status(200).json(stations);
    } catch (error) {
        log("ERROR", "Falha ao buscar estacoes.", { message: error.message });
        return res.status(500).json({
            error: "internal_error",
            message: "Falha ao buscar estacoes.",
        });
    }
});

app.get("/api/estacoes/:id/telemetria", async (req, res) => {
    const stationCodigo = String(req.params.id || "").trim();
    const { inicio, fim, agrupamento } = req.query;

    if (!stationCodigo) {
        return res.status(400).json({
            error: "invalid_station_codigo",
            message: "Parametro :id deve ser um codigo de estacao valido.",
        });
    }

    if (inicio && Number.isNaN(Date.parse(String(inicio)))) {
        return res.status(400).json({
            error: "invalid_inicio",
            message: "Parametro inicio deve ser uma data ISO valida.",
        });
    }

    if (fim && Number.isNaN(Date.parse(String(fim)))) {
        return res.status(400).json({
            error: "invalid_fim",
            message: "Parametro fim deve ser uma data ISO valida.",
        });
    }

    try {
        const params = [stationCodigo];
        let whereSql = "WHERE t.station_codigo = $1";

        if (inicio) {
            params.push(new Date(String(inicio)).toISOString());
            whereSql += ` AND t.timestamp >= $${params.length}::timestamptz`;
        }

        if (fim) {
            params.push(new Date(String(fim)).toISOString());
            whereSql += ` AND t.timestamp <= $${params.length}::timestamptz`;
        }

        let sql;

        if (agrupamento) {
            params.push(String(agrupamento));
            const bucketParamIndex = params.length;

            sql = `
        SELECT
          time_bucket($${bucketParamIndex}::interval, t.timestamp) AS bucket,
          AVG(t.nivel_m)::double precision AS nivel_medio_m,
          AVG(t.vazao_m3s)::double precision AS vazao_media_m3s,
          SUM(t.chuva_mm)::double precision AS chuva_acumulada_mm,
          COUNT(*)::integer AS total_leituras
        FROM telemetria_series t
        ${whereSql}
        GROUP BY bucket
        ORDER BY bucket ASC
      `;
        } else {
            sql = `
        SELECT
          t.timestamp,
          t.nivel_m::double precision AS nivel_m,
          t.vazao_m3s::double precision AS vazao_m3s,
          t.chuva_mm::double precision AS chuva_mm
        FROM telemetria_series t
        ${whereSql}
        ORDER BY t.timestamp ASC
      `;
        }

        const { rows } = await pool.query(sql, params);

        return res.status(200).json({
            stationCodigo,
            agrupamento: agrupamento || null,
            inicio: inicio || null,
            fim: fim || null,
            data: rows,
        });
    } catch (error) {
        log("ERROR", "Falha ao buscar telemetria da estacao.", {
            stationCodigo,
            message: error.message,
        });
        return res.status(500).json({
            error: "internal_error",
            message: "Falha ao buscar telemetria da estacao.",
        });
    }
});

const server = app.listen(PORT, () => {
    log("INFO", `api-server iniciado na porta ${PORT}.`);
});

async function gracefulShutdown(signal) {
    log("INFO", `Recebido ${signal}. Encerrando api-server...`);

    server.close(async () => {
        try {
            await pool.end();
            log("INFO", "Pool PostgreSQL encerrado com sucesso.");
            process.exit(0);
        } catch (error) {
            log("ERROR", "Erro ao encerrar pool PostgreSQL.", { message: error.message });
            process.exit(1);
        }
    });
}

process.on("SIGINT", () => {
    void gracefulShutdown("SIGINT");
});

process.on("SIGTERM", () => {
    void gracefulShutdown("SIGTERM");
});
