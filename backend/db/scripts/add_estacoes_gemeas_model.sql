BEGIN;

CREATE TABLE IF NOT EXISTS estacao_grupos_gemeas (
    codigo TEXT PRIMARY KEY,
    metodo_deteccao TEXT NOT NULL DEFAULT 'geom_dbscan',
    total_estacoes INTEGER NOT NULL DEFAULT 0,
    geom_centroide GEOMETRY (Point, 4326),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS estacao_gemea_status (
    station_codigo TEXT PRIMARY KEY REFERENCES estacoes (codigo) ON DELETE CASCADE,
    grupo_codigo TEXT REFERENCES estacao_grupos_gemeas (codigo) ON DELETE SET NULL,
    papel_telemetria TEXT NOT NULL DEFAULT 'desconhecida',
    codigo_transmissor TEXT,
    codigo_retornado_ultima_consulta TEXT,
    registros_retornados_ultima_consulta INTEGER NOT NULL DEFAULT 0,
    ultima_consulta_em TIMESTAMPTZ,
    ultima_consulta_data_busca DATE,
    ultima_consulta_range TEXT,
    ultima_resposta_status TEXT,
    ultima_resposta_mensagem TEXT,
    ultimo_erro TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT estacao_gemea_status_papel_ck CHECK (
        papel_telemetria IN (
            'transmissora',
            'espelho',
            'sem_dados',
            'sem_geometria',
            'erro',
            'desconhecida'
        )
    )
);

CREATE TABLE IF NOT EXISTS estacao_gemea_verificacoes (
    id BIGSERIAL PRIMARY KEY,
    station_codigo TEXT NOT NULL REFERENCES estacoes (codigo) ON DELETE CASCADE,
    grupo_codigo TEXT REFERENCES estacao_grupos_gemeas (codigo) ON DELETE SET NULL,
    consultado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    data_busca DATE,
    range_intervalo TEXT,
    http_code INTEGER,
    resposta_status TEXT,
    resposta_mensagem TEXT,
    registros_retornados INTEGER NOT NULL DEFAULT 0,
    codigos_retornados TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    codigo_transmissor_detectado TEXT,
    papel_telemetria_detectado TEXT NOT NULL DEFAULT 'desconhecida',
    erro TEXT,
    amostra_resposta JSONB,
    CONSTRAINT estacao_gemea_verificacoes_papel_ck CHECK (
        papel_telemetria_detectado IN (
            'transmissora',
            'espelho',
            'sem_dados',
            'sem_geometria',
            'erro',
            'desconhecida'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_estacao_gemea_status_grupo ON estacao_gemea_status (grupo_codigo);
CREATE INDEX IF NOT EXISTS idx_estacao_gemea_status_papel ON estacao_gemea_status (papel_telemetria);
CREATE INDEX IF NOT EXISTS idx_estacao_gemea_verificacoes_station_consulta ON estacao_gemea_verificacoes (station_codigo, consultado_em DESC);

DROP VIEW IF EXISTS v_estacoes_detalhadas;

CREATE OR REPLACE VIEW v_estacoes_detalhadas AS
SELECT
    e.id,
    e.codigo,
    e.nome AS estacao_nome,
    e.tipo_estacao,
    e.latitude,
    e.longitude,
    e.operando,
    gs.grupo_codigo,
    gs.papel_telemetria,
    gs.codigo_transmissor,
    gs.codigo_retornado_ultima_consulta,
    gs.registros_retornados_ultima_consulta,
    gs.ultima_consulta_em,
    m.nome AS municipio_nome,
    m.uf,
    b.nome AS bacia_nome,
    r.nome AS rio_nome,
    op.sigla AS operadora_sigla,
    res.sigla AS responsavel_sigla,
    e.geom,
    e.created_at,
    e.updated_at
FROM
    estacoes e
    LEFT JOIN estacao_gemea_status gs ON gs.station_codigo = e.codigo
    LEFT JOIN municipios m ON e.municipio_codigo = m.codigo
    LEFT JOIN bacias b ON e.bacia_codigo = b.codigo
    LEFT JOIN rios r ON e.rio_codigo = r.codigo
    LEFT JOIN entidades op ON e.operadora_codigo = op.codigo
    LEFT JOIN entidades res ON e.responsavel_codigo = res.codigo;

CREATE OR REPLACE VIEW v_estacoes_gemeas_resumo AS
SELECT
    gg.codigo AS grupo_codigo,
    gg.total_estacoes,
    COUNT(gs.station_codigo) FILTER (WHERE gs.papel_telemetria = 'transmissora') AS total_transmissoras,
    COUNT(gs.station_codigo) FILTER (WHERE gs.papel_telemetria = 'espelho') AS total_espelhos,
    COUNT(gs.station_codigo) FILTER (WHERE gs.papel_telemetria = 'sem_dados') AS total_sem_dados,
    COUNT(gs.station_codigo) FILTER (WHERE gs.papel_telemetria = 'erro') AS total_erro,
    ARRAY_AGG(gs.station_codigo ORDER BY gs.station_codigo) FILTER (WHERE gs.papel_telemetria = 'transmissora') AS codigos_transmissores,
    ARRAY_AGG(gs.station_codigo || '->' || gs.codigo_transmissor ORDER BY gs.station_codigo) FILTER (WHERE gs.papel_telemetria = 'espelho') AS codigos_espelhos,
    ARRAY_AGG(gs.station_codigo ORDER BY gs.station_codigo) FILTER (WHERE gs.papel_telemetria = 'sem_dados') AS codigos_sem_dados,
    MAX(gs.ultima_consulta_em) AS ultima_verificacao_em
FROM
    estacao_grupos_gemeas gg
    LEFT JOIN estacao_gemea_status gs ON gs.grupo_codigo = gg.codigo
GROUP BY
    gg.codigo,
    gg.total_estacoes;

COMMIT;
