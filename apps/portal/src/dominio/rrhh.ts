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

// ───────────────────────────── ficha y horario (Administración)

export const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
type Error_ = { campo: string; mensaje: string };

export function validarHorario(x: unknown): { errores: Error_[]; horario: BloqueHorario[] } {
  if (!Array.isArray(x) || x.length > 21) return { errores: [{ campo: "horario", mensaje: "Hasta 3 bloques por día" }], horario: [] };
  const horario: BloqueHorario[] = [];
  for (const b of x as Record<string, unknown>[]) {
    const ok = b && (DIAS_SEMANA as readonly unknown[]).includes(b.dia) && typeof b.inicio === "string" && HORA_RE.test(b.inicio) && typeof b.fin === "string" && HORA_RE.test(b.fin) && b.fin > b.inicio;
    if (!ok) return { errores: [{ campo: "horario", mensaje: "Cada bloque necesita día, hora de entrada y una hora de salida posterior" }], horario: [] };
    horario.push({ dia: b.dia as string, inicio: b.inicio as string, fin: b.fin as string, tipo: b.tipo === "remoto" ? "remoto" : "presencial" });
  }
  return { errores: [], horario };
}

export const CAMPOS_FICHA = ["fechaIngreso", "contratoTipo", "contratoDuracion", "sede", "nacimiento", "genero", "telefono", "contactoEmergencia", "infoMedica"] as const;
export type FichaRrhh = { horario: BloqueHorario[] } & Record<(typeof CAMPOS_FICHA)[number], string | null>;
const MAX_FICHA: Record<(typeof CAMPOS_FICHA)[number], number> = { fechaIngreso: 10, contratoTipo: 60, contratoDuracion: 60, sede: 120, nacimiento: 10, genero: 30, telefono: 40, contactoEmergencia: 200, infoMedica: 500 };

export function validarFicha(b: Record<string, unknown>): { errores: Error_[]; ficha: FichaRrhh | null } {
  const e: Error_[] = [];
  const h = validarHorario(b.horario ?? []);
  e.push(...h.errores);
  const ficha = { horario: h.horario } as FichaRrhh;
  for (const k of CAMPOS_FICHA) {
    const v = b[k];
    if (v === undefined || v === null || v === "") { ficha[k] = null; continue; }
    if (typeof v !== "string" || v.trim().length > MAX_FICHA[k]) { e.push({ campo: k, mensaje: `Hasta ${MAX_FICHA[k]} caracteres` }); continue; }
    if ((k === "fechaIngreso" || k === "nacimiento") && !FECHA_RE.test(v)) { e.push({ campo: k, mensaje: "Fecha no válida" }); continue; }
    ficha[k] = v.trim();
  }
  return { errores: e, ficha: e.length ? null : ficha };
}

// ───────────────────────────── corrección manual de asistencia (Administración)

/** «09:05» del día en Lima → ISO. */
export const isoDeLima = (fecha: string, hhmm: string) => new Date(`${fecha}T${hhmm}:00-05:00`).toISOString();

export function validarAsistenciaManual(b: Record<string, unknown>, conPersona: boolean) {
  const e: Error_[] = [];
  if (conPersona && !(typeof b.usuarioId === "string" && UUID_RE.test(b.usuarioId))) e.push({ campo: "usuarioId", mensaje: "Elige a la persona" });
  if (!esFecha(b.fecha)) e.push({ campo: "fecha", mensaje: "Elige el día" });
  if (!(typeof b.entrada === "string" && HORA_RE.test(b.entrada))) e.push({ campo: "entrada", mensaje: "Hora de entrada (HH:MM)" });
  const salida = b.salida === null || b.salida === undefined || b.salida === "" ? null : b.salida;
  if (salida !== null && !(typeof salida === "string" && HORA_RE.test(salida) && typeof b.entrada === "string" && salida > b.entrada)) e.push({ campo: "salida", mensaje: "Hora de salida posterior a la entrada" });
  const motivo = typeof b.motivo === "string" ? b.motivo.trim() : "";
  if (!motivo || motivo.length > 500) e.push({ campo: "motivo", mensaje: "Cuenta por qué se corrige (hasta 500 caracteres)" });
  if (e.length) return { errores: e, marca: null };
  const fecha = b.fecha as string;
  const entrada = isoDeLima(fecha, b.entrada as string);
  const sal = salida ? isoDeLima(fecha, salida as string) : null;
  return { errores: e, marca: { usuarioId: (b.usuarioId as string) ?? null, fecha, entrada, salida: sal, horas: sal ? horasEntre(entrada, sal) : 0, motivo } };
}

// ───────────────────────────── reporte del mes (Excel)

