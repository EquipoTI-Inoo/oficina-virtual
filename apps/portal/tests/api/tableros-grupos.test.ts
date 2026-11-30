/** Tableros (30 nov): el nombre que se sugiere al duplicar un grupo. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { nombreDuplicado } from "../../src/dominio/tableros";

test("el mes siguiente si el grupo es de un mes; si no, «(copia)»", () => {
  assert.equal(nombreDuplicado("NOVIEMBRE 2026"), "DICIEMBRE 2026");
  assert.equal(nombreDuplicado("TICKETS DICIEMBRE 2025"), "TICKETS ENERO 2026", "diciembre pasa de año");
  assert.equal(nombreDuplicado("Setiembre"), "Octubre");
  assert.equal(nombreDuplicado("Posts de octubre - Alpaqori"), "Posts de noviembre - Alpaqori");
  assert.equal(nombreDuplicado("Etapa 2 · Diseño"), "Etapa 2 · Diseño (copia)");
});
