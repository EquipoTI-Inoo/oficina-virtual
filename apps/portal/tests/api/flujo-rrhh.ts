/**
 * RRHH en el portal (fusión InooWork → portal, 5 dic 2026): solicitudes con aprobadores, saldo de horas, marcar
 * entrada y salida, y la asistencia del equipo. Se corre contra la API simulada y el backend real.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { uid } from "../../src/mock/datos";
import { crearLlamar, DIEGO, VALERIA, type Manejador } from "./flujo-piezas";

const ADMIN_ID = uid(1, 4);
const ADMIN = `demo.${ADMIN_ID}`;
const DIEGO_ID = uid(1, 3);
const CAMILA = `demo.${uid(1, 6)}`;
const hoy = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
const FOTO = `data:image/webp;base64,${Buffer.from("foto de prueba").toString("base64")}`;

export function pruebasRrhh(nombre: string, manejar: Manejador, reiniciar: () => Promise<void> | void) {
  const llamar = crearLlamar(manejar);

  describe(`RRHH: solicitudes y asistencia · ${nombre}`, () => {
    test("pedir horas extra y un permiso, aprobar y rechazar con motivo; el saldo cuenta solo lo aprobado", async () => {
      await reiniciar();
      const aprobadores = (await llamar("GET", "/rrhh/aprobadores", DIEGO)).json.datos.map((a: any) => a.id);
      assert.ok(aprobadores.includes(ADMIN_ID), "Administración aprueba");
      assert.equal((await llamar("GET", "/rrhh/aprobadores", VALERIA)).status, 403, "un cliente no ve RRHH");

      const mala = await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "HORAS_EXTRA", fecha: "2026-12-01", motivo: "", aprobadores: [] });
      assert.deepEqual(mala.json.errores.map((e: any) => e.campo).sort(), ["aprobadores", "horas", "motivo"]);
      assert.equal((await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "PERMISO", fecha: "2026-12-01", motivo: "x", aprobadores: [uid(1, 6)] })).status, 422, "solo aprobadores de la lista");

      const extra = await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "HORAS_EXTRA", fecha: "2026-12-01", motivo: "Cierre de campaña", horas: 3, aprobadores: [ADMIN_ID] });
      assert.equal(extra.status, 201);
      assert.deepEqual([extra.json.estado, extra.json.persona, extra.json.puedeDecidir], ["PENDIENTE", "Diego Castro", false]);
      const permiso = (await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "PERMISO", fecha: "2026-12-02", motivo: "Trámite", horasAusencia: 1, aprobadores: [ADMIN_ID] })).json;

      // Al admin le llegan las dos para aprobar; Diego no puede aprobarse lo suyo.
      const porAprobar = (await llamar("GET", "/rrhh/solicitudes/por-aprobar", ADMIN)).json;
      assert.ok(porAprobar.datos.filter((s: any) => s.puedeDecidir).length >= 2);
      assert.equal((await llamar("POST", `/rrhh/solicitudes/${extra.json.id}/decision`, DIEGO, { aprobar: true })).status, 403);
      assert.equal((await llamar("POST", `/rrhh/solicitudes/${permiso.id}/decision`, ADMIN, { aprobar: false })).status, 422, "rechazar pide motivo");

      const ok = (await llamar("POST", `/rrhh/solicitudes/${extra.json.id}/decision`, ADMIN, { aprobar: true })).json;
      assert.deepEqual([ok.estado, ok.revisadoPor.id], ["APROBADA", ADMIN_ID]);
      assert.equal((await llamar("POST", `/rrhh/solicitudes/${extra.json.id}/decision`, ADMIN, { aprobar: false, motivo: "no" })).status, 409, "ya decidida");
      const no = (await llamar("POST", `/rrhh/solicitudes/${permiso.id}/decision`, ADMIN, { aprobar: false, motivo: "Falta el sustento" })).json;
      assert.deepEqual([no.estado, no.motivoRechazo], ["RECHAZADA", "Falta el sustento"]);

      const mias = (await llamar("GET", "/rrhh/solicitudes/mias", DIEGO)).json;
      assert.equal(mias.datos.length, 2);
      assert.deepEqual(mias.saldo, { extra: 3, canjeadas: 0, ausencias: 0, neto: 3 });
    });

    test("un permiso aprobado justifica el día; vacaciones salen en la asistencia del equipo", async () => {
      await reiniciar();
      const p = (await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "MEDICA", fecha: "2026-12-03", motivo: "Descanso médico", aprobadores: [ADMIN_ID] })).json;
      await llamar("POST", `/rrhh/solicitudes/${p.id}/decision`, ADMIN, { aprobar: true });
      const v = (await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "VACACIONES", fecha: "2026-12-10", fechaFin: "2026-12-12", motivo: "Viaje", aprobadores: [ADMIN_ID] })).json;
      await llamar("POST", `/rrhh/solicitudes/${v.id}/decision`, ADMIN, { aprobar: true });
      const dia = (await llamar("GET", "/rrhh/asistencia/equipo?fecha=2026-12-03", ADMIN)).json.personas.find((x: any) => x.usuarioId === DIEGO_ID);
      assert.deepEqual([dia.jornadas[0]?.estado, dia.jornadas[0]?.justificada, dia.ausencia], ["JUSTIFICADO", true, "MEDICA"]);
      const vac = (await llamar("GET", "/rrhh/asistencia/equipo?fecha=2026-12-11", ADMIN)).json.personas.find((x: any) => x.usuarioId === DIEGO_ID);
      assert.deepEqual([vac.jornadas.length, vac.ausencia], [0, "VACACIONES"], "las vacaciones no crean asistencia");
      assert.equal((await llamar("GET", "/rrhh/asistencia/equipo", CAMILA)).status, 403, "alguien sin área a cargo no ve la del equipo");
      const lead = (await llamar("GET", "/rrhh/asistencia/equipo", DIEGO)).json.personas;
      assert.ok(lead.length > 0 && lead.every((x: any) => x.area === "CRM"), "Diego (lead de CRM) ve a la gente de CRM");
    });

    test("marcar entrada con foto y salida; no dos entradas abiertas", async () => {
      await reiniciar();
      assert.equal((await llamar("POST", "/rrhh/asistencia/entrada", DIEGO, {})).status, 422, "sin foto no");
      const e = await llamar("POST", "/rrhh/asistencia/entrada", DIEGO, { foto: FOTO, ubicacion: { lat: -12.1, lng: -77.03 } });
      assert.equal(e.status, 201);
      assert.ok(["A_TIEMPO", "TARDE"].includes(e.json.estado));
      assert.deepEqual([e.json.fecha, e.json.salida], [hoy(), null]);
      assert.equal((await llamar("POST", "/rrhh/asistencia/entrada", DIEGO, { foto: FOTO })).status, 409);
      const mia = (await llamar("GET", "/rrhh/asistencia/mia", DIEGO)).json;
      assert.deepEqual([mia.abierta?.id, mia.toleranciaMinutos, mia.horario.inicio], [e.json.id, 10, "09:00"]);
      const s = await llamar("POST", "/rrhh/asistencia/salida", DIEGO);
      assert.equal(s.status, 200);
      assert.ok(s.json.asistencia.salida);
      assert.equal(typeof s.json.horasExtraSugeridas, "number");
      assert.equal((await llamar("POST", "/rrhh/asistencia/salida", DIEGO)).status, 409, "ya no hay jornada abierta");
      assert.equal((await llamar("GET", "/rrhh/asistencia/mia", DIEGO)).json.abierta, null);
    });
  });
}
