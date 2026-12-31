/**
 * Tableros de InooWork en el portal (2 nov 2026): la API del portal (/tableros) sobre la API que InooWork ya
 * tiene (`GET /api/projects`, `PUT /api/projects/:id`), sin tocar su código. InooWork es la fuente.
 *
 * Variables: INOOWORK_URL e INOOWORK_API_KEY (las mismas de inoowork.ts; la llave por header `x-api-key`
 * del parche de seguridad INO-00). Sin INOOWORK_URL se usan proyectos de demo en memoria (modo simulado).
 *
 * InooWork guarda el proyecto completo de una vez; por eso cada cambio vuelve a leer el proyecto, aplica solo
 * ese cambio y lo guarda, para no pisar lo que otra persona cambió entretanto.
 * La usan la API simulada y el backend real: cada una pasa quién pide y cómo arma sus errores.
 */
import { esNuevo } from "../dominio/novedades";
import {
  aplicarEstadoProyecto, aplicarGrupo, duplicarGrupo, moverGrupo as reordenarGrupo, nombreDuplicado, aplicarItem, aplicarSubitem, borrarGrupo, ESTADOS_PROYECTO_IW, columnasPersonalizadas, editaProyecto, itemVencido, nuevoProyecto, personasDelProyecto, resumenProyecto,
  validarGrupo, validarItem, validarSubitem, validarTableroNuevo, columnasDeSubitems, validarColumnasSubitems, columnasOcultasDe, validarColumnasOcultas, veProyecto, type CambioItem, type ItemIW, type PersonaIW, type ProyectoIW, type TableroNuevo, fechasDelProyecto, aplicarEstructura, estructuraDe, type EstructuraTablero } from "../dominio/tableros";
import { culminadoArchivado } from "../dominio/proyectos";
import { alinearGruposConEtapas, etapaDeGrupo, type EtapaParaGrupo } from "../dominio/etapas-tablero";
import { filaAPapelera, papeleraDe, restaurarDePapelera, subitemAPapelera } from "../dominio/papelera-tablero";
import { enlacesDe, esIdInvitado, esPermiso, esPrivado, fijarInvitado, fijarPermiso, invitadosDe, mayorPermiso, nuevoEnlace, ocultoPara, permisoEn, quitarInvitado, type PermisoTablero } from "../dominio/compartir-tablero";
import { leerToken, tokenDe } from "./firma-enlace";
import { automatizacionesDe, correrAutomatizaciones, MAX_AUTOMATIZACIONES_TABLERO, textoAutomatizacion, validarAutomatizacionTablero, type AutomatizacionTablero, type AvisoAutomatizacion } from "../dominio/automatizaciones-tablero";
import { clientesDeTableros } from "../dominio/cliente-de-tablero";
import { accionColumna, agregarColumna, borrarColumna, cambiarColumna, guardarValor, marcarCambio, type CambioColumna, type ColumnaIW, type Conectados, type Quien } from "../dominio/tableros";
import { info, valorCalculado, type ItemCalc } from "../dominio/columnas";
import { PROYECTOS_DEMO } from "../mock/inoowork-demo";

const env = (k: string) => process.env[k]?.trim() || undefined;
/** Fusión (5 dic): con TABLEROS_FUENTE=portal los proyectos viven en Postgres (tabla proyecto_tablero, migración 0080). */
export const tablerosEnPortal = () => env("TABLEROS_FUENTE") === "portal";
export const tablerosConectados = () => tablerosEnPortal() || !!env("INOOWORK_URL");

// ───────────────────────────── almacén: InooWork real o simulado

type ConSimulados = typeof globalThis & { __inooProyectosIW?: ProyectoIW[] };
const simulados = () => ((globalThis as ConSimulados).__inooProyectosIW ??= structuredClone(PROYECTOS_DEMO));
/** Pruebas: vuelve a los proyectos de demo. */
export function reiniciarTablerosSimulados() {
  (globalThis as ConSimulados).__inooProyectosIW = structuredClone(PROYECTOS_DEMO);
}

let enviar: typeof fetch = (...a) => fetch(...a);
/** Solo pruebas: reemplaza fetch para simular a InooWork. */
export function usarFetchTableros(f: typeof fetch | null) {
  enviar = f ?? ((...a) => fetch(...a));
  copiaIW = null; // otra conexión: la copia en memoria ya no vale
  renovandoIW = null;
}

