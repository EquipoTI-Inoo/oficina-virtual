/**
 * Valida que el backend completo funcione conectado con un rol Postgres real
 * `NOSUPERUSER NOBYPASSRLS` (`portal_login`), no como superusuario.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { manejarSolicitudDb } from "../../src/servidor/api";
import { comoUsuario, usarBaseDatos, type BaseDatos, type Consultor } from "../../src/servidor/db";
import { cargarConexionIa } from "../../src/servidor/conexion-ia";
import { hashClave } from "../../src/servidor/claves";

const DIR_MIG = join(process.cwd(), "../../database/migraciones");

describe("Rol Postgres no-superusuario (portal_login · NOBYPASSRLS)", () => {
  let db: PGlite;
  let bdRolLimitado: BaseDatos;
  let clienteId = "";
  let usuarioClienteId = "";
  let usuarioEquipoId = "";
  let conexionId = "";

  let apiModoPrevio: string | undefined;
  before(async () => {
    apiModoPrevio = process.env.API_MODO;
    process.env.API_MODO = "db";
    process.env.AUTH_MODO = "demo";
    process.env.SESION_SECRETO ??= "s".repeat(40);
    db = new PGlite({ extensions: { pgcrypto, citext } });
    const archivos = readdirSync(DIR_MIG).filter((f) => f.endsWith(".sql")).sort();
    for (const f of archivos) {
      await db.exec(readFileSync(join(DIR_MIG, f), "utf8"));
    }
    await db.exec(`
      CREATE ROLE portal_login LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
      GRANT app_portal TO portal_login;
      GRANT USAGE ON SCHEMA public TO portal_login;
    `);

    const claveHash = await hashClave("Clave-Segura-2027!");
    const c1 = await db.query<{ id: string }>("INSERT INTO cliente (nombre, slug, estado, limite_gasto_ia_usd) VALUES ('Cliente RLS', 'cliente-rls', 'ACTIVO', 10) RETURNING id");
    clienteId = c1.rows[0].id;
    const u1 = await db.query<{ id: string }>(
      "INSERT INTO usuario (email, nombre, tipo, clave_hash) VALUES ('cli@rls.pe', 'Cli RLS', 'CLIENTE', $1) RETURNING id",
      [claveHash],
    );
    usuarioClienteId = u1.rows[0].id;
    await db.query("INSERT INTO miembro_cliente (cliente_id, usuario_id, rol) VALUES ($1, $2, 'ADMIN_CLIENTE')", [clienteId, usuarioClienteId]);
    const u2 = await db.query<{ id: string }>(
      "INSERT INTO usuario (email, nombre, tipo, rol_equipo, clave_hash) VALUES ('eq@rls.pe', 'Eq RLS', 'EQUIPO', 'ADMIN', $1) RETURNING id",
      [claveHash],
    );
    usuarioEquipoId = u2.rows[0].id;
    const cx = await db.query<{ id: string }>(
      "INSERT INTO conexion_ia (app, creada_por) VALUES ('claude', $1) RETURNING id",
      [usuarioEquipoId],
    );
    conexionId = cx.rows[0].id;
    await db.query("INSERT INTO conexion_ia_miembro (conexion_id, usuario_id, estado) VALUES ($1, $2, 'APROBADO')", [conexionId, usuarioEquipoId]);

    bdRolLimitado = {
      transaccion: (fn) =>
        db.transaction(async (tx) => {
          await tx.query("SET LOCAL ROLE portal_login");
          return fn(tx as unknown as Consultor);
        }),
    };
    usarBaseDatos(bdRolLimitado);
  });

  test("portal_login respeta RLS en tablas protegidas", async () => {
    await db.query("INSERT INTO proyecto_tablero (id, datos) VALUES ('tb-rls', '{\"id\":\"tb-rls\",\"name\":\"T\"}'::jsonb)");
    await bdRolLimitado.transaccion(async (c) => {
      for (const tabla of ["boveda", "uso_boveda", "proyecto_tablero"]) {
        const r = await c.query(`SELECT count(*)::int AS n FROM ${tabla}`);
        assert.equal((r.rows[0] as { n: number }).n, 0, `${tabla} no debería exponer filas sin contexto RLS`);
      }
      await comoUsuario(c, { usuarioId: usuarioClienteId, tipo: "CLIENTE", clienteIds: [] });
      for (const tabla of ["pieza", "ticket", "conexion_ia", "soporte_acceso"]) {
        const r = await c.query(`SELECT count(*)::int AS n FROM ${tabla}`);
        assert.equal((r.rows[0] as { n: number }).n, 0, `${tabla} no debería exponer filas al CLIENTE sin acceso`);
      }
    });
    if (apiModoPrevio === undefined) delete process.env.API_MODO;
  });

  test("login demo, GET /me y cargarConexionIa funcionan bajo portal_login", async () => {
    const resIng = await manejarSolicitudDb(new Request("http://localhost/api/v1/__pruebas/ingresar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "cli@rls.pe", clave: process.env.CLAVE_DEMO ?? "demo1234" }),
    }));
    assert.equal(resIng.status, 200);
    const ses = (await resIng.json()) as { token: string; clienteId: string };
    assert.equal(ses.clienteId, clienteId);

    const resMe = await manejarSolicitudDb(new Request("http://localhost/api/v1/me", {
      headers: { authorization: `Bearer ${ses.token}` },
    }));
    assert.equal(resMe.status, 200);

    process.env.API_MODO = "db";
    const cx = await cargarConexionIa(conexionId);
    assert.ok(cx, "cargarConexionIa debe funcionar bajo portal_login vía comoUsuario(SERVICIO)");
    assert.equal(cx.miembros.length, 1);
    assert.equal(cx.miembros[0].id, usuarioEquipoId);
    if (apiModoPrevio === undefined) delete process.env.API_MODO;
    else process.env.API_MODO = apiModoPrevio;
  });

  test("login portal (scrypt) funciona bajo portal_login", async () => {
    const previo = process.env.AUTH_MODO;
    process.env.AUTH_MODO = "portal";
    try {
      const res = await manejarSolicitudDb(new Request("http://localhost/api/v1/sesion/ingresar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "cli@rls.pe", clave: "Clave-Segura-2027!" }),
      }));
      assert.equal(res.status, 200);
      const j = (await res.json()) as { token?: string; clienteId?: string };
      assert.ok(j.token);
      assert.equal(j.clienteId, clienteId);
    } finally {
      process.env.AUTH_MODO = previo;
    }
  });
});
