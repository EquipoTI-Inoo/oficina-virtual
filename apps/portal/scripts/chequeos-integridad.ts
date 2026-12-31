/**
 * Chequeos deterministas de integridad de la base de producción/staging (solo lectura).
 * Uso (desde apps/portal): DATABASE_URL=... npx tsx scripts/chequeos-integridad.ts
 */
import { Pool } from "pg";

interface ResultadoChequeo {
  nombre: string;
  critico: boolean;
  ok: boolean;
  valor: number | string;
  esperado: string;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL");
  const pool = new Pool({ connectionString: url, max: 2 });
  const resultados: ResultadoChequeo[] = [];
  const revisar = async (nombre: string, critico: boolean, sql: string, ok: (v: number) => boolean, esperado: string) => {
    const r = await pool.query<{ n: string }>(sql);
    const v = Number(r.rows[0]?.n ?? 0);
    resultados.push({ nombre, critico, ok: ok(v), valor: v, esperado });
  };

  try {
    await revisar("tablas_ola2_ola3_presentes", true,
      "SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('uso_boveda', 'limite_intento', 'soporte_acceso')",
      (v) => v === 3, "3 tablas");
    await revisar("feriados_2027", true,
      "SELECT count(*) AS n FROM aviso WHERE tipo = 'FERIADO' AND cliente_id IS NULL AND fecha_inicio >= DATE '2027-01-01' AND fecha_inicio <= DATE '2027-12-31'",
      (v) => v >= 16, ">= 16 feriados");
    await revisar("miembros_cliente_huerfanos", true,
      "SELECT count(*) AS n FROM miembro_cliente m LEFT JOIN usuario u ON u.id = m.usuario_id LEFT JOIN cliente c ON c.id = m.cliente_id WHERE u.id IS NULL OR c.id IS NULL",
      (v) => v === 0, "0");
    await revisar("consumo_jarvis_negativo", true,
      "SELECT count(*) AS n FROM consumo_jarvis WHERE costo_usd < 0",
      (v) => v === 0, "0");
    await revisar("avisos_rango_invalido", true,
      "SELECT count(*) AS n FROM aviso WHERE fecha_fin < fecha_inicio",
      (v) => v === 0, "0");
    await revisar("servicios_activos_cliente_inactivo", false,
      "SELECT count(*) AS n FROM servicio_contratado s JOIN cliente c ON c.id = s.cliente_id WHERE s.estado = 'ACTIVO' AND c.estado <> 'ACTIVO'",
      (v) => v === 0, "0");
    await revisar("outbox_atascado_24h", false,
      "SELECT count(*) AS n FROM outbox_evento WHERE entregado_en IS NULL AND creado_en < now() - interval '24 hours'",
      (v) => v === 0, "0");
  } finally {
    await pool.end();
  }

  const fallosCriticos = resultados.filter((r) => r.critico && !r.ok);
  console.log(JSON.stringify({ ok: fallosCriticos.length === 0, fecha: new Date().toISOString(), chequeos: resultados }, null, 2));
  if (fallosCriticos.length > 0) process.exit(1);
}

main().catch((e) => {
  console.error(JSON.stringify({ ok: false, error: (e as Error).message }));
  process.exit(1);
});
