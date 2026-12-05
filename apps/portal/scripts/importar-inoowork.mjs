#!/usr/bin/env node
/**
 * Fusión InooWork → portal (5 dic 2026). Pasa los datos de la base de InooWork (users.db, SQLite) a Postgres.
 * Se puede repetir sin duplicar: lo que ya está se actualiza solo si nadie lo cambió en el portal después.
 *
 *   node importar-inoowork.mjs <ruta a users.db> [--ensayo] [--solo=proyectos,claves]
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
  console.error("Uso: node importar-inoowork.mjs <users.db> [--ensayo] [--solo=proyectos,claves]");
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

try {
  await cliente.query("BEGIN");
  if (bloque("proyectos")) await proyectos();
  if (bloque("claves")) await claves();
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
