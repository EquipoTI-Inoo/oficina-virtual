/** Fusión (5 dic): los proyectos viven en Postgres (0080). Crear, leer, guardar y dos cambios a la vez sin perder ninguno. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { desdePglite, usarBaseDatos } from "../../src/servidor/db";
import { crearTableros, olvidarCopiaPortal } from "../../src/servidor/tableros";

const db = new PGlite();
const fallar = (status: number, codigo: string, titulo: string) => Object.assign(new Error(titulo), { status, codigo });
const t = crearTableros(fallar);
const yo = { empleadoId: "emp-1", esAdmin: true, usuarioId: "u-1", nombre: "Prueba" };
const datos = { lider: { id: "emp-1", name: "Prueba" } as never, departamento: "Diseño", miembros: async () => [] };

before(async () => {
  await db.exec(readFileSync(new URL("../../../../database/migraciones/0080_proyectos_en_portal.sql", import.meta.url), "utf8"));
  await db.exec(`
    CREATE ROLE app_portal NOLOGIN NOBYPASSRLS;
    GRANT USAGE ON SCHEMA public TO app_portal;
    GRANT app_portal TO CURRENT_USER;
    CREATE POLICY solo_servicio ON proyecto_tablero
      USING (coalesce(current_setting('app.usuario_tipo', true), '') = 'SERVICIO')
      WITH CHECK (coalesce(current_setting('app.usuario_tipo', true), '') = 'SERVICIO');
    GRANT SELECT, INSERT, UPDATE, DELETE ON proyecto_tablero TO app_portal;
  `);
  usarBaseDatos(desdePglite(db as never));
  process.env.TABLEROS_FUENTE = "portal";
  olvidarCopiaPortal();
});
after(() => {
  delete process.env.TABLEROS_FUENTE;
  usarBaseDatos(null);
  olvidarCopiaPortal();
});

test("un proyecto creado queda en la base y se lista", async () => {
  const v = (await t.crear(yo, { nombre: "Web Alpaqori", cliente: "Alpaqori" }, datos)) as { id: string };
  const { rows } = await db.query<{ n: number; version: number }>("SELECT count(*)::int AS n, max(version) AS version FROM proyecto_tablero");
  assert.equal(rows[0].n, 1);
  assert.equal(rows[0].version, 1);
  olvidarCopiaPortal(); // lo que lea ahora viene de la base, no de la memoria
  const lista = (await t.listar(yo)) as { datos: { id: string }[] };
  assert.ok(lista.datos.some((x) => x.id === v.id));
});

test("dos cambios al mismo proyecto a la vez: no se pierde ninguno", async () => {
  const v = (await t.crear(yo, { nombre: "Branding Cosmiq", cliente: "Cosmiq" }, datos)) as { id: string };
  await Promise.all([t.crearGrupo(v.id, yo, { nombre: "Grupo A" }), t.crearGrupo(v.id, yo, { nombre: "Grupo B" })]);
  const { rows } = await db.query<{ datos: { groups: { name: string }[] }; version: number }>("SELECT datos, version FROM proyecto_tablero WHERE id = $1", [v.id]);
  const nombres = rows[0].datos.groups.map((g) => g.name);
  assert.ok(nombres.includes("Grupo A") && nombres.includes("Grupo B"), nombres.join(", "));
  assert.equal(rows[0].version, 3);
});

test("lo que otro proceso guarda en la base (la importación) se respeta al cambiar", async () => {
  const v = (await t.crear(yo, { nombre: "CRM Domein", cliente: "Domein" }, datos)) as { id: string };
  await db.query("UPDATE proyecto_tablero SET datos = jsonb_set(datos, '{description}', '\"desde afuera\"'), version = version + 1, actualizado_en = now() WHERE id = $1", [v.id]);
  await t.crearGrupo(v.id, yo, { nombre: "Grupo C" });
  const { rows } = await db.query<{ datos: { description: string; groups: { name: string }[] } }>("SELECT datos FROM proyecto_tablero WHERE id = $1", [v.id]);
  assert.equal(rows[0].datos.description, "desde afuera");
  assert.ok(rows[0].datos.groups.some((g) => g.name === "Grupo C"));
});
