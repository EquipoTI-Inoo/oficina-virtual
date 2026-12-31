#!/bin/sh
set -eu
for f in /migraciones/*.sql; do
  echo "== Aplicando $f"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$f"
done
