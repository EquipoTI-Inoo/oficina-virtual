-- Logos de los clientes (11 dic 2026, pedido de Ernesto): en la lista de Clientes cada empresa lleva su logo al
-- costado, igual que las fotos del equipo. Lo sube quien lleva la cuenta o Administración. Va chico en la base
-- (el navegador lo achica a 256 px) y solo lo ve el equipo.
CREATE TABLE logo_cliente (
  cliente_id     uuid PRIMARY KEY REFERENCES cliente(id) ON DELETE CASCADE,
  contenido      bytea NOT NULL CHECK (octet_length(contenido) BETWEEN 1 AND 300000),
  tipo           text NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png', 'image/webp')),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE logo_cliente ENABLE ROW LEVEL SECURITY;
CREATE POLICY solo_equipo ON logo_cliente USING (NOT app_es_cliente());
GRANT SELECT, INSERT, UPDATE, DELETE ON logo_cliente TO app_portal;
