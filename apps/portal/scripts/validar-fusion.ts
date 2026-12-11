/**
 * Comprueba que la importación InooWork → portal cuadra: cuenta en users.db (SQLite, solo lectura)
 * y en Postgres, imprime origen contra destino y termina con código 1 si algo no cuadra.
 *
 *   npm run validar-fusion -- /ruta/users.db
 *   INOOWORK_USERS_DB=/ruta/users.db npm run validar-fusion
 *   npm run validar-fusion -- --json /ruta/users.db
 *
 * Postgres: DATABASE_URL en el entorno (la misma del portal). No hay claves en este archivo.
 * No lee .env. No imprime filas, contraseñas ni la cadena de conexión.
 *
 * Referencia del 3 dic 2026, solo para orientar la lectura (no es un umbral ni está codificada):
 * 23 empleados, 30 usuarios, 10 áreas, 415 solicitudes (229 horas extra, 94 permisos, 35 canjes,
 * 24 remoto, 18 otras, 11 médicas, 3 vacaciones), 2334 marcaciones, 355 proyectos, 803 avisos.
 * Esas siete clases suman 414; la fila «sin tipo del plan» recoge el resto. En InooWork existe
 * además el tipo `tardanza` (entrada tardía), que el formulario del plan no lista aparte.
 *
 * Esquema SQLite, leído de EquipoTI-Inoo/AppInoo backend/server.js:
 *   users(id, username, password, employee_id, created_at)
 *   areas(id, name)
 *   employees, requests, attendance, projects, notifications, surveys, files: (id, data JSON)
 * Las solicitudes viven en el JSON: category overtime | redemption | justification,
 * type overtime | permission | redemption | remote_work | medical | vacation | other | tardanza.
 */
import { existsSync, statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

/** Una consulta que devuelve una fila con la columna numérica `n`. */
export interface LectorConteo {
  prepare(sql: string): { get(): unknown };
}

export interface ConteoEntrada {
  clave: string;
  etiqueta: string;
  origen: number;
  destino: number | null;
  /** Cuántas unidades de |destino − origen| se aceptan. 0 salvo una regla escrita. */
  tolerancia?: number;
  /** El plan dice que estos registros no se pasan. No hacen fallar el proceso. */
  noSePasa?: boolean;
  motivo?: string;
  errorDestino?: string;
}

export interface FilaInforme {
  clave: string;
  etiqueta: string;
  origen: number;
  destino: number | null;
  diferencia: number | null;
  cuadra: boolean;
  noSePasa: boolean;
  tolerancia: number;
  motivo?: string;
  errorDestino?: string;
}

export interface Informe {
  cuadra: boolean;
  filas: FilaInforme[];
}

interface Definicion {
  clave: string;
  etiqueta: string;
  origenSql: string;
  /** null: no se consulta Postgres. El plan dice que no se pasan. */
  destinoSql: string | null;
  tolerancia?: number;
  noSePasa?: boolean;
  motivo?: string;
}

function ident(nombre: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(nombre)) throw new Error(`Nombre de tabla o columna inválido: ${nombre}`);
  return nombre;
}

function literalTipo(valor: string): string {
  if (!/^[A-Z][A-Z0-9_]*$/.test(valor)) throw new Error(`Valor de tipo inválido: ${valor}`);
  return `'${valor}'`;
}

// ---------------------------------------------------------------------------
// Mapa de destino. Editar aquí cuando las migraciones de Claude confirmen nombres.
// Proyectos: tabla real de la 0080 (PR #4). El resto de tablas de RRHH aún no existe.
// ---------------------------------------------------------------------------

/**
 * TODO(Claude): las fichas pueden seguir en `usuario` (migración 0036, columna
 * inoowork_empleado_id) o pasar a una tabla `persona`. Hoy se cuentan las de equipo
 * que no son de prueba y tienen id de empleado de InooWork.
 */
const SQL_PERSONAS =
  "SELECT COUNT(*)::int AS n FROM usuario WHERE tipo = 'EQUIPO' AND NOT es_prueba AND inoowork_empleado_id IS NOT NULL";

/**
 * TODO(Claude): el import del PR #4 no inserta las filas de `users`; copia la clave
 * sobre el usuario de equipo ya enlazado (por inoowork_empleado_id o inoowork_usuario).
 * Este conteo es esa población. Si las 30 cuentas (incluidas las que no tienen ficha)
 * deben existir como filas propias, cambia el WHERE.
 */
const SQL_USUARIOS =
  "SELECT COUNT(*)::int AS n FROM usuario WHERE tipo = 'EQUIPO' AND NOT es_prueba AND (inoowork_empleado_id IS NOT NULL OR inoowork_usuario IS NOT NULL)";

