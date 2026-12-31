-- =====================================================================
-- Ola 2 (31 dic 2026):
--  1. Feriados nacionales de Perú 2027 en `aviso` (idempotente).
--  2. Tabla append-only `uso_boveda` para auditar accesos a la bóveda
--     personal (portal y Jarvis), con RLS estricta solo para la dueña.
-- =====================================================================

INSERT INTO aviso (tipo, titulo, fecha_inicio, fecha_fin, visible_desde)
SELECT 'FERIADO'::tipo_aviso, v.titulo, v.fecha, v.fecha, v.fecha - 7
FROM (VALUES
  ('Año Nuevo',                          DATE '2027-01-01'),
  ('Jueves Santo',                       DATE '2027-03-25'),
  ('Viernes Santo',                      DATE '2027-03-26'),
  ('Día del Trabajo',                    DATE '2027-05-01'),
  ('Batalla de Arica y Día de la Bandera', DATE '2027-06-07'),
  ('San Pedro y San Pablo',              DATE '2027-06-29'),
  ('Día de la Fuerza Aérea del Perú',    DATE '2027-07-23'),
  ('Fiestas Patrias',                    DATE '2027-07-28'),
  ('Fiestas Patrias',                    DATE '2027-07-29'),
  ('Batalla de Junín',                   DATE '2027-08-06'),
  ('Santa Rosa de Lima',                 DATE '2027-08-30'),
  ('Combate de Angamos',                 DATE '2027-10-08'),
  ('Día de Todos los Santos',            DATE '2027-11-01'),
  ('Inmaculada Concepción',              DATE '2027-12-08'),
  ('Batalla de Ayacucho',                DATE '2027-12-09'),
  ('Navidad',                            DATE '2027-12-25')
) AS v(titulo, fecha)
WHERE NOT EXISTS (
  SELECT 1 FROM aviso a
  WHERE a.tipo = 'FERIADO' AND a.fecha_inicio = v.fecha AND a.cliente_id IS NULL
);

CREATE TABLE uso_boveda (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id        uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  acceso_id         uuid REFERENCES acceso_boveda(id) ON DELETE SET NULL,
  acceso_nombre     text,
  accion            text NOT NULL CHECK (accion IN (
    'CREAR_ACCESO', 'EDITAR_ACCESO', 'BORRAR_ACCESO', 'VER_SECRETO',
    'ABRIR_SESION_JARVIS', 'CERRAR_SESION_JARVIS', 'JARVIS_LEYO'
  )),
  origen            text NOT NULL CHECK (origen IN ('PORTAL', 'JARVIS')),
  sesion_jarvis_id  text,
  creado_en         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX uso_boveda_usuario_idx ON uso_boveda (usuario_id, creado_en DESC);
COMMENT ON TABLE uso_boveda IS 'Auditoría append-only de uso de la bóveda personal (portal y Jarvis).';

ALTER TABLE uso_boveda ENABLE ROW LEVEL SECURITY;
CREATE POLICY solo_duena ON uso_boveda USING (usuario_id::text = coalesce(current_setting('app.usuario_id', true), ''));
GRANT SELECT, INSERT ON uso_boveda TO app_portal;
