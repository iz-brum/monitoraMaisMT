-- ================================================================================
-- RELATÓRIO EXECUTIVO DE SINCRONISMO DE TELEMETRIA - MONITORA+MT
-- ================================================================================
-- Script analítico para Business Intelligence e SRE
-- Foco: Otimização de infraestrutura e eficiência de coleta no Estado de MT
--
-- Objetivo: Mapear janelas de transmissão, lag de rede da ANA e taxa de
--           desperdício para recalibrar o POLLING_CRON do extractor-service
--
-- Compatibilidade: PostgreSQL 12+ / PostGIS / TimescaleDB
-- ================================================================================

\echo '════════════════════════════════════════════════════════════════════════════'
\echo '  RELATÓRIO EXECUTIVO DE SINCRONISMO DE TELEMETRIA - MONITORA+MT'
\echo '════════════════════════════════════════════════════════════════════════════'
\echo ''

-- ================================================================================
-- 1. JANELAS REAIS DE TRANSMISSÃO (Agregação por Hora do Dia)
-- ================================================================================
-- Identifica os horários de pico de transmissão de dados das estações em MT
-- para recalibrar o agendamento do Cron em janelas cirúrgicas de alta atividade
-- ================================================================================

\echo '───────────────────────────────────────────────────────────────────────────'
\echo '1. JANELAS REAIS DE TRANSMISSÃO - Distribuição Horária de Dados Novos'
\echo '───────────────────────────────────────────────────────────────────────────'
\echo ''

SELECT
    EXTRACT(
        HOUR
        FROM ts.collected_at
    )::INTEGER AS hora_dia,
    COUNT(DISTINCT ts.id) AS total_registros,
    COUNT(DISTINCT ts.station_codigo) AS estacoes_ativas,
    ROUND(
        AVG(
            CASE
                WHEN ts.nivel_m IS NOT NULL THEN 1
                WHEN ts.chuva_mm IS NOT NULL THEN 1
                WHEN ts.vazao_m3s IS NOT NULL THEN 1
                ELSE 0
            END
        ) * 100,
        2
    ) AS percentual_dados_uteis,
    MIN(ts.timestamp) AS primeira_medicao,
    MAX(ts.timestamp) AS ultima_medicao
FROM
    telemetria_series ts
    INNER JOIN estacoes e ON e.codigo = ts.station_codigo
    INNER JOIN municipios m ON e.municipio_codigo = m.codigo
WHERE
    m.uf = 'MT'
    AND ts.collected_at >= NOW() - INTERVAL '30 days'
GROUP BY
    hora_dia
ORDER BY total_registros DESC, hora_dia ASC;

\echo ''
\echo 'Interpretação: Horas com maior volume de registros indicam janelas de'
\echo 'transmissão preferenciais das estações. Ajuste o Cron para esses períodos.'
\echo ''

-- ================================================================================
-- 2. MÉTRICAS DE LAG DE INFRAESTRUTURA (Atraso de Rede da ANA)
-- ================================================================================
-- Calcula o atraso médio entre a medição física do sensor e a coleta pelo
-- extractor-service, revelando a latência da infraestrutura da ANA em MT
-- ================================================================================

\echo '───────────────────────────────────────────────────────────────────────────'
\echo '2. MÉTRICAS DE LAG DE INFRAESTRUTURA - Atraso de Rede da ANA para MT'
\echo '───────────────────────────────────────────────────────────────────────────'
\echo ''

WITH
    lag_calculation AS (
        SELECT
            ts.id,
            ts.station_codigo,
            e.nome AS estacao_nome,
            m.nome AS municipio_nome,
            ts.timestamp AS timestamp_medicao,
            ts.collected_at AS timestamp_coleta,
            EXTRACT(
                EPOCH
                FROM (
                        ts.collected_at - ts.timestamp
                    )
            ) AS lag_segundos
        FROM
            telemetria_series ts
            INNER JOIN estacoes e ON e.codigo = ts.station_codigo
            INNER JOIN municipios m ON e.municipio_codigo = m.codigo
        WHERE
            m.uf = 'MT'
            AND ts.collected_at IS NOT NULL
            AND ts.timestamp IS NOT NULL
            AND ts.collected_at >= NOW() - INTERVAL '30 days'
            -- Filtro de sanidade: lag entre -1h e +24h (elimina outliers de timezone)
            AND EXTRACT(
                EPOCH
                FROM (
                        ts.collected_at - ts.timestamp
                    )
            ) BETWEEN -3600 AND 86400
    )