/**
 * TODO(Claude): confirmar la tabla. El enum `area_equipo` (0033) solo tiene 6 valores y
 * pliega las 10 áreas de InooWork (Finanzas, Operaciones, RRHH y Ventas no son filas).
 * El plan pide las 10, así que lo probable es una tabla nueva `area`. Mientras no exista,
 * la fila falla con «no existe» en vez de comparar contra el enum.
 */
const SQL_AREAS = `SELECT COUNT(*)::int AS n FROM ${ident("area")}`;

/**
 * TODO(Claude): confirmar tabla, columna y los valores del tipo.
 * Nombres probables: solicitud_rrhh (evita solicitud_responsable y solicitud_acceso, que ya existen).
 * Los valores siguen el estilo del portal (MAYÚSCULAS). InooWork guarda tardanza aparte: hoy cae en
 * «sin tipo del plan». Si la migración la guarda como OTRA, cámbiala de sitio en el CASE de origen
 * o súmala aquí.
 */
const TABLA_SOLICITUD = ident("solicitud_rrhh");
const COLUMNA_TIPO_SOLICITUD = ident("tipo");
const TIPO_DESTINO = {
  horas_extra: literalTipo("HORAS_EXTRA"),
  permiso: literalTipo("PERMISO"),
  canje: literalTipo("CANJE"),
  remoto: literalTipo("REMOTO"),
  otra: literalTipo("OTRA"),
  medica: literalTipo("MEDICA"),
  vacaciones: literalTipo("VACACIONES"),
} as const;

/**
 * TODO(Claude): cada fila de `attendance` es una marcación (el JSON trae la entrada y la salida
 * de ese registro). Nombre probable de la tabla: `marcacion`. Si queda `asistencia`, cambia este SQL.
 * Las fotos no se cuentan: salen de la base a archivos.
 */
const SQL_MARCACIONES = `SELECT COUNT(*)::int AS n FROM ${ident("marcacion")}`;

/**
 * Tabla `proyecto_tablero` de database/migraciones/0080_proyectos_en_portal.sql (PR #4; puede no
 * estar en main todavía). Solo origen INOOWORK: un proyecto creado después en el portal
 * (origen PORTAL) no está en users.db y no entra en la comparación.
 */
const SQL_PROYECTOS = `SELECT COUNT(*)::int AS n FROM ${ident("proyecto_tablero")} WHERE origen = 'INOOWORK'`;

/**
 * TODO(Claude): `aviso` (feriados al cliente) y `notificacion` (campana del portal) ya existen y
 * no son estos registros. Nombre probable: `aviso_inoowork`. El plan deja sin decidir si los avisos
 * viejos pasan a la campana. Si se decide que no se pasan, en DEFINICIONES deja
 * destinoSql en null y noSePasa en true (igual que encuestas y archivos).
 */
const SQL_AVISOS = `SELECT COUNT(*)::int AS n FROM ${ident("aviso_inoowork")}`;

/**
 * Prioridad fija, de EquipoTI-Inoo/AppInoo pages/OvertimeModule.tsx y pages/Justifications.tsx:
 * horas extra y canje se reconocen por category o por type; el resto, solo por type.
 * Un registro no puede caer en dos filas.
 */
const CLASIFICAR_SOLICITUD = `CASE
  WHEN json_valid(data) = 0 THEN 'sin_clasificar'
  WHEN json_extract(data, '$.category') = 'overtime' OR json_extract(data, '$.type') = 'overtime' THEN 'horas_extra'
  WHEN json_extract(data, '$.category') = 'redemption' OR json_extract(data, '$.type') = 'redemption' THEN 'canje'
  WHEN json_extract(data, '$.type') = 'permission' THEN 'permiso'
  WHEN json_extract(data, '$.type') = 'remote_work' THEN 'remoto'
  WHEN json_extract(data, '$.type') = 'other' THEN 'otra'
  WHEN json_extract(data, '$.type') = 'medical' THEN 'medica'
  WHEN json_extract(data, '$.type') = 'vacation' THEN 'vacaciones'
  ELSE 'sin_clasificar'
END`;

function sqlOrigenTipo(tipo: string): string {
  if (!/^[a-z_]+$/.test(tipo)) throw new Error(`Tipo de origen inválido: ${tipo}`);
  return `SELECT COUNT(*) AS n FROM (SELECT ${CLASIFICAR_SOLICITUD} AS tipo FROM requests) WHERE tipo = '${tipo}'`;
}

