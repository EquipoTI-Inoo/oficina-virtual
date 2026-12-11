#!/usr/bin/env node
/**
 * Fusión InooWork → portal (5 dic 2026). Pasa los datos de la base de InooWork (users.db, SQLite) a Postgres.
 * Se puede repetir sin duplicar: lo que ya está se actualiza solo si nadie lo cambió en el portal después.
 *
 *   node importar-inoowork.mjs <ruta a users.db> [--ensayo] [--solo=proyectos,claves,fichas,solicitudes,asistencia,videos,fotos]
 *
 * Usa DATABASE_URL (la del portal). Con --ensayo no confirma nada: hace todo en una transacción y la revierte,
 * para ver los conteos. Lee users.db en solo lectura. Corre con Node 22 (node:sqlite) dentro del contenedor del portal.
 *
 * Bloques:
 *   proyectos  tabla projects(id, data) → proyecto_tablero (0080). Un proyecto ya cambiado en el portal
 *              (version > 1) no se pisa.
 *   claves     users(username, password bcrypt, employee_id) → usuario.clave_hash de la persona del equipo enlazada
 *              (por id de empleado o por usuario). Nunca pisa una contraseña ya cambiada en el portal (scrypt).
 *              No imprime ninguna contraseña.
 *   fichas     employees → ficha_rrhh (horario, contrato, cumpleaños…) de las personas enlazadas (0081).
 *   solicitudes requests → solicitud_rrhh. Aprobadores y quién revisó, por id de empleado.
 *   asistencia attendance → asistencia, enlazada a su solicitud si la justificó. Las fotos se quedan en InooWork.
 *              De la gente que ya no está (sin cuenta en el portal) se guarda el id y el nombre de InooWork.
 *   videos     onboarding_videos → video_bienvenida (0082), con sus áreas. La tabla `videos` de InooWork es de demo y no pasa.
 *   fotos      employees.avatar → foto_usuario (0084, 7 dic). Solo las fotos subidas (data:image/…); las de picsum o
 *              ui-avatars son de relleno y no pasan. Se achican a 256 px con sharp (viene con Next). Una foto ya
 *              cambiada en el portal (sin origen_id) no se pisa.
 *   Lo ya importado (mismo origen_id) se actualiza; lo creado en el portal no se toca.
 */
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pg = require("pg");

const args = process.argv.slice(2);
const ruta = args.find((a) => !a.startsWith("--"));
const ensayo = args.includes("--ensayo");
const solo = args.find((a) => a.startsWith("--solo="))?.slice(7).split(",");
if (!ruta) {
  console.error("Uso: node importar-inoowork.mjs <users.db> [--ensayo] [--solo=proyectos,claves,fichas,solicitudes,asistencia,videos,fotos]");
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL");
  process.exit(2);
}
const bloque = (n) => !solo || solo.includes(n);

const sqlite = new DatabaseSync(ruta, { readOnly: true });
const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();
const resumen = {};

async function proyectos() {
  const filas = sqlite.prepare("SELECT id, data FROM projects").all();
  let nuevos = 0, actualizados = 0, iguales = 0, protegidos = 0, malos = 0;
  for (const f of filas) {
    let datos;
    try {
      datos = JSON.parse(f.data);
    } catch {
      malos++;
      continue;
    }
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) { malos++; continue; }
    // El id de la fila manda (así lo usa InooWork).
    datos.id = String(f.id);
    const json = JSON.stringify(datos);
    const r = await cliente.query(
      `INSERT INTO proyecto_tablero (id, datos, origen) VALUES ($1, $2::jsonb, 'INOOWORK')
       ON CONFLICT (id) DO UPDATE SET datos = EXCLUDED.datos, actualizado_en = now()
         WHERE proyecto_tablero.version = 1 AND proyecto_tablero.origen = 'INOOWORK' AND proyecto_tablero.datos IS DISTINCT FROM EXCLUDED.datos
       RETURNING (xmax = 0) AS nuevo`,
      [datos.id, json],
    );
    if (r.rows.length) r.rows[0].nuevo ? nuevos++ : actualizados++;
    else {
      const { rows } = await cliente.query("SELECT version, origen FROM proyecto_tablero WHERE id = $1", [datos.id]);
      if (rows[0]?.version > 1 || rows[0]?.origen !== "INOOWORK") protegidos++;
      else iguales++;
    }
  }
  const { rows } = await cliente.query("SELECT count(*)::int AS n FROM proyecto_tablero");
  resumen.proyectos = { enInooWork: filas.length, nuevos, actualizados, iguales, protegidos, malos, enPortal: rows[0].n };
}

