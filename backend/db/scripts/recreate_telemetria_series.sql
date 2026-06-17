---------------------------------------------------------------------------------
-- ARQUIVO: backend/db/scripts/recreate_telemetria_series.sql
-- OBJETIVO: Modelagem de Telemetria com Filtros de Controle de Qualidade (QC)
---------------------------------------------------------------------------------

DROP TABLE IF EXISTS telemetria_series CASCADE;

CREATE TABLE telemetria_series (
    id BIGSERIAL,
    station_codigo TEXT NOT NULL REFERENCES estacoes (codigo) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL,                      -- Data_Hora_Medicao
    api_updated_at TIMESTAMPTZ NOT NULL,                 -- Data_Atualizacao
    
    -- Valores das medições físicas
    nivel_m NUMERIC(12, 3) DEFAULT NULL,                  -- Cota_Adotada
    chuva_mm NUMERIC(12, 3) DEFAULT NULL,                 -- Chuva_Adotada
    vazao_m3s NUMERIC(14, 3) DEFAULT NULL,                -- Vazao_Adotada
    
    -- Flags de Controle de Qualidade (QC: 0 = ok, 1 = suspeito, 2 = ruim)
    nivel_status SMALLINT DEFAULT NULL,                   -- Cota_Adotada_Status
    chuva_status SMALLINT DEFAULT NULL,                   -- Chuva_Adotada_Status
    vazao_status SMALLINT DEFAULT NULL,                   -- Vazao_Adotada_Status
    
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    PRIMARY KEY (id, timestamp),
    CONSTRAINT telemetria_series_station_ts_uk UNIQUE (station_codigo, timestamp)
);

-- Habilita o particionamento temporal eficiente do TimescaleDB
SELECT create_hypertable (
    'telemetria_series', 
    'timestamp', 
    if_not_exists => TRUE, 
    migrate_data => TRUE
);

-- Índice otimizado que permite ao Dashboard buscar dados válidos instantaneamente
CREATE INDEX IF NOT EXISTS idx_telemetria_series_dashboard 
ON telemetria_series (station_codigo, timestamp DESC, nivel_status, chuva_status, vazao_status);