function sqlDestinoTipo(literal: string): string {
  return `SELECT COUNT(*)::int AS n FROM ${TABLA_SOLICITUD} WHERE ${COLUMNA_TIPO_SOLICITUD} = ${literal}`;
}

const LITERALES_TIPO = Object.values(TIPO_DESTINO).join(", ");
const SQL_DESTINO_SIN_TIPO =
  `SELECT COUNT(*)::int AS n FROM ${TABLA_SOLICITUD} WHERE ${COLUMNA_TIPO_SOLICITUD} IS NULL OR ${COLUMNA_TIPO_SOLICITUD} NOT IN (${LITERALES_TIPO})`;

const MOTIVO_NO_SE_PASAN = "El plan dice que no se pasan (encuestas y archivos generales: 0 registros). El destino no se consulta.";

/** Orden de la tabla. Cada origenSql es fácil de cambiar si el esquema de users.db no coincide. */
export const DEFINICIONES: readonly Definicion[] = [
  { clave: "personas", etiqueta: "Personas / empleados", origenSql: "SELECT COUNT(*) AS n FROM employees", destinoSql: SQL_PERSONAS },
  { clave: "usuarios", etiqueta: "Usuarios", origenSql: "SELECT COUNT(*) AS n FROM users", destinoSql: SQL_USUARIOS },
  { clave: "areas", etiqueta: "Áreas", origenSql: "SELECT COUNT(*) AS n FROM areas", destinoSql: SQL_AREAS },
  { clave: "solicitudes", etiqueta: "Solicitudes", origenSql: "SELECT COUNT(*) AS n FROM requests", destinoSql: `SELECT COUNT(*)::int AS n FROM ${TABLA_SOLICITUD}` },
  { clave: "horas_extra", etiqueta: "  Horas extra", origenSql: sqlOrigenTipo("horas_extra"), destinoSql: sqlDestinoTipo(TIPO_DESTINO.horas_extra) },
  { clave: "permiso", etiqueta: "  Permisos", origenSql: sqlOrigenTipo("permiso"), destinoSql: sqlDestinoTipo(TIPO_DESTINO.permiso) },
  { clave: "canje", etiqueta: "  Canjes", origenSql: sqlOrigenTipo("canje"), destinoSql: sqlDestinoTipo(TIPO_DESTINO.canje) },
  { clave: "remoto", etiqueta: "  Remoto", origenSql: sqlOrigenTipo("remoto"), destinoSql: sqlDestinoTipo(TIPO_DESTINO.remoto) },
  { clave: "otra", etiqueta: "  Otras", origenSql: sqlOrigenTipo("otra"), destinoSql: sqlDestinoTipo(TIPO_DESTINO.otra) },
  { clave: "medica", etiqueta: "  Médicas", origenSql: sqlOrigenTipo("medica"), destinoSql: sqlDestinoTipo(TIPO_DESTINO.medica) },
  { clave: "vacaciones", etiqueta: "  Vacaciones", origenSql: sqlOrigenTipo("vacaciones"), destinoSql: sqlDestinoTipo(TIPO_DESTINO.vacaciones) },
  {
    clave: "sin_clasificar",
    etiqueta: "  Sin tipo del plan",
    origenSql: sqlOrigenTipo("sin_clasificar"),
    destinoSql: SQL_DESTINO_SIN_TIPO,
    motivo: "Incluye tardanza y cualquier type o category que no sea uno de los siete del plan.",
  },
  { clave: "marcaciones", etiqueta: "Marcaciones de asistencia", origenSql: "SELECT COUNT(*) AS n FROM attendance", destinoSql: SQL_MARCACIONES },
  { clave: "proyectos", etiqueta: "Proyectos", origenSql: "SELECT COUNT(*) AS n FROM projects", destinoSql: SQL_PROYECTOS },
  { clave: "avisos", etiqueta: "Avisos", origenSql: "SELECT COUNT(*) AS n FROM notifications", destinoSql: SQL_AVISOS },
  {
    clave: "encuestas",
    etiqueta: "Encuestas (no se pasan)",
    origenSql: "SELECT COUNT(*) AS n FROM surveys",
    destinoSql: null,
    noSePasa: true,
    motivo: MOTIVO_NO_SE_PASAN,
  },
  {
    clave: "archivos",
    etiqueta: "Archivos generales (no se pasan)",
    origenSql: "SELECT COUNT(*) AS n FROM files",
    destinoSql: null,
    noSePasa: true,
    motivo: MOTIVO_NO_SE_PASAN,
  },
];

export function redactar(mensaje: string, secreto: string | undefined): string {
  if (!secreto) return mensaje;
  return mensaje.split(secreto).join("[oculto]");
}