SELECT
    COUNT(*) AS total_amostras,
    ROUND(AVG(lag_segundos)::NUMERIC, 2) AS lag_medio_segundos,
    ROUND(
        (AVG(lag_segundos) / 60)::NUMERIC,
        2
    ) AS lag_medio_minutos,
    ROUND(
        (AVG(lag_segundos) / 3600)::NUMERIC,
        2
    ) AS lag_medio_horas,
    ROUND(MIN(lag_segundos)::NUMERIC, 2) AS lag_minimo_segundos,
    ROUND(MAX(lag_segundos)::NUMERIC, 2) AS lag_maximo_segundos,
    ROUND(
        PERCENTILE_CONT(0.5) WITHIN GROUP (
            ORDER BY lag_segundos
        )::NUMERIC,
        2
    ) AS lag_mediana_segundos,
    ROUND(
        PERCENTILE_CONT(0.95) WITHIN GROUP (
            ORDER BY lag_segundos
        )::NUMERIC,
        2
    ) AS lag_p95_segundos,
    ROUND(
        STDDEV(lag_segundos)::NUMERIC,
        2
    ) AS desvio_padrao_segundos
FROM lag_calculation;

\echo ''
\echo 'Top 10 Estações com Maior Lag Médio (Candidatas a Monitoramento Prioritário):'
\echo ''

WITH
    lag_calculation AS (
        SELECT
            ts.station_codigo,
            e.nome AS estacao_nome,
            m.nome AS municipio_nome,
            EXTRACT(
                EPOCH
                FROM (
                        ts.collected_at - ts.timestamp
                    )
            ) AS lag_segundos
        FROM
            telemetria_series ts
            INNER JOIN estacoes e ON e.codigo = ts.station_codigo
            INNER JOIN municipios m ON e.municipio_codigo = m.codigo
        WHERE
            m.uf = 'MT'
            AND ts.collected_at IS NOT NULL
            AND ts.timestamp IS NOT NULL
            AND ts.collected_at >= NOW() - INTERVAL '30 days'
            AND EXTRACT(
                EPOCH
                FROM (
                        ts.collected_at - ts.timestamp
                    )
            ) BETWEEN -3600 AND 86400
    )
SELECT
    station_codigo,
    estacao_nome,
    municipio_nome,
    COUNT(*) AS total_medicoes,
    ROUND(
        AVG(lag_segundos)::NUMERIC / 60,
        2
    ) AS lag_medio_minutos,
    ROUND(
        MAX(lag_segundos)::NUMERIC / 60,
        2
    ) AS lag_maximo_minutos
FROM lag_calculation
GROUP BY
    station_codigo,
    estacao_nome,
    municipio_nome
HAVING
    COUNT(*) >= 10
ORDER BY lag_medio_minutos DESC
LIMIT 10;

\echo ''
\echo 'Interpretação: Lag médio elevado indica demora entre medição e disponibilização'
\echo 'pela API da ANA. Valores acima de 2 horas sugerem ineficiência na coleta.'
\echo ''

-- ================================================================================
-- 3. TAXA DE DESPERDÍCIO (Deduplicação por LAG Window Function)
-- ================================================================================
-- Identifica registros consecutivos com valores idênticos (nível/chuva/vazão)
-- coletados pelo extractor devido a intervalos curtos do Cron, indicando
-- desperdício de recursos e candidatos a otimização de frequência de polling
-- ================================================================================

