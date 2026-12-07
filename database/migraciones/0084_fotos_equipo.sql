-- Fotos del equipo (7 dic 2026, pedido de Ernesto): como en InooWork, cada persona sube su foto de perfil y se ve
-- en el menú, en Equipo, en el panel de RRHH, en los cumpleaños y al elegir a quién pedirle algo. Administración
-- también puede ponerla. Se guarda chica (el navegador la recorta a 256 px), por eso va en la base.
CREATE TABLE foto_usuario (
  usuario_id     uuid PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
  contenido      bytea NOT NULL CHECK (octet_length(contenido) BETWEEN 1 AND 300000),
  tipo           text NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png', 'image/webp')),
  origen_id      text CHECK (length(origen_id) <= 80),
  actualizada_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE foto_usuario ENABLE ROW LEVEL SECURITY;
CREATE POLICY solo_equipo ON foto_usuario USING (NOT app_es_cliente());
GRANT SELECT, INSERT, UPDATE, DELETE ON foto_usuario TO app_portal;