function entero(fila: unknown, clave: string): number {
  const n = Number(fila && typeof fila === "object" && "n" in fila ? (fila as { n: unknown }).n : NaN);
  if (!Number.isInteger(n)) throw new Error(`La consulta de «${clave}» no devolvió un entero en la columna n`);
  return n;
}

/** Cuenta en users.db. No abre la base: así la prueba puede pasar un SQLite de juguete. */
export function contarOrigen(db: LectorConteo): Record<string, number> {
  const origen: Record<string, number> = {};
  for (const def of DEFINICIONES) origen[def.clave] = entero(db.prepare(def.origenSql).get(), def.clave);
  return origen;
}

export function unir(
  origen: Readonly<Record<string, number>>,
  destino: Readonly<Record<string, { n: number | null; error?: string }>>,
): ConteoEntrada[] {
  return DEFINICIONES.map((def) => {
    const base = {
      clave: def.clave,
      etiqueta: def.etiqueta,
      origen: origen[def.clave] ?? 0,
      tolerancia: def.tolerancia ?? 0,
      motivo: def.motivo,
    };
    if (def.noSePasa || def.destinoSql === null) {
      return { ...base, destino: null, noSePasa: true };
    }
    const leido = destino[def.clave];
    if (!leido || leido.error || leido.n === null) {
      return { ...base, destino: null, noSePasa: false, errorDestino: leido?.error ?? "Sin resultado de Postgres" };
    }
    return { ...base, destino: leido.n, noSePasa: false };
  });
}

/** Compara origen y destino. No toca ninguna base. */
export function comparar(filas: readonly ConteoEntrada[]): Informe {
  const resultado = filas.map((fila): FilaInforme => {
    const tolerancia = fila.tolerancia ?? 0;
    if (fila.noSePasa) {
      return { ...fila, destino: null, diferencia: null, cuadra: true, noSePasa: true, tolerancia };
    }
    if (fila.destino === null || fila.errorDestino) {
      return { ...fila, destino: null, diferencia: null, cuadra: false, noSePasa: false, tolerancia };
    }
    const diferencia = fila.destino - fila.origen;
    return {
      ...fila,
      diferencia,
      cuadra: Math.abs(diferencia) <= tolerancia,
      noSePasa: false,
      tolerancia,
    };
  });
  return { cuadra: resultado.every((fila) => fila.cuadra), filas: resultado };
}

function estadoDe(fila: FilaInforme): string {
  if (fila.noSePasa) return "no se pasa";
  if (fila.destino === null) return "falta";
  return fila.cuadra ? "cuadra" : "no cuadra";
}

function celdaNumero(n: number | null, conSigno = false): string {
  if (n === null) return "—";
  if (conSigno && n > 0) return `+${n}`;
  return String(n);
}

/** Tabla de texto. Las notas (tolerancia, tabla ausente, registros que no se pasan) van debajo. */
export function textoInforme(informe: Informe): string {
  const cuerpo = informe.filas.map((fila) => [
    fila.etiqueta,
    celdaNumero(fila.origen),
    celdaNumero(fila.destino),
    celdaNumero(fila.diferencia, true),
    estadoDe(fila),
  ]);
  const cabecera = ["Conteo", "Origen", "Destino", "Diferencia", "Estado"];
  const ancho = cabecera.map((titulo, i) => Math.max(titulo.length, ...cuerpo.map((fila) => fila[i].length)));
  const linea = (celdas: string[]) => celdas.map((celda, i) => (i === 0 ? celda.padEnd(ancho[i]) : celda.padStart(ancho[i]))).join("  ");
  const notas = informe.filas.flatMap((fila) => {
    const partes = [fila.motivo, fila.errorDestino, fila.tolerancia > 0 ? `Tolerancia: ${fila.tolerancia}.` : undefined].filter(Boolean);
    return partes.length ? [`· ${fila.etiqueta.trim()}: ${partes.join(" ")}`] : [];
  });
  const cierre = informe.cuadra ? "Cuadra." : `No cuadra: ${informe.filas.filter((fila) => !fila.cuadra).length} diferencia(s).`;
  return [
    "Fusión InooWork → portal. Los conteos son de las bases abiertas; la referencia del 3 dic no es un umbral.",
    "",
    linea(cabecera),
    linea(ancho.map((n) => "—".repeat(n))),
    ...cuerpo.map(linea),
    "",
    ...notas,
    notas.length ? "" : null,
    cierre,
  ].filter((lineaTexto) => lineaTexto !== null).join("\n");
}

export function informeJson(informe: Informe): string {
  return JSON.stringify(informe, null, 2);
}

