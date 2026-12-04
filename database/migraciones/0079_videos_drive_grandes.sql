-- 4 dic 2026: los videos de los tableros van a Drive y pueden pesar hasta 5 GB, pero archivo_tablero.bytes
-- era integer con tope de 50 MB (pensado para los archivos guardados en la base). Un video de más de 50 MB
-- subía bien a Drive y después fallaba al registrarse («No pudimos guardar en InooWork»).
-- Ahora: bigint; los archivos guardados en la base siguen con tope de 50 MB y los de Drive llegan a 5 GB.

ALTER TABLE archivo_tablero DROP CONSTRAINT archivo_tablero_bytes_check;
ALTER TABLE archivo_tablero ALTER COLUMN bytes TYPE bigint;
ALTER TABLE archivo_tablero ADD CONSTRAINT archivo_tablero_bytes_check
  CHECK (bytes >= 0 AND (bytes <= 52428800 OR (contenido IS NULL AND clave LIKE 'drive:%' AND bytes <= 5368709120)));
