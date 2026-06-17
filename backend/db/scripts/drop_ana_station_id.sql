BEGIN;

DROP VIEW IF EXISTS v_estacoes_detalhadas;

ALTER TABLE estacoes
    DROP COLUMN IF EXISTS ana_station_id;

CREATE OR REPLACE VIEW v_estacoes_detalhadas AS
SELECT
    e.id,
    e.codigo,
    e.nome AS estacao_nome,
    e.tipo_estacao,
    e.latitude,
    e.longitude,
    e.operando,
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
    LEFT JOIN municipios m ON e.municipio_codigo = m.codigo
    LEFT JOIN bacias b ON e.bacia_codigo = b.codigo
    LEFT JOIN rios r ON e.rio_codigo = r.codigo
    LEFT JOIN entidades op ON e.operadora_codigo = op.codigo
    LEFT JOIN entidades res ON e.responsavel_codigo = res.codigo;

COMMIT;