\echo '───────────────────────────────────────────────────────────────────────────'
\echo '3. TAXA DE DESPERDÍCIO - Análise de Deduplicação de Payloads Repetidos'
\echo '───────────────────────────────────────────────────────────────────────────'
\echo ''

WITH
    telemetria_com_lag AS (
        SELECT
            ts.id,
            ts.station_codigo,
            e.nome AS estacao_nome,
            ts.timestamp AS timestamp_atual,
            ts.nivel_m AS nivel_atual,
            ts.chuva_mm AS chuva_atual,
            ts.vazao_m3s AS vazao_atual,
            LAG(ts.timestamp) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS timestamp_anterior,
            LAG(ts.nivel_m) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS nivel_anterior,
            LAG(ts.chuva_mm) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS chuva_anterior,
            LAG(ts.vazao_m3s) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS vazao_anterior
        FROM
            telemetria_series ts
            INNER JOIN estacoes e ON e.codigo = ts.station_codigo
            INNER JOIN municipios m ON e.municipio_codigo = m.codigo
        WHERE
            m.uf = 'MT'
            AND ts.timestamp >= NOW() - INTERVAL '30 days'
    ),
    analise_repeticao AS (
        SELECT
            id,
            station_codigo,
            estacao_nome,
            timestamp_atual,
            timestamp_anterior,
            -- Registro é considerado "repetido" se timestamp E valores forem idênticos ao anterior
            CASE
                WHEN timestamp_anterior IS NOT NULL
                AND timestamp_atual = timestamp_anterior
                AND (
                    (
                        nivel_atual IS NOT DISTINCT FROM nivel_anterior
                    )
                    AND (
                        chuva_atual IS NOT DISTINCT FROM chuva_anterior
                    )
                    AND (
                        vazao_atual IS NOT DISTINCT FROM vazao_anterior
                    )
                ) THEN 1
                ELSE 0
            END AS registro_repetido,
            -- Registro é considerado "sem mudança" se valores forem idênticos mas timestamp diferente
            CASE
                WHEN timestamp_anterior IS NOT NULL
                AND timestamp_atual <> timestamp_anterior
                AND (
                    (
                        nivel_atual IS NOT DISTINCT FROM nivel_anterior
                    )
                    AND (
                        chuva_atual IS NOT DISTINCT FROM chuva_anterior
                    )
                    AND (
                        vazao_atual IS NOT DISTINCT FROM vazao_anterior
                    )
                ) THEN 1
                ELSE 0
            END AS registro_sem_mudanca
        FROM telemetria_com_lag
    )
SELECT
    COUNT(*) AS total_registros_analisados,
    SUM(registro_repetido) AS registros_identicos_timestamp,
    SUM(registro_sem_mudanca) AS registros_sem_mudanca_valores,
    SUM(
        registro_repetido + registro_sem_mudanca
    ) AS total_registros_redundantes,
    ROUND(
        (
            SUM(registro_repetido)::NUMERIC / NULLIF(COUNT(*), 0)
        ) * 100,
        2
    ) AS percentual_identicos_timestamp,
    ROUND(
        (
            SUM(registro_sem_mudanca)::NUMERIC / NULLIF(COUNT(*), 0)
        ) * 100,
        2
    ) AS percentual_sem_mudanca_valores,
    ROUND(
        (
            (
                SUM(
                    registro_repetido + registro_sem_mudanca
                )
            )::NUMERIC / NULLIF(COUNT(*), 0)
        ) * 100,
        2
    ) AS percentual_desperdicio_total
FROM analise_repeticao;

\echo ''
\echo 'Top 10 Estações com Maior Taxa de Desperdício:'
\echo ''

