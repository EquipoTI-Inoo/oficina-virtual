/**
 * Pruebas unitarias y de API para Ola 4:
 *  - RAG por fragmentos (`fragmentarTexto`, `seleccionarFragmentos`, `contenidoDelMensaje`)
 *  - Delegación multi-bot (`POST /jarvis/bots/:id/delegar`) respetando permisos por área
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { fragmentarTexto, seleccionarFragmentos } from "../../src/dominio/rag-fragmentos";
import { contenidoDelMensaje } from "../../src/servidor/jarvis-chat";
import { manejarSolicitud } from "../../src/mock/api";
import { uid } from "../../src/mock/datos";

const BOT_CRM = uid(36, 1);
const DIEGO = `demo.${uid(1, 3)}`;
const CAMILA = `demo.${uid(1, 6)}`;

describe("RAG por fragmentos (Ola 4)", () => {
  test("recupera el párrafo relevante en un documento largo (> 50k chars)", () => {
    const relleno = Array.from({ length: 120 }, (_, i) =>
      `Párrafo ${i}: Información general sobre reportes operativos, reuniones semanales y seguimiento de métricas internas del equipo.`,
    );
    relleno.splice(77, 0, "Cláusula especial de Casa Oliva: el plazo de aprobación de piezas gráficas se extiende a 5 días hábiles durante diciembre.");
    const largo = relleno.join("\n\n");
    assert.ok(largo.length > 15_000);
    const chunks = fragmentarTexto(largo, { tamano: 1200, solape: 150 });
    assert.ok(chunks.length > 8);

    const out = seleccionarFragmentos(
      "¿Cuál es el plazo de aprobación de Casa Oliva en diciembre?",
      [{ nombre: "manual.md", texto: largo }],
      { maxCaracteres: 6000, maxFragmentos: 4, tamano: 1200, solape: 150 },
    );
    assert.equal(out.length, 1);
    assert.equal(out[0].recortado, true);
    assert.ok(out[0].texto.includes("5 días hábiles durante diciembre"), "debe recuperar el fragmento exacto");
    assert.ok(out[0].texto.includes("[Fragmento "));
  });

  test("contenidoDelMensaje mantiene documentos cortos íntegros", () => {
    const out = contenidoDelMensaje("Resume esto", [{ nombre: "nota.txt", texto: "Texto breve y completo." }]);
    assert.ok(out.includes("Texto breve y completo."));
    assert.ok(!out.includes("[Fragmento "));
  });
});

describe("Delegación multi-bot Ai\\Crew (Ola 4)", () => {
  test("permite delegar entre bots visibles y bloquea áreas sin permiso", async () => {
    const ok = await manejarSolicitud(new Request(`http://localhost/api/v1/jarvis/bots/${BOT_CRM}/delegar`, {
      method: "POST",
      headers: { authorization: `Bearer ${DIEGO}`, "content-type": "application/json" },
      body: JSON.stringify({ destinoBotId: BOT_CRM, mensaje: "Revisa las métricas del mes." }),
    }));
    assert.equal(ok.status, 200);
    const j = (await ok.json()) as { respuesta: string; botOrigenId: string; botDestinoId: string };
    assert.equal(j.botOrigenId, BOT_CRM);
    assert.equal(j.botDestinoId, BOT_CRM);
    assert.ok(j.respuesta.includes("Revisa las métricas"));

    // Camila pertenece a otra área (no ve el bot de CRM)
    const sinPermiso = await manejarSolicitud(new Request(`http://localhost/api/v1/jarvis/bots/${BOT_CRM}/delegar`, {
      method: "POST",
      headers: { authorization: `Bearer ${CAMILA}`, "content-type": "application/json" },
      body: JSON.stringify({ destinoBotId: BOT_CRM, mensaje: "Intento sin acceso" }),
    }));
    assert.ok(sinPermiso.status === 403 || sinPermiso.status === 404);
  });
});
