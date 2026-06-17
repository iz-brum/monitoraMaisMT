-- ==============================================================================
-- Monitora+MT - Schema base ETL em 3FN (Versão Consolidada e Sincronizada 2026)
-- ==============================================================================

-- 1. Tabela de Bacias Hidrográficas
CREATE TABLE IF NOT EXISTS bacias (
    codigo TEXT PRIMARY KEY,
    nome TEXT NOT NULL
);

-- 2. Tabela de Rios
CREATE TABLE IF NOT EXISTS rios (
    codigo TEXT PRIMARY KEY,
    nome TEXT NOT NULL
);

-- 3. Tabela de Municípios
CREATE TABLE IF NOT EXISTS municipios (
    codigo TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    uf TEXT NOT NULL
);

-- 4. Tabela de Entidades (Operadoras / Responsáveis)
CREATE TABLE IF NOT EXISTS entidades (
    codigo TEXT PRIMARY KEY,
    sigla TEXT NOT NULL
);

-- 5. Tabela de Estações (Entidade Principal Normalizada)
CREATE TABLE IF NOT EXISTS estacoes (
    id BIGSERIAL UNIQUE,
    codigo TEXT PRIMARY KEY, -- Chave universal usada pela telemetria v2 da ANA
    nome TEXT NOT NULL,
    tipo_estacao TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    operando BOOLEAN DEFAULT TRUE,

    -- Chaves Estrangeiras (Relacionamentos)
    municipio_codigo TEXT REFERENCES municipios(codigo) ON DELETE SET NULL,
    bacia_codigo TEXT REFERENCES bacias(codigo) ON DELETE SET NULL,
    rio_codigo TEXT REFERENCES rios(codigo) ON DELETE SET NULL,
    operadora_codigo TEXT REFERENCES entidades(codigo) ON DELETE SET NULL,
    responsavel_codigo TEXT REFERENCES entidades(codigo) ON DELETE SET NULL,
    
    geom GEOMETRY (Point, 4326),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Coluna adicional para vincular estações a um código mestre
ALTER TABLE estacoes ADD COLUMN IF NOT EXISTS codigo_mestre TEXT;

-- Coluna para indicar se a estação tem API ativa (para controle de ingestão e monitoramento)
ALTER TABLE estacoes ADD COLUMN IF NOT EXISTS api_ativa BOOLEAN DEFAULT FALSE;

-- 6. Grupos de estações gêmeas detectados por proximidade geográfica
CREATE TABLE IF NOT EXISTS estacao_grupos_gemeas (
    codigo TEXT PRIMARY KEY,
    metodo_deteccao TEXT NOT NULL DEFAULT 'geom_dbscan',
    total_estacoes INTEGER NOT NULL DEFAULT 0,
    geom_centroide GEOMETRY (Point, 4326),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Estado operacional de cada estação dentro de seu grupo de gêmeas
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

-- 8. Auditoria histórica das consultas usadas para classificar gêmeas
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

-- 6. Tabela de Telemetria (Hypertable Otimizada com Controle de Qualidade - QC)
CREATE TABLE IF NOT EXISTS telemetria_series (
    id BIGSERIAL,
    station_codigo TEXT NOT NULL REFERENCES estacoes (codigo) ON DELETE CASCADE,
    "timestamp" TIMESTAMPTZ NOT NULL,                     -- Data_Hora_Medicao
    api_updated_at TIMESTAMPTZ NOT NULL,                  -- Data_Atualizacao

    -- Valores das medições físicas das variáveis hidráulicas
    nivel_m NUMERIC(12, 3) DEFAULT NULL,                  -- Cota_Adotada
    chuva_mm NUMERIC(12, 3) DEFAULT NULL,                 -- Chuva_Adotada
    vazao_m3s NUMERIC(14, 3) DEFAULT NULL,                -- Vazao_Adotada

    -- Flags de Controle de Qualidade (QC: 0 = ok, 1 = suspeito, 2 = ruim)
    nivel_status SMALLINT DEFAULT NULL,                   -- Cota_Adotada_Status
    chuva_status SMALLINT DEFAULT NULL,                   -- Chuva_Adotada_Status
    vazao_status SMALLINT DEFAULT NULL,                   -- Vazao_Adotada_Status
    
    collected_at TIMESTAMPTZ NOT NULL,                    -- Carimbo de ingestão do Extractor
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    PRIMARY KEY (id, "timestamp"),
    CONSTRAINT telemetria_series_station_ts_uk UNIQUE (station_codigo, "timestamp")
);

-- Inicialização da Hypertable do TimescaleDB para particionamento temporal eficiente
SELECT create_hypertable (
        'telemetria_series', 'timestamp', if_not_exists => TRUE, migrate_data => TRUE
    );

-- Índices estratégicos para performance de séries temporais e buscas geográficas
CREATE INDEX IF NOT EXISTS idx_telemetria_series_station_ts ON telemetria_series (station_codigo, "timestamp" DESC);
CREATE INDEX IF NOT EXISTS idx_estacoes_geom ON estacoes USING gist (geom);
CREATE INDEX IF NOT EXISTS idx_estacoes_bacia ON estacoes (bacia_codigo);
CREATE INDEX IF NOT EXISTS idx_estacoes_rio ON estacoes (rio_codigo);
CREATE INDEX IF NOT EXISTS idx_estacao_gemea_status_grupo ON estacao_gemea_status (grupo_codigo);
CREATE INDEX IF NOT EXISTS idx_estacao_gemea_status_papel ON estacao_gemea_status (papel_telemetria);
CREATE INDEX IF NOT EXISTS idx_estacao_gemea_verificacoes_station_consulta ON estacao_gemea_verificacoes (station_codigo, consultado_em DESC);

-- Índice composto para acelerar filtros de confiabilidade do dashboard Monitora+MT
CREATE INDEX IF NOT EXISTS idx_telemetria_series_dashboard_qc ON telemetria_series (
    station_codigo,
    "timestamp" DESC,
    nivel_status,
    chuva_status,
    vazao_status
);

-- 7. View unificada para facilitar consultas e dashboards futuros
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