async function claves() {
  const filas = sqlite.prepare("SELECT username, password, employee_id FROM users").all();
  let copiadas = 0, iguales = 0, yaEnPortal = 0, noBcrypt = 0;
  const sinEnlazar = [];
  for (const f of filas) {
    if (!/^\$2[aby]\$\d{2}\$.{53}$/.test(String(f.password))) { noBcrypt++; continue; }
    const { rows } = await cliente.query(
      `SELECT id, clave_hash FROM usuario WHERE tipo = 'EQUIPO' AND NOT es_prueba
         AND (inoowork_empleado_id = $1 OR lower(inoowork_usuario) = lower($2))
       ORDER BY (inoowork_empleado_id = $1) DESC NULLS LAST LIMIT 1`,
      [f.employee_id || null, String(f.username)],
    );
    const u = rows[0];
    if (!u) { sinEnlazar.push(String(f.username)); continue; }
    if (u.clave_hash && !String(u.clave_hash).startsWith("$2")) { yaEnPortal++; continue; }
    if (u.clave_hash === f.password) { iguales++; continue; }
    await cliente.query("UPDATE usuario SET clave_hash = $2, inoowork_usuario = coalesce(inoowork_usuario, $3) WHERE id = $1", [u.id, f.password, String(f.username)]);
    copiadas++;
  }
  const { rows } = await cliente.query("SELECT count(*)::int AS n FROM usuario WHERE tipo = 'EQUIPO' AND activo AND NOT es_prueba AND clave_hash IS NULL");
  resumen.claves = { enInooWork: filas.length, copiadas, iguales, yaEnPortal, noBcrypt, sinEnlazar, equipoActivoSinClave: rows[0].n };
}

// Id de empleado de InooWork → usuario del portal.
let porEmpleado = null;
async function usuarios() {
  if (porEmpleado) return porEmpleado;
  const { rows } = await cliente.query("SELECT id, inoowork_empleado_id AS e FROM usuario WHERE tipo = 'EQUIPO' AND NOT es_prueba AND inoowork_empleado_id IS NOT NULL");
  porEmpleado = new Map(rows.map((r) => [r.e, r.id]));
  return porEmpleado;
}
const LIMA_MS = 5 * 3_600_000;
const fechaLima = (iso) => new Date(new Date(iso).getTime() - LIMA_MS).toISOString().slice(0, 10);
const esIso = (v) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v * 10000) / 10000 : 0);
const texto = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const desdeId = (id) => (/^\d{12,14}$/.test(String(id)) ? new Date(Number(id)).toISOString() : null);
const TIPO = { overtime: "HORAS_EXTRA", permission: "PERMISO", medical: "MEDICA", vacation: "VACACIONES", redemption: "CANJE", "Canje de Horas": "CANJE", remote_work: "REMOTO", tardanza: "TARDANZA" };
const ESTADO_SOL = { approved: "APROBADA", rejected: "RECHAZADA", pending: "PENDIENTE" };
const ESTADO_AS = { ontime: "A_TIEMPO", late: "TARDE", excused: "JUSTIFICADO" };
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^\d{1,2}:\d{2}$/;