class SinInooWork extends Error {}
async function llamar(metodo: string, ruta: string, cuerpo?: unknown) {
  const base = env("INOOWORK_URL")!.replace(/\/+$/, "");
  let r: Response;
  try {
    r = await enviar(`${base}${ruta}`, {
      method: metodo,
      headers: { "content-type": "application/json", ...(env("INOOWORK_API_KEY") ? { "x-api-key": env("INOOWORK_API_KEY")! } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new SinInooWork(`InooWork no respondió (${(e as Error).message})`);
  }
  if (!r.ok) throw new SinInooWork(`InooWork respondió ${r.status}`);
  return r.json() as Promise<unknown>;
}

/** En el entorno de pruebas (6 nov) siempre el set de demo, nunca el InooWork real. */
const demo = (prueba?: boolean) => !tablerosConectados() || !!prueba;

/**
 * 25 nov (velocidad): InooWork solo entrega todos los proyectos juntos (~21 MB, ~1 s). Se guardan en memoria y las
 * solicitudes comparten una sola descarga. 26 nov: pasados 15 s se sigue respondiendo con la copia y se renueva por
 * detrás (nadie espera el segundo de la descarga); con más de 5 minutos, se espera la nueva. Lo que guarda el portal
 * se anota al momento en la copia; lo que se cambia desde InooWork directo aparece en unos 15 a 30 s.
 * Lo que se va a cambiar no sale de la copia: se lee recién pedido (obtenerIW con `fresco`), para no pisar lo que
 * alguien cambió en InooWork.
 */
const VIGENCIA_IW = 15_000;
const MAXIMO_VIEJA_IW = 5 * 60_000;
let copiaIW: { hasta: number; leidaEn: number; datos: Promise<ProyectoIW[]> } | null = null;
let renovandoIW: Promise<ProyectoIW[]> | null = null;
/** Cambios anotados desde que empezó la renovación: si hubo, la renovación puede venir sin ellos y se descarta. */
let anotadosIW = 0;
/** Para las pruebas: que la próxima lectura vaya a InooWork. */
export function olvidarCopiaInooWork() { copiaIW = null; renovandoIW = null; }

const descargarIW = () => llamar("GET", "/api/projects").then((xs) => (Array.isArray(xs) ? (xs as ProyectoIW[]) : []));

async function listarIWHttp(prueba?: boolean): Promise<ProyectoIW[]> {
  // Copia: un cambio que falla a medias no toca los datos guardados.
  if (demo(prueba)) return structuredClone(simulados());
  const ahora = Date.now();
  if (copiaIW && copiaIW.hasta >= ahora) return copiaIW.datos;
  if (copiaIW && ahora - copiaIW.leidaEn < MAXIMO_VIEJA_IW && (await copiaIW.datos.then(() => true, () => false))) {
    if (!renovandoIW) {
      const marca = anotadosIW;
      const datos = descargarIW();
      renovandoIW = datos;
      datos.then(
        () => { if (renovandoIW === datos && anotadosIW === marca) copiaIW = { hasta: Date.now() + VIGENCIA_IW, leidaEn: Date.now(), datos }; },
        () => undefined,
      ).finally(() => { if (renovandoIW === datos) renovandoIW = null; });
    }
    return copiaIW.datos;
  }
  const datos = descargarIW();
  copiaIW = { hasta: ahora + VIGENCIA_IW, leidaEn: ahora, datos };
  datos.catch(() => { if (copiaIW?.datos === datos) copiaIW = null; });
  return datos;
}
/**
 * Un proyecto (una copia: un cambio que falla no ensucia la lista guardada). Con `fresco`, tal como está ahora en
 * InooWork: con la ruta de un solo proyecto, o si InooWork todavía no la tiene, bajando la lista nueva.
 */
async function obtenerIWHttp(id: string, prueba?: boolean, fresco = false): Promise<ProyectoIW | null> {
  if (fresco && !demo(prueba)) {
    const base = env("INOOWORK_URL")!.replace(/\/+$/, "");
    let r: Response;
    try {
      r = await enviar(`${base}/api/projects/${encodeURIComponent(id)}`, {
        headers: env("INOOWORK_API_KEY") ? { "x-api-key": env("INOOWORK_API_KEY")! } : {}, signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      throw new SinInooWork(`InooWork no respondió (${(e as Error).message})`);
    }
    if (r.ok) {
      const p = (await r.json()) as ProyectoIW;
      await anotarEnCopia(p);
      return structuredClone(p);
    }
    const j = (await r.json().catch(() => null)) as { error?: string } | null;
    if (r.status === 404 && j?.error === "No existe") return null;
    // InooWork sin la ruta de un solo proyecto: la lista completa, nueva.
    const datos = descargarIW();
    const ahora = Date.now();
    copiaIW = { hasta: ahora + VIGENCIA_IW, leidaEn: ahora, datos };
    const p = (await datos).find((x) => x.id === id);
    return p ? structuredClone(p) : null;
  }
  const p = (await listarIWHttp(prueba)).find((x) => x.id === id);
  return p ? structuredClone(p) : null;
}
/** Después de guardar o crear en InooWork, la copia en memoria queda igual que InooWork. */
async function anotarEnCopia(p: ProyectoIW) {
  anotadosIW++;
  const xs = copiaIW ? await copiaIW.datos.catch(() => null) : null;
  if (!xs) return;
  const i = xs.findIndex((x) => x.id === p.id);
  if (i >= 0) xs[i] = structuredClone(p);
  else xs.push(structuredClone(p));
}
async function guardarIWHttp(p: ProyectoIW, prueba?: boolean) {
  if (demo(prueba)) {
    const xs = simulados();
    const i = xs.findIndex((x) => x.id === p.id);
    if (i >= 0) xs[i] = p;
    return;
  }
  await llamar("PUT", `/api/projects/${encodeURIComponent(p.id)}`, p);
  await anotarEnCopia(p);
}
async function crearIWHttp(p: ProyectoIW, prueba?: boolean) {
  if (demo(prueba)) {
    simulados().push(structuredClone(p));
    return;
  }
  await llamar("POST", "/api/projects", p);
  await anotarEnCopia(p);
}

// ───────────────────────────── almacén en Postgres (fusión, 5 dic)

/** Otro guardó el mismo proyecto entre que lo leímos y lo guardamos. `cambiar` lo vuelve a aplicar solo. */
export class ProyectoCambiado extends Error {}
/** Versión de la fila que se leyó, por objeto: el guardado solo pasa si nadie guardó entretanto. */
const versionLeida = new WeakMap<ProyectoIW, number>();
type FilaPg = { p: ProyectoIW; version: number };
/**
 * Copia en memoria de todos los proyectos (hoy ~21 MB): el portal es el único que escribe, así que lo que guarda se
 * anota al momento; cada 5 s se preguntan a la base solo las filas cambiadas desde la última lectura (por si
 * otro proceso, como la importación, escribió algo).
 */
let copiaPg: { filas: Map<string, FilaPg>; lista: ProyectoIW[]; desde: string; revisadaEn: number } | null = null;
let leyendoPg: Promise<void> | null = null;
const REVISION_PG = 5_000;
/** Pruebas: que la próxima lectura vaya a la base. */
export function olvidarCopiaPortal() { copiaPg = null; leyendoPg = null; }

async function consultaPg<T>(sql: string, params: unknown[] = []) {
  const { baseDatosAparte, comoUsuario } = await import("./db");
  return (await baseDatosAparte()).transaccion(async (c) => {
    await comoUsuario(c, { usuarioId: "", tipo: "SERVICIO", clienteIds: [] });
    return (await c.query<T & Record<string, unknown>>(sql, params)).rows;
  });
}
const armarLista = (filas: Map<string, FilaPg>) => [...filas.values()].map((f) => f.p);

async function refrescarPg(): Promise<void> {
  if (!copiaPg) {
    const rows = await consultaPg<{ datos: ProyectoIW; version: number; marca: string }>(
      "SELECT datos, version, to_char(actualizado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US') AS marca FROM proyecto_tablero ORDER BY creado_en, id",
    );
    const filas = new Map(rows.map((r) => [r.datos.id, { p: r.datos, version: r.version }]));
    const desde = rows.reduce((m, r) => (r.marca > m ? r.marca : m), "1970-01-01T00:00:00.000000");
    copiaPg = { filas, lista: armarLista(filas), desde, revisadaEn: Date.now() };
    return;
  }
  // Con 10 s de margen: una transacción que empezó antes y confirmó después igual entra (la versión decide).
  const rows = await consultaPg<{ datos: ProyectoIW; version: number; marca: string }>(
    "SELECT datos, version, to_char(actualizado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US') AS marca FROM proyecto_tablero WHERE actualizado_en > ($1::timestamp AT TIME ZONE 'UTC') - interval '10 seconds'",
    [copiaPg.desde],
  );
  const c = copiaPg;
  let cambio = false;
  for (const r of rows) {
    const ya = c.filas.get(r.datos.id);
    if (!ya || ya.version < r.version) {
      c.filas.set(r.datos.id, { p: r.datos, version: r.version });
      cambio = true;
    }
    if (r.marca > c.desde) c.desde = r.marca;
  }
  if (cambio) c.lista = armarLista(c.filas);
  c.revisadaEn = Date.now();
}
async function listarPg(): Promise<ProyectoIW[]> {
  if (!copiaPg || Date.now() - copiaPg.revisadaEn > REVISION_PG) {
    leyendoPg ??= refrescarPg().finally(() => { leyendoPg = null; });
    await leyendoPg;
  }
  return copiaPg!.lista;
}
async function obtenerPg(id: string, fresco: boolean): Promise<ProyectoIW | null> {
  if (fresco) {
    const [r] = await consultaPg<{ datos: ProyectoIW; version: number }>("SELECT datos, version FROM proyecto_tablero WHERE id = $1", [id]);
    if (!r) return null;
    const ya = copiaPg?.filas.get(id);
    if (copiaPg && (!ya || ya.version < r.version)) {
      copiaPg.filas.set(id, { p: structuredClone(r.datos), version: r.version });
      copiaPg.lista = armarLista(copiaPg.filas);
    }
    versionLeida.set(r.datos, r.version);
    return r.datos;
  }
  await listarPg();
  const f = copiaPg!.filas.get(id);
  if (!f) return null;
  const p = structuredClone(f.p);
  versionLeida.set(p, f.version);
  return p;
}
function anotarPg(p: ProyectoIW, version: number) {
  if (!copiaPg) return;
  copiaPg.filas.set(p.id, { p: structuredClone(p), version });
  copiaPg.lista = armarLista(copiaPg.filas);
}
async function guardarPg(p: ProyectoIW) {
  // Sin versión leída (p. ej. una copia de la lista): la que tiene la copia en memoria.
  const v = versionLeida.get(p) ?? copiaPg?.filas.get(p.id)?.version;
  const rows = v === undefined
    ? await consultaPg<{ version: number }>("UPDATE proyecto_tablero SET datos = $2, version = version + 1, actualizado_en = now() WHERE id = $1 RETURNING version", [p.id, JSON.stringify(p)])
    : await consultaPg<{ version: number }>("UPDATE proyecto_tablero SET datos = $2, version = version + 1, actualizado_en = now() WHERE id = $1 AND version = $3 RETURNING version", [p.id, JSON.stringify(p), v]);
  if (!rows.length) {
    copiaPg?.filas.delete(p.id); // que la próxima lectura traiga la nueva
    if (copiaPg) copiaPg.revisadaEn = 0;
    throw new ProyectoCambiado(`El proyecto ${p.id} cambió mientras se guardaba`);
  }
  versionLeida.set(p, rows[0].version);
  anotarPg(p, rows[0].version);
}
async function crearPg(p: ProyectoIW) {
  await consultaPg("INSERT INTO proyecto_tablero (id, datos) VALUES ($1, $2)", [p.id, JSON.stringify(p)]);
  versionLeida.set(p, 1);
  anotarPg(p, 1);
}

// Cada operación va a la demo, a Postgres o a InooWork.
const enPg = (prueba?: boolean) => !prueba && tablerosEnPortal();
const listarIW = (prueba?: boolean) => (enPg(prueba) ? listarPg() : listarIWHttp(prueba));
const obtenerIW = (id: string, prueba?: boolean, fresco = false) => (enPg(prueba) ? obtenerPg(id, fresco) : obtenerIWHttp(id, prueba, fresco));
const guardarIW = (p: ProyectoIW, prueba?: boolean) => (enPg(prueba) ? guardarPg(p) : guardarIWHttp(p, prueba));
const crearIW = (p: ProyectoIW, prueba?: boolean) => (enPg(prueba) ? crearPg(p) : crearIWHttp(p, prueba));

// ───────────────────────────── lo pendiente de una persona en los tableros (Mi trabajo, Mi panel, calendario)

export interface PendienteTablero {
  tableroId: string; tablero: string; cliente: string | null; itemId: string; nombre: string; padre: string | null; grupo: string | null;
  estado: string; prioridad: string | null; fecha: string | null; vencido: boolean; como: "RESPONSABLE" | "PERSONAS" | "SUBITEM";
}
/** Una tarea de un servicio de catálogo en la misma lista (13 nov): mismos campos, con su enlace al proyecto. */
const ESTADO_TAREA_IW: Record<string, string> = { PENDIENTE: "Sin Iniciar", EN_CURSO: "En Progreso", BLOQUEADA: "Bloqueado" };
export function tareaComoPendiente(t: { id: string; titulo: string; estado: string; fecha: string | null; servicioId: string; proyecto: string; cliente: string | null }, hoy: string) {
  return {
    tableroId: "", tablero: t.proyecto, cliente: t.cliente, itemId: t.id, nombre: t.titulo, padre: null, grupo: null, estado: ESTADO_TAREA_IW[t.estado] ?? t.estado,
    prioridad: null, fecha: t.fecha, vencido: !!t.fecha && t.fecha < hoy, como: "TAREA" as const, enlace: `/equipo/proyectos/${t.servicioId}`,
  };
}
/** Los ítems de tableros con fecha, como eventos del calendario. */
export const pendientesComoEventos = (xs: PendienteTablero[], desde: string, hasta: string, hoy: string) =>
  xs.filter((x) => x.fecha && x.fecha >= desde && x.fecha <= hasta).map((x) => ({
    id: `item-${x.tableroId}-${x.itemId}-${x.nombre}`.slice(0, 200), tipo: "TAREA" as const, titulo: x.padre ? `${x.nombre} (${x.padre})` : x.nombre, fecha: x.fecha!,
    detalle: x.tablero, enlace: `/equipo/proyectos/tableros/${x.tableroId}?item=${encodeURIComponent(x.itemId)}`, vencido: x.fecha! < hoy,
  }));

function pendientesDe(proyectos: ProyectoIW[], empleado: string): PendienteTablero[] {
  const datos: PendienteTablero[] = [];
  for (const p of proyectos) {
    // 18 nov (Ernesto): un proyecto culminado (o cancelado) ya no deja pendientes ni vencidos, aunque falten los 14 días para archivarse.
    if (p.archived || p.deleted || p.status === "Completado" || p.status === "Cancelado") continue;
    const cols = columnasPersonalizadas(p).filter((c) => c.type === "people");
    for (const it of p.items ?? []) {
      const grupo = (p.groups ?? []).find((g) => g.id === it.groupId)?.name ?? null;
      const enPersonas = cols.some((c) => Array.isArray(it[`${c.id}__d`]) && (it[`${c.id}__d`] as string[]).includes(empleado));
      if (it.status !== "Completado" && (it.assignee === empleado || enPersonas)) {
        datos.push({ tableroId: p.id, tablero: p.name, cliente: p.clientName?.trim() || null, itemId: it.id, nombre: it.name, padre: null, grupo, estado: it.status,
          prioridad: it.priority || null, fecha: it.dueDate || null, vencido: itemVencido(it), como: it.assignee === empleado ? "RESPONSABLE" : "PERSONAS" });
      }
      for (const s of it.subitems ?? []) {
        if (s.status === "Completado" || s.assignee !== empleado) continue;
        datos.push({ tableroId: p.id, tablero: p.name, cliente: p.clientName?.trim() || null, itemId: it.id, nombre: s.name, padre: it.name, grupo, estado: s.status,
          prioridad: null, fecha: s.dueDate || null, vencido: itemVencido(s), como: "SUBITEM" });
      }
    }
  }
  return datos.sort((a, b) => (a.fecha ?? "9999").localeCompare(b.fecha ?? "9999") || a.nombre.localeCompare(b.nombre, "es"));
}

// ───────────────────────────── vistas para el portal

/** 17 nov: un invitado de afuera va con empleadoId «invitado:<usuarioId>» (dominio/compartir-tablero.ts) y su correo. */
export interface Yo { empleadoId: string | null; esAdmin: boolean; prueba?: boolean; usuarioId?: string; nombre?: string; email?: string }
/** 3 dic (Ernesto): quién tiene este proyecto en sus favoritos (ids de usuario del portal), en el JSON de InooWork. */
const favoritosDe = (p: ProyectoIW): string[] => (Array.isArray(p.portalFavoritos) ? (p.portalFavoritos as unknown[]).filter((x): x is string => typeof x === "string") : []);
const esFavorito = (p: ProyectoIW, yo: Yo) => !!yo.usuarioId && favoritosDe(p).includes(yo.usuarioId);
const quienDe = (yo: Yo): Quien => ({ id: yo.usuarioId ?? yo.empleadoId, nombre: yo.nombre ?? null });
/** Para crear (6 nov): quién lo crea, su departamento en InooWork y cómo pasar ids del portal a fichas de InooWork. */
export interface DatosCreacion {
  /** 25 nov: los grupos, columnas e ítems de una plantilla. */
  estructura?: EstructuraTablero;
  lider: PersonaIW | null;
  departamento: string | null;
  /** Ids de usuario del portal → personas de InooWork; los que no tienen ficha no vuelven. */
  miembros: (usuarioIds: string[]) => Promise<PersonaIW[]>;
}
/** Los ítems de los tableros conectados (columna «Conectar tableros»); solo los que el usuario puede ver. */
async function conectadosDe(p: ProyectoIW, yo: Yo): Promise<Record<string, ProyectoIW["items"]>> {
  const ids = [...new Set(columnasPersonalizadas(p).filter((c) => c.type === "board_relation" && c.config?.tableroId).map((c) => c.config!.tableroId!))];
  if (!ids.length) return {};
  const todos = await listarIW(yo.prueba);
  return Object.fromEntries(ids.map((id) => {
    const x = todos.find((q) => q.id === id && !q.deleted && veProyecto(q, yo.empleadoId, yo.esAdmin));
    return [id, x?.items ?? []];
  }));
}
const soloNombres = (c: Record<string, ProyectoIW["items"]>): Conectados => Object.fromEntries(Object.entries(c).map(([k, xs]) => [k, (xs ?? []).map((i) => ({ id: i.id, name: i.name }))]));

type Fallar = (status: number, codigo: string, titulo: string, errores?: { campo: string; mensaje: string }[]) => Error;

const persona = (id?: string, nombre?: string) => (id ? { id, nombre: nombre || id } : null);
const TIPO_VISTA: Record<string, string> = { table: "TABLA", kanban: "KANBAN", calendar: "CALENDARIO", timeline: "LINEA_TIEMPO", chart: "GRAFICO" };

function itemVista(p: ProyectoIW, it: ItemIW, cols: ColumnaIW[], conectados: Record<string, ProyectoIW["items"]>) {
  const calc = { cols: cols.map((c) => ({ id: c.id, label: c.label, tipo: c.type, config: c.config })), items: (p.items ?? []) as ItemCalc[], conectados: conectados as Record<string, ItemCalc[]> };
  const valor = (c: ColumnaIW) => (info(c.type)?.calculada ? valorCalculado(it as ItemCalc, calc.cols.find((x) => x.id === c.id)!, calc) : it[c.id] ?? "");
  return {
    datos: Object.fromEntries(cols.filter((c) => it[`${c.id}__d`] !== undefined).map((c) => [c.id, it[`${c.id}__d`]])),
    id: it.id, nombre: it.name, estado: it.status, responsable: persona(it.assignee, it.assigneeName), fecha: it.dueDate || null,
    prioridad: it.priority || "Media", notas: it.notes || "", grupoId: it.groupId, creadoEn: it.createdAt || null, vencido: itemVencido(it), deMonday: !!it.mondayId,
    valores: Object.fromEntries(cols.map((c) => [c.id, valor(c)]).filter(([, v]) => v !== "")) as Record<string, string | number>,
    // 20 nov: cada subítem con su descripción y los valores de las columnas habilitadas para subítems.
    subitems: (it.subitems ?? []).map((s) => {
      const suyas = cols.filter((c) => columnasDeSubitems(p).includes(c.id));
      return {
        id: s.id, nombre: s.name, estado: s.status, responsable: persona(s.assignee, s.assigneeName), fecha: s.dueDate || null, vencido: itemVencido(s),
        notas: s.notes || "",
        valores: Object.fromEntries(suyas.map((c) => [c.id, s[c.id] ?? ""]).filter(([, v]) => v !== "")) as Record<string, string | number>,
        datos: Object.fromEntries(suyas.filter((c) => s[`${c.id}__d`] !== undefined).map((c) => [c.id, s[`${c.id}__d`]])),
      };
    }),
  };
}

function tableroVista(p: ProyectoIW, yo: Yo, conectados: Record<string, ProyectoIW["items"]> = {}) {
  const cols = columnasPersonalizadas(p);
  // 17 nov: un invitado de afuera ve el tablero y sus ítems, no cómo está compartido ni las reglas internas.
  const invitado = esIdInvitado(yo.empleadoId);
  const administra = editaProyecto(p, yo.empleadoId, yo.esAdmin) && !invitado;
  const tipos = [...new Set((p.views ?? []).map((v) => TIPO_VISTA[v.type]).filter(Boolean))];
  return {
    id: p.id, nombre: p.name, cliente: p.clientName?.trim() || null, descripcion: p.description || null, color: p.color || "#6366f1", estado: p.status || null, area: p.department || null,
    completadoEn: p.completadoEn ?? null,
    lider: persona(p.leaderId, p.leaderName), personas: personasDelProyecto(p),
    grupos: (p.groups ?? []).map((g) => ({ id: g.id, nombre: g.name, color: g.color, etapaId: etapaDeGrupo(g) })),
    columnas: cols.map((c) => ({ id: c.id, nombre: c.label, tipo: c.type, config: c.config ?? null })),
    vistas: (tipos.length ? tipos : ["TABLA"]).map((t) => ({ tipo: t })),
    items: (p.items ?? []).map((it) => itemVista(p, it, cols, conectados)),
    puedeEditar: editaProyecto(p, yo.empleadoId, yo.esAdmin) && !p.archived,
    archivado: !!p.archived, archivadoEn: p.archivedAt ?? null,
    puedeDesarchivar: !!p.archived && editaProyecto(p, yo.empleadoId, yo.esAdmin),
    puedeBorrar: yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId),
    // 16 nov: privado (solo sus personas, ni los admins); lo cambia solo el líder.
    privado: esPrivado(p),
    // 16 nov (tanda 4): marca, servicio vinculado y etiquetas libres, guardados en el JSON de InooWork.
    marcaId: typeof p.portalMarcaId === "string" ? p.portalMarcaId : null,
    servicioId: typeof p.portalServicioId === "string" ? p.portalServicioId : null,
    etiquetas: etiquetasDe(p),
    // 20 nov: las columnas que se muestran (y se llenan) en los subítems.
    columnasSubitems: columnasDeSubitems(p),
    // 3 dic: las columnas fijas que este tablero quitó de su tabla.
    columnasOcultas: columnasOcultasDe(p),
    favorito: esFavorito(p, yo),
    // 17 nov: su carpeta en Proyectos (la resuelve la API si se borró).
    carpetaId: invitado ? null : carpetaDe(p),
    puedeHacerPrivado: !!yo.empleadoId && p.leaderId === yo.empleadoId && !p.archived,
    // 16 nov: compartir como en Docs. El permiso de quien mira, el de cada persona y (para editores) los enlaces.
    miPermiso: permisoEn(p, yo.empleadoId, yo.esAdmin) ?? "LECTOR",
    permisos: invitado ? {} : Object.fromEntries(personasDelProyecto(p).map((x) => [x.id, permisoEn(p, x.id, false) ?? "LECTOR"])),
    enlaces: administra
      ? enlacesDe(p).map((e) => ({ audiencia: e.audiencia, permiso: e.permiso, activo: e.activo, token: tokenDe(p.id, e), creadoEn: e.creadoEn }))
      : [],
    // 17 nov: los invitados de afuera (solo para el equipo que edita) y si quien mira es uno.
    soyInvitado: invitado,
    invitados: administra
      ? Object.entries(invitadosDe(p)).map(([id, x]) => ({ id, nombre: x.nombre, email: x.email, permiso: x.permiso, desde: x.desde }))
      : [],
    // 13 nov: las automatizaciones del tablero («cuando X, hacer Y»), con su texto para leerlas.
    automatizaciones: invitado ? [] : automatizacionesDe(p).map((a) => ({ ...a, texto: textoAutomatizacion(a, p) })),
    // 26 nov: lo borrado de los últimos 30 días (solo para el equipo).
    papelera: invitado ? [] : papeleraDe(p).map((x) => ({
      id: x.id, tipo: x.tipo, nombre: x.nombre, borradoPor: x.borradoPor, en: x.en,
      fila: x.itemPadreId ? (p.items ?? []).find((i) => i.id === x.itemPadreId)?.name ?? null : null,
    })),
  };
}

const carpetaDe = (p: ProyectoIW) => (typeof p.portalCarpetaId === "string" ? p.portalCarpetaId : null);
/** La última vez que algo del tablero cambió: el ítem más reciente (creado o cambiado), o el proyecto. */
function ultimaActividad(p: ProyectoIW): string | null {
  let max = typeof p.createdAt === "string" ? p.createdAt : "";
  for (const it of p.items ?? []) {
    for (const f of [it.actualizadoEn, it.createdAt]) if (typeof f === "string" && f > max) max = f;
  }
  return max || null;
}

const hoyLima = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
const estadosDe = (p: ProyectoIW) => new Map((p.items ?? []).map((i) => [i.id, i.status]));

// ───────────────────────────── etiquetas libres de los tableros (16 nov, tanda 4)
const MAX_ETIQUETAS = 10;
const etiquetasDe = (p: ProyectoIW): string[] => (Array.isArray(p.portalEtiquetas) ? (p.portalEtiquetas as unknown[]).filter((x): x is string => typeof x === "string") : []);
/** Recortadas y sin repetir (sin importar mayúsculas). null si no es una lista válida. */
export function limpiarEtiquetas(x: unknown): string[] | null {
  if (!Array.isArray(x)) return null;
  const xs: string[] = [];
  for (const e of x) {
    if (typeof e !== "string") return null;
    const t = e.trim().replace(/\s+/g, " ");
    if (!t) continue;
    if (t.length > 30) return null;
    if (!xs.some((y) => y.toLowerCase() === t.toLowerCase())) xs.push(t);
  }
  return xs.length > MAX_ETIQUETAS ? null : xs;
}

// ───────────────────────────── mutex por proyecto (evita lost updates en PUT de InooWork)

const bloqueosProyecto = new Map<string, Promise<unknown>>();
async function conBloqueoProyecto<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const previo = bloqueosProyecto.get(id) ?? Promise.resolve();
  const siguiente = previo.catch(() => undefined).then(fn);
  const marcador = siguiente.then(() => undefined, () => undefined);
  bloqueosProyecto.set(id, marcador);
  try {
    return await siguiente;
  } finally {
    if (bloqueosProyecto.get(id) === marcador) bloqueosProyecto.delete(id);
  }
}

export function crearTableros(fallar: Fallar) {
  const protegido = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof SinInooWork) throw fallar(502, "INOOWORK_NO_RESPONDE", "No pudimos hablar con InooWork", [{ campo: "inoowork", mensaje: e.message }]);
      if (e instanceof ProyectoCambiado) throw fallar(409, "PROYECTO_CAMBIADO", "Alguien cambió este proyecto recién: vuelve a intentarlo");
      throw e;
    }
  };
  const visible = async (id: string, yo: Yo, fresco = false) => {
    const p = await obtenerIW(id, yo.prueba, fresco);
    if (!p || p.deleted || !veProyecto(p, yo.empleadoId, yo.esAdmin)) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese proyecto");
    return p;
  };
  /** Vuelve a leer, revisa permisos, aplica el cambio y guarda (serializado por proyecto; reintenta si otro guardó en Postgres). */
  const cambiar = (id: string, yo: Yo, fn: (p: ProyectoIW, conectados: Conectados) => void | Promise<void>) =>
    protegido(() => conBloqueoProyecto(id, async () => {
      for (let intento = 1; ; intento++) {
        const p = await visible(id, yo, true);
        if (!editaProyecto(p, yo.empleadoId, yo.esAdmin)) throw fallar(403, "SIN_PERMISO", "Solo el líder y los miembros del proyecto lo pueden cambiar");
        if (p.archived) throw fallar(409, "ARCHIVADO", "Este proyecto está archivado: desarchívalo para cambiarlo");
        const antes = await conectadosDe(p, yo);
        await fn(p, soloNombres(antes));
        try {
          await guardarIW(p, yo.prueba);
        } catch (e) {
          if (e instanceof ProyectoCambiado && intento < 3) continue;
          throw e;
        }
        return tableroVista(p, yo, await conectadosDe(p, yo));
      }
    }));
  const validar = (errores: { campo: string; mensaje: string }[]) => {
    if (errores.length) throw fallar(422, "VALIDACION", "Revisa los campos marcados", errores);
  };
  const item = (p: ProyectoIW, itemId: string) => {
    const it = (p.items ?? []).find((x) => x.id === itemId);
    if (!it) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese ítem");
    return it;
  };

  return {
    /**
     * Mi trabajo (12 nov), como en Monday: lo asignado a mí en todos los tableros que veo (responsable, una columna de
     * personas o un subítem), sin lo completado.
     */
    miTrabajo: (yo: Yo) => protegido(async () => {
      if (!yo.empleadoId) return { datos: [] as PendienteTablero[], vinculado: false };
      const ps = (await listarIW(yo.prueba)).filter((p) => veProyecto(p, yo.empleadoId, yo.esAdmin));
      return { datos: pendientesDe(ps, yo.empleadoId), vinculado: true };
    }),
    /**
     * 13 nov (auditoría): lo pendiente en tableros de varias personas de una sola lectura (Mi panel, «Mi área» y el
     * calendario). Son sus ítems: no depende de quién pregunta (eso ya lo revisa la ruta).
     */
    /** `vistoPor`: quien mira (16 nov): los tableros privados donde no está no aparecen. */
    pendientesDeVarios: (empleados: string[], prueba?: boolean, vistoPor?: string | null) => protegido(async () => {
      if (!empleados.length) return new Map<string, PendienteTablero[]>();
      const ps = (await listarIW(prueba)).filter((p) => vistoPor === undefined || !ocultoPara(p, vistoPor));
      return new Map(empleados.map((e) => [e, pendientesDe(ps, e)]));
    }),
    /**
     * 3 dic (Ernesto): marcar o desmarcar un proyecto como favorito. Es de cada persona, así que basta con verlo (no hace
     * falta poder editarlo) y vale también para los archivados.
     */
    favorito: (id: string, yo: Yo, si: unknown) => protegido(async () => {
      if (typeof si !== "boolean") throw fallar(422, "VALIDACION", "Revisa los campos marcados", [{ campo: "favorito", mensaje: "Di si es favorito (true o false)" }]);
      if (!yo.usuarioId) throw fallar(403, "SIN_PERMISO", "Solo el equipo marca favoritos");
      const p = await visible(id, yo, true);
      const xs = favoritosDe(p).filter((x) => x !== yo.usuarioId);
      if (si) xs.push(yo.usuarioId);
      if (xs.length) p.portalFavoritos = xs; else delete p.portalFavoritos;
      await guardarIW(p, yo.prueba);
      return { favorito: si };
    }),
    /** Con `archivados`, solo los archivados (13 nov): guardados, fuera de las listas del día a día. */
    listar: (yo: Yo, o: { archivados?: boolean; vistoPor?: string | null } = {}) => protegido(async () => ({
      conectado: tablerosConectados() && !yo.prueba,
      datos: (await listarIW(yo.prueba))
        .filter((p) => (o.archivados ? !!p.archived || p.status === "Cancelado" : !p.archived) && !p.deleted && veProyecto(p, yo.empleadoId, yo.esAdmin) && (o.vistoPor === undefined || !ocultoPara(p, o.vistoPor)))
        .map((p) => ({
          id: p.id, nombre: p.name, cliente: p.clientName?.trim() || null, descripcion: p.description || null, color: p.color || "#6366f1", estado: p.status || null, area: p.department || null,
          lider: persona(p.leaderId, p.leaderName), miembros: personasDelProyecto(p).length, items: resumenProyecto(p), puedeEditar: editaProyecto(p, yo.empleadoId, yo.esAdmin),
          esMio: !!yo.empleadoId && personasDelProyecto(p).some((x) => x.id === yo.empleadoId),
          favorito: esFavorito(p, yo),
          archivadoEn: p.archivedAt ?? null,
          privado: esPrivado(p),
          marcaId: typeof p.portalMarcaId === "string" ? p.portalMarcaId : null,
          servicioId: typeof p.portalServicioId === "string" ? p.portalServicioId : null,
          etiquetas: etiquetasDe(p),
          // 17 nov (carpetas y filtros de Proyectos): su carpeta, quiénes están y cuándo se movió por última vez.
          carpetaId: esIdInvitado(yo.empleadoId) ? null : carpetaDe(p),
          personaIds: personasDelProyecto(p).map((x) => x.id),
          actualizadoEn: ultimaActividad(p),
          // 25 nov (Gantt general): de su creación o su primer ítem hasta su última fecha límite.
          fechas: fechasDelProyecto(p),
          // 24 nov: «nuevo» la primera semana.
          nuevo: esNuevo(p.createdAt),
        })),
    })),
    /**
     * 16 nov (Ernesto): los tableros sin archivar que ve quien pregunta, con su cliente, para la ficha de Empresas.
     * En InooWork el cliente es solo un nombre: quien llama lo compara con `claveCliente`.
     */
    /**
     * 24 nov (pedir acceso): los tableros que se pueden pedir: sin archivar, sin borrar y que no sean privados
     * (RR. HH., gerencia). Solo el nombre y el cliente, sin su contenido.
     */
    catalogo: (prueba?: boolean) => protegido(async () =>
      (await listarIW(prueba))
        .filter((p) => !p.archived && !p.deleted && !esPrivado(p))
        .map((p) => ({ id: p.id, nombre: p.name, cliente: p.clientName?.trim() || null, lider: p.leaderName || null }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))),
    /** 24 nov: los tableros sin archivar que ve alguien y por qué (líder, miembro o admin). */
    dePersona: (yo: Yo) => protegido(async () =>
      (await listarIW(yo.prueba))
        .filter((p) => !p.archived && !p.deleted && veProyecto(p, yo.empleadoId, yo.esAdmin))
        .map((p) => ({
          id: p.id, nombre: p.name, cliente: p.clientName?.trim() || null,
          motivo: (!!yo.empleadoId && p.leaderId === yo.empleadoId ? "LIDER" : (p.members ?? []).some((m) => m.employeeId === yo.empleadoId) ? "MIEMBRO" : "ADMIN") as "LIDER" | "MIEMBRO" | "ADMIN",
        }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))),
    conCliente: (yo: Yo) => protegido(async () =>
      (await listarIW(yo.prueba))
        .filter((p) => !p.archived && !p.deleted && !!p.clientName?.trim() && veProyecto(p, yo.empleadoId, yo.esAdmin))
        .map((p) => {
          const r = resumenProyecto(p);
          return { cliente: p.clientName!.trim(), id: p.id, nombre: p.name, estado: p.status || null, lider: p.leaderName || null, items: r.total, completados: r.completados };
        })),
    /**
     * Borrar un proyecto (13 nov): solo el líder o un admin, como en InooWork. Es un borrado suave (deleted), así que
     * se puede recuperar desde InooWork; desaparece del portal.
     */
    borrar: (id: string, yo: Yo) => protegido(() => conBloqueoProyecto(id, async () => {
      const p = await visible(id, yo, true);
      if (!(yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId))) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto o un admin lo puede borrar");
      p.deleted = true;
      p.deletedAt = new Date().toISOString();
      await guardarIW(p, yo.prueba);
      return null;
    })),
    /** Archivar a mano (25 nov, fusión: «Archivar» en la ficha del cliente). Sale de las listas; se desarchiva igual que uno automático. */
    archivar: (id: string, yo: Yo) => protegido(() => conBloqueoProyecto(id, async () => {
      const p = await visible(id, yo, true);
      if (!editaProyecto(p, yo.empleadoId, yo.esAdmin)) throw fallar(403, "SIN_PERMISO", "Solo el líder, los miembros o un admin lo pueden archivar");
      if (p.archived) throw fallar(409, "YA_ARCHIVADO", "Este proyecto ya está archivado");
      p.archived = true;
      p.archivedAt = new Date().toISOString();
      await guardarIW(p, yo.prueba);
      return tableroVista(p, yo, await conectadosDe(p, yo));
    })),
    /** Desarchivar (13 nov): vuelve a las listas, en curso (si no, el proceso diario lo archivaría de nuevo). */
    desarchivar: (id: string, yo: Yo) => protegido(() => conBloqueoProyecto(id, async () => {
      const p = await visible(id, yo, true);
      if (!editaProyecto(p, yo.empleadoId, yo.esAdmin)) throw fallar(403, "SIN_PERMISO", "Solo el líder, los miembros o un admin lo pueden desarchivar");
      if (!p.archived) throw fallar(409, "NO_ARCHIVADO", "Este proyecto no está archivado");
      p.archived = false;
      delete p.archivedAt;
      delete p.completadoEn;
      if (p.status === "Completado") p.status = "En Progreso";
      await guardarIW(p, yo.prueba);
      return tableroVista(p, yo, await conectadosDe(p, yo));
    })),
    crear: (yo: Yo, b: TableroNuevo, datos: DatosCreacion) => protegido(async () => {
      if (!yo.empleadoId && !yo.esAdmin) throw fallar(403, "SIN_FICHA_INOOWORK", "Necesitas tu ficha de InooWork para crear proyectos");
      validar(validarTableroNuevo(b));
      const ids = [...new Set((b.miembros as string[] | undefined) ?? [])];
      const miembros = ids.length ? await datos.miembros(ids) : [];
      if (miembros.length !== ids.length) validar([{ campo: "miembros", mensaje: "Alguna de esas personas no tiene ficha en InooWork" }]);
      // 6 nov: ningún proyecto sin una persona de Inoo (quien lo crea sin ficha tiene que sumar a alguien).
      if (!yo.empleadoId && !miembros.length) validar([{ campo: "miembros", mensaje: "Agrega al menos a una persona de Inoo" }]);
      const p = nuevoProyecto(b, yo.empleadoId ? datos.lider : null, miembros, datos.departamento);
      if (datos.estructura) aplicarEstructura(p, datos.estructura);
      await crearIW(p, yo.prueba);
      return tableroVista(p, yo);
    }),
    /** 25 nov: lo que se guarda al hacer «Guardar como plantilla» (quien lo ve puede copiar su estructura). */
    estructura: (id: string, yo: Yo, conItems: boolean) => protegido(async () => estructuraDe(await visible(id, yo), conItems)),
    ver: (id: string, yo: Yo) => protegido(async () => {
      const p = await visible(id, yo);
      return tableroVista(p, yo, await conectadosDe(p, yo));
    }),
    /** Columnas (11 nov): la biblioteca de tipos de Monday. */
    crearColumna: (id: string, yo: Yo, b: CambioColumna) => cambiar(id, yo, (p) => {
      const r = agregarColumna(p, b);
      validar(r.errores);
    }),
    cambiarColumna: (id: string, colId: string, yo: Yo, b: CambioColumna) => cambiar(id, yo, (p) => {
      if (!columnasPersonalizadas(p).some((c) => c.id === colId)) throw fallar(404, "NO_ENCONTRADO", "No encontramos esa columna");
      validar(cambiarColumna(p, colId, b));
    }),
    borrarColumna: (id: string, colId: string, yo: Yo) => cambiar(id, yo, (p) => {
      const e = borrarColumna(p, colId);
      if (e) throw fallar(404, "NO_ENCONTRADO", e);
    }),
    /** Votar, iniciar o pausar el cronómetro, apretar el botón. */
    accion: (id: string, itemId: string, colId: string, yo: Yo) => cambiar(id, yo, (p) => {
      const e = accionColumna(p, itemId, colId, quienDe(yo));
      if (e) throw fallar(e.startsWith("No encontramos") ? 404 : 409, e.startsWith("No encontramos") ? "NO_ENCONTRADO" : "ACCION_NO_VALIDA", e);
    }),
    /** Para los archivos de una columna: aplica un cambio al dato del ítem (texto y lista de archivos). */
    cambiarDatoColumna: (id: string, itemId: string, colId: string, yo: Yo, fn: (dato: unknown) => { texto: string; dato: unknown }) => cambiar(id, yo, (p) => {
      // 20 nov: el destino puede ser un subítem, si la columna está habilitada para los subítems.
      const sub = (p.items ?? []).flatMap((x) => x.subitems ?? []).find((s) => s.id === itemId);
      const it = (sub ?? item(p, itemId)) as ItemIW;
      const col = columnasPersonalizadas(p).find((c) => c.id === colId);
      if (!col || col.type !== "file") throw fallar(404, "NO_ENCONTRADO", "No encontramos esa columna de archivos");
      if (sub && !columnasDeSubitems(p).includes(colId)) throw fallar(422, "VALIDACION", "Esa columna no está habilitada para los subítems");
      const r = fn(it[`${colId}__d`]);
      guardarValor(it, colId, r.texto, r.dato);
      marcarCambio(it, quienDe(yo));
    }),
    /** Importación de Monday (9 nov): crea el proyecto ya armado. */
    importar: (p: ProyectoIW, yo: Yo) => protegido(async () => {
      await crearIW(p, yo.prueba);
      return tableroVista(p, yo);
    }),
    /** Los ids de todos los proyectos que existen (sin borrar), de una sola lectura (13 nov: la importación masiva). */
    /**
     * 13 nov: el cliente de los tableros que vinieron de Monday sin cliente, sacado de su nombre (dominio/cliente-de-tablero).
     * `asegurar` da el nombre del cliente en el portal (y crea la ficha si hace falta). Sin `aplicar`, solo la vista previa.
     */
    clientesDeMonday: (o: { aplicar: boolean; prueba?: boolean; asegurar: (nombre: string, conFicha: boolean) => Promise<string> }) => protegido(async () => {
      const todos = structuredClone((await listarIW(o.prueba)).filter((p) => p.mondayId && !p.deleted && !p.clientName?.trim()));
      const mapa = clientesDeTableros(todos.map((p) => p.name));
      const activos = new Set(todos.filter((p) => !p.archived).map((p) => mapa.get(p.name)).filter((c): c is { tipo: "CLIENTE"; nombre: string } => c?.tipo === "CLIENTE").map((c) => c.nombre));
      const lista: { tableroId: string; tablero: string; archivado: boolean; cliente: string | null; conFicha: boolean }[] = [];
      const nombres = new Map<string, string>();
      for (const p of todos) {
        const c = mapa.get(p.name);
        const cliente = c?.tipo === "INTERNO" ? "Inoo" : c?.tipo === "CLIENTE" ? c.nombre : null;
        const conFicha = c?.tipo === "CLIENTE" && activos.has(c.nombre);
        let final = cliente;
        if (o.aplicar && cliente) {
          if (!nombres.has(cliente)) nombres.set(cliente, cliente === "Inoo" ? "Inoo" : await o.asegurar(cliente, conFicha));
          final = nombres.get(cliente)!;
          p.clientName = final;
          await guardarIW(p, o.prueba);
        }
        lista.push({ tableroId: p.id, tablero: p.name, archivado: !!p.archived, cliente: final, conFicha });
      }
      return {
        aplicado: o.aplicar, tableros: lista.length, internos: lista.filter((x) => x.cliente === "Inoo").length, sinCliente: lista.filter((x) => !x.cliente).length,
        clientesConFicha: [...new Set(lista.filter((x) => x.conFicha).map((x) => x.cliente!))].sort(),
        clientesSinFicha: [...new Set(lista.filter((x) => x.cliente && !x.conFicha && x.cliente !== "Inoo").map((x) => x.cliente!))].sort(),
        lista,
      };
    }),
    existentes: (yo: Yo) => protegido(async () => new Set((await listarIW(yo.prueba)).filter((p) => !p.deleted).map((p) => p.id))),
    /** ¿Sigue existiendo (y sin borrar) ese proyecto? Para no importar dos veces el mismo tablero. */
    existe: (id: string, yo: Yo) => protegido(async () => {
      const p = await obtenerIW(id, yo.prueba);
      return !!p && !p.deleted;
    }),
    /** Cliente y estado del proyecto (6 nov: «Completado» lo culmina y a los 14 días se archiva). */
    /**
     * `marcaId` y `servicioId` llegan ya revisados por la ruta (que son del mismo cliente); aquí solo se guardan.
     * Cambiar el cliente suelta la marca y el servicio, que eran del anterior.
     */
    cambiarProyecto: (id: string, yo: Yo, b: { cliente?: unknown; estado?: unknown; privado?: unknown; marcaId?: string | null; servicioId?: string | null; etiquetas?: unknown; carpetaId?: string | null; nombre?: unknown; descripcion?: unknown; columnasSubitems?: unknown; columnasOcultas?: unknown }) => cambiar(id, yo, (p) => {
      const errores: { campo: string; mensaje: string }[] = [];
      if (b.columnasSubitems !== undefined) errores.push(...validarColumnasSubitems(p, b.columnasSubitems));
      if (b.columnasOcultas !== undefined) errores.push(...validarColumnasOcultas(b.columnasOcultas));
      if ([b.cliente, b.estado, b.privado, b.marcaId, b.servicioId, b.etiquetas, b.carpetaId, b.nombre, b.descripcion, b.columnasSubitems, b.columnasOcultas].every((x) => x === undefined)) errores.push({ campo: "cliente", mensaje: "Di qué cambiar: nombre, descripción, cliente, estado, privado, marca, carpeta, servicio o etiquetas" });
      // 17 nov: el nombre y la descripción se editan desde el portal (la descripción con sus enlaces).
      if (b.nombre !== undefined && !(typeof b.nombre === "string" && b.nombre.trim().length >= 1 && b.nombre.trim().length <= 120)) errores.push({ campo: "nombre", mensaje: "Ponle un nombre (hasta 120 caracteres)" });
      if (b.descripcion !== undefined && !(typeof b.descripcion === "string" && b.descripcion.length <= 2000)) errores.push({ campo: "descripcion", mensaje: "La descripción es muy larga (hasta 2000 caracteres)" });
      const etiquetas = b.etiquetas === undefined ? undefined : limpiarEtiquetas(b.etiquetas);
      if (etiquetas === null) errores.push({ campo: "etiquetas", mensaje: `Hasta ${MAX_ETIQUETAS} etiquetas de hasta 30 caracteres` });
      if (b.privado !== undefined) {
        if (typeof b.privado !== "boolean") errores.push({ campo: "privado", mensaje: "Debe ser true o false" });
        else if (!(yo.empleadoId && p.leaderId === yo.empleadoId)) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto lo hace privado o lo vuelve a abrir");
      }
      const cliente = typeof b.cliente === "string" ? b.cliente.trim() : "";
      if (b.cliente !== undefined && !(cliente && cliente.length <= 120)) errores.push({ campo: "cliente", mensaje: "Escribe el nombre del cliente" });
      if (b.estado !== undefined && !ESTADOS_PROYECTO_IW.includes(b.estado as (typeof ESTADOS_PROYECTO_IW)[number])) errores.push({ campo: "estado", mensaje: `Usa uno de: ${ESTADOS_PROYECTO_IW.join(", ")}` });
      validar(errores);
      if (b.cliente !== undefined) p.clientName = cliente;
      if (b.estado !== undefined) aplicarEstadoProyecto(p, b.estado as string);
      if (b.privado === true) p.portalPrivado = true;
      else if (b.privado === false) delete p.portalPrivado;
      if (typeof b.nombre === "string") p.name = b.nombre.trim();
      if (typeof b.descripcion === "string") p.description = b.descripcion.trim();
      // Cambiar de cliente o de marca saca al proyecto de su carpeta (salvo que venga la nueva).
      if ((b.cliente !== undefined || b.marcaId !== undefined) && b.carpetaId === undefined) delete p.portalCarpetaId;
      if (b.carpetaId !== undefined) { if (b.carpetaId) p.portalCarpetaId = b.carpetaId; else delete p.portalCarpetaId; }
      if (b.cliente !== undefined && b.marcaId === undefined) { delete p.portalMarcaId; }
      if (b.cliente !== undefined && b.servicioId === undefined) { delete p.portalServicioId; }
      if (b.marcaId !== undefined) { if (b.marcaId) p.portalMarcaId = b.marcaId; else delete p.portalMarcaId; }
      if (b.servicioId !== undefined) { if (b.servicioId) p.portalServicioId = b.servicioId; else delete p.portalServicioId; }
      if (etiquetas) { if (etiquetas.length) p.portalEtiquetas = etiquetas; else delete p.portalEtiquetas; }
      if (Array.isArray(b.columnasSubitems)) { if (b.columnasSubitems.length) p.portalColumnasSubitems = b.columnasSubitems; else delete p.portalColumnasSubitems; }
      if (Array.isArray(b.columnasOcultas)) { if (b.columnasOcultas.length) p.portalColumnasOcultas = [...new Set(b.columnasOcultas)]; else delete p.portalColumnasOcultas; }
    }),
    /**
     * Proceso diario (6 nov): los proyectos «Completado» reciben su fecha de culminado si no la tienen (los que se
     * culminaron en InooWork) y, a los 14 días, se archivan como en InooWork (archived + archivedAt).
     */
    archivarCulminados: (hoy: string) => protegido(async () => {
      let fechados = 0;
      let archivados = 0;
      for (const p of structuredClone(await listarIW())) {
        if (p.archived || p.deleted || p.status !== "Completado") continue;
        if (!p.completadoEn) {
          p.completadoEn = hoy;
          fechados++;
        } else if (culminadoArchivado(p.completadoEn, hoy)) {
          p.archived = true;
          p.archivedAt = new Date(`${hoy}T12:00:00Z`).toISOString();
          archivados++;
        } else continue;
        await guardarIW(p);
      }
      return { fechados, archivados };
    }),
    // 13 nov: después de cada cambio corren las automatizaciones del tablero; los avisos los manda la API.
    crearItem: async (id: string, yo: Yo, b: CambioItem) => {
      let avisos: AvisoAutomatizacion[] = [];
      const t = await cambiar(id, yo, (p, con) => {
        validar(validarItem(b, p, true, con));
        const antes = estadosDe(p);
        aplicarItem(p, b, null, quienDe(yo), con);
        avisos = correrAutomatizaciones(p, antes, hoyLima(), quienDe(yo), con);
      });
      return t && { ...t, avisosAutomatizacion: avisos };
    },
    cambiarItem: async (id: string, itemId: string, yo: Yo, b: CambioItem) => {
      let avisos: AvisoAutomatizacion[] = [];
      const t = await cambiar(id, yo, (p, con) => {
        item(p, itemId);
        validar(validarItem(b, p, false, con, itemId));
        const antes = estadosDe(p);
        aplicarItem(p, b, itemId, quienDe(yo), con);
        avisos = correrAutomatizaciones(p, antes, hoyLima(), quienDe(yo), con);
      });
      return t && { ...t, avisosAutomatizacion: avisos };
    },
    /**
     * 16 nov (Ernesto: arrastrar y soltar): mueve un ítem antes de otro (o al final de un grupo). El orden es el del
     * arreglo de ítems de InooWork, así que InooWork lo ve igual.
     */
    moverItem: (id: string, itemId: string, yo: Yo, b: { grupoId?: unknown; antesDe?: unknown }) => cambiar(id, yo, (p) => {
      const it = item(p, itemId);
      const grupoId = typeof b.grupoId === "string" ? b.grupoId : it.groupId;
      if (!(p.groups ?? []).some((g) => g.id === grupoId)) validar([{ campo: "grupoId", mensaje: "Ese grupo no es de este proyecto" }]);
      const antes = b.antesDe === undefined || b.antesDe === null ? null : (p.items ?? []).find((x) => x.id === b.antesDe);
      if (b.antesDe !== undefined && b.antesDe !== null && (!antes || antes.id === itemId || antes.groupId !== grupoId)) validar([{ campo: "antesDe", mensaje: "Ese ítem no está en el grupo de destino" }]);
      const resto = (p.items ?? []).filter((x) => x.id !== itemId);
      it.groupId = grupoId;
      let i = antes ? resto.indexOf(antes) : -1;
      if (i < 0) {
        // Al final del grupo: después de su último ítem (o al final de todo si el grupo está vacío).
        const ultimo = resto.map((x) => x.groupId).lastIndexOf(grupoId);
        i = ultimo < 0 ? resto.length : ultimo + 1;
      }
      resto.splice(i, 0, it);
      p.items = resto;
      marcarCambio(it, quienDe(yo));
    }),
    crearAutomatizacion: (id: string, yo: Yo, b: { cuando?: unknown; hacer?: unknown; activa?: unknown }) => cambiar(id, yo, (p) => {
      validar(validarAutomatizacionTablero(b, p));
      const xs = automatizacionesDe(p);
      if (xs.length >= MAX_AUTOMATIZACIONES_TABLERO) validar([{ campo: "cuando", mensaje: `Hasta ${MAX_AUTOMATIZACIONES_TABLERO} automatizaciones por tablero` }]);
      const a: AutomatizacionTablero = {
        id: `auto-${crypto.randomUUID()}`, activa: b.activa !== false, cuando: b.cuando as AutomatizacionTablero["cuando"], hacer: b.hacer as AutomatizacionTablero["hacer"],
        creadaPor: yo.nombre ?? null, creadaEn: new Date().toISOString(),
      };
      p.portalAutomatizaciones = [...xs, a];
    }),
    cambiarAutomatizacion: (id: string, autoId: string, yo: Yo, b: { cuando?: unknown; hacer?: unknown; activa?: unknown }) => cambiar(id, yo, (p) => {
      const xs = automatizacionesDe(p);
      const a = xs.find((x) => x.id === autoId);
      if (!a) throw fallar(404, "NO_ENCONTRADO", "No encontramos esa automatización");
      validar(validarAutomatizacionTablero(b, p, true));
      p.portalAutomatizaciones = xs.map((x) => (x.id === autoId ? {
        ...x, ...(b.cuando !== undefined ? { cuando: b.cuando as AutomatizacionTablero["cuando"] } : {}), ...(b.hacer !== undefined ? { hacer: b.hacer as AutomatizacionTablero["hacer"] } : {}),
        ...(typeof b.activa === "boolean" ? { activa: b.activa } : {}),
      } : x));
    }),
    borrarAutomatizacion: (id: string, autoId: string, yo: Yo) => cambiar(id, yo, (p) => {
      const xs = automatizacionesDe(p);
      if (!xs.some((x) => x.id === autoId)) throw fallar(404, "NO_ENCONTRADO", "No encontramos esa automatización");
      p.portalAutomatizaciones = xs.filter((x) => x.id !== autoId);
    }),
    /**
     * Acciones en lote (12 nov), como en Monday: el mismo cambio a varios ítems (estado, responsable, prioridad, fecha,
     * grupo) o borrarlos, en un solo guardado en InooWork.
     */
    lote: async (id: string, yo: Yo, b: { ids?: unknown; cambio?: unknown; borrar?: unknown }) => {
      let avisos: AvisoAutomatizacion[] = [];
      const t = await cambiar(id, yo, (p, con) => {
      const ids = Array.isArray(b.ids) ? [...new Set(b.ids as unknown[])] : [];
      if (!ids.length || ids.length > 500 || ids.some((x) => typeof x !== "string")) validar([{ campo: "ids", mensaje: "Elige entre 1 y 500 ítems" }]);
      for (const x of ids as string[]) item(p, x);
      if (b.borrar === true) {
        p.items = (p.items ?? []).filter((x) => !(ids as string[]).includes(x.id));
        return;
      }
      const c = (b.cambio ?? {}) as CambioItem;
      if (typeof c !== "object" || c.nombre !== undefined || c.valores !== undefined) validar([{ campo: "cambio", mensaje: "En lote se cambia estado, responsable, prioridad, fecha o grupo" }]);
      if (!Object.keys(c).length) validar([{ campo: "cambio", mensaje: "Di qué cambiar" }]);
      validar(validarItem(c, p, false, con));
      const antes = estadosDe(p);
      for (const x of ids as string[]) aplicarItem(p, c, x, quienDe(yo), con);
      avisos = correrAutomatizaciones(p, antes, hoyLima(), quienDe(yo), con);
      });
      return t && { ...t, avisosAutomatizacion: avisos };
    },
    // 26 nov: borrar manda a la papelera del tablero (30 días); se restaura con «Deshacer», Ctrl+Z o desde la papelera.
    borrarItem: (id: string, itemId: string, yo: Yo) => cambiar(id, yo, (p) => {
      item(p, itemId);
      filaAPapelera(p, itemId, yo.nombre ?? null);
    }),
    crearSubitem: (id: string, itemId: string, yo: Yo, b: CambioItem) => cambiar(id, yo, (p) => {
      const it = item(p, itemId);
      validar(validarSubitem(b, p, true));
      aplicarSubitem(p, it, b, null);
    }),
    cambiarSubitem: (id: string, itemId: string, subId: string, yo: Yo, b: CambioItem) => cambiar(id, yo, (p) => {
      const it = item(p, itemId);
      if (!(it.subitems ?? []).some((s) => s.id === subId)) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese subítem");
      validar(validarSubitem(b, p, false));
      aplicarSubitem(p, it, b, subId);
    }),
    borrarSubitem: (id: string, itemId: string, subId: string, yo: Yo) => cambiar(id, yo, (p) => {
      item(p, itemId);
      subitemAPapelera(p, itemId, subId, yo.nombre ?? null);
    }),
    /** 26 nov (fusión completa): un grupo por etapa del servicio vinculado. */
    alinearConEtapas: (id: string, yo: Yo, etapas: EtapaParaGrupo[]) => cambiar(id, yo, (p) => {
      alinearGruposConEtapas(p, etapas);
    }),
    /** 26 nov: devolver una fila o un subítem de la papelera a su lugar. Cualquiera que edite el tablero. */
    restaurar: (id: string, entradaId: string, yo: Yo) => cambiar(id, yo, (p) => {
      const error = restaurarDePapelera(p, entradaId);
      if (error) throw fallar(409, "NO_SE_PUEDE_RESTAURAR", error);
    }),
    /**
     * 16 nov (Ernesto: «problemas al agregar personas»): antes solo se elegían al crear el tablero. Agrega a quien edita
     * (líder, miembro o admin); una persona quitada antes vuelve a quedar activa.
     */
    agregarMiembros: (id: string, yo: Yo, personas: PersonaIW[], permiso: unknown = "EDITOR") => cambiar(id, yo, (p) => {
      if (!personas.length) validar([{ campo: "usuarioIds", mensaje: "Elige al menos a una persona del equipo con ficha en InooWork" }]);
      if (!esPermiso(permiso)) validar([{ campo: "permiso", mensaje: "Usa LECTOR, COMENTADOR o EDITOR" }]);
      const hoy = new Date().toISOString().slice(0, 10);
      p.members ??= [];
      for (const x of personas) {
        if (x.id === p.leaderId) continue;
        const ya = p.members.find((m) => m.employeeId === x.id);
        if (ya) { ya.status = "active"; ya.name ||= x.nombre; } else p.members.push({ employeeId: x.id, name: x.nombre, avatar: "", addedAt: hoy, status: "active" });
        fijarPermiso(p, x.id, permiso as PermisoTablero);
      }
    }),
    /** 16 nov: cambiar el permiso de alguien (lector, comentador, editor). El líder o un admin; el líder siempre edita. */
    cambiarPermiso: (id: string, empleadoId: string, yo: Yo, permiso: unknown) => cambiar(id, yo, (p) => {
      if (!(yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId))) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto o un admin cambia los permisos");
      if (!esPermiso(permiso)) validar([{ campo: "permiso", mensaje: "Usa LECTOR, COMENTADOR o EDITOR" }]);
      if (empleadoId === p.leaderId) throw fallar(409, "ES_LIDER", "El líder siempre puede editar");
      if (!(p.members ?? []).some((m) => m.employeeId === empleadoId && (m.status ?? "active") === "active")) throw fallar(404, "NO_ENCONTRADO", "Esa persona no está en el proyecto");
      fijarPermiso(p, empleadoId, permiso as PermisoTablero);
    }),
    /**
     * 3 dic: pasar el liderazgo a otra persona del equipo que ya está en el proyecto. El líder o un admin. El líder
     * anterior se queda como editor (no pierde el acceso); en InooWork se ve el nuevo líder.
     */
    transferirLider: (id: string, empleadoId: unknown, yo: Yo) => cambiar(id, yo, (p) => {
      if (!(yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId))) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto o un admin pasa el liderazgo");
      if (typeof empleadoId !== "string" || !empleadoId) validar([{ campo: "empleadoId", mensaje: "Elige a la persona que será líder" }]);
      if (empleadoId === p.leaderId) throw fallar(409, "YA_ES_LIDER", "Esa persona ya es la líder del proyecto");
      const m = (p.members ?? []).find((x) => x.employeeId === empleadoId && (x.status ?? "active") === "active");
      if (!m || esIdInvitado(m.employeeId)) throw fallar(404, "NO_ENCONTRADO", "Primero agrega a esa persona del equipo al proyecto");
      const anterior = p.leaderId ? { employeeId: p.leaderId, name: p.leaderName || p.leaderId, avatar: p.leaderAvatar ?? "" } : null;
      p.leaderId = m.employeeId;
      p.leaderName = m.name || m.employeeId;
      p.leaderAvatar = m.avatar ?? "";
      p.members = (p.members ?? []).filter((x) => x.employeeId !== m.employeeId);
      fijarPermiso(p, m.employeeId, "EDITOR");
      if (anterior && !p.members.some((x) => x.employeeId === anterior.employeeId)) {
        p.members.push({ ...anterior, addedAt: new Date().toISOString().slice(0, 10), status: "active" });
      }
      if (anterior) fijarPermiso(p, anterior.employeeId, "EDITOR");
    }),
    /** 16 nov: el enlace para compartir de una audiencia; crearlo de nuevo reemplaza al anterior (deja de funcionar). */
    crearEnlace: (id: string, yo: Yo, b: { audiencia?: unknown; permiso?: unknown }) => cambiar(id, yo, (p) => {
      const errores: { campo: string; mensaje: string }[] = [];
      if (b.audiencia !== "EQUIPO" && b.audiencia !== "INVITADO") errores.push({ campo: "audiencia", mensaje: "Usa EQUIPO o INVITADO" });
      if (!esPermiso(b.permiso)) errores.push({ campo: "permiso", mensaje: "Usa LECTOR, COMENTADOR o EDITOR" });
      validar(errores);
      if (esIdInvitado(yo.empleadoId)) throw fallar(403, "SIN_PERMISO", "Solo el equipo de Inoo comparte los tableros");
      const e = nuevoEnlace(p, b.audiencia as "EQUIPO" | "INVITADO", b.permiso as PermisoTablero, yo.usuarioId ?? null);
      if (!tokenDe(p.id, e)) throw fallar(503, "SIN_SECRETO", "El portal no tiene configurada la firma de enlaces (SESION_SECRETO)");
    }),
    cambiarEnlace: (id: string, audiencia: string, yo: Yo, b: { permiso?: unknown; activo?: unknown }) => cambiar(id, yo, (p) => {
      if (esIdInvitado(yo.empleadoId)) throw fallar(403, "SIN_PERMISO", "Solo el equipo de Inoo comparte los tableros");
      const e = enlacesDe(p).find((x) => x.audiencia === audiencia);
      if (!e) throw fallar(404, "NO_ENCONTRADO", "Este tablero no tiene ese enlace");
      const errores: { campo: string; mensaje: string }[] = [];
      if (b.permiso !== undefined && !esPermiso(b.permiso)) errores.push({ campo: "permiso", mensaje: "Usa LECTOR, COMENTADOR o EDITOR" });
      if (b.activo !== undefined && typeof b.activo !== "boolean") errores.push({ campo: "activo", mensaje: "Debe ser true o false" });
      validar(errores);
      if (b.permiso !== undefined) e.permiso = b.permiso as PermisoTablero;
      if (b.activo !== undefined) e.activo = b.activo as boolean;
    }),
    /**
     * 16 nov: entrar con un enlace del equipo. Suma a quien lo abre con el permiso del enlace (si ya estaba, se queda con
     * el mayor de los dos). Un enlace apagado, reemplazado o con la firma mal no sirve.
     */
    unirse: (token: unknown, yo: Yo) => protegido(async () => {
      const t = leerToken(token);
      if (!t) throw fallar(404, "ENLACE_NO_VALIDO", "Este enlace ya no funciona: pídele uno nuevo a quien te lo mandó");
      return conBloqueoProyecto(t.proyectoId, async () => {
        const p = await obtenerIW(t.proyectoId, yo.prueba, true);
        const e = p && !p.deleted ? enlacesDe(p).find((x) => x.id === t.enlaceId) : undefined;
        if (!p || !e || !e.activo) throw fallar(404, "ENLACE_NO_VALIDO", "Este enlace ya no funciona: pídele uno nuevo a quien te lo mandó");
        // 17 nov: un invitado de afuera solo entra con el enlace de invitados; queda con el mayor de sus permisos.
        if (esIdInvitado(yo.empleadoId)) {
          if (e.audiencia !== "INVITADO") throw fallar(403, "SOLO_EQUIPO", "Este enlace es solo para el equipo de Inoo");
          const actual = permisoEn(p, yo.empleadoId, false);
          if (actual && mayorPermiso(actual, e.permiso) === actual) return { tableroId: p.id, permiso: actual };
          fijarInvitado(p, yo.usuarioId!, { nombre: yo.nombre ?? "Invitado", email: yo.email ?? "", permiso: e.permiso, desde: invitadosDe(p)[yo.usuarioId!]?.desde ?? new Date().toISOString() });
          await guardarIW(p, yo.prueba);
          return { tableroId: p.id, permiso: e.permiso };
        }
        // Alguien del equipo que abre el enlace de invitados entra igual, como con el del equipo.
        if (!yo.empleadoId) {
          if (yo.esAdmin) return { tableroId: p.id, permiso: "EDITOR" as PermisoTablero };
          throw fallar(409, "SIN_FICHA_INOOWORK", "Necesitas tu ficha de InooWork para entrar a los proyectos");
        }
        const actual = permisoEn(p, yo.empleadoId, false);
        if (actual && (p.leaderId === yo.empleadoId || mayorPermiso(actual, e.permiso) === actual)) return { tableroId: p.id, permiso: actual };
        p.members ??= [];
        const ya = p.members.find((m) => m.employeeId === yo.empleadoId);
        if (ya) ya.status = "active";
        else p.members.push({ employeeId: yo.empleadoId, name: yo.nombre ?? yo.empleadoId, avatar: "", addedAt: new Date().toISOString().slice(0, 10), status: "active" });
        fijarPermiso(p, yo.empleadoId, e.permiso);
        await guardarIW(p, yo.prueba);
        return { tableroId: p.id, permiso: e.permiso };
      });
    }),
    /** Quitar a alguien (16 nov): solo el líder o un admin, y nunca al líder. Sale de la lista y deja de ver el proyecto. */
    quitarMiembro: (id: string, empleadoId: string, yo: Yo) => cambiar(id, yo, (p) => {
      if (!(yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId))) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto o un admin puede quitar personas");
      if (empleadoId === p.leaderId) throw fallar(409, "ES_LIDER", "El líder no se puede quitar del proyecto");
      const m = (p.members ?? []).find((x) => x.employeeId === empleadoId && (x.status ?? "active") === "active");
      if (!m) throw fallar(404, "NO_ENCONTRADO", "Esa persona no está en el proyecto");
      p.members = (p.members ?? []).filter((x) => x.employeeId !== empleadoId);
    }),
    /**
     * 17 nov: lo que dice un enlace de invitados antes de entrar (el nombre del tablero y el permiso), para la pantalla
     * de registro. Solo con un enlace de invitados válido y prendido.
     */
    enlaceInvitado: (token: unknown, prueba?: boolean) => protegido(async () => {
      const t = leerToken(token);
      const p = t ? await obtenerIW(t.proyectoId, prueba) : null;
      const e = p && !p.deleted ? enlacesDe(p).find((x) => x.id === t!.enlaceId) : undefined;
      if (!p || !e || !e.activo || e.audiencia !== "INVITADO") throw fallar(404, "ENLACE_NO_VALIDO", "Este enlace ya no funciona: pídele uno nuevo a quien te lo mandó");
      return { tablero: p.name, permiso: e.permiso };
    }),
    /**
     * 26 nov: agregar por correo a alguien de afuera que ya tiene cuenta (un cliente, un invitado). Si ya estaba, se
     * cambia su permiso. El líder o un admin.
     */
    invitar: (id: string, yo: Yo, x: { usuarioId: string; nombre: string; email: string }, permiso: unknown) => cambiar(id, yo, (p) => {
      if (!(yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId))) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto o un admin invita personas");
      if (!esPermiso(permiso)) validar([{ campo: "permiso", mensaje: "Usa LECTOR, COMENTADOR o EDITOR" }]);
      fijarInvitado(p, x.usuarioId, { nombre: x.nombre, email: x.email, permiso: permiso as PermisoTablero, desde: invitadosDe(p)[x.usuarioId]?.desde ?? new Date().toISOString() });
    }),
    /** 17 nov: el permiso de un invitado de afuera. El líder o un admin, como con las personas del equipo. */
    cambiarInvitado: (id: string, usuarioId: string, yo: Yo, permiso: unknown) => cambiar(id, yo, (p) => {
      if (!(yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId))) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto o un admin cambia los permisos");
      if (!esPermiso(permiso)) validar([{ campo: "permiso", mensaje: "Usa LECTOR, COMENTADOR o EDITOR" }]);
      const x = invitadosDe(p)[usuarioId];
      if (!x) throw fallar(404, "NO_ENCONTRADO", "Esa persona no está invitada a este proyecto");
      fijarInvitado(p, usuarioId, { ...x, permiso: permiso as PermisoTablero });
    }),
    /** 17 nov: sacar a un invitado de afuera. Deja de ver el tablero al instante (su cuenta sigue, sin tableros). */
    quitarInvitado: (id: string, usuarioId: string, yo: Yo) => cambiar(id, yo, (p) => {
      if (!(yo.esAdmin || (!!yo.empleadoId && p.leaderId === yo.empleadoId))) throw fallar(403, "SIN_PERMISO", "Solo el líder del proyecto o un admin puede quitar personas");
      if (!invitadosDe(p)[usuarioId]) throw fallar(404, "NO_ENCONTRADO", "Esa persona no está invitada a este proyecto");
      quitarInvitado(p, usuarioId);
    }),
    /** Quiénes faltan (16 nov): de una lista de candidatos, los que no están ya en el proyecto. */
    sinEstar: <C extends { empleado: string }>(id: string, yo: Yo, candidatos: C[]) => protegido(async () => {
      const p = await visible(id, yo);
      const ya = new Set(personasDelProyecto(p).map((x) => x.id));
      return candidatos.filter((c) => !ya.has(c.empleado));
    }),
    /** 30 nov (Arleth): copiar un grupo con sus filas, justo debajo. Sin archivos ni comentarios. */
    duplicarGrupo: (id: string, grupoId: string, yo: Yo, b: { nombre?: unknown; conDatos?: unknown }) => cambiar(id, yo, (p) => {
      const g = (p.groups ?? []).find((x) => x.id === grupoId);
      if (!g) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese grupo");
      const nombre = b.nombre === undefined ? nombreDuplicado(g.name) : b.nombre;
      validar(validarGrupo({ nombre }, true));
      if (b.conDatos !== undefined && typeof b.conDatos !== "boolean") validar([{ campo: "conDatos", mensaje: "Di si se copian también los datos de las filas" }]);
      duplicarGrupo(p, grupoId, { nombre: nombre as string, conDatos: b.conDatos === true }, quienDe(yo));
    }),
    crearGrupo: (id: string, yo: Yo, b: { nombre?: unknown; color?: unknown }) => cambiar(id, yo, (p) => {
      validar(validarGrupo(b, true));
      aplicarGrupo(p, b, null);
    }),
    /** 2 dic (Ernesto): el orden queda en el arreglo de grupos de InooWork, así que la app y el celular lo ven igual. */
    moverGrupo: (id: string, grupoId: string, yo: Yo, b: { antesDe?: unknown }) => cambiar(id, yo, (p) => {
      if (!(p.groups ?? []).some((g) => g.id === grupoId)) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese grupo");
      const antesDe = b.antesDe === undefined ? null : b.antesDe;
      if (antesDe !== null && (typeof antesDe !== "string" || antesDe === grupoId || !(p.groups ?? []).some((g) => g.id === antesDe))) {
        validar([{ campo: "antesDe", mensaje: "Ese grupo no está en el proyecto" }]);
      }
      reordenarGrupo(p, grupoId, antesDe as string | null);
    }),
    cambiarGrupo: (id: string, grupoId: string, yo: Yo, b: { nombre?: unknown; color?: unknown }) => cambiar(id, yo, (p) => {
      if (!(p.groups ?? []).some((g) => g.id === grupoId)) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese grupo");
      validar(validarGrupo(b, false));
      aplicarGrupo(p, b, grupoId);
    }),
    borrarGrupo: (id: string, grupoId: string, yo: Yo) => cambiar(id, yo, (p) => {
      if (!(p.groups ?? []).some((g) => g.id === grupoId)) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese grupo");
      const error = borrarGrupo(p, grupoId);
      if (error) throw fallar(409, "ULTIMO_GRUPO", error);
    }),
  };
}