/** Abre users.db en solo lectura. No crea el archivo si no existe. */
export function abrirSqlite(ruta: string): DatabaseSync {
  if (!existsSync(ruta)) throw new Error(`No existe la base SQLite: ${ruta}`);
  if (!statSync(ruta).isFile()) throw new Error(`La ruta de SQLite no es un archivo: ${ruta}`);
  return new DatabaseSync(ruta, { readOnly: true });
}

export async function contarDestino(consultar: (sql: string) => Promise<number>): Promise<Record<string, { n: number | null; error?: string }>> {
  const destino: Record<string, { n: number | null; error?: string }> = {};
  for (const def of DEFINICIONES) {
    if (def.destinoSql === null) {
      destino[def.clave] = { n: null };
      continue;
    }
    try {
      destino[def.clave] = { n: await consultar(def.destinoSql) };
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error);
      destino[def.clave] = { n: null, error: redactar(mensaje, process.env.DATABASE_URL) };
    }
  }
  return destino;
}

function uso(): string {
  return [
    "Uso: npm run validar-fusion -- [--json] [<users.db>]",
    "     INOOWORK_USERS_DB=<users.db> npm run validar-fusion -- [--json]",
    "",
    "La ruta también puede ir con --sqlite <archivo> o --sqlite=<archivo>.",
    "Postgres se lee de DATABASE_URL. users.db se abre en solo lectura.",
    "Código 0 si cuadra, 1 si hay diferencias, 2 si faltan la ruta, la cadena o la base.",
  ].join("\n");
}

export function leerOpciones(
  argv: readonly string[],
  env: { INOOWORK_USERS_DB?: string } = { INOOWORK_USERS_DB: process.env.INOOWORK_USERS_DB },
): { json: boolean; sqlite: string | undefined; error?: string } {
  let json = false;
  let sqlite = env.INOOWORK_USERS_DB || undefined;
  const posicionales: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") json = true;
    else if (arg === "--help" || arg === "-h") return { json, sqlite, error: "ayuda" };
    else if (arg === "--sqlite") {
      const valor = argv[++i];
      if (!valor) return { json, sqlite, error: "Falta la ruta después de --sqlite" };
      sqlite = valor;
    } else if (arg.startsWith("--sqlite=")) sqlite = arg.slice("--sqlite=".length);
    else if (arg.startsWith("--")) return { json, sqlite, error: `Opción desconocida: ${arg}` };
    else posicionales.push(arg);
  }
  if (posicionales.length > 1) return { json, sqlite, error: "Indica una sola ruta a users.db" };
  if (posicionales[0]) sqlite = posicionales[0];
  return { json, sqlite };
}

async function principal() {
  const opciones = leerOpciones(process.argv.slice(2));
  if (opciones.error === "ayuda") {
    console.log(uso());
    return;
  }
  if (opciones.error) {
    console.error(opciones.error);
    console.error(uso());
    process.exitCode = 2;
    return;
  }
  if (!opciones.sqlite) {
    console.error("Falta la ruta de users.db (argumento o INOOWORK_USERS_DB).");
    console.error(uso());
    process.exitCode = 2;
    return;
  }
  if (!process.env.DATABASE_URL) {
    console.error("Falta DATABASE_URL.");
    process.exitCode = 2;
    return;
  }

  let sqlite: DatabaseSync;
  try {
    sqlite = abrirSqlite(opciones.sqlite);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
    return;
  }

  let origen: Record<string, number>;
  try {
    origen = contarOrigen(sqlite);
  } catch (error) {
    console.error(`No se pudo contar en users.db. Revisa el mapa de consultas de origen: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
    return;
  } finally {
    sqlite.close();
  }

  const { Client } = await import("pg");
  const cliente = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await cliente.connect();
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    console.error(`No se pudo conectar a Postgres: ${redactar(mensaje, process.env.DATABASE_URL)}`);
    process.exitCode = 2;
    return;
  }

  let destino: Record<string, { n: number | null; error?: string }>;
  try {
    await cliente.query("SET default_transaction_read_only = on");
    destino = await contarDestino(async (sql) => {
      const { rows } = await cliente.query(sql);
      return entero(rows[0], sql);
    });
  } finally {
    await cliente.end().catch(() => undefined);
  }

  const informe = comparar(unir(origen, destino));
  if (opciones.json) console.log(informeJson(informe));
  else console.log(textoInforme(informe));
  if (!informe.cuadra) process.exitCode = 1;
}

const entrada = process.argv[1] ?? "";
const esEsteScript = import.meta.url === pathToFileURL(entrada).href || entrada.replaceAll("\\", "/").endsWith("/scripts/validar-fusion.ts");
if (esEsteScript) void principal();