async function fichas() {
  const m = await usuarios();
  const filas = sqlite.prepare("SELECT id, data FROM employees").all();
  let guardadas = 0, sinCuenta = 0;
  for (const f of filas) {
    const e = JSON.parse(f.data);
    const u = m.get(String(f.id));
    if (!u) { sinCuenta++; continue; }
    const horario = (Array.isArray(e.schedule) ? e.schedule : [])
      .filter((b) => b && typeof b.day === "string" && HORA_RE.test(b.startTime) && HORA_RE.test(b.endTime))
      .map((b) => ({ dia: b.day, inicio: b.startTime, fin: b.endTime, tipo: typeof b.type === "string" ? b.type : "presencial" }));
    const fecha = (v) => (typeof v === "string" && FECHA_RE.test(v) ? v : null);
    await cliente.query(
      `INSERT INTO ficha_rrhh (usuario_id, horario, fecha_ingreso, contrato_tipo, contrato_duracion, sede, nacimiento, genero, telefono, contacto_emergencia, info_medica)
       VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (usuario_id) DO UPDATE SET horario = EXCLUDED.horario, fecha_ingreso = EXCLUDED.fecha_ingreso, contrato_tipo = EXCLUDED.contrato_tipo,
         contrato_duracion = EXCLUDED.contrato_duracion, sede = EXCLUDED.sede, nacimiento = EXCLUDED.nacimiento, genero = EXCLUDED.genero,
         telefono = EXCLUDED.telefono, contacto_emergencia = EXCLUDED.contacto_emergencia, info_medica = EXCLUDED.info_medica, actualizado_en = now()`,
      [u, JSON.stringify(horario), fecha(e.startDate), texto(e.contractType, 60), texto(e.contractDuration, 60), texto(e.location, 120), fecha(e.birthdate),
        texto(e.gender, 30), texto(e.phone, 40), texto(e.emergencyContact, 200), texto(e.medicalInfo, 500)],
    );
    guardadas++;
  }
  resumen.fichas = { enInooWork: filas.length, guardadas, sinCuenta };
}

async function solicitudes() {
  const m = await usuarios();
  const filas = sqlite.prepare("SELECT id, data FROM requests").all();
  let guardadas = 0, deGenteQueYaNoEsta = 0, sinFecha = 0;
  for (const f of filas) {
    const r = JSON.parse(f.data);
    const u = m.get(String(r.userId)) ?? null;
    if (!u) deGenteQueYaNoEsta++;
    const tipo = TIPO[r.type] ?? "OTRA";
    let fecha = typeof r.date === "string" ? r.date.trim().slice(0, 10) : "";
    if (tipo === "VACACIONES" && typeof r.startDate === "string") fecha = r.startDate.slice(0, 10);
    const creado = desdeId(f.id) ?? (esIso(r.reviewedAt) ? r.reviewedAt : new Date().toISOString());
    if (!FECHA_RE.test(fecha)) { fecha = fechaLima(creado); sinFecha++; }
    const fin = tipo === "VACACIONES" && typeof r.endDate === "string" && r.endDate.slice(0, 10) >= fecha ? r.endDate.slice(0, 10) : null;
    const ids = [...new Set([...(Array.isArray(r.targetApproverIds) ? r.targetApproverIds : []), ...(r.targetApproverId ? [r.targetApproverId] : [])])];
    const aprobadores = ids.map((x) => m.get(String(x))).filter(Boolean);
    const estado = ESTADO_SOL[r.status] ?? "PENDIENTE";
    const horas = tipo === "CANJE" ? num(r.hours) || num(r.hoursToRedeem) : tipo === "HORAS_EXTRA" ? num(r.hours) : 0;
    const adjunto = typeof r.fileUrl === "string" && r.fileUrl ? r.fileUrl : null;
    await cliente.query(
      `INSERT INTO solicitud_rrhh (usuario_id, empleado_inoowork, nombre_inoowork, tipo, fecha, fecha_fin, motivo, horas, horas_ausencia, estado, aprobadores,
         revisado_por, revisado_en, motivo_rechazo, adjunto_nombre, adjunto_url, origen_id, creado_en)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       ON CONFLICT (origen_id) DO UPDATE SET usuario_id = EXCLUDED.usuario_id, tipo = EXCLUDED.tipo, fecha = EXCLUDED.fecha, fecha_fin = EXCLUDED.fecha_fin,
         motivo = EXCLUDED.motivo, horas = EXCLUDED.horas, horas_ausencia = EXCLUDED.horas_ausencia, estado = EXCLUDED.estado, aprobadores = EXCLUDED.aprobadores,
         revisado_por = EXCLUDED.revisado_por, revisado_en = EXCLUDED.revisado_en, motivo_rechazo = EXCLUDED.motivo_rechazo,
         adjunto_nombre = EXCLUDED.adjunto_nombre, adjunto_url = EXCLUDED.adjunto_url`,
      [u, String(r.userId ?? ""), texto(r.user, 200), tipo, fecha, fin, texto(r.reason, 2000) ?? "", horas, num(r.absenceHours), estado, aprobadores,
        m.get(String(r.reviewedBy)) ?? null, estado !== "PENDIENTE" && esIso(r.reviewedAt) ? r.reviewedAt : null, texto(r.rejectionReason, 1000),
        adjunto ? texto(r.fileName, 300) ?? "adjunto" : null, adjunto, `iw:${f.id}`, creado],
    );
    guardadas++;
  }
  const { rows } = await cliente.query("SELECT count(*)::int AS n FROM solicitud_rrhh WHERE origen_id LIKE 'iw:%'");
  resumen.solicitudes = { enInooWork: filas.length, guardadas, deGenteQueYaNoEsta, sinFechaSeUsoLaDeCreacion: sinFecha, enPortal: rows[0].n };
}

