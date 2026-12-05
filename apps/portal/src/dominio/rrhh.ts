/**
 * RRHH en el portal (fusión InooWork → portal, 5 dic 2026). Reglas de solicitudes y asistencia, iguales a las de
 * InooWork salvo la tolerancia: desde el minuto 11 después de la hora de entrada cuenta como tarde (4 dic).
 * Lima no cambia de hora: siempre UTC−5. Las usan la API real y la simulada.
 */

export const TOLERANCIA_MINUTOS = 10;

export const TIPOS_SOLICITUD = ["HORAS_EXTRA", "PERMISO", "MEDICA", "VACACIONES", "CANJE", "REMOTO", "TARDANZA", "OTRA"] as const;
export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number];
export type EstadoSolicitud = "PENDIENTE" | "APROBADA" | "RECHAZADA";
export type EstadoAsistencia = "A_TIEMPO" | "TARDE" | "JUSTIFICADO";

export const NOMBRE_TIPO_SOLICITUD: Record<TipoSolicitud, string> = {
  HORAS_EXTRA: "Horas extra",
  PERMISO: "Permiso personal",
  MEDICA: "Descanso médico",
  VACACIONES: "Vacaciones",
  CANJE: "Canje de horas extra",
  REMOTO: "Trabajo remoto",
  TARDANZA: "Entrada tardía",
  OTRA: "Otro motivo",
};
/** Tipos que descuentan horas de ausencia del saldo (como en InooWork). */
export const DESCUENTAN_AUSENCIA: readonly TipoSolicitud[] = ["PERMISO", "OTRA", "TARDANZA"];
/** Tipos que, al aprobarse, justifican el día en la asistencia. */
export const JUSTIFICAN_DIA: readonly TipoSolicitud[] = ["PERMISO", "MEDICA", "REMOTO", "OTRA", "CANJE"];

/** De InooWork (requests.type) al portal. */
export function tipoDesdeInooWork(t: unknown): TipoSolicitud {
  switch (t) {
    case "overtime": return "HORAS_EXTRA";
    case "permission": return "PERMISO";
    case "medical": return "MEDICA";
    case "vacation": return "VACACIONES";
    case "redemption": case "Canje de Horas": return "CANJE";
    case "remote_work": return "REMOTO";
    case "tardanza": return "TARDANZA";
    default: return "OTRA";
  }
}

export interface SolicitudParaSaldo { tipo: TipoSolicitud; estado: EstadoSolicitud; horas: number; horasAusencia: number }
/** Saldo de horas: extra aprobadas − canjes aprobados − horas de permiso aprobadas. Negativo = horas que debe. */
export function saldoHoras(xs: SolicitudParaSaldo[]) {
  let extra = 0, canjeadas = 0, ausencias = 0;
  for (const s of xs) {
    if (s.estado !== "APROBADA") continue;
    if (s.tipo === "HORAS_EXTRA") extra += s.horas;
    else if (s.tipo === "CANJE") canjeadas += s.horas;
    if (DESCUENTAN_AUSENCIA.includes(s.tipo)) ausencias += s.horasAusencia;
  }
  const neto = Math.round((extra - canjeadas - ausencias) * 100) / 100;
  return { extra: redondear(extra), canjeadas: redondear(canjeadas), ausencias: redondear(ausencias), neto };
}
const redondear = (n: number) => Math.round(n * 100) / 100;
/** Las horas se guardan con 4 decimales, como en InooWork (un minuto = 0,0167 h); se muestran con 2. */
const cuatro = (n: number) => Math.round(n * 10_000) / 10_000;

// ───────────────────────────── horario y hora de Lima

export interface BloqueHorario { dia: string; inicio: string; fin: string; tipo?: string }
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const LIMA_MS = 5 * 3_600_000;
const aMinutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};
/** Fecha (YYYY-MM-DD), minutos desde medianoche y día de la semana en Lima. */
export function enLima(iso: string | Date) {
  const d = new Date(new Date(iso).getTime() - LIMA_MS);
  return { fecha: d.toISOString().slice(0, 10), minutos: d.getUTCHours() * 60 + d.getUTCMinutes(), dia: DIAS[d.getUTCDay()] };
}
/** Horario del día: el bloque que empieza más temprano; sin horario, 09:00 a 18:00. */
export function horarioDelDia(horario: BloqueHorario[] | null | undefined, dia: string) {
  const del = (horario ?? []).filter((b) => b.dia === dia && /^\d{1,2}:\d{2}$/.test(b.inicio) && /^\d{1,2}:\d{2}$/.test(b.fin));
  if (!del.length) return { inicio: 9 * 60, fin: 18 * 60, conHorario: false };
  const b = del.reduce((a, x) => (aMinutos(x.inicio) < aMinutos(a.inicio) ? x : a));
  return { inicio: aMinutos(b.inicio), fin: aMinutos(b.fin), conHorario: true };
}
/**
 * ¿Llegó tarde? Pasa la hora de entrada + 10 minutos + los minutos de una «Entrada tardía» aprobada para ese día.
 * La hora real de entrada nunca se cambia.
 */
