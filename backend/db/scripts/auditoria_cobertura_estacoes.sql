---------------------------------------------------------------------------------
-- ARQUIVO: backend/db/scripts/auditoria_cobertura_estacoes.sql
-- VERSÃO: 2.1 (Ajustada para Janela de Inicialização de Pipeline)
---------------------------------------------------------------------------------

\echo '════════════════════════════════════════════════════════════════════════════'
\echo '    AUDITORIA DE COBERTURA FÍSICA DE TELEMETRIA (REAL 48H) - MONITORA+MT'
\echo '════════════════════════════════════════════════════════════════════════════'
\echo ''

WITH
    distribuicao_horaria_por_estacao AS (
        SELECT
            ts.station_codigo,
            e.nome AS estacao_nome,
            m.nome AS municipio_nome,
            -- Extrai a hora física da medição contida no timestamp coletado da estação
            EXTRACT(
                HOUR
                FROM ts.timestamp
            )::INTEGER AS hora_medicao,
            COUNT(*) AS total_medicoes_na_hora
        FROM
            telemetria_series ts
            INNER JOIN estacoes e ON e.codigo = ts.station_codigo
            INNER JOIN municipios m ON e.municipio_codigo = m.codigo
        WHERE
            m.uf = 'MT'
            AND ts.timestamp >= NOW() - INTERVAL '2 days' -- Restrito ao tempo de vida real do pipeline
        GROUP BY
            ts.station_codigo,
            e.nome,
            m.nome,
            EXTRACT(
                HOUR
                FROM ts.timestamp
            )::INTEGER
    ),
    cobertura_estacoes AS (
        SELECT
            station_codigo,
            estacao_nome,
            municipio_nome,
            -- Quantas horas únicas foram preenchidas nas últimas 48 horas de operação
            COUNT(DISTINCT hora_medicao) AS horas_cobertas,
            SUM(total_medicoes_na_hora) AS total_geral_medicoes
        FROM
            distribuicao_horaria_por_estacao
        GROUP BY
            station_codigo,
            estacao_nome,
            municipio_nome
    )
SELECT
    station_codigo,
    LEFT(estacao_nome, 30) AS estacao_nome,
    LEFT(municipio_nome, 20) AS municipio,
    horas_cobertas,
    total_geral_medicoes,
    ROUND(
        (
            total_geral_medicoes::NUMERIC / 2
        ),
        2
    ) AS media_leituras_por_dia
FROM cobertura_estacoes
WHERE
    horas_cobertas = 24 -- Prova viva: a estação passou por todas as 24 faixas horárias do dia
ORDER BY total_geral_medicoes DESC
LIMIT 30;

\echo ''
\echo '════════════════════════════════════════════════════════════════════════════'
\echo '    FIM DA AUDITORIA'
\echo '════════════════════════════════════════════════════════════════════════════'