WITH
    telemetria_com_lag AS (
        SELECT
            ts.id,
            ts.station_codigo,
            e.nome AS estacao_nome,
            ts.timestamp AS timestamp_atual,
            ts.nivel_m AS nivel_atual,
            ts.chuva_mm AS chuva_atual,
            ts.vazao_m3s AS vazao_atual,
            LAG(ts.timestamp) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS timestamp_anterior,
            LAG(ts.nivel_m) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS nivel_anterior,
            LAG(ts.chuva_mm) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS chuva_anterior,
            LAG(ts.vazao_m3s) OVER (
                PARTITION BY
                    ts.station_codigo
                ORDER BY ts.timestamp
            ) AS vazao_anterior
        FROM
            telemetria_series ts
            INNER JOIN estacoes e ON e.codigo = ts.station_codigo
            INNER JOIN municipios m ON e.municipio_codigo = m.codigo
        WHERE
            m.uf = 'MT'
            AND ts.timestamp >= NOW() - INTERVAL '30 days'
    ),
    analise_repeticao AS (
        SELECT
            station_codigo,
            estacao_nome,
            CASE
                WHEN timestamp_anterior IS NOT NULL
                AND (
                    (
                        timestamp_atual = timestamp_anterior
                    )
                    OR (
                        (
                            nivel_atual IS NOT DISTINCT FROM nivel_anterior
                        )
                        AND (
                            chuva_atual IS NOT DISTINCT FROM chuva_anterior
                        )
                        AND (
                            vazao_atual IS NOT DISTINCT FROM vazao_anterior
                        )
                    )
                ) THEN 1
                ELSE 0
            END AS registro_redundante
        FROM telemetria_com_lag
    )
SELECT
    station_codigo,
    estacao_nome,
    COUNT(*) AS total_registros,
    SUM(registro_redundante) AS registros_redundantes,
    ROUND(
        (
            SUM(registro_redundante)::NUMERIC / NULLIF(COUNT(*), 0)
        ) * 100,
        2
    ) AS percentual_desperdicio
FROM analise_repeticao
GROUP BY
    station_codigo,
    estacao_nome
HAVING
    COUNT(*) >= 20
ORDER BY percentual_desperdicio DESC
LIMIT 10;

\echo ''
\echo 'Interpretação: Percentual elevado de desperdício indica que o Cron está'
\echo 'coletando dados antes da atualização das estações. Considere aumentar o'
\echo 'intervalo (ex: de 5min para 15min) ou alinhar com janelas de transmissão.'
\echo ''

-- ================================================================================
-- 4. RESUMO EXECUTIVO CONSOLIDADO
-- ================================================================================

\echo '───────────────────────────────────────────────────────────────────────────'
\echo '4. RESUMO EXECUTIVO CONSOLIDADO - Recomendações para Otimização do Cron'
\echo '───────────────────────────────────────────────────────────────────────────'
\echo ''

SELECT 'Total de Estações em MT' AS metrica, COUNT(DISTINCT e.codigo)::TEXT AS valor
FROM estacoes e
    INNER JOIN municipios m ON e.municipio_codigo = m.codigo
WHERE
    m.uf = 'MT'
    AND e.operando = TRUE
UNION ALL
SELECT 'Registros de Telemetria (30 dias)', COUNT(*)::TEXT
FROM
    telemetria_series ts
    INNER JOIN estacoes e ON e.codigo = ts.station_codigo
    INNER JOIN municipios m ON e.municipio_codigo = m.codigo
WHERE
    m.uf = 'MT'
    AND ts.timestamp >= NOW() - INTERVAL '30 days'
UNION ALL
SELECT 'Média de Registros por Estação/Dia', ROUND(
        (
            COUNT(*)::NUMERIC / NULLIF(
                COUNT(DISTINCT ts.station_codigo), 0
            )
        ) / 30, 2
    )::TEXT
FROM
    telemetria_series ts
    INNER JOIN estacoes e ON e.codigo = ts.station_codigo
    INNER JOIN municipios m ON e.municipio_codigo = m.codigo
WHERE
    m.uf = 'MT'
    AND ts.timestamp >= NOW() - INTERVAL '30 days'
