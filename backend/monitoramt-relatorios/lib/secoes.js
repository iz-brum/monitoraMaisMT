module.exports = {
    async obterResumoGeral(pool) {
        const query = `
            SELECT 
                (SELECT COUNT(DISTINCT station_codigo) FROM telemetria_series WHERE timestamp >= NOW() - INTERVAL '15 days') as total_ativas,
                (SELECT COALESCE(SUM(total_estacoes_espelho), 0) FROM v_estacoes_gemeas_resumo) as total_espelhos,
                (SELECT COUNT(*) FROM v_estacoes_gemeas_resumo WHERE ultima_verificacao_em < NOW() - INTERVAL '30 days') as mudas_30d
        `;
        const res = await pool.query(query);
        return res.rows[0];
    },

    async obterGemeas(pool) {
        const query = `SELECT * FROM v_estacoes_gemeas_resumo WHERE total_estacoes >= 1 ORDER BY total_estacoes DESC`;
        const res = await pool.query(query);
        return res.rows;
    },

    async obterSaudeSensores(pool) {
        const query = `
            SELECT station_codigo, MAX(nivel_m) as max_v
            FROM telemetria_series
            WHERE timestamp >= NOW() - INTERVAL '48 hours'
            AND nivel_m IS NOT NULL
            GROUP BY station_codigo
            HAVING MAX(nivel_m) = MIN(nivel_m) 
               AND COUNT(nivel_m) > 5 
            LIMIT 10;
        `;
        const res = await pool.query(query);
        return res.rows;
    },

    async obterFalhasPolling(pool) {
        const query = `SELECT SUM(total_erro) as total_falhas_detectadas FROM v_estacoes_gemeas_resumo;`;
        const res = await pool.query(query);
        return res.rows[0].total_falhas_detectadas || 0;
    },

    // ========== NOVAS FUNÇÕES PARA MONITORAMENTO DO PIPELINE ==========

    async obterSaudeKafka(pool) {
        const query = `
            SELECT 
                COUNT(*) as total_registros_24h,
                ROUND(AVG(EXTRACT(EPOCH FROM (created_at - collected_at)))::NUMERIC, 2) as avg_kafka_lag_sec,
                ROUND(MAX(EXTRACT(EPOCH FROM (created_at - collected_at)))::NUMERIC, 2) as max_kafka_lag_sec,
                ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (created_at - collected_at)))::NUMERIC, 2) as p95_kafka_lag_sec,
                COUNT(*) FILTER (WHERE EXTRACT(EPOCH FROM (created_at - collected_at)) > 600) as mensagens_atrasadas_10min
            FROM telemetria_series
            WHERE created_at >= NOW() - INTERVAL '24 hours'
                AND collected_at IS NOT NULL
        `;
        const res = await pool.query(query);
        return res.rows[0];
    },

    async obterEstacoesOffline(pool) {
        const query = `
            SELECT 
                e.codigo,
                e.nome,
                m.nome as municipio,
                MAX(ts.timestamp) as ultimo_dado,
                EXTRACT(EPOCH FROM (NOW() - MAX(ts.timestamp))) / 3600 as horas_offline,
                CASE 
                    WHEN MAX(ts.timestamp) IS NULL THEN 'NUNCA_RECEBEU'
                    WHEN MAX(ts.timestamp) < NOW() - INTERVAL '6 hours' THEN 'CRITICO'
                    WHEN MAX(ts.timestamp) < NOW() - INTERVAL '2 hours' THEN 'ALERTA'
                    ELSE 'ATIVA'
                END as status
            FROM estacoes e
            LEFT JOIN municipios m ON e.municipio_codigo = m.codigo
            LEFT JOIN telemetria_series ts ON e.codigo = ts.station_codigo
            WHERE e.operando = true
            GROUP BY e.codigo, e.nome, m.nome
            HAVING MAX(ts.timestamp) IS NULL OR MAX(ts.timestamp) < NOW() - INTERVAL '2 hours'
            ORDER BY horas_offline DESC NULLS FIRST
            LIMIT 15
        `;
        const res = await pool.query(query);
        return res.rows;
    },

    async obterThroughputPipeline(pool) {
        const query = `
            SELECT 
                DATE_TRUNC('hour', created_at) as hora,
                COUNT(*) as mensagens,
                COUNT(DISTINCT station_codigo) as estacoes
            FROM telemetria_series
            WHERE created_at >= NOW() - INTERVAL '12 hours'
            GROUP BY DATE_TRUNC('hour', created_at)
            ORDER BY hora DESC
        `;
        const res = await pool.query(query);
        return res.rows;
    },

    async obterPerformanceExtractor(pool) {
        const query = `
            SELECT 
                ROUND(AVG(EXTRACT(EPOCH FROM (collected_at - timestamp)) / 60)::NUMERIC, 2) as lag_medio_minutos,
                ROUND(MAX(EXTRACT(EPOCH FROM (collected_at - timestamp)) / 60)::NUMERIC, 2) as lag_maximo_minutos,
                COUNT(*) FILTER (WHERE EXTRACT(EPOCH FROM (collected_at - timestamp)) > 3600) as leituras_atrasadas_1h
            FROM telemetria_series
            WHERE created_at >= NOW() - INTERVAL '24 hours'
                AND timestamp IS NOT NULL
                AND collected_at IS NOT NULL
        `;
        const res = await pool.query(query);
        return res.rows[0];
    },

    async obterResumoPipeline(pool) {
        const query = `
            SELECT 
                (SELECT COUNT(*) FROM telemetria_series WHERE created_at >= NOW() - INTERVAL '1 hour') as mensagens_ultima_hora,
                (SELECT COUNT(DISTINCT station_codigo) FROM telemetria_series WHERE created_at >= NOW() - INTERVAL '24 hours') as estacoes_ativas_24h,
                (SELECT COUNT(*) FROM estacoes WHERE operando = true) as total_estacoes,
                (SELECT COUNT(*) FROM telemetria_series WHERE created_at >= NOW() - INTERVAL '1 hour') > 0 as pipeline_ativo
        `;
        const res = await pool.query(query);
        return res.rows[0];
    }
};