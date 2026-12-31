-- =====================================================================
-- Migración de un VPS existente a un rol de login NO superusuario para
-- el contenedor `portal` (sin BYPASSRLS). Idempotente.
--
-- USO (en el VPS, antes de activar POSTGRES_APP_USER en .env):
--   docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
--     -v app_user=portal_login -v app_pass='TU_CLAVE_LARGA' \
--     -f - < infra/hostinger/aplicar-rol-app.sql
--
-- IMPORTANTE ANTES DE ACTIVARLO EN PRODUCCIÓN:
--   El código de `apps/portal/src/servidor/api.ts` tiene consultas previas
--   a la sesión (login, `usuario`, `dispositivo_confiable`, `outbox_evento`)
--   que corren fuera de `comoUsuario()`. Verifica en staging/pruebas que
--   todos los flujos (ingreso, 2FA, outbox, MCP, RRHH, tableros en Postgres)
--   funcionen con `portal_login` (o envuelve las lecturas previas al login
--   en funciones `SECURITY DEFINER` antes de cambiar `DATABASE_URL`).
--   Conserva `POSTGRES_USER` para migraciones, `respaldo` y `outbox`.
-- =====================================================================

SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L', :'app_user', :'app_pass')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user')
\gexec

SELECT format('ALTER ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L', :'app_user', :'app_pass')
\gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'app_user')
\gexec

SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user')
\gexec

SELECT format('GRANT app_portal TO %I', :'app_user')
\gexec
