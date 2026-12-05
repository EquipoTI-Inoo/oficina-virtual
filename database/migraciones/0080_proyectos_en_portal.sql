-- 5 dic 2026, fusión InooWork → portal (bloque 1): los proyectos y tableros pasan a vivir en Postgres.
-- Cada proyecto se guarda tal como lo guardaba InooWork (un JSON con grupos, ítems, columnas, miembros…), así el
-- código de tableros no cambia de forma. `version` sube en cada guardado: si dos personas cambian el mismo proyecto a
-- la vez, el segundo guardado ve que la versión ya no es la que leyó y se vuelve a aplicar sobre lo nuevo.
-- Solo la usa el servidor del portal (rol dueño); app_portal no la ve: quién ve qué lo decide el código de tableros.
-- Solo agrega: volver el código atrás no rompe nada (el portal vuelve a leer de InooWork).

CREATE TABLE proyecto_tablero (
  id             text PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 200),
  datos          jsonb NOT NULL CHECK (jsonb_typeof(datos) = 'object' AND datos->>'id' = id),
  version        integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  creado_en      timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  -- De dónde vino: INOOWORK (importado) o PORTAL (creado aquí después de la fusión).
  origen         text NOT NULL DEFAULT 'PORTAL' CHECK (origen IN ('INOOWORK', 'PORTAL'))
);
CREATE INDEX proyecto_tablero_actualizado_idx ON proyecto_tablero (actualizado_en DESC);

ALTER TABLE proyecto_tablero ENABLE ROW LEVEL SECURITY;
-- Sin políticas para app_portal: solo el servidor (dueño de la tabla) la lee y la escribe.
