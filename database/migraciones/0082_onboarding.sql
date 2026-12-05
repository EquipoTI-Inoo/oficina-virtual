-- 5 dic 2026, fusión InooWork → portal (bloque 3): videos de bienvenida (onboarding). Generales (para todo el equipo)
-- o de un área. Los publica Administración; los ve el equipo. Solo agrega: volver el código atrás no rompe nada.
-- `origen_id` = id de InooWork (onboarding_videos), para importar sin duplicar.

CREATE TABLE video_bienvenida (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo      text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 200),
  descripcion text NOT NULL DEFAULT '' CHECK (length(descripcion) <= 2000),
  url         text NOT NULL CHECK (url ~ '^https://\S+$' AND length(url) <= 2000),
  -- Vacío = para todo el equipo.
  areas       area_equipo[] NOT NULL DEFAULT '{}',
  activo      boolean NOT NULL DEFAULT true,
  creado_por  uuid REFERENCES usuario(id),
  origen_id   text UNIQUE,
  creado_en   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE video_bienvenida ENABLE ROW LEVEL SECURITY;
CREATE POLICY solo_equipo ON video_bienvenida USING (NOT app_es_cliente());
GRANT SELECT, INSERT, UPDATE ON video_bienvenida TO app_portal;
