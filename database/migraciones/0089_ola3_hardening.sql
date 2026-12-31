-- =====================================================================
-- Ola 3 (31 dic 2026):
--  1. RLS policy `solo_servicio` para `proyecto_tablero` (0080) y que el
--     rol de aplicación no-superusuario pueda operar `comoUsuario(SERVICIO)`.
--  2. `consumo_jarvis.es_prueba`: aislar consumo de cuentas de prueba.
--  3. `limite_intento`: rate-limiting persistente en Postgres (IP + cuenta).
--  4. `soporte_acceso`: auditoría append-only de impersonación de soporte.
-- =====================================================================

-- 1. proyecto_tablero: solo el contexto SERVICIO puede leer/escribir vía app_portal.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'proyecto_tablero' AND policyname = 'solo_servicio'
  ) THEN
    CREATE POLICY solo_servicio ON proyecto_tablero
      USING (coalesce(current_setting('app.usuario_tipo', true), '') = 'SERVICIO')
      WITH CHECK (coalesce(current_setting('app.usuario_tipo', true), '') = 'SERVICIO');
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON proyecto_tablero TO app_portal;

-- 2. consumo_jarvis.es_prueba
ALTER TABLE consumo_jarvis ADD COLUMN IF NOT EXISTS es_prueba boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS consumo_jarvis_area_prueba_idx ON consumo_jarvis (area, es_prueba, creado_en);

-- 3. limite_intento (sin RLS: lo usan rutas previas al login y con sesión).
CREATE TABLE IF NOT EXISTS limite_intento (
  llave            text PRIMARY KEY,
  intentos         integer NOT NULL DEFAULT 0,
  bloqueado_hasta  timestamptz,
  actualizado_en   timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE limite_intento IS 'Control persistente de intentos fallidos (login, 2FA, invitado, código Chrome).';
GRANT SELECT, INSERT, UPDATE, DELETE ON limite_intento TO app_portal;

-- 4. soporte_acceso (auditoría de modo soporte x-en-nombre-de).
CREATE TABLE IF NOT EXISTS soporte_acceso (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id    uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  cliente_id    uuid NOT NULL REFERENCES cliente(id) ON DELETE CASCADE,
  solo_lectura  boolean NOT NULL DEFAULT true,
  motivo        text,
  ruta          text,
  creado_en     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS soporte_acceso_usuario_idx ON soporte_acceso (usuario_id, creado_en DESC);
COMMENT ON TABLE soporte_acceso IS 'Auditoría append-only de impersonación de soporte hacia cuentas de clientes.';

ALTER TABLE soporte_acceso ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'soporte_acceso' AND policyname = 'solo_equipo'
  ) THEN
    CREATE POLICY solo_equipo ON soporte_acceso USING (NOT app_es_cliente());
  END IF;
END $$;
GRANT SELECT, INSERT ON soporte_acceso TO app_portal;
