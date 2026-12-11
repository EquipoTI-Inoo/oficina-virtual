/**
 * Conteos de la fusión sin Postgres: users.db de juguete y la comparación pura.
 * La base real no se abre ni se copia.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, describe, test } from "node:test";
import {
  abrirSqlite,
  comparar,
  contarDestino,
  contarOrigen,
  informeJson,
  leerOpciones,
  redactar,
  textoInforme,
  unir,
  type ConteoEntrada,
} from "../scripts/validar-fusion";

const dir = mkdtempSync(join(tmpdir(), "validar-fusion-"));
const ruta = join(dir, "users.db");

function insertar(db: DatabaseSync, tabla: string, id: string, data: unknown) {
  db.prepare(`INSERT INTO ${tabla} (id, data) VALUES (?, ?)`).run(id, typeof data === "string" ? data : JSON.stringify(data));
}

after(() => {
  // En Windows el archivo de SQLite puede seguir abierto al terminar; la carpeta temporal se deja si no se puede borrar.
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {}
});

describe("conteos de users.db", () => {
  const db = new DatabaseSync(ruta);
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password TEXT, employee_id TEXT, created_at TEXT);
    CREATE TABLE areas (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE employees (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE requests (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE attendance (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE projects (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE notifications (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE surveys (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE files (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  `);
  db.prepare("INSERT INTO users (username, password, employee_id) VALUES (?, ?, ?)").run("ana", "x", "EMP-1");
  db.prepare("INSERT INTO users (username, password, employee_id) VALUES (?, ?, ?)").run("luis", "x", null);
  db.prepare("INSERT INTO users (username, password, employee_id) VALUES (?, ?, ?)").run("sol", "x", "EMP-2");
  db.prepare("INSERT INTO areas (name) VALUES (?)").run("Diseño");
  insertar(db, "employees", "EMP-1", { name: "Ana" });
  insertar(db, "employees", "EMP-2", { name: "Sol" });
  insertar(db, "requests", "he-1", { category: "overtime", type: "overtime", hours: 2 });
  insertar(db, "requests", "he-2", { category: "overtime" });
  insertar(db, "requests", "he-3", { category: "overtime", type: "permission" });
  insertar(db, "requests", "pe-1", { category: "justification", type: "permission" });
  insertar(db, "requests", "ca-1", { type: "redemption" });
  insertar(db, "requests", "ca-2", { category: "redemption" });
  insertar(db, "requests", "re-1", { type: "remote_work" });
  insertar(db, "requests", "ot-1", { type: "other" });
  insertar(db, "requests", "me-1", { type: "medical" });
  insertar(db, "requests", "va-1", { type: "vacation", startDate: "2026-12-01", endDate: "2026-12-05" });
  insertar(db, "requests", "ta-1", { type: "tardanza" });
  insertar(db, "requests", "xx-1", { type: "raro" });
  insertar(db, "requests", "xx-2", {});
  insertar(db, "requests", "xx-3", "esto-no-es-json");
  for (const id of ["m1", "m2", "m3", "m4"]) insertar(db, "attendance", id, { date: "2026-12-01" });
  insertar(db, "projects", "p1", { name: "Tablero" });
  insertar(db, "projects", "p2", { name: "Otro" });
  for (const id of ["a1", "a2", "a3", "a4", "a5"]) insertar(db, "notifications", id, { message: "aviso" });
  insertar(db, "surveys", "s1", { title: "clima" });
  insertar(db, "files", "f1", { name: "manual.pdf" });
  insertar(db, "files", "f2", { name: "otro.pdf" });
  db.close();

  test("clasifica cada solicitud en un solo tipo y los tipos suman el total", () => {
    const origen = contarOrigen(abrirSqlite(ruta));
    assert.equal(origen.personas, 2);
    assert.equal(origen.usuarios, 3);
    assert.equal(origen.areas, 1);
    assert.equal(origen.solicitudes, 14);
    assert.equal(origen.horas_extra, 3);
    assert.equal(origen.permiso, 1);
    assert.equal(origen.canje, 2);
    assert.equal(origen.remoto, 1);
    assert.equal(origen.otra, 1);
    assert.equal(origen.medica, 1);
    assert.equal(origen.vacaciones, 1);
    assert.equal(origen.sin_clasificar, 4);
    assert.equal(origen.marcaciones, 4);
    assert.equal(origen.proyectos, 2);
    assert.equal(origen.avisos, 5);
    assert.equal(origen.encuestas, 1);
    assert.equal(origen.archivos, 2);
    const partes = ["horas_extra", "permiso", "canje", "remoto", "otra", "medica", "vacaciones", "sin_clasificar"];
    assert.equal(partes.reduce((suma, clave) => suma + origen[clave], 0), origen.solicitudes);
  });
});

describe("comparación sin Postgres", () => {
  const base = (parcial: Partial<ConteoEntrada>): ConteoEntrada => ({
    clave: "personas",
    etiqueta: "Personas / empleados",
    origen: 23,
    destino: 23,
    ...parcial,
  });

  test("cuadra cuando origen y destino coinciden", () => {
    const informe = comparar([base({})]);
    assert.equal(informe.cuadra, true);
    assert.equal(informe.filas[0].diferencia, 0);
    assert.match(textoInforme(informe), /Cuadra\./);
    assert.equal(JSON.parse(informeJson(informe)).cuadra, true);
  });

  test("no cuadra cuando el destino se queda corto o no se pudo leer", () => {
    const corto = comparar([base({ destino: 20 })]);
    assert.equal(corto.cuadra, false);
    assert.equal(corto.filas[0].diferencia, -3);
    assert.match(textoInforme(corto), /no cuadra/);

    const falta = comparar([base({ destino: null, errorDestino: "no existe la tabla" })]);
    assert.equal(falta.cuadra, false);
    assert.equal(falta.filas[0].destino, null);
    assert.match(textoInforme(falta), /no existe la tabla/);
  });

  test("la tolerancia solo cubre la diferencia declarada", () => {
    assert.equal(comparar([base({ destino: 22, tolerancia: 1 })]).cuadra, true);
    assert.equal(comparar([base({ destino: 21, tolerancia: 1 })]).cuadra, false);
    assert.equal(comparar([base({ destino: 24, tolerancia: 1 })]).cuadra, true);
  });

  test("lo que el plan dice que no se pasa no hace fallar el proceso", () => {
    const informe = comparar([
      base({ destino: 23 }),
      base({
        clave: "encuestas",
        etiqueta: "Encuestas (no se pasan)",
        origen: 4,
        destino: null,
        noSePasa: true,
        motivo: "El plan dice que no se pasan.",
      }),
    ]);
    assert.equal(informe.cuadra, true);
    assert.equal(informe.filas[1].destino, null);
    assert.match(textoInforme(informe), /no se pasa/);
    const roto = comparar([base({ destino: 0 }), base({ origen: 4, destino: null, noSePasa: true })]);
    assert.equal(roto.cuadra, false);
  });

  test("unir marca la fila que Postgres no pudo contar", () => {
    const filas = unir(
      { personas: 2, usuarios: 0, areas: 0, solicitudes: 0, horas_extra: 0, permiso: 0, canje: 0, remoto: 0, otra: 0, medica: 0, vacaciones: 0, sin_clasificar: 0, marcaciones: 0, proyectos: 0, avisos: 0, encuestas: 1, archivos: 0 },
      { personas: { n: null, error: "relation \"persona\" does not exist" } },
    );
    const informe = comparar(filas);
    assert.equal(informe.filas.find((fila) => fila.clave === "personas")?.cuadra, false);
    assert.equal(informe.filas.find((fila) => fila.clave === "encuestas")?.noSePasa, true);
    assert.equal(informe.filas.find((fila) => fila.clave === "encuestas")?.cuadra, true);
    assert.equal(informe.cuadra, false);
  });
});

describe("consultas de destino", () => {
  test("no consulta lo que no se pasa y deja el error de cada tabla que falta", async () => {
    const vistas: string[] = [];
    const destino = await contarDestino(async (sql) => {
      vistas.push(sql);
      if (sql.includes("proyecto_tablero")) return 7;
      throw new Error("relation \"area\" does not exist");
    });
    assert.equal(destino.proyectos.n, 7);
    assert.equal(destino.areas.n, null);
    assert.match(destino.areas.error ?? "", /area/);
    assert.deepEqual(destino.encuestas, { n: null });
    assert.deepEqual(destino.archivos, { n: null });
    assert.equal(vistas.some((sql) => sql.includes("surveys") || sql.includes("files")), false);
    assert.equal(vistas.some((sql) => sql.includes("proyecto_tablero") && sql.includes("INOOWORK")), true);
    assert.equal(vistas.some((sql) => sql.includes("HORAS_EXTRA")), true);
  });
});

describe("apertura de SQLite", () => {
  test("solo lectura: no crea un archivo que no existe y no escribe", () => {
    const ausente = join(dir, "no-esta.db");
    assert.throws(() => abrirSqlite(ausente), /No existe/);
    assert.equal(existsSync(ausente), false);
    const db = abrirSqlite(ruta);
    assert.throws(() => db.exec("INSERT INTO areas (name) VALUES ('Finanzas')"), /readonly/i);
    assert.equal(contarOrigen(db).areas, 1);
    db.close();
  });
});

describe("opciones y salida", () => {
  test("la ruta del argumento gana a la variable, y --json se reconoce", () => {
    assert.deepEqual(leerOpciones(["--json", "/tmp/uno.db"], { INOOWORK_USERS_DB: "/tmp/env.db" }), { json: true, sqlite: "/tmp/uno.db" });
    assert.deepEqual(leerOpciones(["--sqlite=/tmp/flag.db"], {}), { json: false, sqlite: "/tmp/flag.db" });
    assert.equal(leerOpciones(["--otro"], {}).error, "Opción desconocida: --otro");
    assert.equal(leerOpciones(["a.db", "b.db"], {}).error, "Indica una sola ruta a users.db");
    assert.equal(leerOpciones(["--help"], {}).error, "ayuda");
  });

  test("redacta la cadena de conexión si una librería la repite", () => {
    const secreto = "postgres://portal:clave-falsa@db.interno:5432/oficina";
    assert.equal(redactar(`falló ${secreto} al conectar`, secreto), "falló [oculto] al conectar");
    assert.equal(redactar("relation \"area\" does not exist", undefined), "relation \"area\" does not exist");
  });
});
