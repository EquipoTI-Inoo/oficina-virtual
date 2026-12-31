#!/bin/sh
set -eu

# Crea el rol de login no-superusuario para el contenedor `portal` en bases nuevas.
# Si POSTGRES_APP_USER / POSTGRES_APP_PASSWORD están vacíos o iguales a POSTGRES_USER, no hace nada.
APP_USER="${POSTGRES_APP_USER:-}"
APP_PASS="${POSTGRES_APP_PASSWORD:-}"

if [ -z "$APP_USER" ] || [ -z "$APP_PASS" ] || [ "$APP_USER" = "$POSTGRES_USER" ]; then
  echo "Sin POSTGRES_APP_USER separado: el portal seguirá usando POSTGRES_USER."
  exit 0
fi

echo "Creando rol de aplicación sin privilegios de superusuario: $APP_USER"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_user="$APP_USER" -v app_pass="$APP_PASS" <<-'EOSQL'
  SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L', :'app_user', :'app_pass')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')
  \gexec

  SELECT format('ALTER ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L', :'app_user', :'app_pass')
  \gexec

  SELECT format('GRANT app_portal TO %I', :'app_user')
  \gexec

  SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user')
  \gexec
EOSQL
