/**
 * MCP remoto del portal (26 nov 2026, pedido de Alonso): Claude, Grok u otra IA trabajan en el portal como la persona
 * que lo conectó (OAuth, oauth-mcp.ts). Solo el equipo. Cada herramienta llama a la API del portal con la sesión de
 * esa persona, así que ve y cambia exactamente lo mismo que ella. Habla JSON-RPC por HTTP (Streamable HTTP, sin SSE).
 */

export type Llamar = (metodo: "GET" | "POST" | "PATCH", ruta: string, cuerpo?: unknown) => Promise<{ status: number; json: unknown }>;

const VERSION_PROTOCOLO = "2025-06-18";
const MAX_TEXTO = 60_000;
const enc = encodeURIComponent;
const texto = (descripcion: string) => ({ type: "string", description: descripcion });

interface Herramienta {
  name: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, unknown>; required?: string[] };
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean };
  run: (a: Record<string, unknown>, llamar: Llamar) => Promise<unknown>;
}

class FalloPortal extends Error {}
async function pedir(llamar: Llamar, metodo: "GET" | "POST" | "PATCH", ruta: string, cuerpo?: unknown) {
  const r = await llamar(metodo, ruta, cuerpo);
  if (r.status >= 400) {
    const j = (r.json ?? {}) as { title?: string; titulo?: string; errores?: { campo: string; mensaje: string }[] };
    throw new FalloPortal([j.title ?? j.titulo ?? `El portal respondió ${r.status}`, ...(j.errores ?? []).map((e) => `${e.campo}: ${e.mensaje}`)].join(" · "));
  }
  return r.json;
}

type Tablero = {
  id: string; nombre: string; cliente: string | null; estado: string | null; servicioId: string | null;
  grupos: { id: string; nombre: string; etapaId?: string | null }[];
  personas: { id: string; nombre: string }[];
  columnas: { id: string; nombre: string; tipo: string }[];
  items: {
    id: string; nombre: string; estado: string; grupoId: string; fecha: string | null; vencido: boolean; responsable: { id: string; nombre: string } | null; notas: string;
    valores?: Record<string, string | number>; datos?: Record<string, unknown>;
    subitems: { id: string; nombre: string; estado: string }[];
  }[];
};

/** 2 dic (Ernesto): las columnas personalizadas de una fila, por su nombre, y sus archivos (con el id para leer sus comentarios). */
function columnasDe(t: Tablero, i: Tablero["items"][number]) {
  const columnas: Record<string, string | number> = {};
  const archivos: { id: string; nombre: string; version: number; columna: string }[] = [];
  for (const c of t.columnas ?? []) {
    if (c.tipo === "file") {
      const xs = (i.datos?.[c.id] ?? []) as { id?: string; nombre?: string; version?: number }[];
      if (Array.isArray(xs)) for (const a of xs) if (a?.id) archivos.push({ id: a.id, nombre: a.nombre ?? "archivo", version: a.version ?? 1, columna: c.nombre });
      continue;
    }
    const v = i.valores?.[c.id];
    if (v !== undefined && v !== "") columnas[c.nombre] = v;
  }
  return { ...(Object.keys(columnas).length ? { columnas } : {}), ...(archivos.length ? { archivos } : {}) };
}

/** Un tablero en corto: lo que una IA necesita para entenderlo y actuar (sin columnas ni configuración). */
function resumenTablero(t: Tablero) {
  return {
    id: t.id, nombre: t.nombre, cliente: t.cliente, estado: t.estado, compartidoConCliente: !!t.servicioId,
    personas: t.personas.map((p) => ({ id: p.id, nombre: p.nombre })),
    grupos: t.grupos.map((g) => ({
      id: g.id, nombre: g.nombre,
      filas: t.items.filter((i) => i.grupoId === g.id).map((i) => ({
        id: i.id, nombre: i.nombre, estado: i.estado, responsable: i.responsable?.nombre ?? null, fecha: i.fecha, vencida: i.vencido,
        ...(i.notas ? { notas: i.notas.slice(0, 300) } : {}),
        ...columnasDe(t, i),
        ...(i.subitems.length ? { subitems: i.subitems.map((s) => ({ id: s.id, nombre: s.nombre, estado: s.estado })) } : {}),
      })),
    })),
  };
}

