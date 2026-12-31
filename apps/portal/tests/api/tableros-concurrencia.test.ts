/**
 * Tableros: dos ediciones simultáneas sobre ítems distintos del mismo proyecto
 * no deben pisarse (lost updates) gracias a conBloqueoProyecto en tableros.ts.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { crearTableros, olvidarCopiaInooWork, usarFetchTableros } from "../../src/servidor/tableros";
import type { ProyectoIW } from "../../src/dominio/tableros";

const demora = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("dos mutaciones concurrentes sobre el mismo proyecto preservan ambos cambios", async () => {
  const urlPrevia = process.env.INOOWORK_URL;
  process.env.INOOWORK_URL = "http://inoowork.test";

  const estado: ProyectoIW = {
    id: "PROJ-RACE",
    name: "Proyecto concurrente",
    leaderId: "EMP-1",
    leaderName: "Ana",
    status: "En Progreso",
    groups: [{ id: "g1", name: "Grupo 1", color: "#579bfc" }],
    items: [
      { id: "i1", groupId: "g1", name: "Item 1", status: "Sin Iniciar", priority: "Media", assignee: "EMP-1", assigneeName: "Ana" },
      { id: "i2", groupId: "g1", name: "Item 2", status: "Sin Iniciar", priority: "Media", assignee: "EMP-1", assigneeName: "Ana" },
    ],
    members: [{ employeeId: "EMP-1", name: "Ana", status: "active" }],
  };

  let almacen = structuredClone(estado);

  usarFetchTableros(async (input, init) => {
    const url = String(input);
    const metodo = init?.method ?? "GET";
    if (metodo === "GET" && url.endsWith("/api/projects/PROJ-RACE")) {
      await demora(30);
      return Response.json(structuredClone(almacen));
    }
    if (metodo === "GET" && url.endsWith("/api/projects")) {
      await demora(30);
      return Response.json([structuredClone(almacen)]);
    }
    if (metodo === "PUT" && url.endsWith("/api/projects/PROJ-RACE")) {
      await demora(30);
      almacen = JSON.parse(String(init?.body)) as ProyectoIW;
      return Response.json(structuredClone(almacen));
    }
    return new Response("Not Found", { status: 404 });
  });
  olvidarCopiaInooWork();

  try {
    const tableros = crearTableros((status, codigo, titulo, errores) => Object.assign(new Error(titulo), { status, codigo, errores }));
    const yo = { empleadoId: "EMP-1", esAdmin: true, nombre: "Ana", prueba: false };

    await Promise.all([
      tableros.cambiarItem("PROJ-RACE", "i1", yo, { estado: "Completado" }),
      tableros.cambiarItem("PROJ-RACE", "i2", yo, { estado: "En Progreso" }),
    ]);

    const i1 = almacen.items?.find((x) => x.id === "i1");
    const i2 = almacen.items?.find((x) => x.id === "i2");
    assert.equal(i1?.status, "Completado", "el primer cambio no debe perderse");
    assert.equal(i2?.status, "En Progreso", "el segundo cambio no debe perderse");
  } finally {
    usarFetchTableros(null);
    olvidarCopiaInooWork();
    if (urlPrevia === undefined) delete process.env.INOOWORK_URL;
    else process.env.INOOWORK_URL = urlPrevia;
  }
});
