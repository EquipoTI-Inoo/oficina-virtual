/** Tableros: duplicar un grupo (30 nov) y reordenarlo (2 dic). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { aplicarGrupo, duplicarGrupo, moverGrupo, nombreDuplicado, type ProyectoIW } from "../../src/dominio/tableros";

test("el grupo nuevo va al inicio, se reordena y la copia sigue justo debajo", () => {
  const p: ProyectoIW = {
    id: "p", name: "P",
    groups: [{ id: "a", name: "Octubre", color: "#111111", collapsed: false, portalEtapaId: "etapa-a" }, { id: "b", name: "Noviembre", color: "#222222" }],
    items: [{ id: "i1", name: "Fila", status: "Sin Iniciar", groupId: "a" }],
  };
  const id = aplicarGrupo(p, { nombre: "Diciembre", color: "#333333" }, null);
  assert.deepEqual(p.groups!.map((g) => g.name), ["Diciembre", "Octubre", "Noviembre"]);
  assert.equal(p.groups![1].portalEtapaId, "etapa-a", "reordenar no toca la etapa del grupo");
  moverGrupo(p, "b", id);
  assert.deepEqual(p.groups!.map((g) => g.name), ["Noviembre", "Diciembre", "Octubre"]);
  assert.equal(p.items![0].groupId, "a", "las filas se quedan en su grupo");
  moverGrupo(p, id, null);
  assert.equal(p.groups!.at(-1)!.name, "Diciembre");
  duplicarGrupo(p, "a", { nombre: "Copia de octubre", conDatos: false });
  const i = p.groups!.findIndex((g) => g.id === "a");
  assert.equal(p.groups![i + 1].name, "Copia de octubre", "duplicar sigue quedando justo debajo");
  assert.notEqual(p.groups![0].name, "Copia de octubre");
});

test("el mes siguiente si el grupo es de un mes; si no, «(copia)»", () => {
  assert.equal(nombreDuplicado("NOVIEMBRE 2026"), "DICIEMBRE 2026");
  assert.equal(nombreDuplicado("TICKETS DICIEMBRE 2025"), "TICKETS ENERO 2026", "diciembre pasa de año");
  assert.equal(nombreDuplicado("Setiembre"), "Octubre");
  assert.equal(nombreDuplicado("Posts de octubre - Alpaqori"), "Posts de noviembre - Alpaqori");
  assert.equal(nombreDuplicado("Etapa 2 · Diseño"), "Etapa 2 · Diseño (copia)");
});
