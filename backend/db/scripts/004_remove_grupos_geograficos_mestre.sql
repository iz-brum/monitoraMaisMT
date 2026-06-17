BEGIN;

-- 1. Elimina de vez a view de resumo antiga que dependia do agrupamento geográfico
DROP VIEW IF EXISTS v_estacoes_gemeas_resumo;

-- 2. Recria a View Principal de Detalhes atualizada com as novas colunas lógicas
CREATE OR REPLACE VIEW v_estacoes_detalhadas AS
SELECT
    e.id,
    e.codigo,
    e.nome AS estacao_nome,
    e.tipo_estacao,
    e.latitude,
    e.longitude,
    e.operando,
    e.codigo_mestre,                        -- Vínculo de mestre direta na tabela estacoes
    gs.papel_telemetria,
    gs.codigo_transmissor_real,             -- Nova coluna lógica do payload da ANA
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

COMMIT;