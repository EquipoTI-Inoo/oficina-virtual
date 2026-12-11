-- 11 dic 2026: una jornada sin salida de otro día ya no impide marcar la entrada (mucha gente no marca la salida).
-- Antes: una sola jornada abierta por persona. Ahora: una sola jornada abierta por persona y por día.
DROP INDEX IF EXISTS asistencia_una_abierta;
CREATE UNIQUE INDEX asistencia_una_abierta ON asistencia (usuario_id, fecha) WHERE entrada IS NOT NULL AND salida IS NULL AND origen_id IS NULL;