async function asistencia() {
  const m = await usuarios();
  const filas = sqlite.prepare("SELECT id, data FROM attendance").all();
  const sol = new Map((await cliente.query("SELECT id, origen_id FROM solicitud_rrhh WHERE origen_id LIKE 'iw:%'")).rows.map((r) => [r.origen_id, r.id]));
  let guardadas = 0, deGenteQueYaNoEsta = 0, sinSalida = 0, conSolicitud = 0;
  for (const f of filas) {
    const a = JSON.parse(f.data);
    const u = m.get(String(a.userId)) ?? null;
    if (!u) deGenteQueYaNoEsta++;
    const entrada = esIso(a.checkIn) ? a.checkIn : null;
    const salida = esIso(a.checkOut) ? a.checkOut : null;
    if (entrada && !salida) sinSalida++;
    const base = entrada ?? (esIso(a.date) ? a.date : desdeId(f.id));
    if (!base) continue;
    const solicitud = sol.get(`iw:${a.justificationId ?? a.redemptionRequestId ?? ""}`) ?? null;
    if (solicitud) conSolicitud++;
    const ub = a.location && typeof a.location.lat === "number" && typeof a.location.lng === "number" ? { lat: a.location.lat, lng: a.location.lng } : null;
    await cliente.query(
      `INSERT INTO asistencia (usuario_id, empleado_inoowork, fecha, entrada, salida, horas, estado, justificada, justificacion_tipo, solicitud_id, ubicacion, foto,
         manual, motivo_manual, origen_id, creado_en)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15, $16)
       ON CONFLICT (origen_id) DO UPDATE SET usuario_id = EXCLUDED.usuario_id, fecha = EXCLUDED.fecha, entrada = EXCLUDED.entrada,
         -- Una salida marcada en el portal sobre una entrada que vino de InooWork no se pierde al volver a importar.
         salida = coalesce(EXCLUDED.salida, asistencia.salida),
         horas = CASE WHEN EXCLUDED.salida IS NULL AND asistencia.salida IS NOT NULL THEN asistencia.horas ELSE EXCLUDED.horas END, estado = EXCLUDED.estado, justificada = EXCLUDED.justificada, justificacion_tipo = EXCLUDED.justificacion_tipo,
         solicitud_id = EXCLUDED.solicitud_id, ubicacion = EXCLUDED.ubicacion, foto = EXCLUDED.foto, manual = EXCLUDED.manual, motivo_manual = EXCLUDED.motivo_manual`,
      [u, String(a.userId ?? ""), fechaLima(base), entrada, salida, num(a.hours), ESTADO_AS[a.status] ?? (a.justified ? "JUSTIFICADO" : "A_TIEMPO"), !!a.justified,
        texto(a.justificationType, 40), solicitud, ub ? JSON.stringify(ub) : null, typeof a.photoUrl === "string" ? `inoowork:${a.photoUrl}`.slice(0, 300) : null,
        !!(a.manual || a.markedByAdmin || a.salidaManual), texto(a.motivo, 500), `iw:${f.id}`, desdeId(f.id) ?? base],
    );
    guardadas++;
  }
  const { rows } = await cliente.query("SELECT count(*)::int AS n FROM asistencia WHERE origen_id LIKE 'iw:%'");
  resumen.asistencia = { enInooWork: filas.length, guardadas, deGenteQueYaNoEsta, sinSalida, conSolicitud, enPortal: rows[0].n };
}

