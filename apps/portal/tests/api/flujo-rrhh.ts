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

    test("Administración cambia el horario; la tardanza sale de él; corrige jornadas con motivo", async () => {
      await reiniciar();
      const horario = [{ dia: "Lunes", inicio: "10:00", fin: "19:00", tipo: "presencial" }];
      assert.equal((await llamar("PUT", `/rrhh/fichas/${DIEGO_ID}`, DIEGO, { horario })).status, 403, "la persona no cambia su ficha");
      assert.equal((await llamar("PUT", `/rrhh/fichas/${DIEGO_ID}`, ADMIN, { horario: [{ dia: "Lunes", inicio: "19:00", fin: "10:00" }] })).status, 422);
      const f = (await llamar("PUT", `/rrhh/fichas/${DIEGO_ID}`, ADMIN, { horario, telefono: "999 111 222", fechaIngreso: "2025-07-01" })).json;
      assert.deepEqual([f.horario[0].inicio, f.telefono, f.fechaIngreso], ["10:00", "999 111 222", "2025-07-01"]);
      assert.equal((await llamar("GET", `/rrhh/fichas/${DIEGO_ID}`, DIEGO)).json.telefono, "999 111 222", "la ve la persona");
      assert.equal((await llamar("GET", `/rrhh/fichas/${ADMIN_ID}`, DIEGO)).status, 404, "no la de otro");

      // Lunes 7 dic: entra a las 10:08 (a tiempo con su horario de las 10) y otra a las 10:15 (tarde).
      assert.equal((await llamar("POST", "/rrhh/asistencia/manual", DIEGO, { usuarioId: DIEGO_ID, fecha: "2026-12-07", entrada: "10:08", motivo: "x" })).status, 403);
      assert.deepEqual((await llamar("POST", "/rrhh/asistencia/manual", ADMIN, { usuarioId: DIEGO_ID, fecha: "2026-12-07", entrada: "10:08" })).json.errores.map((e: any) => e.campo), ["motivo"]);
      const m = await llamar("POST", "/rrhh/asistencia/manual", ADMIN, { usuarioId: DIEGO_ID, fecha: "2026-12-07", entrada: "10:08", salida: "19:08", motivo: "Caída del sistema" });
      assert.equal(m.status, 201);
      assert.deepEqual([m.json.estado, m.json.horas, m.json.manual], ["A_TIEMPO", 9, true]);
      const c = (await llamar("PATCH", `/rrhh/asistencia/${m.json.id}`, ADMIN, { entrada: "10:15", salida: "18:15", motivo: "Corrección" })).json;
      assert.deepEqual([c.estado, c.horas], ["TARDE", 8]);
    });

    test("reporte del mes en Excel y videos de bienvenida por área", async () => {
      await reiniciar();
      const r = await llamar("GET", "/rrhh/asistencia/reporte?mes=2026-12", ADMIN);
      assert.equal(r.status, 200);
      assert.match(r.tipo, /spreadsheetml/);
      assert.equal((await llamar("GET", "/rrhh/asistencia/reporte?mes=2026-12", CAMILA)).status, 403);

      assert.equal((await llamar("POST", "/rrhh/bienvenida", DIEGO, { titulo: "x", url: "https://youtu.be/x" })).status, 403);
      const g = await llamar("POST", "/rrhh/bienvenida", ADMIN, { titulo: "Bienvenida a Inoo", url: "https://youtu.be/a" });
      assert.equal(g.status, 201, JSON.stringify(g.json).slice(0, 300));
      const general = g.json;
      await llamar("POST", "/rrhh/bienvenida", ADMIN, { titulo: "Tutorial de Kommo", url: "https://youtu.be/b", areas: ["CRM"] });
      await llamar("POST", "/rrhh/bienvenida", ADMIN, { titulo: "Marca y diseño", url: "https://youtu.be/c", areas: ["DISENO"] });
      assert.equal((await llamar("POST", "/rrhh/bienvenida", ADMIN, { titulo: "malo", url: "http://inseguro" })).status, 422);
      const diego = (await llamar("GET", "/rrhh/bienvenida", DIEGO)).json;
      assert.deepEqual(diego.datos.map((v: any) => v.titulo), ["Bienvenida a Inoo", "Tutorial de Kommo"], "Diego (CRM): los generales y los de CRM");
      assert.equal(diego.puedeEditar, false);
      await llamar("PATCH", `/rrhh/bienvenida/${general.id}`, ADMIN, { activo: false });
      assert.deepEqual((await llamar("GET", "/rrhh/bienvenida", DIEGO)).json.datos.map((v: any) => v.titulo), ["Tutorial de Kommo"], "el desactivado ya no sale");
    });

    test("como InooWork: cada persona edita su perfil y su horario (virtual); resumen del mes, panel y detalle", async () => {
      await reiniciar();
      const h = [{ dia: "Lunes", inicio: "09:00", fin: "13:00", tipo: "virtual" }, { dia: "Martes", inicio: "09:00", fin: "18:00", tipo: "presencial" }];
      const f = (await llamar("PUT", "/me/ficha", DIEGO, { horario: h, telefono: "999 000 111", nacimiento: "2002-06-04", contratoDuracion: "99 Años" })).json;
      assert.deepEqual([f.horario[0].tipo, f.telefono, f.nacimiento, f.contratoDuracion], ["virtual", "999 000 111", "2002-06-04", null], "el contrato no lo cambia la persona");
      const r = (await llamar("GET", "/rrhh/resumen?mes=2026-12", DIEGO)).json;
      assert.equal(r.dias.length, 31);
      assert.deepEqual(Object.keys(r.tarjetas).sort(), ["diasLaborados", "faltas", "horasExtraDisponibles", "justificacionesPendientes", "puntualidad", "tardanzas"]);
      assert.equal(r.dias.find((d: any) => d.fecha === "2026-12-06").estado, "LIBRE", "domingo sin horario");
      assert.ok(r.cumpleanos.some((c: any) => c.usuarioId === DIEGO_ID));
      assert.equal((await llamar("GET", "/rrhh/panel", CAMILA)).status, 403);
      const panel = (await llamar("GET", "/rrhh/panel?mes=2026-12", ADMIN)).json;
      assert.ok(panel.totalColaboradores >= 4 && panel.personas.some((x: any) => x.usuarioId === DIEGO_ID));
      const det = (await llamar("GET", `/rrhh/personas/${DIEGO_ID}?mes=2026-12`, ADMIN)).json;
      assert.deepEqual([det.persona.nombre, det.ficha.telefono, det.puedeEditar], ["Diego Castro", "999 000 111", true]);
      assert.equal((await llamar("GET", `/rrhh/personas/${ADMIN_ID}`, CAMILA)).status, 403, "sin área a cargo no ve a otros");
    });

    test("comunicados por área y encuestas: responder, cambiar la respuesta y ver resultados", async () => {
      await reiniciar();
      assert.equal((await llamar("POST", "/rrhh/comunicados", DIEGO, { titulo: "x" })).status, 403);
      await llamar("POST", "/rrhh/comunicados", ADMIN, { titulo: "Reunión general el lunes", mensaje: "A las 10" });
      await llamar("POST", "/rrhh/comunicados", ADMIN, { titulo: "Solo Diseño", areas: ["DISENO"] });
      const e = (await llamar("POST", "/rrhh/encuestas", ADMIN, { pregunta: "¿Cómo te sientes esta semana?", tipo: "OPCIONES", opciones: ["Bien", "Regular", "Mal"] })).json;
      assert.equal((await llamar("POST", "/rrhh/encuestas", ADMIN, { pregunta: "¿Algo?", tipo: "OPCIONES", opciones: ["Solo una"] })).status, 422);
      const c = (await llamar("GET", "/rrhh/comunicaciones", DIEGO)).json;
      const campana = (await llamar("GET", "/me/notificaciones", DIEGO)).json;
      assert.ok(JSON.stringify(campana).includes("Comunicado: Reunión general el lunes"), "le llega a la campana");
      assert.ok(!JSON.stringify(campana).includes("Solo Diseño"), "el de Diseño, no");
      assert.deepEqual(c.comunicados.map((x: any) => x.titulo), ["Reunión general el lunes"], "Diego (CRM) no ve el de Diseño");
      assert.equal(c.encuestas[0].miRespuesta, null);
      assert.equal((await llamar("GET", "/rrhh/resumen", DIEGO)).json.avisos.encuestasPendientes, 1);
      assert.equal((await llamar("POST", `/rrhh/encuestas/${e.id}/respuesta`, DIEGO, { respuesta: "Fatal" })).status, 422);
      await llamar("POST", `/rrhh/encuestas/${e.id}/respuesta`, DIEGO, { respuesta: "Regular" });
      await llamar("POST", `/rrhh/encuestas/${e.id}/respuesta`, DIEGO, { respuesta: "Bien" });
      const res = (await llamar("GET", `/rrhh/encuestas/${e.id}/resultados`, ADMIN)).json;
      assert.deepEqual([res.total, res.conteo.find((x: any) => x.opcion === "Bien").votos], [1, 1], "cambiar la respuesta no suma otra");
      assert.equal((await llamar("GET", `/rrhh/encuestas/${e.id}/resultados`, DIEGO)).status, 403);
      await llamar("PATCH", `/rrhh/encuestas/${e.id}`, ADMIN, { activa: false });
      assert.equal((await llamar("POST", `/rrhh/encuestas/${e.id}/respuesta`, DIEGO, { respuesta: "Mal" })).status, 409, "cerrada");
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

    test("11 dic: una jornada sin salida de otro día no impide marcar la entrada de hoy", async () => {
      await reiniciar();
      const ayer = new Date(Date.parse(`${hoy()}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
      const vieja = await llamar("POST", "/rrhh/asistencia/manual", ADMIN, { usuarioId: DIEGO_ID, fecha: ayer, entrada: "08:58", motivo: "No marcó salida" });
      assert.equal(vieja.status, 201);
      assert.equal((await llamar("GET", "/rrhh/asistencia/mia", DIEGO)).json.abierta, null, "la de ayer no cuenta como abierta hoy");
      assert.equal((await llamar("POST", "/rrhh/asistencia/salida", DIEGO)).status, 409, "la salida no cierra la de ayer");
      const e = await llamar("POST", "/rrhh/asistencia/entrada", DIEGO, { foto: FOTO });
      assert.equal(e.status, 201, "entra igual");
      assert.equal((await llamar("POST", "/rrhh/asistencia/entrada", DIEGO, { foto: FOTO })).status, 409, "dos abiertas el mismo día, no");
    });

    test("fotos de perfil: cada uno cambia la suya y Administración la de cualquiera; el resto solo las ve", async () => {
      await reiniciar();
      const foto = `data:image/png;base64,${Buffer.from("png de prueba").toString("base64")}`;
      assert.equal((await llamar("GET", `/personas/${DIEGO_ID}/foto`, DIEGO)).status, 404, "sin foto todavía");
      assert.equal((await llamar("PUT", `/personas/${DIEGO_ID}/foto`, DIEGO, { foto: "no es una imagen" })).status, 422);
      assert.equal((await llamar("PUT", `/personas/${DIEGO_ID}/foto`, DIEGO, { foto: "data:image/gif;base64,R0lG" })).status, 422, "solo JPG, PNG o WebP");
      const mia = await llamar("PUT", `/personas/${DIEGO_ID}/foto`, DIEGO, { foto });
      assert.equal(mia.status, 200);
      assert.equal(mia.json.usuarioId, DIEGO_ID);
      const vista = await llamar("GET", `/personas/${DIEGO_ID}/foto`, CAMILA);
      assert.deepEqual([vista.status, vista.tipo, vista.json], [200, "image/png", "png de prueba"]);
      assert.ok((await llamar("GET", "/personas/fotos", CAMILA)).json.datos.some((f: any) => f.usuarioId === DIEGO_ID && f.version === mia.json.version));
      assert.equal((await llamar("GET", "/me/cuenta", DIEGO)).json.perfil.fotoUrl, `/api/v1/personas/${DIEGO_ID}/foto?v=${mia.json.version}`);
      assert.equal((await llamar("PUT", `/personas/${DIEGO_ID}/foto`, CAMILA, { foto })).status, 403, "no la de otro");
      assert.equal((await llamar("DELETE", `/personas/${DIEGO_ID}/foto`, CAMILA)).status, 403);
      assert.equal((await llamar("GET", "/personas/fotos", VALERIA)).status, 403, "un cliente no");
      assert.equal((await llamar("PUT", `/personas/${DIEGO_ID}/foto`, ADMIN, { foto: FOTO })).status, 200, "Administración sí");
      assert.equal((await llamar("GET", `/personas/${DIEGO_ID}/foto`, DIEGO)).tipo, "image/webp");
      assert.equal((await llamar("DELETE", `/personas/${DIEGO_ID}/foto`, DIEGO)).status, 204);
      assert.equal((await llamar("GET", `/personas/${DIEGO_ID}/foto`, DIEGO)).status, 404);
      assert.equal((await llamar("GET", "/me/cuenta", DIEGO)).json.perfil.fotoUrl, null);
    });

    test("logos de clientes: los cambia quien lleva la cuenta o Administración; el equipo los ve, el cliente no", async () => {
      await reiniciar();
      const OLIVA = uid(2, 1);
      const logo = `data:image/png;base64,${Buffer.from("logo de prueba").toString("base64")}`;
      assert.equal((await llamar("GET", `/clientes/${OLIVA}/logo`, DIEGO)).status, 404, "sin logo todavía");
      assert.equal((await llamar("PUT", `/clientes/${OLIVA}/logo`, DIEGO, { logo: "no es una imagen" })).status, 422);
      const puesto = await llamar("PUT", `/clientes/${OLIVA}/logo`, DIEGO, { logo });
      assert.equal(puesto.status, 200, "Diego lleva la cuenta");
      assert.equal(puesto.json.clienteId, OLIVA);
      const visto = await llamar("GET", `/clientes/${OLIVA}/logo`, CAMILA);
      assert.deepEqual([visto.status, visto.tipo, visto.json], [200, "image/png", "logo de prueba"]);
      assert.ok((await llamar("GET", "/clientes/logos", CAMILA)).json.datos.some((l: any) => l.clienteId === OLIVA && l.version === puesto.json.version));
      assert.equal((await llamar("PUT", `/clientes/${OLIVA}/logo`, CAMILA, { logo })).status, 403, "solo ve proyectos, no la cuenta");
      assert.equal((await llamar("DELETE", `/clientes/${OLIVA}/logo`, CAMILA)).status, 403);
      assert.equal((await llamar("GET", "/clientes/logos", VALERIA)).status, 403, "el cliente no");
      assert.equal((await llamar("GET", `/clientes/${OLIVA}/logo`, VALERIA)).status, 403);
      assert.equal((await llamar("PUT", `/clientes/${uid(2, 999)}/logo`, ADMIN, { logo })).status, 404);
      assert.equal((await llamar("PUT", `/clientes/${OLIVA}/logo`, ADMIN, { logo: FOTO })).status, 200, "Administración sí");
      assert.equal((await llamar("GET", `/clientes/${OLIVA}/logo`, DIEGO)).tipo, "image/webp");
      assert.equal((await llamar("GET", `/clientes/${OLIVA}`, DIEGO)).status, 200, "la ficha sigue andando");
      assert.equal((await llamar("DELETE", `/clientes/${OLIVA}/logo`, DIEGO)).status, 204);
      assert.equal((await llamar("GET", `/clientes/${OLIVA}/logo`, DIEGO)).status, 404);
    });

    test("vacaciones próximas: avisan en el inicio de todos y en el panel de RRHH", async () => {
      await reiniciar();
      const en = (n: number) => new Date(Date.parse(`${hoy()}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
      const v = (await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "VACACIONES", fecha: en(3), fechaFin: en(7), motivo: "Viaje", aprobadores: [ADMIN_ID] })).json;
      const lejos = (await llamar("POST", "/rrhh/solicitudes", DIEGO, { tipo: "VACACIONES", fecha: en(45), fechaFin: en(46), motivo: "Otro viaje", aprobadores: [ADMIN_ID] })).json;
      assert.deepEqual((await llamar("GET", "/rrhh/resumen", CAMILA)).json.vacaciones, [], "pendientes no avisan");
      await llamar("POST", `/rrhh/solicitudes/${v.id}/decision`, ADMIN, { aprobar: true });
      await llamar("POST", `/rrhh/solicitudes/${lejos.id}/decision`, ADMIN, { aprobar: true });
      const r = (await llamar("GET", "/rrhh/resumen", CAMILA)).json;
      assert.deepEqual(r.vacaciones, [{ usuarioId: DIEGO_ID, nombre: "Diego Castro", desde: en(3), hasta: en(7), dias: 3 }], "en el inicio, solo los próximos 30 días");
      assert.deepEqual(r.avisos.enVacaciones, [], "todavía no está de vacaciones");
      const panel = (await llamar("GET", "/rrhh/panel", ADMIN)).json;
      assert.deepEqual(panel.vacaciones.map((x: any) => x.desde), [en(3), en(45)], "en el panel, 60 días");
    });
  });
}
