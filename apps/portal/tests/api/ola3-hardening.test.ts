/**
 * Pruebas de Ola 3 (migración 0089):
 *  - consumo_jarvis.es_prueba queda aislado de /panel/ia-equipo
 *  - limite_intento persiste en Postgres aunque se limpie el mapa en memoria
 *  - x-en-nombre-de + x-solo-lectura audita soporte_acceso y bloquea escrituras
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { manejarSolicitudDb } from "../../src/servidor/api";
import { desdePglite, usarBaseDatos } from "../../src/servidor/db";
import { hashClave } from "../../src/servidor/claves";
import { olvidarFallidos } from "../../src/servidor/sesion-inoowork";

const DIR_MIG = join(process.cwd(), "../../database/migraciones");

describe("Ola 3 hardening (0089)", () => {
  let db: PGlite;
  let adminId = "";
  let pruebaId = "";
  let clienteId = "";

  before(async () => {
    process.env.AUTH_MODO = "demo";
    process.env.SESION_SECRETO ??= "s".repeat(40);
    db = new PGlite({ extensions: { pgcrypto, citext } });
    const archivos = readdirSync(DIR_MIG).filter((f) => f.endsWith(".sql")).sort();
    for (const f of archivos) await db.exec(readFileSync(join(DIR_MIG, f), "utf8"));
    await db.exec("INSERT INTO tope_ia_area (area, tope_diario_usd, tope_mensual_usd) SELECT a, 3, 30 FROM unnest(enum_range(NULL::area_equipo)) AS a ON CONFLICT DO NOTHING;");
    usarBaseDatos(desdePglite(db as never));

    const c = await db.query<{ id: string }>("INSERT INTO cliente (nombre, slug, estado, limite_gasto_ia_usd) VALUES ('Cliente Ola3', 'cliente-ola3', 'ACTIVO', 10) RETURNING id");
    clienteId = c.rows[0].id;
    const h = await hashClave("Correcta-2027!");
    const a = await db.query<{ id: string }>(
      "INSERT INTO usuario (email, nombre, tipo, rol_equipo, area, es_super_usuario, clave_hash) VALUES ('admin@ola3.pe', 'Admin Ola3', 'EQUIPO', 'ADMIN', 'CRM', true, $1) RETURNING id",
      [h],
    );
    adminId = a.rows[0].id;
    const p = await db.query<{ id: string }>(
      "INSERT INTO usuario (email, nombre, tipo, rol_equipo, area, es_prueba, clave_hash) VALUES ('prueba@ola3.pe', 'Prueba Ola3', 'EQUIPO', 'ADMIN', 'CRM', true, $1) RETURNING id",
      [h],
    );
    pruebaId = p.rows[0].id;
    await db.query("INSERT INTO usuario (email, nombre, tipo, clave_hash) VALUES ('rl@ola3.pe', 'RL Ola3', 'CLIENTE', $1)", [h]);
  });

  test("consumo_jarvis con es_prueba=true no suma en /panel/ia-equipo", async () => {
    await db.query(
      "INSERT INTO consumo_jarvis (usuario_id, area, modelo, tokens_entrada, tokens_cache, tokens_salida, costo_usd, hora_pico, es_prueba) VALUES ($1, 'CRM', 'deepseek-chat', 100, 0, 50, 2.50, false, false)",
      [adminId],
    );
    await db.query(
      "INSERT INTO consumo_jarvis (usuario_id, area, modelo, tokens_entrada, tokens_cache, tokens_salida, costo_usd, hora_pico, es_prueba) VALUES ($1, 'CRM', 'deepseek-chat', 100, 0, 50, 99.00, false, true)",
      [pruebaId],
    );
    const r = await manejarSolicitudDb(new Request("http://localhost/api/v1/panel/ia-equipo", {
      headers: { authorization: `Bearer demo.${adminId}` },
    }));
    assert.equal(r.status, 200);
    const j = (await r.json()) as { totalMesUsd: number };
    assert.equal(j.totalMesUsd, 2.5);
  });

  test("limite_intento bloquea tras 5 fallos aunque se limpie la memoria", async () => {
    const previo = process.env.AUTH_MODO;
    process.env.AUTH_MODO = "portal";
    try {
      for (let i = 0; i < 5; i++) {
        const res = await manejarSolicitudDb(new Request("http://localhost/api/v1/sesion/ingresar", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "rl@ola3.pe", clave: "mala" }),
        }));
        assert.equal(res.status, 401);
      }
      // Simula reinicio de contenedor limpiando el Map en memoria.
      olvidarFallidos("rl@ola3.pe");
      const bloqueado = await manejarSolicitudDb(new Request("http://localhost/api/v1/sesion/ingresar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "rl@ola3.pe", clave: "Correcta-2027!" }),
      }));
      assert.equal(bloqueado.status, 429);
    } finally {
      process.env.AUTH_MODO = previo;
    }
  });

  test("x-en-nombre-de + x-solo-lectura permite GET auditado y bloquea escrituras", async () => {
    const g = await manejarSolicitudDb(new Request(`http://localhost/api/v1/clientes/${clienteId}/inicio`, {
      headers: {
        authorization: `Bearer demo.${adminId}`,
        "x-en-nombre-de": clienteId,
        "x-solo-lectura": "1",
        "x-motivo-soporte": "Revisión ticket #104",
      },
    }));
    assert.equal(g.status, 200);

    const p = await manejarSolicitudDb(new Request(`http://localhost/api/v1/clientes/${clienteId}/tickets`, {
      method: "POST",
      headers: {
        authorization: `Bearer demo.${adminId}`,
        "x-en-nombre-de": clienteId,
        "x-solo-lectura": "1",
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    }));
    assert.equal(p.status, 403);
    assert.equal(((await p.json()) as { codigo: string }).codigo, "SOLO_LECTURA");

    const aud = await manejarSolicitudDb(new Request("http://localhost/api/v1/panel/soporte-accesos", {
      headers: { authorization: `Bearer demo.${adminId}` },
    }));
    assert.equal(aud.status, 200);
    const filas = ((await aud.json()) as { datos: { clienteId: string; soloLectura: boolean; motivo: string | null }[] }).datos;
    assert.ok(filas.some((x) => x.clienteId === clienteId && x.soloLectura === true && x.motivo === "Revisión ticket #104"));
  });
});
