-- 5 dic 2026, fusión InooWork → portal (bloque 4): lo que InooWork tenía y el portal no.
--  · comunicado_equipo: el «anuncio» de InooWork (Comunicaciones). Solo para el equipo; los avisos de la tabla `aviso`
--    los ven los clientes, por eso va aparte. Sin áreas = para todos.
--  · encuesta y respuesta_encuesta: encuestas de pulso (opciones o texto libre), con fecha límite.
--  · usuario.presencia: Activa / Receso / Ausente, como el «Estado InooWork» del menú de la cuenta.
-- Solo agrega: volver el código atrás no rompe nada.

CREATE TABLE comunicado_equipo (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo      text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 200),
  mensaje     text NOT NULL DEFAULT '' CHECK (length(mensaje) <= 4000),
  areas       area_equipo[] NOT NULL DEFAULT '{}',
  hasta       date,
  activo      boolean NOT NULL DEFAULT true,
  creado_por  uuid REFERENCES usuario(id),
  creado_en   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE encuesta (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pregunta     text NOT NULL CHECK (length(pregunta) BETWEEN 3 AND 500),
  tipo         text NOT NULL CHECK (tipo IN ('OPCIONES', 'TEXTO')),
  opciones     text[] NOT NULL DEFAULT '{}',
  fecha_limite date,
  activa       boolean NOT NULL DEFAULT true,
  creado_por   uuid REFERENCES usuario(id),
  creado_en    timestamptz NOT NULL DEFAULT now(),
  CHECK (tipo = 'TEXTO' OR cardinality(opciones) BETWEEN 2 AND 10)
);
CREATE TABLE respuesta_encuesta (
  encuesta_id uuid NOT NULL REFERENCES encuesta(id) ON DELETE CASCADE,
  usuario_id  uuid NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  respuesta   text NOT NULL CHECK (length(respuesta) BETWEEN 1 AND 2000),
  creado_en   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (encuesta_id, usuario_id)
);

ALTER TABLE usuario ADD COLUMN presencia text NOT NULL DEFAULT 'ACTIVA' CHECK (presencia IN ('ACTIVA', 'RECESO', 'AUSENTE'));
ALTER TABLE usuario ADD COLUMN presencia_desde timestamptz;

ALTER TABLE comunicado_equipo ENABLE ROW LEVEL SECURITY;
ALTER TABLE encuesta ENABLE ROW LEVEL SECURITY;
ALTER TABLE respuesta_encuesta ENABLE ROW LEVEL SECURITY;
CREATE POLICY solo_equipo ON comunicado_equipo USING (NOT app_es_cliente());
CREATE POLICY solo_equipo ON encuesta USING (NOT app_es_cliente());
CREATE POLICY solo_equipo ON respuesta_encuesta USING (NOT app_es_cliente());
GRANT SELECT, INSERT, UPDATE ON comunicado_equipo, encuesta TO app_portal;
GRANT SELECT, INSERT, UPDATE ON respuesta_encuesta TO app_portal;