const ESTADOS = ["Sin Iniciar", "En Progreso", "En Revisión", "Completado", "Soporte Continuo", "Bloqueado"];

export const HERRAMIENTAS: Herramienta[] = [
  {
    name: "mi_panel",
    description: "Mi panel: quién soy, mis pendientes (con los vencidos) y los proyectos que llevo, con su avance.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    run: (_a, l) => pedir(l, "GET", "/panel/colaborador"),
  },
  {
    name: "mi_trabajo",
    description: "Todo lo que tengo asignado en los tableros de proyectos (filas y subítems), con estado y fecha.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    run: (_a, l) => pedir(l, "GET", "/mi-trabajo"),
  },
  {
    name: "proyectos",
    description: "Los proyectos (tableros) que puedo ver: id, nombre, cliente, estado y avance. Opcional: texto para filtrar por nombre o cliente.",
    inputSchema: { type: "object", properties: { q: texto("Texto a buscar en el nombre o el cliente") } },
    annotations: { readOnlyHint: true },
    run: async (a, l) => {
      const r = (await pedir(l, "GET", "/tableros")) as { datos: { id: string; nombre: string; cliente: string | null; estado: string | null; items: { total: number; completados: number; vencidos: number } }[] };
      const q = typeof a.q === "string" ? a.q.trim().toLowerCase() : "";
      return r.datos
        .filter((t) => !q || `${t.nombre} ${t.cliente ?? ""}`.toLowerCase().includes(q))
        .map((t) => ({ id: t.id, nombre: t.nombre, cliente: t.cliente, estado: t.estado, filas: t.items.total, completadas: t.items.completados, vencidas: t.items.vencidos }));
    },
  },
  {
    name: "proyecto",
    description: "Un proyecto (tablero) con sus grupos y filas: estado, responsable, fecha, columnas personalizadas (por nombre), archivos y subítems. Usa los ids que devuelve para crear o cambiar filas o leer los comentarios de un archivo.",
    inputSchema: { type: "object", properties: { proyectoId: texto("Id del proyecto (de «proyectos»)") }, required: ["proyectoId"] },
    annotations: { readOnlyHint: true },
    run: async (a, l) => resumenTablero((await pedir(l, "GET", `/tableros/${enc(String(a.proyectoId))}`)) as Tablero),
  },
  {
    name: "comentarios_archivo",
    description: "Los comentarios de un archivo de una fila (diseños, videos), con su versión y, si los hay, el punto marcado sobre la imagen (x, y en %) o el segundo del video. El id del archivo sale de «proyecto» (archivos de cada fila).",
    inputSchema: { type: "object", properties: { proyectoId: texto("Id del proyecto"), archivoId: texto("Id del archivo") }, required: ["proyectoId", "archivoId"] },
    annotations: { readOnlyHint: true },
    run: (a, l) => pedir(l, "GET", `/tableros/${enc(String(a.proyectoId))}/archivos/${enc(String(a.archivoId))}/comentarios`),
  },
  {
    name: "conversacion_fila",
    description: "Las actualizaciones y comentarios de una fila de un proyecto.",
    inputSchema: { type: "object", properties: { proyectoId: texto("Id del proyecto"), filaId: texto("Id de la fila") }, required: ["proyectoId", "filaId"] },
    annotations: { readOnlyHint: true },
    run: (a, l) => pedir(l, "GET", `/tableros/${enc(String(a.proyectoId))}/items/${enc(String(a.filaId))}/actualizaciones`),
  },
  {
    name: "crear_fila",
    description: `Crea una fila en un proyecto. Opcional: grupoId (si no, el primer grupo), estado (${ESTADOS.join(", ")}), fecha (AAAA-MM-DD), responsableId (id de una persona del proyecto) y notas.`,
    inputSchema: {
      type: "object",
      properties: { proyectoId: texto("Id del proyecto"), nombre: texto("Nombre de la fila"), grupoId: texto("Id del grupo"), estado: { type: "string", enum: ESTADOS }, fecha: texto("Fecha límite AAAA-MM-DD"), responsableId: texto("Id de una persona del proyecto"), notas: texto("Descripción") },
      required: ["proyectoId", "nombre"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    run: async (a, l) => {
      const { proyectoId, ...b } = a;
      const ruta = `/tableros/${enc(String(proyectoId))}`;
      if (!b.grupoId) b.grupoId = ((await pedir(l, "GET", ruta)) as Tablero).grupos[0]?.id;
      return resumenTablero((await pedir(l, "POST", `${ruta}/items`, b)) as Tablero);
    },
  },
  {
    name: "cambiar_fila",
    description: `Cambia una fila: nombre, estado (${ESTADOS.join(", ")}), fecha (AAAA-MM-DD o null), responsableId (o null), notas, grupoId (moverla de grupo) o columnas personalizadas por su nombre (p. ej. {"Aprobación Marketing (grilla)": "Aprobado"}; para un estado o etiqueta, una de sus opciones). Solo manda lo que cambia.`,
    inputSchema: {
      type: "object",
      properties: {
        proyectoId: texto("Id del proyecto"), filaId: texto("Id de la fila"), nombre: { type: "string" }, estado: { type: "string", enum: ESTADOS }, fecha: { type: ["string", "null"] },
        responsableId: { type: ["string", "null"] }, notas: { type: "string" }, grupoId: { type: "string" },
        columnas: { type: "object", additionalProperties: true, description: "Columnas personalizadas por su nombre (como las devuelve «proyecto»), con su valor nuevo o null para vaciar" },
      },
      required: ["proyectoId", "filaId"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    run: async (a, l) => {
      const { proyectoId, filaId, columnas, ...b } = a;
      const ruta = `/tableros/${enc(String(proyectoId))}`;
      // 2 dic (Ernesto): las columnas personalizadas se nombran como se ven; aquí se pasan a su id.
      if (columnas && typeof columnas === "object" && Object.keys(columnas).length) {
        const t = (await pedir(l, "GET", ruta)) as Tablero;
        const valores: Record<string, unknown> = {};
        for (const [nombre, v] of Object.entries(columnas as Record<string, unknown>)) {
          const c = (t.columnas ?? []).find((x) => x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
          if (!c) throw new FalloPortal(`No hay una columna «${nombre}» en este proyecto. Las que hay: ${(t.columnas ?? []).filter((x) => x.tipo !== "file").map((x) => x.nombre).join(", ")}`);
          if (c.tipo === "file") throw new FalloPortal(`«${c.nombre}» es de archivos: se suben desde el portal`);
          valores[c.id] = v;
        }
        (b as Record<string, unknown>).valores = valores;
      }
      return resumenTablero((await pedir(l, "PATCH", `${ruta}/items/${enc(String(filaId))}`, b)) as Tablero);
    },
  },
  {
    name: "comentar_fila",
    description: "Escribe una actualización (comentario) en una fila. Le llega a quienes siguen la fila.",
    inputSchema: { type: "object", properties: { proyectoId: texto("Id del proyecto"), filaId: texto("Id de la fila"), texto: texto("El comentario") }, required: ["proyectoId", "filaId", "texto"] },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    run: (a, l) => pedir(l, "POST", `/tableros/${enc(String(a.proyectoId))}/items/${enc(String(a.filaId))}/actualizaciones`, { texto: a.texto }),
  },
  {
    name: "clientes",
    description: "Los clientes (marcas) que puedo ver. Opcional: texto para filtrar por nombre.",
    inputSchema: { type: "object", properties: { q: texto("Texto a buscar en el nombre") } },
    annotations: { readOnlyHint: true },
    run: async (a, l) => {
      const r = (await pedir(l, "GET", "/clientes?limite=100")) as { datos: { id: string; nombre: string }[] };
      const q = typeof a.q === "string" ? a.q.trim().toLowerCase() : "";
      return r.datos.filter((c) => !q || c.nombre.toLowerCase().includes(q));
    },
  },
  {
    name: "cliente",
    description: "La ficha de un cliente: datos, responsables y sus proyectos.",
    inputSchema: { type: "object", properties: { clienteId: texto("Id del cliente (de «clientes»)") }, required: ["clienteId"] },
    annotations: { readOnlyHint: true },
    run: (a, l) => pedir(l, "GET", `/clientes/${enc(String(a.clienteId))}`),
  },
  {
    name: "requerimientos_cliente",
    description: "Lo que se le pidió a un cliente (formularios, accesos, archivos), con estado y vencimiento.",
    inputSchema: { type: "object", properties: { clienteId: texto("Id del cliente") }, required: ["clienteId"] },
    annotations: { readOnlyHint: true },
    run: (a, l) => pedir(l, "GET", `/clientes/${enc(String(a.clienteId))}/requerimientos`),
  },
  {
    name: "servicio_cliente",
    description: "Lo que ve el cliente de un proyecto compartido: etapas con fechas y estado, reuniones y entregables. El id es servicioContratadoId.",
    inputSchema: { type: "object", properties: { servicioContratadoId: texto("Id del servicio del cliente") }, required: ["servicioContratadoId"] },
    annotations: { readOnlyHint: true },
    run: (a, l) => pedir(l, "GET", `/servicios-contratados/${enc(String(a.servicioContratadoId))}`),
  },
  {
    name: "buscar",
    description: "Busca en el portal (clientes, proyectos, filas) por texto.",
    inputSchema: { type: "object", properties: { q: texto("Qué buscar") }, required: ["q"] },
    annotations: { readOnlyHint: true },
    run: (a, l) => pedir(l, "GET", `/buscar?q=${enc(String(a.q))}`),
  },
];

// Herramientas de identidad: solo en conexiones compartidas (una conexión que puede «ser» varias personas).
const HERRAMIENTAS_IDENTIDAD = [
  {
    name: "identidades",
    description: "Con quién puede actuar esta conexión compartida: las personas inscritas (aprobadas y pendientes) y quién está activa ahora. Úsala antes de escribir.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "entrar_como",
    description: "Elige como quién actúa la IA de aquí en adelante. Debe ser una persona inscrita y aprobada (ver «identidades»). Es obligatorio antes de crear, cambiar o comentar filas.",
    inputSchema: { type: "object", properties: { usuario: texto("Id (o nombre) de la persona, de «identidades»") }, required: ["usuario"] },
  },
];

export interface MiembroMcp { id: string; nombre: string; estado: "PENDIENTE" | "APROBADO"; esDueno: boolean }
/**
 * El contexto de identidad de una conexión. `legacy` = token viejo de un solo usuario (un `llamar` fijo, sin
 * elegir). `compartida` = conexión que puede ser varias personas: lee quién está activa y acuña la llamada por
 * identidad. Las lecturas caen al dueño; las escrituras exigen `entrar_como`.
 */
export type CtxMcp =
  | { modo: "legacy"; llamar: Llamar }
  | {
      modo: "compartida";
      dueno: string;
      miembros: MiembroMcp[];
      activa: string | null;
      setActiva: (usuarioId: string) => void;
      llamarPara: (usuarioId: string) => Llamar;
    };

const respuesta = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id, result });
const error = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });
const errorTool = (id: unknown, texto: string) => respuesta(id, { content: [{ type: "text", text: texto }], isError: true });
const aprobadosDe = (ctx: Extract<CtxMcp, { modo: "compartida" }>) => ctx.miembros.filter((m) => m.estado === "APROBADO");
const listaAprobados = (ctx: Extract<CtxMcp, { modo: "compartida" }>) => aprobadosDe(ctx).map((m) => `${m.nombre} (${m.id})`).join(", ") || "(nadie aprobado aún)";

/** El `llamar` para una herramienta, según la identidad activa. Devuelve un error de texto si falta elegir. */
function llamarDe(ctx: CtxMcp, esEscritura: boolean): { llamar: Llamar } | { error: string } {
  if (ctx.modo === "legacy") return { llamar: ctx.llamar };
  const activa = ctx.activa && aprobadosDe(ctx).some((m) => m.id === ctx.activa) ? ctx.activa : null;
  if (esEscritura && !activa) return { error: `Primero elige con quién actuar: usa «entrar_como». Puedes actuar como: ${listaAprobados(ctx)}` };
  return { llamar: ctx.llamarPara(activa ?? ctx.dueno) };
}

const INSTRUCCIONES_LEGACY = "Trabajas en el portal de Inoo como la persona que te conectó: ves y cambias lo mismo que ella. Antes de crear o cambiar filas, revisa el proyecto con «proyecto» para usar los ids correctos.";
const INSTRUCCIONES_COMPARTIDA = "Esta es una conexión compartida: puede actuar como varias personas del equipo. Llama «identidades» para ver quién, y «entrar_como» para elegir con quién actúas. Las lecturas, si no elegiste, usan al dueño; para crear, cambiar o comentar filas DEBES elegir antes con «entrar_como». Confirma con la persona como quién va cada cambio. Antes de crear o cambiar filas, revisa el proyecto con «proyecto» para usar los ids correctos.";

/** Atiende un mensaje JSON-RPC (o un lote). Las notificaciones no llevan respuesta (null). */
export async function atenderMcp(mensaje: unknown, ctx: CtxMcp): Promise<unknown> {
  if (Array.isArray(mensaje)) {
    const xs = (await Promise.all(mensaje.map((m) => atenderMcp(m, ctx)))).filter((x) => x !== null);
    return xs.length ? xs : null;
  }
  const m = (mensaje ?? {}) as { id?: unknown; method?: unknown; params?: { name?: unknown; arguments?: unknown; protocolVersion?: unknown } };
  const id = m.id;
  if (typeof m.method !== "string") return error(id ?? null, -32600, "Mensaje inválido");
  if (id === undefined) return null; // notificación (p. ej. notifications/initialized)
  switch (m.method) {
    case "initialize":
      return respuesta(id, {
        protocolVersion: typeof m.params?.protocolVersion === "string" ? m.params.protocolVersion : VERSION_PROTOCOLO,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "portal-inoo", title: "Portal Inoo", version: "1.0.0" },
        instructions: ctx.modo === "compartida" ? INSTRUCCIONES_COMPARTIDA : INSTRUCCIONES_LEGACY,
      });
    case "ping":
      return respuesta(id, {});
    case "tools/list": {
      const extra = ctx.modo === "compartida" ? HERRAMIENTAS_IDENTIDAD : [];
      return respuesta(id, { tools: [...extra, ...HERRAMIENTAS.map(({ run: _r, ...h }) => h)] });
    }
    case "tools/call": {
      const nombre = m.params?.name;
      const args = (m.params?.arguments && typeof m.params.arguments === "object" ? m.params.arguments : {}) as Record<string, unknown>;
      // Herramientas de identidad (solo conexión compartida).
      if (nombre === "identidades" || nombre === "entrar_como") {
        if (ctx.modo !== "compartida") return error(id, -32602, `No existe la herramienta «${String(nombre)}»`);
        if (nombre === "identidades") {
          const activa = ctx.activa && aprobadosDe(ctx).some((x) => x.id === ctx.activa) ? ctx.activa : null;
          const datos = { activa: activa ?? null, porDefecto: ctx.dueno, personas: ctx.miembros.map((x) => ({ id: x.id, nombre: x.nombre, estado: x.estado, esDueno: x.esDueno, aprobada: x.estado === "APROBADO" })) };
          return respuesta(id, { content: [{ type: "text", text: JSON.stringify(datos) }] });
        }
        const arg = String(args.usuario ?? "").trim();
        const elegido = aprobadosDe(ctx).find((x) => x.id === arg) ?? aprobadosDe(ctx).find((x) => x.nombre.toLowerCase() === arg.toLowerCase());
        if (!elegido) {
          const pend = ctx.miembros.find((x) => x.estado === "PENDIENTE" && (x.id === arg || x.nombre.toLowerCase() === arg.toLowerCase()));
          const porque = pend ? `${pend.nombre} todavía no aprueba esta conexión.` : "Esa persona no está inscrita en esta conexión.";
          return errorTool(id, `${porque} Puedes actuar como: ${listaAprobados(ctx)}`);
        }
        ctx.setActiva(elegido.id);
        return respuesta(id, { content: [{ type: "text", text: `Listo: ahora actúas como ${elegido.nombre}.` }] });
      }
      const h = HERRAMIENTAS.find((x) => x.name === nombre);
      if (!h) return error(id, -32602, `No existe la herramienta «${String(nombre)}»`);
      const sel = llamarDe(ctx, h.annotations?.readOnlyHint !== true);
      if ("error" in sel) return errorTool(id, sel.error);
      try {
        let t = JSON.stringify(await h.run(args, sel.llamar));
        if (t.length > MAX_TEXTO) t = `${t.slice(0, MAX_TEXTO)}… (recortado: pide algo más específico)`;
        return respuesta(id, { content: [{ type: "text", text: t }] });
      } catch (e) {
        return respuesta(id, { content: [{ type: "text", text: e instanceof FalloPortal ? e.message : "No se pudo completar" }], isError: true });
      }
    }
    default:
      return error(id, -32601, `Método no soportado: ${m.method}`);
  }
}
