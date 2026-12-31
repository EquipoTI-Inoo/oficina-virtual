#!/bin/bash
set -euo pipefail

# Despliegue seguro sin tocar postgres, caddy, inoowork, n8n ni nocodb.
# Incluye respaldo previo, tags :anterior, healthcheck y rollback automático si falla.
REPO_DIR="/opt/inoo/oficina-virtual"
COMPOSE_DIR="$REPO_DIR/infra/hostinger"
BACKUP_DIR="/opt/inoo/respaldos"
URL_SALUD="https://portal.inoo.pe/ingresar"

mkdir -p "$BACKUP_DIR"
cd "$COMPOSE_DIR"

DUMP="$BACKUP_DIR/deploy-$(date +%Y%m%d-%H%M).dump"
echo "1) Respaldando Postgres en $DUMP..."
docker compose -p inoo-fase1 exec -T postgres pg_dump -U "${POSTGRES_USER:-inoo}" -d "${POSTGRES_DB:-oficina_virtual}" -Fc > "$DUMP"
test -s "$DUMP"
docker compose -p inoo-fase1 exec -T postgres pg_restore -l < "$DUMP" >/dev/null

echo "2) Guardando tags :anterior..."
PREV_HEAD="$(git -C "$REPO_DIR" rev-parse HEAD)"
docker tag inoo-fase1-portal:latest inoo-fase1-portal:anterior
docker tag inoo-fase1-outbox:latest inoo-fase1-outbox:anterior

rollback() {
  echo "ERROR: Falló la verificación; revirtiendo portal y outbox a :anterior (commit previo: $PREV_HEAD)..."
  docker tag inoo-fase1-portal:anterior inoo-fase1-portal:latest
  docker tag inoo-fase1-outbox:anterior inoo-fase1-outbox:latest
  docker compose -p inoo-fase1 up -d --no-deps --no-build --force-recreate portal outbox
  exit 1
}

echo "3) Actualizando código (ff-only)..."
cd "$REPO_DIR"
git fetch origin main
git pull --ff-only

echo "4) Reconstruyendo y recreando portal/outbox..."
cd "$COMPOSE_DIR"
docker compose -p inoo-fase1 build portal outbox
docker compose -p inoo-fase1 up -d --no-deps portal outbox

echo "5) Esperando healthcheck de portal..."
HEALTHY=0
for i in 1 2 3 4 5 6 7 8 9 10; do
  ST="$(docker ps --filter name=inoo-fase1-portal-1 --format '{{.Status}}')"
  echo "   check $i: $ST"
  if echo "$ST" | grep -q "(healthy)"; then
    HEALTHY=1
    break
  fi
  sleep 8
done

CODE="$(curl -s -o /dev/null -w '%{http_code}' "$URL_SALUD" || echo '000')"
echo "   HTTP $URL_SALUD -> $CODE"
if [ "$HEALTHY" -ne 1 ] || [ "$CODE" != "200" ]; then
  rollback
fi

echo "Despliegue OK: $(git -C "$REPO_DIR" rev-parse --short HEAD) (respaldo: $DUMP)"
