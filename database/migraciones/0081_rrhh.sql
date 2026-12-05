-- 5 dic 2026, fusión InooWork → portal (bloque 2): RRHH en el portal. Solicitudes, asistencia y la ficha de RRHH de
-- cada persona del equipo. Las reglas son las de InooWork, con la tolerancia de 10 minutos acordada (4 dic).
-- Solo equipo: los clientes no ven nada de esto. Quién ve qué dentro del equipo (la persona, sus aprobadores,
-- Administración) lo decide el código. `origen_id` es el id de InooWork: la importación se repite sin duplicar.
-- Solo agrega tablas: volver el código atrás no rompe nada.
-- Historia de gente que ya no está (sin ficha en InooWork ni cuenta en el portal): usuario_id queda vacío y se guarda
-- quién era con `empleado_inoowork` y `nombre_inoowork`, para no perder nada. Lo que se marque en el portal siempre
-- tiene usuario_id. Los datos viejos pasan tal cual (jornadas sin salida, de más de 24 h o con la salida antes).

-- Solicitudes: horas extra, permisos, descanso médico, vacaciones (rango), canje de horas, trabajo remoto,
-- entrada tardía y otras. El saldo de horas = extra aprobadas − canjes aprobados − horas de permiso aprobadas.
CREATE TABLE solicitud_rrhh (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id      uuid REFERENCES usuario(id),
  empleado_inoowork text,
  nombre_inoowork text,
  tipo            text NOT NULL CHECK (tipo IN ('HORAS_EXTRA', 'PERMISO', 'MEDICA', 'VACACIONES', 'CANJE', 'REMOTO', 'TARDANZA', 'OTRA')),
  fecha           date NOT NULL,
  fecha_fin       date CHECK (fecha_fin IS NULL OR fecha_fin >= fecha),
  motivo          text NOT NULL DEFAULT '' CHECK (length(motivo) <= 2000),
  -- Horas extra trabajadas o canjeadas.
  horas           numeric(10, 4) NOT NULL DEFAULT 0 CHECK (horas >= 0),
  -- Horas que la persona no estuvo (permiso, otra, entrada tardía): se descuentan del saldo.
  horas_ausencia  numeric(10, 4) NOT NULL DEFAULT 0 CHECK (horas_ausencia >= 0),
  estado          text NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA')),
  aprobadores     uuid[] NOT NULL DEFAULT '{}',
  revisado_por    uuid REFERENCES usuario(id),
  revisado_en     timestamptz,
  motivo_rechazo  text CHECK (length(motivo_rechazo) <= 1000),
  -- Certificado u otro archivo: enlace (Drive) o, en lo que viene de InooWork, el archivo embebido.
  adjunto_nombre  text CHECK (length(adjunto_nombre) <= 300),
  adjunto_url     text CHECK (length(adjunto_url) <= 8000000),
  origen_id       text UNIQUE,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  CHECK (usuario_id IS NOT NULL OR empleado_inoowork IS NOT NULL)
);
CREATE INDEX solicitud_rrhh_usuario_idx ON solicitud_rrhh (usuario_id, fecha DESC);
CREATE INDEX solicitud_rrhh_pendientes_idx ON solicitud_rrhh USING gin (aprobadores) WHERE estado = 'PENDIENTE';

-- Asistencia: una fila por jornada marcada (entrada y salida), o un día justificado sin marcas.
CREATE TABLE asistencia (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id         uuid REFERENCES usuario(id),
  empleado_inoowork  text,
  fecha              date NOT NULL,                       -- día en Lima
  entrada            timestamptz,
  salida             timestamptz,
  horas              numeric(8, 2) NOT NULL DEFAULT 0 CHECK (horas >= 0),
  estado             text NOT NULL CHECK (estado IN ('A_TIEMPO', 'TARDE', 'JUSTIFICADO')),
  justificada        boolean NOT NULL DEFAULT false,
  justificacion_tipo text,
  solicitud_id       uuid REFERENCES solicitud_rrhh(id) ON DELETE SET NULL,
  ubicacion          jsonb CHECK (ubicacion IS NULL OR (jsonb_typeof(ubicacion->'lat') = 'number' AND jsonb_typeof(ubicacion->'lng') = 'number')),
  -- Foto de la entrada: archivo en el disco del portal (comprimido); se borra a los 3 meses.
  foto               text CHECK (length(foto) <= 300),
  manual             boolean NOT NULL DEFAULT false,      -- la cargó o corrigió Administración
  motivo_manual      text CHECK (length(motivo_manual) <= 500),
  marcada_por        uuid REFERENCES usuario(id),
  origen_id          text UNIQUE,
  creado_en          timestamptz NOT NULL DEFAULT now(),
  CHECK (usuario_id IS NOT NULL OR empleado_inoowork IS NOT NULL)
);
CREATE INDEX asistencia_usuario_fecha_idx ON asistencia (usuario_id, fecha DESC);
CREATE INDEX asistencia_fecha_idx ON asistencia (fecha);
-- Una sola jornada abierta (con entrada y sin salida) por persona, en lo marcado en el portal. En InooWork quedaron
-- 1353 jornadas sin salida: esas no cuentan.
CREATE UNIQUE INDEX asistencia_una_abierta ON asistencia (usuario_id) WHERE entrada IS NOT NULL AND salida IS NULL AND origen_id IS NULL;

-- Ficha de RRHH: lo que InooWork guardaba de cada persona además de lo que el portal ya tiene en usuario.
-- `horario`: [{dia: 'Lunes', inicio: '09:00', fin: '18:00', tipo: 'presencial'}]. Sin horario, 09:00 a 18:00.
CREATE TABLE ficha_rrhh (
  usuario_id          uuid PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
  horario             jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(horario) = 'array'),
  fecha_ingreso       date,
  contrato_tipo       text CHECK (length(contrato_tipo) <= 60),
  contrato_duracion   text CHECK (length(contrato_duracion) <= 60),
  sede                text CHECK (length(sede) <= 120),
  nacimiento          date,
  genero              text CHECK (length(genero) <= 30),
  telefono            text CHECK (length(telefono) <= 40),
  contacto_emergencia text CHECK (length(contacto_emergencia) <= 200),
  info_medica         text CHECK (length(info_medica) <= 500),
  actualizado_en      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE solicitud_rrhh ENABLE ROW LEVEL SECURITY;
ALTER TABLE asistencia ENABLE ROW LEVEL SECURITY;
ALTER TABLE ficha_rrhh ENABLE ROW LEVEL SECURITY;
CREATE POLICY solo_equipo ON solicitud_rrhh USING (NOT app_es_cliente());
CREATE POLICY solo_equipo ON asistencia USING (NOT app_es_cliente());
CREATE POLICY solo_equipo ON ficha_rrhh USING (NOT app_es_cliente());
GRANT SELECT, INSERT, UPDATE ON solicitud_rrhh, asistencia, ficha_rrhh TO app_portal;