UNION ALL
SELECT 'Hora de Maior Atividade (Pico)', (
        SELECT EXTRACT(
                HOUR
                FROM ts.collected_at
            )::INTEGER::TEXT || 'h'
        FROM
            telemetria_series ts
            INNER JOIN estacoes e ON e.codigo = ts.station_codigo
            INNER JOIN municipios m ON e.municipio_codigo = m.codigo
        WHERE
            m.uf = 'MT'
            AND ts.collected_at >= NOW() - INTERVAL '30 days'
        GROUP BY
            EXTRACT(
                HOUR
                FROM ts.collected_at
            )::INTEGER
        ORDER BY COUNT(*) DESC
        LIMIT 1
    )
UNION ALL
SELECT 'Lag Médio de Infraestrutura (minutos)', COALESCE(
        ROUND(
            AVG(
                EXTRACT(
                    EPOCH
                    FROM (
                            ts.collected_at - ts.timestamp
                        )
                ) / 60
            )::NUMERIC, 2
        )::TEXT, 'N/A'
    )
FROM
    telemetria_series ts
    INNER JOIN estacoes e ON e.codigo = ts.station_codigo
    INNER JOIN municipios m ON e.municipio_codigo = m.codigo
WHERE
    m.uf = 'MT'
    AND ts.collected_at >= NOW() - INTERVAL '30 days'
    AND ts.collected_at IS NOT NULL
    AND ts.timestamp IS NOT NULL
    AND EXTRACT(
        EPOCH
        FROM (
                ts.collected_at - ts.timestamp
            )
    ) BETWEEN -3600 AND 86400
UNION ALL
SELECT 'Taxa de Desperdício Estimada (%)', COALESCE(
        (
            WITH
                telemetria_com_lag AS (
                    SELECT
                        ts.timestamp AS timestamp_atual, ts.nivel_m AS nivel_atual, ts.chuva_mm AS chuva_atual, LAG(ts.timestamp) OVER (
                            PARTITION BY
                                ts.station_codigo
                            ORDER BY ts.timestamp
                        ) AS timestamp_anterior, LAG(ts.nivel_m) OVER (
                            PARTITION BY
                                ts.station_codigo
                            ORDER BY ts.timestamp
                        ) AS nivel_anterior, LAG(ts.chuva_mm) OVER (
                            PARTITION BY
                                ts.station_codigo
                            ORDER BY ts.timestamp
                        ) AS chuva_anterior
                    FROM
                        telemetria_series ts
                        INNER JOIN estacoes e ON e.codigo = ts.station_codigo
                        INNER JOIN municipios m ON e.municipio_codigo = m.codigo
                    WHERE
                        m.uf = 'MT'
                        AND ts.timestamp >= NOW() - INTERVAL '7 days'
                )
            SELECT ROUND(
                    (
                        SUM(
                            CASE
                                WHEN timestamp_anterior IS NOT NULL
                                AND (
                                    nivel_atual IS NOT DISTINCT FROM nivel_anterior
                                )
                                AND (
                                    chuva_atual IS NOT DISTINCT FROM chuva_anterior
                                ) THEN 1
                                ELSE 0
                            END
                        )::NUMERIC / NULLIF(COUNT(*), 0)
                    ) * 100, 2
                )::TEXT
            FROM telemetria_com_lag
        ), 'N/A'
    );

\echo ''
\echo '════════════════════════════════════════════════════════════════════════════'
\echo '  FIM DO RELATÓRIO - MONITORA+MT'
\echo '════════════════════════════════════════════════════════════════════════════'
\echo ''
\echo 'Recomendações:'
\echo '  • Se Lag Médio > 2h: API da ANA tem latência elevada para MT'
\echo '  • Se Taxa de Desperdício > 30%: Aumentar intervalo do Cron (ex: */15 * * * *)'
\echo '  • Ajustar Cron para coincidir com Hora de Maior Atividade identificada'
\echo ''
\echo 'Próximos Passos:'
\echo '  1. Analisar janelas de transmissão e recalibrar POLLING_CRON'
\echo '  2. Monitorar estações com lag elevado (possível problema na ANA)'
\echo '  3. Considerar polling adaptativo baseado em histórico de atividade'
\echo ''