export interface JornadaReporte { usuarioId: string; fecha: string; entrada: string | null; salida: string | null; horas: number; estado: EstadoAsistencia; manual: boolean; justificada: boolean; justificacionTipo: string | null }
export interface SolicitudReporte { usuarioId: string; tipo: TipoSolicitud; fecha: string; fechaFin: string | null; horas: number; horasAusencia: number }
const horaLima = (iso: string | null) => (iso ? `${String(Math.floor(enLima(iso).minutos / 60)).padStart(2, "0")}:${String(enLima(iso).minutos % 60).padStart(2, "0")}` : "");
const ESTADO_TEXTO: Record<EstadoAsistencia, string> = { A_TIEMPO: "A tiempo", TARDE: "Tarde", JUSTIFICADO: "Justificado" };

/** Dos hojas: el resumen por persona y el detalle de cada jornada. Solo lo aprobado cuenta en las solicitudes. */
export function hojasReporteAsistencia(mes: string, personas: { id: string; nombre: string; area: string | null }[], jornadas: JornadaReporte[], solicitudes: SolicitudReporte[]) {
  const nombre = new Map(personas.map((p) => [p.id, p.nombre]));
  const resumen = personas.map((p) => {
    const js = jornadas.filter((j) => j.usuarioId === p.id);
    const ss = solicitudes.filter((s) => s.usuarioId === p.id);
    const dias = new Set(js.filter((j) => j.entrada).map((j) => j.fecha)).size;
    const vacaciones = ss.filter((s) => s.tipo === "VACACIONES").reduce((t, s) => {
      let n = 0;
      for (let d = new Date(`${s.fecha}T12:00:00Z`); d.toISOString().slice(0, 10) <= (s.fechaFin ?? s.fecha); d = new Date(d.getTime() + 86_400_000)) if (d.toISOString().startsWith(mes)) n++;
      return t + n;
    }, 0);
    return [p.nombre, p.area ?? "", dias, js.filter((j) => j.estado === "TARDE").length, js.filter((j) => j.justificada).length,
      redondear(js.reduce((t, j) => t + j.horas, 0)), redondear(ss.filter((s) => s.tipo === "HORAS_EXTRA").reduce((t, s) => t + s.horas, 0)),
      redondear(ss.filter((s) => DESCUENTAN_AUSENCIA.includes(s.tipo)).reduce((t, s) => t + s.horasAusencia, 0)), vacaciones, js.filter((j) => j.entrada && !j.salida).length];
  });
  const detalle = [...jornadas].sort((a, b) => a.fecha.localeCompare(b.fecha) || (nombre.get(a.usuarioId) ?? "").localeCompare(nombre.get(b.usuarioId) ?? "", "es"))
    .map((j) => [j.fecha, nombre.get(j.usuarioId) ?? "", horaLima(j.entrada), horaLima(j.salida), redondear(j.horas), ESTADO_TEXTO[j.estado], j.justificacionTipo ?? "", j.manual ? "Sí" : ""]);
  return [
    { nombre: `Resumen ${mes}`, anchos: [28, 14, 10, 10, 13, 12, 14, 14, 12, 12],
      filas: [["Persona", "Área", "Días marcados", "Tardanzas", "Justificadas", "Horas", "Horas extra aprobadas", "Horas de permiso", "Días de vacaciones", "Sin salida"], ...resumen] },
    { nombre: "Detalle", anchos: [12, 28, 9, 9, 8, 13, 16, 8], filas: [["Fecha", "Persona", "Entrada", "Salida", "Horas", "Estado", "Justificación", "Manual"], ...detalle] },
  ];
}

// ───────────────────────────── videos de bienvenida

export function validarVideo(b: Record<string, unknown>, areasValidas: readonly string[]) {
  const e: Error_[] = [];
  const titulo = typeof b.titulo === "string" ? b.titulo.trim() : "";
  if (!titulo || titulo.length > 200) e.push({ campo: "titulo", mensaje: "Ponle un título (hasta 200 caracteres)" });
  const descripcion = typeof b.descripcion === "string" ? b.descripcion.trim() : "";
  if (descripcion.length > 2000) e.push({ campo: "descripcion", mensaje: "Hasta 2000 caracteres" });
  if (!(typeof b.url === "string" && /^https:\/\/\S{1,2000}$/.test(b.url))) e.push({ campo: "url", mensaje: "Pega el enlace (https) de YouTube o Drive" });
  const areas = Array.isArray(b.areas) ? [...new Set(b.areas)] : [];
  if (!areas.every((a) => areasValidas.includes(a as string))) e.push({ campo: "areas", mensaje: "Elige áreas de la lista" });
  return { errores: e, video: e.length ? null : { titulo, descripcion, url: b.url as string, areas: areas as string[] } };
}
