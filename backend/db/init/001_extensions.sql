-- =========================================================
-- Força a criação do usuário caso a automação do Docker falhe
-- =========================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'monitoramt_user') THEN
        CREATE ROLE monitoramt_user WITH LOGIN PASSWORD 'monitoramt_pass';
    END IF;
END
$$;

-- Concede superpoderes ao usuário para manipular tabelas e hypertables
ALTER ROLE monitoramt_user SUPERUSER;

-- Garante que ele seja dono do banco principal
ALTER DATABASE monitoramt OWNER TO monitoramt_user;

-- =========================================================
-- Habilita as extensões necessárias (TimescaleDB e PostGIS)
-- =========================================================
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS postgis;