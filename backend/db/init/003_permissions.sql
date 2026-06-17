-- =============================================
-- Monitora+MT - Ajuste de Permissões para o ETL em 3FN
-- =============================================

ALTER SCHEMA public OWNER TO monitoramt_user;

ALTER TABLE IF EXISTS bacias OWNER TO monitoramt_user;
ALTER TABLE IF EXISTS rios OWNER TO monitoramt_user;
ALTER TABLE IF EXISTS municipios OWNER TO monitoramt_user;
ALTER TABLE IF EXISTS entidades OWNER TO monitoramt_user;
ALTER TABLE IF EXISTS estacoes OWNER TO monitoramt_user;
ALTER TABLE IF EXISTS telemetria_series OWNER TO monitoramt_user;

-- Garante privilégios em lote caso novas tabelas sejam criadas pelo ORM/Drivers
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO monitoramt_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO monitoramt_user;