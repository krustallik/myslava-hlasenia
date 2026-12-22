#!/bin/bash
# Runs once, on the first start of an empty database: the application's roles and extensions.
set -euo pipefail
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v db="$POSTGRES_DB" -v migrator="$DB_MIGRATOR_PASSWORD" -v runtime="$DB_RUNTIME_PASSWORD" \
  -v bootstrap="$DB_BOOTSTRAP_PASSWORD" <<'SQL'
\i /production-sql/assert-fresh-application-roles.sql
\i /production-sql/create-application-roles.sql
ALTER ROLE myslava_migrator PASSWORD :'migrator';
ALTER ROLE myslava_runtime PASSWORD :'runtime';
ALTER ROLE myslava_bootstrap PASSWORD :'bootstrap';
GRANT CONNECT ON DATABASE :"db" TO myslava_migrator, myslava_runtime, myslava_bootstrap;
GRANT USAGE, CREATE ON SCHEMA public TO myslava_migrator;
GRANT USAGE ON SCHEMA public TO myslava_runtime, myslava_bootstrap;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
SQL
