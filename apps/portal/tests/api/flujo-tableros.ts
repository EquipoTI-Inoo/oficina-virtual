/**
 * Proyectos → Tableros de InooWork (2 nov 2026), contra la API simulada y el backend real. Sin INOOWORK_URL se
 * usan los proyectos de demo; la última prueba conecta un InooWork falso para ver lo que se le manda.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { uid } from "../../src/mock/datos";
import { usarFetchTableros } from "../../src/servidor/tableros";
import { columnaDeTablero, itemVencido } from "../../src/dominio/tableros";

/** 24 nov: los vencidos del tablero de Marketing de demo dependen de la fecha de hoy (sus 4 ítems abiertos vencen en oct y nov de 2026). */
const VENCIDOS_MKT = () => ["2026-10-08", "2026-10-15", "2026-10-03", "2026-11-20"].filter((dueDate) => itemVencido({ status: "En Progreso", dueDate })).length;
import { CASA_OLIVA, crearLlamar, DIEGO, VALERIA, type Manejador } from "./flujo-piezas";

const ADMIN = `demo.${uid(1, 4)}`;
const ROSA = `demo.${uid(1, 5)}`;
const CAMILA = `demo.${uid(1, 6)}`;

export function pruebasTableros(nombre: string, manejar: Manejador, reiniciar: () => Promise<void> | void) {
  const llamar = crearLlamar(manejar);
  const ids = async (token: string) => (await llamar("GET", "/tableros", token)).json.datos.map((x: any) => x.id).sort();

  describe(`Tableros de InooWork · ${nombre}`, () => {
    test("el líder o un miembro le pone el cliente al tablero; quien no está en el proyecto, no", async () => {
      await reiniciar();
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { cliente: "  Casa Oliva " })).json.cliente, "Casa Oliva");
      assert.equal((await llamar("GET", "/tableros", DIEGO)).json.datos.find((x: any) => x.id === "PROJ-OPS01").cliente, "Casa Oliva");
      assert.deepEqual((await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { cliente: " " })).json.errores.map((e: any) => e.campo), ["cliente"]);
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01", CAMILA, { cliente: "Otro" })).status, 404, "no es miembro");
    });

    test("16 nov (Ernesto): un miembro agrega personas a un proyecto que ya existe; quitar es del líder o un admin", async () => {
      await reiniciar();
      const camila = uid(1, 6);
      const cand = (await llamar("GET", "/tableros/PROJ-OPS01/candidatos", DIEGO)).json.datos;
      assert.ok(cand.some((c: any) => c.id === camila), "Camila todavía no está");
      assert.ok(!cand.some((c: any) => c.id === uid(1, 3)), "Diego ya está: no aparece");
      assert.equal((await llamar("GET", "/tableros/PROJ-OPS01", CAMILA)).status, 404);
      const t = (await llamar("POST", "/tableros/PROJ-OPS01/miembros", DIEGO, { usuarioIds: [camila] })).json;
      assert.ok(t.personas.some((p: any) => p.id === "EMP-003"), "Diego (miembro) la agrega");
      assert.equal((await llamar("GET", "/tableros/PROJ-OPS01", CAMILA)).status, 200, "ahora lo ve");
      assert.deepEqual((await llamar("POST", "/tableros/PROJ-OPS01/miembros", DIEGO, { usuarioIds: [] })).json.errores.map((e: any) => e.campo), ["usuarioIds"]);
      assert.equal((await llamar("DELETE", "/tableros/PROJ-OPS01/miembros/EMP-003", DIEGO)).status, 403, "un miembro no quita");
      assert.equal((await llamar("DELETE", "/tableros/PROJ-OPS01/miembros/ADM-001", ADMIN)).status, 409, "el líder no se quita");
      const sin = (await llamar("DELETE", "/tableros/PROJ-OPS01/miembros/EMP-003", ADMIN)).json;
      assert.ok(!sin.personas.some((p: any) => p.id === "EMP-003"), "el líder o un admin la quita");
      assert.equal((await llamar("GET", "/tableros/PROJ-OPS01", CAMILA)).status, 404);
      const otra = (await llamar("POST", "/tableros/PROJ-OPS01/miembros", ADMIN, { usuarioIds: [camila] })).json;
      assert.equal(otra.personas.filter((p: any) => p.id === "EMP-003").length, 1, "vuelve a quedar activa, sin duplicarse");
    });

    test("3 dic (Ernesto): cada persona marca sus proyectos favoritos; no cambia los de los demás", async () => {
      await reiniciar();
      assert.deepEqual((await llamar("PUT", "/tableros/PROJ-MKT01/favorito", DIEGO, {})).json.errores.map((e: any) => e.campo), ["favorito"]);
      assert.equal((await llamar("PUT", "/tableros/PROJ-NO-EXISTE/favorito", DIEGO, { favorito: true })).status, 404);
      const r = await llamar("PUT", "/tableros/PROJ-MKT01/favorito", DIEGO, { favorito: true });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.deepEqual(r.json, { favorito: true });
      const deDiego = (await llamar("GET", "/tableros", DIEGO)).json.datos.find((x: any) => x.id === "PROJ-MKT01");
      assert.equal(deDiego.favorito, true);
      assert.equal((await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json.favorito, true);
      const deAdmin = (await llamar("GET", "/tableros", ADMIN)).json.datos.find((x: any) => x.id === "PROJ-MKT01");
      assert.equal(deAdmin.favorito, false, "el favorito es solo de Diego");
      await llamar("PUT", "/tableros/PROJ-MKT01/favorito", DIEGO, { favorito: false });
      assert.equal((await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json.favorito, false);
    });

    test("3 dic: el líder o un admin pasa el liderazgo; el anterior queda como editor y al nuevo le llega un aviso", async () => {
      await reiniciar();
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/lider", DIEGO, { empleadoId: "EMP-002" })).status, 403, "un miembro no se lo da a sí mismo");
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/lider", ADMIN, { empleadoId: "EMP-999" })).status, 404, "tiene que estar en el proyecto");
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/lider", ADMIN, { empleadoId: "ADM-001" })).status, 409, "ya es líder");
      assert.deepEqual((await llamar("POST", "/tableros/PROJ-OPS01/lider", ADMIN, {})).json.errores.map((e: any) => e.campo), ["empleadoId"]);
      await llamar("PATCH", "/tableros/PROJ-OPS01/miembros/EMP-002", ADMIN, { permiso: "LECTOR" });
      const r = await llamar("POST", "/tableros/PROJ-OPS01/lider", ADMIN, { empleadoId: "EMP-002" });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      const t = r.json;
      assert.equal(t.lider.id, "EMP-002");
      assert.equal(t.personas.filter((p: any) => p.id === "EMP-002").length, 1, "no sale dos veces");
      assert.ok(t.personas.some((p: any) => p.id === "ADM-001"), "el anterior sigue en el proyecto");
      assert.equal(t.permisos["ADM-001"] ?? "EDITOR", "EDITOR");
      assert.equal(t.permisos["EMP-002"], "EDITOR", "su permiso de lector ya no aplica");
      const d = (await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json;
      assert.deepEqual([d.puedeBorrar, d.puedeHacerPrivado], [true, true], "ahora Diego es quien manda");
      assert.equal((await llamar("DELETE", "/tableros/PROJ-OPS01/miembros/EMP-002", ADMIN)).status, 409, "al nuevo líder no se le quita");
      assert.ok((await llamar("GET", "/me/notificaciones", DIEGO)).json.datos.some((n: any) => n.titulo === `Ahora lideras el proyecto: ${t.nombre}` && n.enlace === "/equipo/proyectos/tableros/PROJ-OPS01"));
    });

    test("16 nov (tanda 5): IA del tablero; sin IA, el resumen y los ítems salen por reglas y no se crea nada solo", async () => {
      await reiniciar();
      const r = await llamar("POST", "/tableros/PROJ-OPS01/ia/resumen", DIEGO, {});
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.conIa, false, "en pruebas no hay clave de IA");
      assert.match(r.json.texto, /^Estado: 0 de 3 ítems completados/);
      assert.match(r.json.texto, /Bloqueado: Cierre contable de septiembre \(Rosa Paredes\)/);
      assert.equal((await llamar("POST", "/tableros/PROJ-DIS01/ia/resumen", DIEGO, {})).status, 404, "no es miembro");

      const antes = (await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json.items.length;
      const p = await llamar("POST", "/tableros/PROJ-OPS01/ia/items", DIEGO, { texto: ["- Enviar contrato a Nativa @Rosa 20/11", "- Revisar facturas pendientes 2026-11-25", "x"].join("\n") });
      assert.equal(p.status, 200, JSON.stringify(p.json));
      assert.deepEqual(p.json.propuestas.map((x: any) => [x.nombre, x.responsableId, x.fecha]), [
        ["Enviar contrato a Nativa", "EMP-004", "2026-11-20"],
        ["Revisar facturas pendientes", null, "2026-11-25"],
      ]);
      assert.equal((await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json.items.length, antes, "proponer no crea nada");
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/ia/items", DIEGO, { texto: " " })).status, 422);
    });

    test("16 nov (tanda 5): el «Resumen del avance» del cliente viene apagado; lo activa el equipo y tiene tope al mes", async () => {
      await reiniciar();
      const servicio = uid(4, 4);
      const ruta = `/servicios-contratados/${servicio}/resumen-avance`;
      assert.deepEqual((await llamar("GET", ruta, VALERIA)).json, { disponible: false, restantes: 0 });
      assert.equal((await llamar("POST", ruta, VALERIA, {})).status, 409, "apagado por defecto");
      assert.equal((await llamar("PUT", `/clientes/${CASA_OLIVA}/resumen-avance`, VALERIA, { activo: true })).status, 403, "el cliente no se lo activa");
      const on = await llamar("PUT", `/clientes/${CASA_OLIVA}/resumen-avance`, ADMIN, { activo: true });
      assert.deepEqual(on.json, { activo: true, usadosMes: 0, tope: 20 });
      const r = await llamar("POST", ruta, VALERIA, {});
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.match(r.json.texto, /^Tu proyecto Diseño y desarrollo web - Casa Oliva va en \d+ %/);
      assert.doesNotMatch(r.json.texto, /IA|inteligencia artificial/i, "no dice que es IA");
      assert.equal(r.json.restantes, 19);
      assert.equal((await llamar("GET", `/clientes/${CASA_OLIVA}/resumen-avance`, ADMIN)).json.usadosMes, 1);
    });

    test("16 nov (tanda 4): marcas por empresa; el servicio y el tablero se enlazan a una marca y el tablero a un servicio, con etiquetas", async () => {
      await reiniciar();
      const nueva = await llamar("POST", `/clientes/${CASA_OLIVA}/marcas`, ADMIN, { nombre: "  Oliva   Kids " });
      assert.equal(nueva.status, 201, JSON.stringify(nueva.json));
      assert.deepEqual([nueva.json.nombre, nueva.json.clienteNombre, nueva.json.activa], ["Oliva Kids", "Casa Oliva", true]);
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/marcas`, ADMIN, { nombre: "oliva kids" })).status, 409, "no se repite");
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/marcas`, ADMIN, { nombre: " " })).status, 422);
      assert.ok((await llamar("GET", "/marcas", ADMIN)).json.datos.some((m: any) => m.id === nueva.json.id));
      assert.equal((await llamar("GET", "/marcas", VALERIA)).status, 403, "es del equipo");

      // El servicio toma la marca (y su nombre, para el título).
      const servicio = uid(4, 4);
      const sv = await llamar("PATCH", `/servicios-contratados/${servicio}`, ADMIN, { marcaId: nueva.json.id });
      assert.equal(sv.status, 200, JSON.stringify(sv.json));
      const pipe = (await llamar("GET", "/panel/proyectos", ADMIN)).json.datos.find((x: any) => x.servicioContratadoId === servicio);
      assert.equal(pipe.marcaId, nueva.json.id);
      assert.ok(pipe.titulo.endsWith("Oliva Kids"), pipe.titulo);

      // El tablero: primero su cliente; después la marca, el servicio y las etiquetas.
      await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { cliente: "Casa Oliva" });
      const t = await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { marcaId: nueva.json.id, servicioId: servicio, etiquetas: ["Urgente", "urgente", "  Q4 ", ""] });
      assert.equal(t.status, 200, JSON.stringify(t.json));
      assert.deepEqual([t.json.marcaId, t.json.servicioId, t.json.etiquetas], [nueva.json.id, servicio, ["Urgente", "Q4"]]);
      const lista = (await llamar("GET", "/tableros", DIEGO)).json.datos.find((x: any) => x.id === "PROJ-OPS01");
      assert.deepEqual([lista.marcaId, lista.servicioId, lista.etiquetas], [nueva.json.id, servicio, ["Urgente", "Q4"]]);
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { etiquetas: Array.from({ length: 11 }, (_, i) => `e${i}`) })).status, 422);

      // Una marca o un servicio de otro cliente, no.
      await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { cliente: "Inoo" });
      assert.deepEqual((await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { marcaId: nueva.json.id, servicioId: servicio })).json.errores.map((e: any) => e.campo), ["marcaId", "servicioId"]);
      // Cambiar el cliente suelta la marca y el servicio.
      const otro = (await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { cliente: "Nativa Café" })).json;
      assert.deepEqual([otro.marcaId, otro.servicioId, otro.etiquetas], [null, null, ["Urgente", "Q4"]]);

      // Renombrar la marca renombra el texto del servicio; desactivarla la deja fuera de las listas activas.
      const ren = await llamar("PATCH", `/marcas/${nueva.json.id}`, ADMIN, { nombre: "Oliva Niños", activa: false });
      assert.deepEqual([ren.json.nombre, ren.json.activa], ["Oliva Niños", false]);
      assert.ok((await llamar("GET", "/panel/proyectos", ADMIN)).json.datos.find((x: any) => x.servicioContratadoId === servicio).titulo.endsWith("Oliva Niños"));
    });

    test("16 nov (Ernesto): un tablero privado lo ven solo sus personas, ni los admins; solo el líder lo cambia", async () => {
      await reiniciar();
      assert.ok((await ids(ADMIN)).includes("PROJ-MKT01"), "antes el admin lo ve");
      assert.equal((await llamar("PATCH", "/tableros/PROJ-MKT01", CAMILA, { privado: true })).status, 403, "un miembro no lo hace privado");
      assert.equal((await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { privado: "sí" })).status, 422);
      const t = (await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { privado: true })).json;
      assert.deepEqual([t.privado, t.puedeHacerPrivado], [true, true]);
      assert.ok(!(await ids(ADMIN)).includes("PROJ-MKT01"), "el admin ya no lo ve en la lista");
      assert.equal((await llamar("GET", "/tableros/PROJ-MKT01", ADMIN)).status, 404, "ni entrando directo");
      assert.equal((await llamar("PATCH", "/tableros/PROJ-MKT01", ADMIN, { privado: false })).status, 404);
      const comoCamila = (await llamar("GET", "/tableros/PROJ-MKT01", CAMILA)).json;
      assert.deepEqual([comoCamila.privado, comoCamila.puedeHacerPrivado], [true, false], "su miembro sí lo ve");
      assert.equal((await llamar("GET", "/tableros", DIEGO)).json.datos.find((x: any) => x.id === "PROJ-MKT01").privado, true);
      await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { privado: false });
      assert.ok((await ids(ADMIN)).includes("PROJ-MKT01"), "abierto otra vez");
    });

    test("16 nov (Ernesto): arrastrar y soltar mueve un ítem antes de otro o al final de otro grupo", async () => {
      await reiniciar();
      const orden = (t: any) => t.items.map((i: any) => `${i.grupoId}:${i.id}`);
      const m = "/tableros/PROJ-OPS01/items";
      let t = (await llamar("POST", `${m}/item-ops-2/mover`, DIEGO, { antesDe: "item-ops-1" })).json;
      assert.deepEqual(orden(t), ["g-ops-1:item-ops-2", "g-ops-1:item-ops-1", "g-ops-2:item-ops-3"]);
      t = (await llamar("POST", `${m}/item-ops-2/mover`, DIEGO, { grupoId: "g-ops-2" })).json;
      assert.deepEqual(orden(t), ["g-ops-1:item-ops-1", "g-ops-2:item-ops-3", "g-ops-2:item-ops-2"], "al final del otro grupo");
      t = (await llamar("POST", `${m}/item-ops-2/mover`, DIEGO, { grupoId: "g-ops-2", antesDe: "item-ops-3" })).json;
      assert.deepEqual(orden(t), ["g-ops-1:item-ops-1", "g-ops-2:item-ops-2", "g-ops-2:item-ops-3"]);
      assert.equal((await llamar("POST", `${m}/item-ops-2/mover`, DIEGO, { grupoId: "g-ops-1", antesDe: "item-ops-3" })).status, 422, "antesDe de otro grupo");
      assert.equal((await llamar("POST", `${m}/item-ops-2/mover`, DIEGO, { grupoId: "g-nada" })).status, 422);
      assert.equal((await llamar("POST", `${m}/item-ops-2/mover`, CAMILA, { antesDe: "item-ops-1" })).status, 404, "no es miembro");
    });

    test("16 nov: compartir con enlace como en Docs (lector, comentador, editor); apagar o regenerar lo invalida", async () => {
      await reiniciar();
      const t0 = (await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json;
      assert.equal(t0.miPermiso, "EDITOR", "un miembro sin permiso guardado edita, como antes");
      assert.deepEqual((await llamar("POST", "/tableros/PROJ-OPS01/enlaces", DIEGO, { audiencia: "EQUIPO", permiso: "DUEÑO" })).json.errores.map((e: any) => e.campo), ["permiso"]);
      const t1 = (await llamar("POST", "/tableros/PROJ-OPS01/enlaces", DIEGO, { audiencia: "EQUIPO", permiso: "LECTOR" })).json;
      const token = t1.enlaces.find((e: any) => e.audiencia === "EQUIPO").token;
      assert.ok(typeof token === "string" && token.length > 20);
      assert.equal((await llamar("GET", "/tableros/PROJ-OPS01", CAMILA)).status, 404, "Camila todavía no está");

      const malo = token.slice(0, -2) + (token.endsWith("aa") ? "bb" : "aa");
      assert.equal((await llamar("POST", "/tableros-unirse", CAMILA, { token: malo })).status, 404, "firma alterada");
      const u = (await llamar("POST", "/tableros-unirse", CAMILA, { token })).json;
      assert.deepEqual([u.tableroId, u.permiso], ["PROJ-OPS01", "LECTOR"]);
      const comoCamila = (await llamar("GET", "/tableros/PROJ-OPS01", CAMILA)).json;
      assert.equal(comoCamila.miPermiso, "LECTOR");
      assert.equal(comoCamila.puedeEditar, false);
      assert.deepEqual(comoCamila.enlaces, [], "el lector no ve los enlaces");
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01", CAMILA, { estado: "En Progreso" })).status, 403, "el lector no edita");
      const item = comoCamila.items[0].id;
      assert.equal((await llamar("POST", `/tableros/PROJ-OPS01/items/${item}/actualizaciones`, CAMILA, { texto: "Hola" })).status, 403, "el lector no comenta");

      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01/miembros/EMP-003", DIEGO, { permiso: "COMENTADOR" })).status, 403, "solo el líder o un admin cambia permisos");
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01/miembros/EMP-003", ADMIN, { permiso: "COMENTADOR" })).json.permisos["EMP-003"], "COMENTADOR");
      assert.ok([200, 201].includes((await llamar("POST", `/tableros/PROJ-OPS01/items/${item}/actualizaciones`, CAMILA, { texto: "Ahora sí comento" })).status));
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01/miembros/ADM-001", ADMIN, { permiso: "LECTOR" })).status, 409, "el líder siempre edita");

      // Volver a entrar con un enlace de menor permiso no la baja.
      assert.equal((await llamar("POST", "/tableros-unirse", CAMILA, { token })).json.permiso, "COMENTADOR");
      // Apagar y regenerar.
      await llamar("PATCH", "/tableros/PROJ-OPS01/enlaces/EQUIPO", DIEGO, { activo: false });
      await llamar("DELETE", "/tableros/PROJ-OPS01/miembros/EMP-003", ADMIN);
      assert.equal((await llamar("POST", "/tableros-unirse", CAMILA, { token })).status, 404, "apagado");
      const t2 = (await llamar("POST", "/tableros/PROJ-OPS01/enlaces", DIEGO, { audiencia: "EQUIPO", permiso: "EDITOR" })).json;
      const nuevo = t2.enlaces.find((e: any) => e.audiencia === "EQUIPO").token;
      assert.notEqual(nuevo, token);
      assert.equal((await llamar("POST", "/tableros-unirse", CAMILA, { token })).status, 404, "el viejo ya no sirve");
      assert.equal((await llamar("POST", "/tableros-unirse", CAMILA, { token: nuevo })).json.permiso, "EDITOR");
      assert.equal((await llamar("POST", "/tableros-unirse", VALERIA, { token: nuevo })).status, 403, "un cliente no usa enlaces del equipo");
    });

    test("17 nov: invitados de afuera: crean su cuenta con el enlace y solo ven ese tablero, con su permiso", async () => {
      await reiniciar();
      const antesSecreto = process.env.SESION_SECRETO;
      process.env.SESION_SECRETO ??= "s".repeat(40);
      try {
        const deAud = (t: any, a: string) => t.enlaces.find((e: any) => e.audiencia === a).token;
        const token = deAud((await llamar("POST", "/tableros/PROJ-OPS01/enlaces", DIEGO, { audiencia: "INVITADO", permiso: "COMENTADOR" })).json, "INVITADO");
        const deEquipo = deAud((await llamar("POST", "/tableros/PROJ-OPS01/enlaces", DIEGO, { audiencia: "EQUIPO", permiso: "EDITOR" })).json, "EQUIPO");
        assert.equal((await llamar("POST", "/sesion/enlace-invitado", undefined, { token: deEquipo })).status, 404, "el enlace del equipo no sirve a invitados");
        assert.equal((await llamar("POST", "/sesion/enlace-invitado", undefined, { token })).json.permiso, "COMENTADOR");
        assert.deepEqual((await llamar("POST", "/sesion/invitado", undefined, { token, nombre: " ", email: "no-es-correo", clave: "corta" })).json.errores.map((e: any) => e.campo), ["nombre", "email", "clave"]);
        const correoDiego = (await llamar("GET", "/me", DIEGO)).json.usuario.email;
        assert.equal((await llamar("POST", "/sesion/invitado", undefined, { token, nombre: "Otro", email: correoDiego, clave: "ClaveSegura123" })).status, 409, "un correo con cuenta ingresa");
        assert.equal((await llamar("POST", "/sesion/invitado", undefined, { token: deEquipo, nombre: "Ana Libre", email: "ana@libre.pe", clave: "ClaveSegura123" })).status, 404);

        const r = await llamar("POST", "/sesion/invitado", undefined, { token, nombre: "Ana Libre", email: "ana@libre.pe", clave: "ClaveSegura123" });
        assert.equal(r.status, 200);
        assert.equal(r.json.tipo, "INVITADO");
        const ANA = r.json.token;
        assert.equal((await llamar("GET", "/me", ANA)).json.usuario.tipo, "INVITADO");
        assert.equal((await llamar("POST", "/sesion/invitado", undefined, { token, nombre: "Ana", email: "ANA@libre.pe", clave: "ClaveSegura123" })).status, 409, "no se registra dos veces");

        // Solo su tablero, sin cómo está compartido ni la lista del equipo.
        assert.deepEqual(await ids(ANA), ["PROJ-OPS01"]);
        assert.deepEqual((await llamar("GET", "/tableros", ANA)).json.equipo, []);
        assert.equal((await llamar("GET", "/tableros/PROJ-MKT01", ANA)).status, 404);
        const vista = (await llamar("GET", "/tableros/PROJ-OPS01", ANA)).json;
        assert.deepEqual([vista.miPermiso, vista.soyInvitado, vista.puedeEditar], ["COMENTADOR", true, false]);
        assert.deepEqual([vista.enlaces, vista.invitados, vista.automatizaciones, vista.permisos], [[], [], [], {}]);
        const item = vista.items[0].id;
        const c = await llamar("POST", `/tableros/PROJ-OPS01/items/${item}/actualizaciones`, ANA, { texto: "Se ve muy bien" });
        assert.ok([200, 201].includes(c.status), "el comentador comenta");
        const personas = new Set(vista.personas.map((p: any) => p.nombre));
        assert.ok(c.json.equipo.every((p: any) => personas.has(p.nombre)), "solo menciona a la gente del tablero");
        assert.equal((await llamar("PATCH", `/tableros/PROJ-OPS01/items/${item}`, ANA, { nombre: "Cambio" })).status, 403, "el comentador no cambia ítems");
        // Lo del equipo, nunca.
        for (const [m, ruta, cuerpo] of [["GET", "/tableros/PROJ-OPS01/candidatos"], ["PATCH", "/tableros/PROJ-OPS01", { estado: "Pausado" }], ["POST", "/tableros/PROJ-OPS01/enlaces", { audiencia: "INVITADO", permiso: "EDITOR" }], ["POST", "/tableros/PROJ-OPS01/grupos", { nombre: "X" }], ["GET", "/panel/personas"], ["GET", "/panel/equipo"], ["GET", "/panel/organigrama"], ["GET", "/panel/proyectos"]] as [string, string, unknown?][]) {
          assert.ok([403, 404].includes((await llamar(m, ruta, ANA, cuerpo)).status), `${m} ${ruta}`);
        }
        assert.deepEqual((await llamar("GET", "/clientes", ANA)).json.datos, [], "ningún cliente");
        assert.equal((await llamar("POST", "/tableros-unirse", ANA, { token: deEquipo })).status, 403, "el enlace del equipo no es para invitados");

        // El equipo la ve y el líder (o un admin) le cambia el permiso.
        const comoDiego = (await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json;
        const ana = comoDiego.invitados.find((x: any) => x.email === "ana@libre.pe");
        assert.deepEqual([ana.nombre, ana.permiso], ["Ana Libre", "COMENTADOR"]);
        assert.equal((await llamar("PATCH", `/tableros/PROJ-OPS01/invitados/${ana.id}`, DIEGO, { permiso: "EDITOR" })).status, 403, "un miembro no cambia permisos");
        assert.equal((await llamar("PATCH", `/tableros/PROJ-OPS01/invitados/${ana.id}`, ADMIN, { permiso: "EDITOR" })).json.invitados[0].permiso, "EDITOR");
        // Como editora cambia ítems, no la estructura.
        assert.equal((await llamar("PATCH", `/tableros/PROJ-OPS01/items/${item}`, ANA, { nombre: "Nombre nuevo" })).status, 200);
        assert.equal((await llamar("DELETE", `/tableros/PROJ-OPS01/items/${item}`, ANA)).status, 403);
        assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/columnas", ANA, { tipo: "text", nombre: "X" })).status, 403);
        // Volver a entrar con el enlace (de menor permiso) no la baja.
        assert.equal((await llamar("POST", "/tableros-unirse", ANA, { token })).json.permiso, "EDITOR");
        // Fuera: deja de verlo al instante.
        assert.equal((await llamar("DELETE", `/tableros/PROJ-OPS01/invitados/${ana.id}`, ADMIN)).json.invitados.length, 0);
        assert.equal((await llamar("GET", "/tableros/PROJ-OPS01", ANA)).status, 404);
        assert.deepEqual(await ids(ANA), []);
        // Con el enlace apagado no vuelve.
        await llamar("PATCH", "/tableros/PROJ-OPS01/enlaces/INVITADO", DIEGO, { activo: false });
        assert.equal((await llamar("POST", "/tableros-unirse", ANA, { token })).status, 404);
      } finally {
        if (antesSecreto === undefined) delete process.env.SESION_SECRETO;
      }
    });

    test("26 nov (fusión completa): al vincular, un grupo por etapa; la etapa arranca sola y lo de Inoo de una reunión va al tablero", async () => {
      await reiniciar();
      const t = (await llamar("POST", "/tableros", DIEGO, { nombre: "Landing 2027", cliente: "Casa Oliva", miembros: [uid(1, 6)] })).json;
      const contratado = await llamar("POST", `/clientes/${CASA_OLIVA}/servicios`, ADMIN, { servicioCodigo: "WEB", variante: "LANDING", fechaInicio: "2026-10-19", responsableId: uid(1, 3), detalle: { tamano: "GRANDE", paginas: 1, cms: "WORDPRESS", alcanceWeb: "SOLO_WEB" }, inooworkProyectoId: t.id });
      assert.equal(contratado.status, 201);
      const sid = contratado.json.servicioContratadoId ?? contratado.json.id;
      const v = (await llamar("PATCH", `/tableros/${t.id}`, DIEGO, { servicioId: sid })).json;
      const etapas = (await llamar("GET", `/servicios-contratados/${sid}`, DIEGO)).json.etapas;
      const deEtapa = v.grupos.filter((g: any) => g.etapaId);
      assert.deepEqual(deEtapa.map((g: any) => g.etapaId), etapas.map((e: any) => e.id), "un grupo por etapa, en orden");
      assert.equal(deEtapa[0].nombre, `Etapa 1 · ${etapas[0].nombre}`);
      assert.ok(!v.grupos.some((g: any) => g.nombre === "To-Do"), "el «To-Do» vacío con que nace el tablero sobra");
      const otra = (await llamar("POST", `/tableros/${t.id}/ordenar-por-etapas`, DIEGO)).json;
      assert.equal(otra.grupos.length, v.grupos.length, "ordenar de nuevo no repite grupos");

      // Una fila que arranca en el grupo de la etapa la pone «En progreso».
      assert.equal(etapas[0].estado, "SIN_INICIAR");
      await llamar("POST", `/tableros/${t.id}/items`, DIEGO, { nombre: "Wireframes", grupoId: deEtapa[0].id, estado: "En Progreso" });
      const despues = (await llamar("GET", `/servicios-contratados/${sid}`, DIEGO)).json.etapas;
      assert.equal(despues[0].estado, "EN_PROGRESO");
      assert.equal(despues[1].estado, "SIN_INICIAR", "las demás no se tocan");

      // Renombrar la etapa renombra su grupo; agregar una suma su grupo.
      await llamar("PATCH", `/servicios-contratados/${sid}/etapas/${etapas[1].id}`, DIEGO, { nombre: "Diseño visual" });
      await llamar("POST", `/servicios-contratados/${sid}/etapas`, DIEGO, { nombre: "Capacitación" });
      const g2 = (await llamar("GET", `/tableros/${t.id}`, DIEGO)).json.grupos;
      assert.equal(g2.find((g: any) => g.etapaId === etapas[1].id).nombre, "Etapa 2 · Diseño visual");
      assert.equal(g2.filter((g: any) => g.etapaId).length, etapas.length + 1);
      // 2 dic: el orden que el equipo les da a mano se respeta cuando cambian las etapas.
      const [primera, segunda] = g2.filter((g: any) => g.etapaId);
      await llamar("POST", `/tableros/${t.id}/grupos/${primera.id}/mover`, DIEGO, { antesDe: null });
      await llamar("PATCH", `/servicios-contratados/${sid}/etapas/${etapas[0].id}`, DIEGO, { nombre: "Kickoff" });
      const g3 = (await llamar("GET", `/tableros/${t.id}`, DIEGO)).json.grupos;
      assert.equal(g3[0].id, segunda.id, "la etapa 2 sigue arriba");
      assert.deepEqual([g3.at(-1).id, g3.at(-1).nombre], [primera.id, "Etapa 1 · Kickoff"], "la 1 sigue al final, con su nombre nuevo");

      // Lo de Inoo que queda de una reunión entra como fila en el grupo de la etapa en curso.
      const r = (await llamar("POST", `/servicios-contratados/${sid}/reuniones`, DIEGO, { titulo: "Revisión de wireframes", fecha: "2026-10-20T15:00:00Z" })).json;
      const cerrada = await llamar("PATCH", `/reuniones/${r.id}`, DIEGO, { estado: "REALIZADA", conAcuerdos: true, resumen: "Se aprobaron los wireframes con un cambio.", pendientes: [{ texto: "Ajustar el menú", de: "INOO", responsableId: uid(1, 3) }] });
      assert.deepEqual(cerrada.json.pendientesCreados, { requerimientos: 0, tareas: 1 });
      const fila = (await llamar("GET", `/tableros/${t.id}`, DIEGO)).json.items.find((i: any) => i.nombre === "Ajustar el menú");
      assert.equal(fila.grupoId, deEtapa[0].id);
      assert.equal(fila.responsable?.nombre, "Diego Castro");
      assert.deepEqual((await llamar("GET", `/servicios-contratados/${sid}/tareas`, DIEGO)).json.datos, [], "no queda una tarea aparte");
    });

    test("26 nov: compartir «sin pedidos» no le pide formularios al cliente", async () => {
      await reiniciar();
      const antes = (await llamar("GET", `/clientes/${CASA_OLIVA}/requerimientos`, VALERIA)).json.datos.length;
      const r = await llamar("POST", `/clientes/${CASA_OLIVA}/servicios`, ADMIN, { servicioCodigo: "WEB", variante: "LANDING", fechaInicio: "2026-10-19", responsableId: uid(1, 3), detalle: { tamano: "GRANDE", paginas: 1, cms: "WORDPRESS", alcanceWeb: "SOLO_WEB" }, sinPedidos: true });
      assert.equal(r.status, 201);
      assert.equal((await llamar("GET", `/clientes/${CASA_OLIVA}/requerimientos`, VALERIA)).json.datos.length, antes);
    });

    test("30 nov (Arleth): duplicar un grupo, con o sin los datos de sus filas, sin archivos", async () => {
      await reiniciar();
      const t0 = (await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json;
      const g = t0.grupos[0];
      const filas = t0.items.filter((i: any) => i.grupoId === g.id);
      assert.ok(filas.length > 0);
      // Una fila con estado, fecha y un archivo, y un subítem.
      const f0 = filas[0].id;
      await llamar("PATCH", `/tableros/PROJ-OPS01/items/${f0}`, DIEGO, { estado: "En Progreso", fecha: "2026-12-10" });
      await llamar("POST", `/tableros/PROJ-OPS01/items/${f0}/subitems`, DIEGO, { nombre: "Revisar textos" });
      const conCol = (await llamar("POST", "/tableros/PROJ-OPS01/columnas", ADMIN, { tipo: "file", nombre: "Archivos" })).json;
      const col = conCol.columnas.find((c: any) => c.tipo === "file").id;
      await llamar("POST", `/tableros/PROJ-OPS01/items/${f0}/columnas/${col}/archivos`, DIEGO, { nombre: "a.png", mime: "image/png", base64: Buffer.from("a").toString("base64") });

      assert.equal((await llamar("POST", `/tableros/PROJ-OPS01/grupos/${g.id}/duplicar`, VALERIA, {})).status, 403, "un cliente no");
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/grupos/no-existe/duplicar", DIEGO, {})).status, 404);
      assert.equal((await llamar("POST", `/tableros/PROJ-OPS01/grupos/${g.id}/duplicar`, DIEGO, { nombre: " " })).status, 422);

      const solo = (await llamar("POST", `/tableros/PROJ-OPS01/grupos/${g.id}/duplicar`, DIEGO, { nombre: "Copia limpia" })).json;
      const i = solo.grupos.findIndex((x: any) => x.id === g.id);
      assert.equal(solo.grupos[i + 1].nombre, "Copia limpia", "queda justo debajo");
      const limpias = solo.items.filter((x: any) => x.grupoId === solo.grupos[i + 1].id);
      assert.deepEqual(limpias.map((x: any) => x.nombre), filas.map((x: any) => x.nombre), "las mismas filas");
      const l0 = limpias[0];
      assert.deepEqual([l0.estado, l0.fecha, l0.responsable, l0.subitems.map((x: any) => x.nombre)], ["Sin Iniciar", null, null, ["Revisar textos"]]);
      assert.ok(!l0.datos?.[col], "sin archivos");
      assert.ok(!limpias.some((x: any) => filas.some((y: any) => y.id === x.id)), "ids nuevos");

      const todo = (await llamar("POST", `/tableros/PROJ-OPS01/grupos/${g.id}/duplicar`, DIEGO, { nombre: "Copia completa", conDatos: true })).json;
      const c0 = todo.items.find((x: any) => x.grupoId === todo.grupos[i + 1].id && x.nombre === filas[0].nombre);
      assert.equal(todo.grupos[i + 1].nombre, "Copia completa");
      assert.deepEqual([c0.estado, c0.fecha], ["En Progreso", "2026-12-10"], "con sus datos");
      assert.ok(!c0.datos?.[col], "pero nunca los archivos");
      const original = todo.items.find((x: any) => x.id === f0);
      assert.equal(original.datos[col].length, 1, "el original conserva su archivo");
    });

    test("26 nov: borrar manda a la papelera y se restaura en su lugar (fila y subítem)", async () => {
      await reiniciar();
      const antes = (await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json;
      const orden = antes.items.map((i: any) => i.id);
      const fila = orden[1];
      const sub = (await llamar("POST", `/tableros/PROJ-OPS01/items/${orden[0]}/subitems`, DIEGO, { nombre: "Revisar textos" })).json.items[0].subitems.at(-1).id;
      const b = (await llamar("DELETE", `/tableros/PROJ-OPS01/items/${fila}`, DIEGO)).json;
      assert.ok(!b.items.some((i: any) => i.id === fila));
      assert.equal(b.papelera[0].id, fila);
      assert.equal(b.papelera[0].tipo, "ITEM");
      assert.ok(b.papelera[0].borradoPor);
      const s = (await llamar("DELETE", `/tableros/PROJ-OPS01/items/${orden[0]}/subitems/${sub}`, DIEGO)).json;
      assert.deepEqual([s.papelera[0].id, s.papelera[0].tipo, s.papelera[0].fila], [sub, "SUBITEM", antes.items[0].nombre]);
      // Restaura cualquiera que edite (no hace falta ser líder), y vuelve al mismo lugar.
      const r = (await llamar("POST", `/tableros/PROJ-OPS01/papelera/${fila}/restaurar`, ADMIN)).json;
      assert.deepEqual(r.items.map((i: any) => i.id), orden);
      assert.ok((await llamar("POST", `/tableros/PROJ-OPS01/papelera/${sub}/restaurar`, DIEGO)).json.items[0].subitems.some((x: any) => x.id === sub));
      assert.equal((await llamar("POST", `/tableros/PROJ-OPS01/papelera/${fila}/restaurar`, DIEGO)).status, 409, "ya no está en la papelera");
      assert.equal((await llamar("POST", `/tableros/PROJ-OPS01/papelera/${fila}/restaurar`, VALERIA)).status, 403, "un cliente no");
      assert.deepEqual((await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json.papelera, []);
    });

    test("26 nov: un cliente invitado por correo ve ese tablero; como editor sube archivos, pero no los quita", async () => {
      await reiniciar();
      const correo = (await llamar("GET", "/me", VALERIA)).json.usuario.email;
      assert.deepEqual((await llamar("POST", "/tableros/PROJ-OPS01/invitados", ADMIN, { email: "nadie@x.pe", permiso: "EDITOR" })).json.errores.map((e: any) => e.campo), ["email"]);
      const correoDiego = (await llamar("GET", "/me", DIEGO)).json.usuario.email;
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/invitados", ADMIN, { email: correoDiego, permiso: "EDITOR" })).status, 422, "el equipo entra como miembro, no como invitado");
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/invitados", DIEGO, { email: correo, permiso: "EDITOR" })).status, 403, "un miembro no invita");
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/invitados", VALERIA, { email: correo, permiso: "EDITOR" })).status, 403, "el cliente no se invita solo");
      const t = (await llamar("POST", "/tableros/PROJ-OPS01/invitados", ADMIN, { email: correo.toUpperCase(), permiso: "EDITOR" })).json;
      assert.deepEqual(t.invitados.map((x: any) => [x.email, x.permiso]), [[correo, "EDITOR"]]);

      assert.deepEqual(await ids(VALERIA), ["PROJ-OPS01"]);
      assert.equal((await llamar("GET", "/tableros/PROJ-MKT01", VALERIA)).status, 404);
      const vista = (await llamar("GET", "/tableros/PROJ-OPS01", VALERIA)).json;
      assert.deepEqual([vista.soyInvitado, vista.puedeEditar, vista.invitados, vista.automatizaciones], [true, true, [], []]);
      const item = vista.items[0].id;
      const col = vista.columnas.find((c: any) => c.tipo === "file")?.id ?? (await llamar("POST", "/tableros/PROJ-OPS01/columnas", ADMIN, { tipo: "file", nombre: "Archivos" })).json.columnas.find((c: any) => c.tipo === "file").id;
      assert.ok([200, 201].includes((await llamar("POST", `/tableros/PROJ-OPS01/items/${item}/actualizaciones`, VALERIA, { texto: "Les dejo el logo" })).status), "comenta");
      const subida = await llamar("POST", `/tableros/PROJ-OPS01/items/${item}/columnas/${col}/archivos`, VALERIA, { nombre: "logo.png", mime: "image/png", base64: Buffer.from("png").toString("base64") });
      assert.equal(subida.status, 200, "como editora sube archivos");
      const archivo = subida.json.items.find((i: any) => i.id === item).datos[col].at(-1).id;
      assert.equal((await llamar("DELETE", `/tableros/PROJ-OPS01/items/${item}/columnas/${col}/archivos/${archivo}`, VALERIA)).status, 403, "quitar es del equipo");
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/columnas", VALERIA, { tipo: "text", nombre: "X" })).status, 403, "no toca la estructura");
      // Su portal de cliente sigue igual: solo su cuenta.
      assert.deepEqual((await llamar("GET", "/clientes", VALERIA)).json.datos.map((c: any) => c.id), [CASA_OLIVA]);
      // Como lectora no sube.
      await llamar("POST", "/tableros/PROJ-OPS01/invitados", ADMIN, { email: correo, permiso: "LECTOR" });
      assert.equal((await llamar("POST", `/tableros/PROJ-OPS01/items/${item}/columnas/${col}/archivos`, VALERIA, { nombre: "b.png", mime: "image/png", base64: Buffer.from("b").toString("base64") })).status, 403);
      const valeria = (await llamar("GET", "/tableros/PROJ-OPS01", ADMIN)).json.invitados[0].id;
      await llamar("DELETE", `/tableros/PROJ-OPS01/invitados/${valeria}`, ADMIN);
      assert.deepEqual(await ids(VALERIA), []);
    });

    test("17 nov: carpetas en Proyectos (empresa → marca → carpeta → subcarpeta); borrar sube un nivel", async () => {
      await reiniciar();
      // PROJ-MKT01 es de Inoo: carpetas internas.
      assert.equal((await llamar("GET", "/carpetas", VALERIA)).status, 403, "el cliente no ve carpetas");
      assert.deepEqual((await llamar("POST", "/carpetas", DIEGO, { empresa: "", nombre: "" })).json.errores.map((e: any) => e.campo).sort(), ["empresa", "nombre"]);
      const rrhh = await llamar("POST", "/carpetas", DIEGO, { empresa: "Inoo", nombre: "Campañas 2027" });
      assert.equal(rrhh.status, 201);
      assert.equal((await llamar("POST", "/carpetas", DIEGO, { empresa: "Inoo", nombre: "campañas 2027 " })).status, 409, "no se repite el nombre en el mismo lugar");
      const sub = (await llamar("POST", "/carpetas", DIEGO, { empresa: "Inoo", padreId: rrhh.json.id, nombre: "Verano" })).json;
      assert.equal(sub.padreId, rrhh.json.id);
      assert.deepEqual((await llamar("POST", "/carpetas", DIEGO, { empresa: "Inoo", padreId: sub.id, nombre: "Más hondo" })).json.errores.map((e: any) => e.campo), ["padreId"], "solo un nivel");
      assert.deepEqual((await llamar("POST", "/carpetas", DIEGO, { empresa: "Casa Oliva", padreId: rrhh.json.id, nombre: "X" })).json.errores.map((e: any) => e.campo), ["padreId"], "el padre es de otra empresa");

      // Mover el proyecto a la subcarpeta (es de Inoo); a una carpeta de otra empresa, no.
      const otra = (await llamar("POST", "/carpetas", DIEGO, { empresa: "Casa Oliva", nombre: "Web" })).json;
      assert.deepEqual((await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { carpetaId: otra.id })).json.errores.map((e: any) => e.campo), ["carpetaId"]);
      assert.equal((await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { carpetaId: sub.id })).json.carpetaId, sub.id);
      const enLista = async () => (await llamar("GET", "/tableros", DIEGO)).json.datos.find((x: any) => x.id === "PROJ-MKT01");
      const t = await enLista();
      assert.equal(t.carpetaId, sub.id);
      assert.ok(Array.isArray(t.personaIds) && t.personaIds.length > 0, "quiénes están, para filtrar");
      assert.ok("actualizadoEn" in t);
      assert.ok((await llamar("GET", "/tableros", DIEGO)).json.equipo.every((p: any) => typeof p.empleadoId === "string"));

      // Renombrar y borrar (solo Admin): el proyecto sube a la carpeta de arriba.
      assert.equal((await llamar("PATCH", `/carpetas/${sub.id}`, DIEGO, { nombre: "Verano 2027" })).json.nombre, "Verano 2027");
      assert.equal((await llamar("DELETE", `/carpetas/${sub.id}`, DIEGO)).status, 403);
      assert.ok([200, 204].includes((await llamar("DELETE", `/carpetas/${sub.id}`, ADMIN)).status));
      assert.equal((await enLista()).carpetaId, rrhh.json.id, "sube a la de arriba");
      assert.ok([200, 204].includes((await llamar("DELETE", `/carpetas/${rrhh.json.id}`, ADMIN)).status));
      assert.equal((await enLista()).carpetaId, null, "y después a la empresa");
      assert.ok(!(await llamar("GET", "/carpetas", DIEGO)).json.datos.some((c: any) => c.id === rrhh.json.id));
      // Sacarlo de la carpeta.
      const c2 = (await llamar("POST", "/carpetas", DIEGO, { empresa: "Inoo", nombre: "Otra" })).json;
      await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { carpetaId: c2.id });
      assert.equal((await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { carpetaId: null })).json.carpetaId, null);
    });

    test("17 nov: el nombre y la descripción se editan desde el portal (quien edita)", async () => {
      await reiniciar();
      const t = (await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { nombre: "  Operaciones 2027 ", descripcion: "Grilla: https://docs.google.com/x" })).json;
      assert.deepEqual([t.nombre, t.descripcion], ["Operaciones 2027", "Grilla: https://docs.google.com/x"]);
      assert.deepEqual((await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { nombre: " ", descripcion: "x".repeat(2001) })).json.errores.map((e: any) => e.campo).sort(), ["descripcion", "nombre"]);
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01", CAMILA, { nombre: "Otro" })).status, 404, "no es miembro");
    });

    test("18 nov: videos al Drive de Inoo: el navegador sube directo, entra a la celda y se mira por tramos", async () => {
      await reiniciar();
      const t0 = (await llamar("GET", "/tableros/PROJ-OPS01", DIEGO)).json;
      let col = t0.columnas.find((c: any) => c.tipo === "file")?.id;
      if (!col) col = (await llamar("POST", "/tableros/PROJ-OPS01/columnas", DIEGO, { tipo: "file", nombre: "Videos" })).json.columnas.find((c: any) => c.tipo === "file").id;
      const item = t0.items[0].id;
      const base = `/tableros/PROJ-OPS01/items/${item}/columnas/${col}/videos`;
      assert.deepEqual((await llamar("POST", base, DIEGO, { nombre: "x.pdf", mime: "application/pdf", bytes: 10 })).json.errores.map((e: any) => e.campo), ["mime"]);
      assert.equal((await llamar("POST", base, CAMILA, { nombre: "corte.mp4", mime: "video/mp4", bytes: 6 })).status, 404, "no es miembro");
      const ini = await llamar("POST", base, DIEGO, { nombre: "corte.mp4", mime: "video/mp4", bytes: 6 });
      if (ini.status === 503) {
        assert.equal(ini.json.codigo, "DRIVE_NO_CONFIGURADO", "sin Drive conectado lo dice claro");
        return;
      }
      assert.equal(ini.status, 200);
      assert.equal((await llamar("POST", `${base}/listo`, DIEGO, { ref: ini.json.ref })).json.codigo, "SUBIDA_INCOMPLETA", "todavía no subió");
      assert.equal((await llamar("POST", `${base}/listo`, DIEGO, { ref: "falso.x" })).status, 422);
      // El navegador hace PUT directo a la URL de subida.
      const subida = await manejar(new Request(`http://local${ini.json.url}`, { method: "PUT", headers: { "content-type": "video/mp4" }, body: new Uint8Array([0, 1, 2, 3, 4, 5]) }));
      assert.equal(subida.status, 200);
      const t1 = (await llamar("POST", `${base}/listo`, DIEGO, { ref: ini.json.ref })).json;
      const archivo = (t1.items.find((i: any) => i.id === item).datos[col] as any[]).find((x) => x.nombre === "corte.mp4");
      assert.equal(archivo.enDrive, true);
      assert.equal(archivo.bytes, 6);
      const version = archivo.versiones[0].id;
      // Se mira con un enlace firmado y por tramos (Range).
      const enlace = (await llamar("GET", `/tableros/PROJ-OPS01/archivos/${version}/enlace`, DIEGO)).json;
      assert.match(enlace.url, /\/api\/v1\/videos-tablero\//);
      const tramo = await manejar(new Request(`http://local${enlace.url}`, { headers: { range: "bytes=2-3" } }));
      assert.equal(tramo.status, 206);
      assert.deepEqual([...new Uint8Array(await tramo.arrayBuffer())], [2, 3]);
      assert.equal((await manejar(new Request(`http://local${enlace.url.slice(0, -3)}abc`))).status, 403, "firma alterada");
      assert.equal((await llamar("GET", `/tableros/PROJ-OPS01/archivos/${version}/enlace`, CAMILA)).status, 404, "quien no ve el tablero, no");
      // Versión nueva del mismo video.
      const v2 = await llamar("POST", base, DIEGO, { nombre: "corte-v2.mp4", mime: "video/mp4", bytes: 3, archivoId: archivo.id });
      await manejar(new Request(`http://local${v2.json.url}`, { method: "PUT", body: new Uint8Array([9, 9, 9]) }));
      const t2 = (await llamar("POST", `${base}/listo`, DIEGO, { ref: v2.json.ref })).json;
      const a2 = (t2.items.find((i: any) => i.id === item).datos[col] as any[]).find((x) => x.id === archivo.id);
      assert.deepEqual([a2.version, a2.nombre, a2.versiones.length], [2, "corte-v2.mp4", 2]);
    });

    test("18 nov: un comentario de una foto lo corrige quien lo escribió y lo borra él o un admin", async () => {
      await reiniciar();
      const t0 = (await llamar("POST", "/tableros/PROJ-OPS01/columnas", DIEGO, { tipo: "file", nombre: "Piezas" })).json;
      const col = t0.columnas.find((c: any) => c.nombre === "Piezas").id;
      const item = t0.items[0].id;
      const png = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEklEQVR42mNk+M9Qz0AEYBxVSFIAAPNbB/3E14+zAAAAAElFTkSuQmCC";
      const t1 = (await llamar("POST", `/tableros/PROJ-OPS01/items/${item}/columnas/${col}/archivos`, DIEGO, { nombre: "pieza.png", mime: "image/png", base64: png })).json;
      const archivo = (t1.items.find((i: any) => i.id === item).datos[col] as any[])[0].id;
      const ruta = `/tableros/PROJ-OPS01/archivos/${archivo}/comentarios`;
      const c1 = (await llamar("POST", ruta, DIEGO, { texto: "El logo más grande", ancla: { x: 0.5, y: 0.5, t: null } })).json.datos[0];
      assert.deepEqual([c1.esMio, c1.puedeBorrar, c1.editadoEn], [true, true, null]);
      const comoAdmin = (await llamar("GET", ruta, ADMIN)).json.datos[0];
      assert.deepEqual([comoAdmin.esMio, comoAdmin.puedeBorrar], [false, true], "el admin no lo corrige, pero lo puede borrar");
      assert.equal((await llamar("PATCH", `${ruta}/${c1.id}`, ADMIN, { texto: "Otro texto" })).status, 403, "solo quien lo escribió lo corrige");
      assert.deepEqual((await llamar("PATCH", `${ruta}/${c1.id}`, DIEGO, { texto: " " })).json.errores.map((e: any) => e.campo), ["texto"]);
      const editado = (await llamar("PATCH", `${ruta}/${c1.id}`, DIEGO, { texto: "El logo un 20 % más grande" })).json.datos[0];
      assert.equal(editado.texto, "El logo un 20 % más grande");
      assert.ok(editado.editadoEn, "queda marcado como editado");
      assert.deepEqual(editado.ancla, { x: 0.5, y: 0.5, t: null }, "el punto se conserva");
      assert.equal((await llamar("DELETE", `${ruta}/00000000-0000-4000-8000-000000000000`, DIEGO)).status, 404);
      // Camila (miembro, no admin) no borra lo de Diego; un admin sí.
      await llamar("POST", "/tableros/PROJ-OPS01/miembros", DIEGO, { usuarioIds: [uid(1, 6)] });
      assert.equal((await llamar("GET", ruta, CAMILA)).json.datos[0].puedeBorrar, false);
      assert.equal((await llamar("DELETE", `${ruta}/${c1.id}`, CAMILA)).status, 403);
      assert.deepEqual((await llamar("DELETE", `${ruta}/${c1.id}`, ADMIN)).json.datos, []);
    });

    test("18 nov (Ernesto): al culminar un proyecto, sus ítems vencidos dejan de estar en Mi trabajo", async () => {
      await reiniciar();
      const antes = (await llamar("GET", "/mi-trabajo", DIEGO)).json.datos.filter((x: any) => x.tableroId === "PROJ-MKT01");
      assert.ok(antes.length > 0 && antes.some((x: any) => x.vencido), "tenía pendientes vencidos en ese tablero");
      assert.equal((await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { estado: "Completado" })).status, 200);
      assert.deepEqual((await llamar("GET", "/mi-trabajo", DIEGO)).json.datos.filter((x: any) => x.tableroId === "PROJ-MKT01"), []);
    });

    test("cada uno ve los proyectos donde es líder o miembro; el nivel ADMIN, todos; el cliente, nada", async () => {
      await reiniciar();
      assert.deepEqual(await ids(DIEGO), ["PROJ-MKT01", "PROJ-OPS01"]);
      assert.deepEqual(await ids(CAMILA), ["PROJ-DIS01", "PROJ-MKT01"]);
      assert.deepEqual(await ids(ADMIN), ["PROJ-DIS01", "PROJ-MKT01", "PROJ-OPS01"]);
      assert.deepEqual(await ids(VALERIA), [], "26 nov: el cliente solo ve los tableros donde lo invitaron");
      assert.equal((await llamar("GET", "/tableros/PROJ-DIS01", DIEGO)).status, 404, "no es miembro");
      const lista = (await llamar("GET", "/tableros", DIEGO)).json;
      assert.equal(lista.conectado, false, "proyectos de demo");
      const deId = (id: string) => lista.datos.find((x: any) => x.id === id);
      assert.deepEqual([deId("PROJ-MKT01").cliente, deId("PROJ-MKT01").esMio], ["Inoo", true]);
      assert.equal(deId("PROJ-OPS01").cliente, null, "sin cliente asignado todavía");
      assert.equal((await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json.cliente, "Inoo");
      const deAdmin = (await llamar("GET", "/tableros", ADMIN)).json.datos.find((x: any) => x.id === "PROJ-DIS01");
      assert.deepEqual([deAdmin.cliente, deAdmin.esMio], ["Casa Oliva", false], "el ADMIN lo ve sin ser miembro");
      assert.deepEqual(lista.datos.find((x: any) => x.id === "PROJ-MKT01").items, { total: 5, completados: 1, vencidos: VENCIDOS_MKT() });

      const t = (await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json;
      assert.deepEqual(t.grupos.map((g: any) => g.nombre), ["Octubre", "Noviembre"]);
      assert.deepEqual(t.columnas, [{ id: "col-canal", nombre: "Canal", tipo: "text", config: null }]);
      assert.deepEqual(t.vistas.map((v: any) => v.tipo), ["TABLA", "KANBAN", "LINEA_TIEMPO", "CALENDARIO"]);
      assert.deepEqual(t.personas.map((x: any) => x.nombre), ["Diego Castro", "Camila Paredes"]);
      const cal = t.items.find((i: any) => i.id === "item-mkt-1");
      assert.deepEqual([cal.estado, cal.prioridad, cal.valores["col-canal"], cal.subitems.length], ["En Progreso", "Alta", "LinkedIn", 2]);
    });

    test("ítems, subítems y grupos se editan desde el portal y quedan en InooWork", async () => {
      await reiniciar();
      const nuevo = await llamar("POST", "/tableros/PROJ-MKT01/items", DIEGO, { nombre: "Brief de la campaña", grupoId: "g-mkt-sig" });
      assert.equal(nuevo.status, 200);
      const item = nuevo.json.items.find((i: any) => i.nombre === "Brief de la campaña");
      assert.deepEqual([item.estado, item.prioridad, item.grupoId], ["Sin Iniciar", "Media", "g-mkt-sig"], "como lo crea InooWork");

      const cambio = await llamar("PATCH", `/tableros/PROJ-MKT01/items/${item.id}`, DIEGO, { estado: "En Revisión", responsableId: "EMP-003", fecha: "2026-11-10", prioridad: "Urgente", valores: { "col-canal": "Instagram" } });
      const i2 = cambio.json.items.find((i: any) => i.id === item.id);
      assert.deepEqual([i2.estado, i2.responsable.nombre, i2.fecha, i2.prioridad, i2.valores["col-canal"]], ["En Revisión", "Camila Paredes", "2026-11-10", "Urgente", "Instagram"]);
      const malo = await llamar("PATCH", `/tableros/PROJ-MKT01/items/${item.id}`, DIEGO, { responsableId: "EMP-004", estado: "Hecho", valores: { otra: "x" } });
      assert.deepEqual(malo.json.errores.map((e: any) => e.campo).sort(), ["estado", "responsableId", "valores.otra"]);

      // Lo que cambió otra persona entretanto no se pisa: cada cambio parte del proyecto recién leído.
      await llamar("PATCH", `/tableros/PROJ-MKT01/items/${item.id}`, CAMILA, { notas: "Con referencias de la marca" });
      const ambos = (await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json.items.find((i: any) => i.id === item.id);
      assert.deepEqual([ambos.estado, ambos.notas], ["En Revisión", "Con referencias de la marca"]);

      const conSub = (await llamar("POST", `/tableros/PROJ-MKT01/items/${item.id}/subitems`, DIEGO, { nombre: "Reunir referencias" })).json;
      const sub = conSub.items.find((i: any) => i.id === item.id).subitems[0];
      assert.deepEqual([sub.nombre, sub.estado], ["Reunir referencias", "Sin Iniciar"]);
      await llamar("PATCH", `/tableros/PROJ-MKT01/items/${item.id}/subitems/${sub.id}`, DIEGO, { estado: "Completado", responsableId: "EMP-002" });
      const subs = (await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json.items.find((i: any) => i.id === item.id).subitems;
      assert.deepEqual([subs[0].estado, subs[0].responsable.nombre], ["Completado", "Diego Castro"]);
      assert.equal((await llamar("DELETE", `/tableros/PROJ-MKT01/items/${item.id}/subitems/${sub.id}`, DIEGO)).json.items.find((i: any) => i.id === item.id).subitems.length, 0);

      const creado = (await llamar("POST", "/tableros/PROJ-MKT01/grupos", DIEGO, { nombre: "Diciembre" })).json;
      assert.equal(creado.grupos[0].nombre, "Diciembre", "el grupo nuevo queda al inicio");
      const g = creado.grupos[0];
      await llamar("PATCH", `/tableros/PROJ-MKT01/items/${item.id}`, DIEGO, { grupoId: g.id });
      const sinGrupo = (await llamar("DELETE", `/tableros/PROJ-MKT01/grupos/${g.id}`, DIEGO)).json;
      assert.equal(sinGrupo.items.find((i: any) => i.id === item.id).grupoId, "g-mkt-mes", "sus ítems pasan al primer grupo");
      assert.equal((await llamar("DELETE", "/tableros/PROJ-DIS01/grupos/g-dis-1", CAMILA)).json.codigo, "ULTIMO_GRUPO");

      assert.equal((await llamar("DELETE", `/tableros/PROJ-MKT01/items/${item.id}`, DIEGO)).json.items.some((i: any) => i.id === item.id), false);
      assert.equal((await llamar("POST", "/tableros/PROJ-OPS01/items", CAMILA, { nombre: "x", grupoId: "g-ops-1" })).status, 404, "Camila no es de Operaciones");
      assert.equal((await llamar("POST", "/tableros/PROJ-MKT01/items", ROSA, { nombre: "Revisar presupuesto", grupoId: "g-mkt-mes" })).status, 200, "el nivel ADMIN edita todo, como el admin de InooWork");
    });

    test("2 dic (Ernesto): el grupo nuevo va al inicio y el orden se guarda para todos", async () => {
      await reiniciar();
      const nombres = (t: { grupos: { nombre: string }[] }) => t.grupos.map((g) => g.nombre);
      const de = (t: { items: { id: string; grupoId: string }[] }, grupoId: string) => t.items.filter((i) => i.grupoId === grupoId).map((i) => i.id).sort();
      const inicial = (await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json;
      assert.deepEqual(nombres(inicial), ["Octubre", "Noviembre"]);
      const filasOctubre = de(inicial, "g-mkt-mes");

      const creado = (await llamar("POST", "/tableros/PROJ-MKT01/grupos", DIEGO, { nombre: "Diciembre" })).json;
      assert.deepEqual(nombres(creado), ["Diciembre", "Octubre", "Noviembre"]);
      const dic = creado.grupos[0].id;
      assert.equal((await llamar("POST", "/tableros/PROJ-MKT01/grupos/g-mkt-sig/mover", VALERIA, { antesDe: dic })).status, 403, "un cliente no reordena");
      assert.equal((await llamar("POST", "/tableros/PROJ-DIS01/grupos/g-dis-1/mover", DIEGO, { antesDe: null })).status, 404, "quien no está en el proyecto");
      assert.equal((await llamar("POST", "/tableros/PROJ-MKT01/grupos/no-existe/mover", DIEGO, { antesDe: null })).status, 404);
      assert.equal((await llamar("POST", "/tableros/PROJ-MKT01/grupos/g-mkt-mes/mover", DIEGO, { antesDe: "no" })).status, 422);
      assert.equal((await llamar("POST", "/tableros/PROJ-MKT01/grupos/g-mkt-mes/mover", DIEGO, { antesDe: "g-mkt-mes" })).status, 422, "no antes de sí mismo");

      const movido = (await llamar("POST", "/tableros/PROJ-MKT01/grupos/g-mkt-sig/mover", CAMILA, { antesDe: dic })).json;
      assert.deepEqual(nombres(movido), ["Noviembre", "Diciembre", "Octubre"], "una miembro lo mueve y queda para todos");
      assert.deepEqual(de(movido, "g-mkt-mes"), filasOctubre, "las filas no cambian de grupo");
      const alFinal = (await llamar("POST", `/tableros/PROJ-MKT01/grupos/${dic}/mover`, DIEGO, { antesDe: null })).json;
      assert.deepEqual(nombres(alFinal), ["Noviembre", "Octubre", "Diciembre"]);
      assert.deepEqual(nombres((await llamar("GET", "/tableros/PROJ-MKT01", CAMILA)).json), nombres(alFinal), "otra persona ve el mismo orden");

      await llamar("PATCH", "/tableros/PROJ-MKT01/miembros/EMP-003", DIEGO, { permiso: "LECTOR" });
      assert.equal((await llamar("POST", "/tableros/PROJ-MKT01/grupos/g-mkt-mes/mover", CAMILA, { antesDe: null })).status, 403, "un lector no reordena");
      assert.deepEqual(nombres((await llamar("GET", "/tableros/PROJ-MKT01", CAMILA)).json), nombres(alFinal), "sí lo ve");

      const dup = (await llamar("POST", "/tableros/PROJ-MKT01/grupos/g-mkt-mes/duplicar", DIEGO, { nombre: "Copia de octubre" })).json;
      const i = dup.grupos.findIndex((g: { id: string }) => g.id === "g-mkt-mes");
      assert.equal(dup.grupos[i + 1].nombre, "Copia de octubre", "duplicar sigue quedando justo debajo");
      assert.notEqual(dup.grupos[0].nombre, "Copia de octubre");
    });

    test("crear un proyecto: plantilla de InooWork, quien lo crea es líder y los miembros lo ven", async () => {
      await reiniciar();
      const lista = (await llamar("GET", "/tableros", DIEGO)).json;
      assert.ok(lista.equipo.some((x: any) => x.nombre === "Camila Paredes"), "el equipo con ficha para elegir miembros");
      assert.ok(lista.equipo.every((x: any) => Object.keys(x).sort().join() === "area,empleadoId,id,nombre"), "solo nombre, área y su id de InooWork (filtro por persona)");
      const mal = await llamar("POST", "/tableros", DIEGO, { nombre: " ", cliente: "", color: "rojo", miembros: [uid(1, 99)] });
      assert.deepEqual([mal.status, mal.json.errores.map((e: any) => e.campo).sort()], [422, ["cliente", "color", "nombre"]]);
      const sinFicha = await llamar("POST", "/tableros", DIEGO, { nombre: "X", cliente: "Y", miembros: [uid(1, 99)] });
      assert.deepEqual([sinFicha.status, sinFicha.json.errores.map((e: any) => e.campo)], [422, ["miembros"]]);
      assert.equal((await llamar("POST", "/tableros", VALERIA, { nombre: "X", cliente: "Y" })).status, 403, "un cliente no crea");

      const r = await llamar("POST", "/tableros", DIEGO, { nombre: " Web 2027 ", cliente: "Casa Oliva", descripcion: "Rediseño", color: "#10b981", miembros: [uid(1, 6)] });
      assert.equal(r.status, 200);
      const t = r.json;
      assert.deepEqual([t.nombre, t.cliente, t.descripcion, t.color, t.estado, t.lider.nombre, t.area], ["Web 2027", "Casa Oliva", "Rediseño", "#10b981", "Sin Iniciar", "Diego Castro", "CRM e Innovación"]);
      assert.deepEqual(t.grupos.map((g: any) => g.nombre), ["To-Do"]);
      assert.deepEqual(t.vistas.map((v: any) => v.tipo), ["TABLA", "LINEA_TIEMPO", "KANBAN"]);
      assert.deepEqual(t.personas.map((x: any) => x.nombre), ["Diego Castro", "Camila Paredes"]);
      assert.equal(t.puedeEditar, true);
      assert.ok((await ids(CAMILA)).includes(t.id), "la miembro lo ve");
      const solo = (await llamar("POST", "/tableros", DIEGO, { nombre: "Interno", cliente: "Inoo" })).json;
      assert.ok(!(await ids(CAMILA)).includes(solo.id), "quien no es miembro, no lo ve");
      assert.ok((await ids(ROSA)).includes(solo.id), "el nivel ADMIN, sí");
      assert.equal((await llamar("POST", `/tableros/${t.id}/items`, CAMILA, { nombre: "Mapa del sitio", grupoId: "default" })).status, 200);
    });

    test("culminar: el estado se cambia desde el portal, va a Culminado y a los 14 días se archiva solo", async () => {
      await reiniciar();
      const col = async (id: string) => {
        const t = (await llamar("GET", "/tableros", ADMIN)).json.datos.find((x: any) => x.id === id);
        return t ? columnaDeTablero(t.estado, t.items) : "ARCHIVADO";
      };
      assert.deepEqual((await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { estado: "Terminado" })).json.errores.map((e: any) => e.campo), ["estado"]);
      const c = (await llamar("PATCH", "/tableros/PROJ-MKT01", DIEGO, { estado: "Completado" })).json;
      assert.equal(c.estado, "Completado");
      assert.match(c.completadoEn, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(await col("PROJ-MKT01"), "CULMINADO");
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { estado: "Soporte Continuo" })).json.estado, "Soporte Continuo");
      assert.equal(await col("PROJ-OPS01"), "SOPORTE_CONTINUO");
      // Reabrirlo borra la fecha: si se vuelve a culminar, cuenta desde cero.
      assert.equal((await llamar("PATCH", "/tableros/PROJ-OPS01", DIEGO, { estado: "En Progreso" })).json.completadoEn, null);

      const N8N = { "x-api-key": "demo-n8n" };
      const archivar = (fecha: string) => llamar("POST", "/integraciones/tableros/archivar", undefined, { fecha }, N8N);
      assert.equal((await llamar("POST", "/integraciones/tableros/archivar", DIEGO, {})).status, 403, "solo el proceso diario");
      const dia = c.completadoEn as string;
      const mas = (n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
      assert.deepEqual((await archivar(mas(13))).json, { fechados: 0, archivados: 0 }, "13 días: todavía se ve");
      assert.equal(await col("PROJ-MKT01"), "CULMINADO");
      assert.deepEqual((await archivar(mas(14))).json, { fechados: 0, archivados: 1 });
      assert.equal(await col("PROJ-MKT01"), "ARCHIVADO");
      assert.ok(!(await llamar("GET", "/tableros", DIEGO)).json.datos.some((t: any) => t.id === "PROJ-MKT01"), "archivado: fuera de la lista");
      assert.equal((await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json.archivado, true, "se abre en solo lectura (13 nov)");
    });

    test("todo completado pero abierto: va a «Por cerrar»", () => {
      assert.equal(columnaDeTablero("En Progreso", { total: 7, completados: 7, vencidos: 0 }), "POR_CERRAR");
      assert.equal(columnaDeTablero("En Progreso", { total: 7, completados: 5, vencidos: 0 }), "EN_CURSO");
      assert.equal(columnaDeTablero("Sin Iniciar", { total: 0, completados: 0, vencidos: 0 }), "POR_INICIAR");
      assert.equal(columnaDeTablero("Cancelado", { total: 1, completados: 1, vencidos: 0 }), null);
    });

    test("búsqueda global: sin tildes, por tipo y solo lo que cada persona ve", async () => {
      await reiniciar();
      const b = async (token: string, q: string) => (await llamar("GET", `/buscar?q=${encodeURIComponent(q)}`, token)).json.datos as any[];
      assert.deepEqual(await b(DIEGO, "c"), [], "muy corto");
      assert.equal((await llamar("GET", "/buscar?q=casa", VALERIA)).status, 403, "un cliente no busca");
      const diego = await b(DIEGO, "CASA olíva");
      assert.ok(diego.some((r) => r.tipo === "CLIENTE" && r.titulo === "Casa Oliva"), "el AM ve la ficha");
      assert.ok(diego.every((r) => r.enlace.startsWith("/equipo/")));
      assert.ok((await b(DIEGO, "marketing interno")).some((r) => r.tipo === "TABLERO" && r.id === "PROJ-MKT01"));
      assert.ok(!(await b(DIEGO, "biblioteca")).some((r) => r.tipo === "TABLERO"), "un tablero donde no está");
      const camila = await b(CAMILA, "casa oliva");
      assert.ok(!camila.some((r) => r.tipo === "CLIENTE" || r.tipo === "TICKET"), "nivel PROYECTO: ni ficha ni soporte de la cuenta");
      const suyos = new Set((await llamar("GET", "/panel/proyectos", CAMILA)).json.datos.map((x: any) => x.servicioContratadoId));
      assert.ok(camila.filter((r) => r.tipo === "PROYECTO").every((r) => suyos.has(r.id)), "solo sus proyectos");
      const porTipo = new Map<string, number>();
      for (const r of await b(ADMIN, "a e")) porTipo.set(r.tipo, (porTipo.get(r.tipo) ?? 0) + 1);
      assert.ok([...porTipo.values()].every((n) => n <= 5), "hasta 5 por tipo");
    });

    test("conectado a InooWork: lee de su API y guarda el proyecto completo con la llave", async () => {
      await reiniciar();
      const guardados: { metodo: string; url: string; llave: string | null; cuerpo: any }[] = [];
      let proyectos = [{ id: "PROJ-X", name: "Proyecto real", leaderId: "EMP-002", leaderName: "Diego Castro", members: [], groups: [{ id: "g1", name: "To-Do", color: "#6366f1" }], items: [], views: [], department: "CRM", extra: "se conserva" }];
      const antes = { url: process.env.INOOWORK_URL, llave: process.env.INOOWORK_API_KEY };
      process.env.INOOWORK_URL = "http://inoowork.falso";
      process.env.INOOWORK_API_KEY = "llave-de-prueba";
      usarFetchTableros(async (url, init) => {
        const h = new Headers(init?.headers);
        guardados.push({ metodo: init?.method ?? "GET", url: String(url), llave: h.get("x-api-key"), cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
        if (init?.method === "POST") return Response.json(JSON.parse(String(init.body)), { status: 201 });
        if (init?.method === "PUT") {
          const p = JSON.parse(String(init.body));
          proyectos = proyectos.map((x) => (x.id === p.id ? p : x));
          return Response.json(p);
        }
        // 26 nov: InooWork entrega también un solo proyecto (el que se va a cambiar).
        const uno = String(url).match(/\/api\/projects\/([^/?]+)$/);
        if (uno) {
          const p = proyectos.find((x) => x.id === decodeURIComponent(uno[1]));
          return p ? Response.json(p) : Response.json({ error: "No existe" }, { status: 404 });
        }
        return Response.json(proyectos);
      });
      try {
        const l = (await llamar("GET", "/tableros", DIEGO)).json;
        assert.deepEqual([l.conectado, l.datos.map((x: any) => x.id)], [true, ["PROJ-X"]]);
        await llamar("POST", "/tableros/PROJ-X/items", DIEGO, { nombre: "Primer ítem", grupoId: "g1" });
        // 26 nov: antes de cambiarlo se lee ese proyecto recién pedido (no de la copia), para no pisar cambios de InooWork.
        const iPut = guardados.findIndex((g) => g.metodo === "PUT");
        assert.equal(guardados[iPut - 1].url, "http://inoowork.falso/api/projects/PROJ-X", "se pide solo ese proyecto");
        const put = guardados[iPut];
        assert.equal(put.url, "http://inoowork.falso/api/projects/PROJ-X");
        assert.equal(put.llave, "llave-de-prueba");
        assert.equal(put.cuerpo.extra, "se conserva", "no se pierde nada del proyecto");
        assert.equal(put.cuerpo.items[0].name, "Primer ítem");
        // 25 nov (velocidad): la lista se baja una vez cada 15 s y lo que guarda el portal se ve sin volver a bajarla.
        const descargas = () => guardados.filter((g) => g.metodo === "GET").length;
        const n = descargas();
        await llamar("GET", "/tableros", DIEGO);
        const t = (await llamar("GET", "/tableros/PROJ-X", DIEGO)).json;
        assert.equal(descargas(), n, "sin descargas nuevas");
        assert.ok(t.items.some((i: any) => i.nombre === "Primer ítem"), "con el cambio recién guardado");
        await llamar("POST", "/tableros", DIEGO, { nombre: "Nuevo", cliente: "Inoo" });
        const post = guardados.find((g) => g.metodo === "POST")!;
        assert.deepEqual([post.url, post.llave, post.cuerpo.leaderId, post.cuerpo.clientName], ["http://inoowork.falso/api/projects", "llave-de-prueba", "EMP-002", "Inoo"]);
        usarFetchTableros(async () => {
          throw new Error("sin red");
        });
        const caido = await llamar("GET", "/tableros", DIEGO);
        assert.deepEqual([caido.status, caido.json.codigo], [502, "INOOWORK_NO_RESPONDE"]);
      } finally {
        usarFetchTableros(null);
        for (const [k, v] of [["INOOWORK_URL", antes.url], ["INOOWORK_API_KEY", antes.llave]] as const) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
    });

    test("25 nov: plantillas de tableros, predeterminadas y del equipo", async () => {
      await reiniciar();
      const lista = (await llamar("GET", "/plantillas-tablero", DIEGO)).json.datos;
      assert.deepEqual(lista.filter((x: any) => x.predeterminada).map((x: any) => x.id), ["web", "branding", "social", "crm", "audiovisual"]);
      assert.equal((await llamar("GET", "/plantillas-tablero", VALERIA)).status, 403, "el cliente no las ve");

      const web = (await llamar("POST", "/tableros", DIEGO, { nombre: "Web 2027", cliente: "Casa Oliva", plantillaId: "web" })).json;
      assert.deepEqual(web.grupos.map((g: any) => g.nombre), ["Descubrimiento", "Diseño", "Desarrollo", "Contenido", "Pruebas y lanzamiento"]);
      assert.ok(web.columnas.some((c: any) => c.nombre === "Archivos" && c.tipo === "file"));
      assert.equal(web.items.length, 14);
      assert.ok(web.items.every((i: any) => !i.fecha && !i.responsable), "sin fechas ni responsables");

      assert.equal((await llamar("POST", "/plantillas-tablero", DIEGO, { tableroId: web.id, nombre: "x" })).status, 422);
      const propia = await llamar("POST", "/plantillas-tablero", DIEGO, { tableroId: web.id, nombre: "Web con QA", conItems: true });
      assert.equal(propia.status, 201);
      assert.deepEqual([propia.json.grupos, propia.json.items, propia.json.predeterminada], [5, 14, false]);
      const copia = (await llamar("POST", "/tableros", DIEGO, { nombre: "Otra web", cliente: "Casa Oliva", plantillaId: propia.json.id })).json;
      assert.equal(copia.items.length, 14);
      assert.equal((await llamar("POST", "/tableros", DIEGO, { nombre: "Mal", cliente: "Casa Oliva", plantillaId: "no-existe" })).status, 422);

      assert.equal((await llamar("DELETE", "/plantillas-tablero/web", DIEGO)).status, 403, "las predeterminadas no se borran");
      assert.equal((await llamar("DELETE", `/plantillas-tablero/${propia.json.id}`, CAMILA)).status, 403, "solo quien la creó o un ADMIN");
      assert.equal((await llamar("DELETE", `/plantillas-tablero/${propia.json.id}`, DIEGO)).status, 204);
    });
  });
}