export function estadoDeEntrada(entrada: string | Date, horario: BloqueHorario[] | null | undefined, minutosAutorizados = 0): "A_TIEMPO" | "TARDE" {
  const l = enLima(entrada);
  const h = horarioDelDia(horario, l.dia);
  return l.minutos > h.inicio + TOLERANCIA_MINUTOS + Math.max(0, minutosAutorizados) ? "TARDE" : "A_TIEMPO";
}
/** ¿La salida pasa la hora de salida del horario? Entonces se sugieren horas extra. */
export function salidaConExtra(salida: string | Date, horario: BloqueHorario[] | null | undefined) {
  const l = enLima(salida);
  const h = horarioDelDia(horario, l.dia);
  const extra = l.minutos - h.fin;
  return extra > 0 ? redondear(extra / 60) : 0;
}
export const horasEntre = (a: string | Date, b: string | Date) => redondear(Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000));

// ───────────────────────────── validar una solicitud nueva

export interface SolicitudNueva {
  tipo?: unknown; fecha?: unknown; fechaFin?: unknown; motivo?: unknown; horas?: unknown; horasAusencia?: unknown; aprobadores?: unknown;
  adjuntoNombre?: unknown; adjuntoUrl?: unknown;
}
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const esFecha = (v: unknown): v is string => typeof v === "string" && FECHA_RE.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validarSolicitud(b: SolicitudNueva) {
  const e: { campo: string; mensaje: string }[] = [];
  const tipo = TIPOS_SOLICITUD.includes(b.tipo as TipoSolicitud) ? (b.tipo as TipoSolicitud) : null;
  if (!tipo) e.push({ campo: "tipo", mensaje: "Elige el tipo de solicitud" });
  if (!esFecha(b.fecha)) e.push({ campo: "fecha", mensaje: "Elige la fecha" });
  const fechaFin = b.fechaFin === undefined || b.fechaFin === null || b.fechaFin === "" ? null : b.fechaFin;
  if (tipo === "VACACIONES") {
    if (!esFecha(fechaFin)) e.push({ campo: "fechaFin", mensaje: "Elige hasta qué día" });
    else if (esFecha(b.fecha) && fechaFin < b.fecha) e.push({ campo: "fechaFin", mensaje: "Tiene que ser el mismo día o después" });
  }
  const motivo = typeof b.motivo === "string" ? b.motivo.trim() : "";
  if (!motivo) e.push({ campo: "motivo", mensaje: "Cuenta el motivo" });
  else if (motivo.length > 2000) e.push({ campo: "motivo", mensaje: "Hasta 2000 caracteres" });
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const horas = num(b.horas);
  const horasAusencia = num(b.horasAusencia);
  if ((tipo === "HORAS_EXTRA" || tipo === "CANJE") && !(horas > 0 && horas <= 24)) e.push({ campo: "horas", mensaje: "Indica las horas (más de 0 y hasta 24)" });
  if (tipo && DESCUENTAN_AUSENCIA.includes(tipo) && !(horasAusencia >= 0 && horasAusencia <= 24)) e.push({ campo: "horasAusencia", mensaje: "Hasta 24 horas" });
  if (tipo === "TARDANZA" && !(horasAusencia > 0)) e.push({ campo: "horasAusencia", mensaje: "Indica cuánto vas a llegar tarde" });
  const aprobadores = Array.isArray(b.aprobadores) ? [...new Set(b.aprobadores)] : [];
  if (!aprobadores.length || aprobadores.length > 10 || !aprobadores.every((x) => typeof x === "string" && UUID_RE.test(x))) e.push({ campo: "aprobadores", mensaje: "Elige quién la aprueba" });
  const adjuntoNombre = typeof b.adjuntoNombre === "string" && b.adjuntoNombre.trim() ? b.adjuntoNombre.trim().slice(0, 300) : null;
  const adjuntoUrl = typeof b.adjuntoUrl === "string" && b.adjuntoUrl ? b.adjuntoUrl : null;
  if (adjuntoUrl && !(/^https:\/\/\S{1,2000}$/.test(adjuntoUrl) || (/^data:(application\/pdf|image\/(png|jpe?g|webp));base64,/.test(adjuntoUrl) && adjuntoUrl.length <= 4_000_000))) {
    e.push({ campo: "adjunto", mensaje: "Sube un PDF o una imagen de hasta 3 MB" });
  }
  if (e.length) return { errores: e, solicitud: null };
  return {
    errores: e,
    solicitud: {
      tipo: tipo!, fecha: b.fecha as string, fechaFin: tipo === "VACACIONES" ? (fechaFin as string) : null, motivo,
      horas: tipo === "HORAS_EXTRA" || tipo === "CANJE" ? cuatro(horas) : 0,
      horasAusencia: DESCUENTAN_AUSENCIA.includes(tipo!) ? cuatro(horasAusencia) : 0,
      aprobadores: aprobadores as string[], adjuntoNombre: adjuntoUrl ? adjuntoNombre ?? "adjunto" : null, adjuntoUrl,
    },
  };
}
export type SolicitudValida = NonNullable<ReturnType<typeof validarSolicitud>["solicitud"]>;

/** Quién puede decidir una solicitud: uno de sus aprobadores o Administración (nivel ADMIN). Ernesto se aprueba a sí mismo. */
export const puedeDecidir = (s: { aprobadores: string[] }, yo: { id: string; esAdmin: boolean }) => yo.esAdmin || s.aprobadores.includes(yo.id);