function areaDe(nombre) {
  const n = String(nombre).toLowerCase();
  if (n.includes("crm")) return "CRM";
  if (n.includes("audiovisual")) return "AUDIOVISUAL";
  if (n.includes("diseño") || n.includes("diseno")) return "DISENO";
  if (n.includes("marketing")) return "MARKETING";
  if (n.includes("comercial") || n.includes("ventas")) return "COMERCIAL";
  return "ADMINISTRACION";
}
async function videos() {
  const m = await usuarios();
  const filas = sqlite.prepare("SELECT id, title, description, url, type, areas, created_by_id, created_at, status FROM onboarding_videos").all();
  let guardados = 0, sinEnlace = 0;
  for (const v of filas) {
    if (!/^https:\/\/\S+$/.test(String(v.url))) { sinEnlace++; continue; }
    let areas = [];
    try { areas = v.type === "area" ? [...new Set(JSON.parse(v.areas || "[]").map(areaDe))] : []; } catch { areas = []; }
    await cliente.query(
      `INSERT INTO video_bienvenida (titulo, descripcion, url, areas, activo, creado_por, origen_id, creado_en) VALUES ($1, $2, $3, $4::text[]::area_equipo[], $5, $6, $7, $8)
       ON CONFLICT (origen_id) DO UPDATE SET titulo = EXCLUDED.titulo, descripcion = EXCLUDED.descripcion, url = EXCLUDED.url, areas = EXCLUDED.areas, activo = EXCLUDED.activo`,
      [String(v.title).slice(0, 200), String(v.description ?? "").slice(0, 2000), v.url, areas, v.status === "active", m.get(String(v.created_by_id)) ?? null, `iw:${v.id}`, esIso(v.created_at) ? v.created_at : new Date().toISOString()],
    );
    guardados++;
  }
  resumen.videos = { enInooWork: filas.length, guardados, sinEnlace };
}
async function fotos() {
  const m = await usuarios();
  let sharp = null;
  try { sharp = require("sharp"); } catch { /* sin sharp: solo pasan las que ya son chicas */ }
  const filas = sqlite.prepare("SELECT id, data FROM employees").all();
  let guardadas = 0, sinFoto = 0, sinCuenta = 0, muyGrandes = 0;
  for (const f of filas) {
    const e = JSON.parse(f.data);
    const x = typeof e.avatar === "string" ? /^data:image\/[a-z+]+;base64,([A-Za-z0-9+/=]+)$/.exec(e.avatar) : null;
    if (!x) { sinFoto++; continue; }
    const u = m.get(String(f.id));
    if (!u) { sinCuenta++; continue; }
    let bytes = Buffer.from(x[1], "base64");
    let tipo = bytes[0] === 0x89 ? "image/png" : bytes[0] === 0xff ? "image/jpeg" : bytes.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;
    if (sharp) {
      bytes = await sharp(bytes).rotate().resize(256, 256, { fit: "cover" }).jpeg({ quality: 85 }).toBuffer();
      tipo = "image/jpeg";
    }
    if (!tipo || bytes.length > 300_000) { muyGrandes++; continue; }
    const r = await cliente.query(
      `INSERT INTO foto_usuario (usuario_id, contenido, tipo, origen_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (usuario_id) DO UPDATE SET contenido = EXCLUDED.contenido, tipo = EXCLUDED.tipo, actualizada_en = now()
       WHERE foto_usuario.origen_id IS NOT NULL`, [u, bytes, tipo, `iw:${f.id}`]);
    guardadas += r.rowCount;
  }
  resumen.fotos = { enInooWork: filas.length, guardadas, sinFoto, sinCuenta, muyGrandes, achicadas: !!sharp };
}

try {
  await cliente.query("BEGIN");
  if (bloque("proyectos")) await proyectos();
  if (bloque("claves")) await claves();
  if (bloque("fichas")) await fichas();
  if (bloque("solicitudes")) await solicitudes();
  if (bloque("asistencia")) await asistencia();
  if (bloque("videos")) await videos();
  if (bloque("fotos")) await fotos();
  await cliente.query(ensayo ? "ROLLBACK" : "COMMIT");
  console.log(JSON.stringify({ ensayo, ...resumen }, null, 2));
} catch (e) {
  await cliente.query("ROLLBACK").catch(() => undefined);
  console.error("Falló, no se guardó nada:", e.message);
  process.exitCode = 1;
} finally {
  await cliente.end();
  sqlite.close();
}
