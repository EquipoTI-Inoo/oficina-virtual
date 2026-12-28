-- 28 dic 2026: conexiones de IA compartidas. Hasta ahora una conexión del MCP (Claude, Grok u otra IA) actuaba
-- como una sola persona: el token llevaba un usuario. Ahora una conexión puede actuar como varias personas
-- inscritas del equipo. El dueño la crea e invita; cada invitado aprueba después desde su propio portal. La IA
-- elige con `entrar_como` como quién actúa antes de escribir. El token solo lleva el id de la conexión; los
-- miembros aprobados se leen en vivo, así quitar a alguien surte efecto enseguida.
-- Solo agrega tablas: volver el código atrás no rompe nada (las conexiones viejas de un usuario siguen igual).

CREATE TABLE conexion_ia (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  app         text NOT NULL CHECK (length(app) <= 80),
  -- Dueño: quien conectó la IA. Es la identidad por defecto en lecturas y el único que puede borrar la conexión.
  creada_por  uuid NOT NULL REFERENCES usuario(id),
  creada_en   timestamptz NOT NULL DEFAULT now()
);

-- Cada persona que la conexión puede «ser». El dueño entra como APROBADO; los invitados aprueban después.
CREATE TABLE conexion_ia_miembro (
  conexion_id uuid NOT NULL REFERENCES conexion_ia(id) ON DELETE CASCADE,
  usuario_id  uuid NOT NULL REFERENCES usuario(id),
  estado      text NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'APROBADO')),
  invitado_en timestamptz NOT NULL DEFAULT now(),
  aprobado_en timestamptz,
  PRIMARY KEY (conexion_id, usuario_id)
);
CREATE INDEX conexion_ia_miembro_usuario_idx ON conexion_ia_miembro (usuario_id, estado);

ALTER TABLE conexion_ia ENABLE ROW LEVEL SECURITY;
ALTER TABLE conexion_ia_miembro ENABLE ROW LEVEL SECURITY;
-- Nada de esto es de clientes; quién ve/gestiona qué dentro del equipo lo decide el código (como en RRHH).
CREATE POLICY solo_equipo ON conexion_ia        USING (NOT app_es_cliente());
CREATE POLICY solo_equipo ON conexion_ia_miembro USING (NOT app_es_cliente());
GRANT SELECT, INSERT, UPDATE, DELETE ON conexion_ia, conexion_ia_miembro TO app_portal;
