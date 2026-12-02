/**
 * Alta y edición de clientes, usuarios del cliente, Inicio y actividad de la ficha, escrito una vez y
 * ejecutado contra la API simulada (mock.flujo.test.ts) y el backend real (db.test.ts).
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { uid } from "../../src/mock/datos";
import { CASA_OLIVA, crearLlamar, DIEGO, MARTIN_LECTOR, NATIVA, TU_RITUAL, VALERIA, type Manejador } from "./flujo-piezas";

export function pruebasCuentas(nombre: string, manejar: Manejador, reiniciar: () => Promise<void> | void, eventos: () => Promise<{ tipo: string; datos: any }[]>) {
  const llamar = crearLlamar(manejar);

  describe(`clientes y usuarios · ${nombre}`, () => {
    test("Mi cuenta del equipo (6 nov): perfil, accesos, proyectos a cargo y gasto de Jarvis; cerrar las demás sesiones", async () => {
      await reiniciar();
      assert.equal((await llamar("GET", "/me/cuenta", VALERIA)).status, 403, "es del equipo");
      const r = await llamar("GET", "/me/cuenta", DIEGO);
      assert.equal(r.status, 200);
      assert.equal(r.json.perfil.nombre, "Diego Castro");
      assert.equal(r.json.perfil.fotoUrl, null, "sin InooWork no hay foto");
      assert.ok(r.json.accesos.some((a: any) => a.clienteId === CASA_OLIVA && a.acceso === "COMPLETO"));
      assert.equal(typeof r.json.proyectosACargo, "number");
      assert.deepEqual(Object.keys(r.json.jarvis).sort(), ["area", "gastoMesUsd", "mensajesMes"]);
      assert.equal(r.json.cambiarClaveUrl, null);
      assert.equal(r.json.sesionesCerradasEn, null);
      // El backend real firma la sesión nueva con SESION_SECRETO (en pruebas, uno de relleno).
      const antes = process.env.SESION_SECRETO;
      process.env.SESION_SECRETO ??= "s".repeat(40);
      try {
        const c = await llamar("POST", "/me/sesiones/cerrar", DIEGO, {});
        assert.equal(c.status, 200);
        assert.equal(typeof c.json.token, "string");
        assert.notEqual((await llamar("GET", "/me/cuenta", c.json.token)).json.sesionesCerradasEn, null);
      } finally {
        if (antes === undefined) delete process.env.SESION_SECRETO;
      }
    });

    test("alta de cliente con su responsable: se crea su acceso al portal (invitación pendiente) y el aniversario", async () => {
      await reiniciar();
      const malo = await llamar("POST", "/clientes", DIEGO, { nombre: "Hidráulica Sur", contacto: { nombre: "Ana", email: "ana" } });
      assert.deepEqual(malo.json.errores.map((e: any) => e.campo), ["contacto.email"]);
      const ok = await llamar("POST", "/clientes", DIEGO, { nombre: "Hidráulica Sur", fechaAniversario: "2025-03-14", canales: ["INSTAGRAM"], contacto: { nombre: "Ana Quispe", email: "ana@hidraulicasur.pe", cargo: "Gerente" } });
      assert.equal(ok.status, 201);
      assert.deepEqual([ok.json.slug, ok.json.contactoPrincipal.nombre, ok.json.fechaAniversario, ok.json.accountManager.nombre], ["hidraulica-sur", "Ana Quispe", "2025-03-14", "Diego Castro"]);
      assert.deepEqual(ok.json.canales, ["Instagram"]);
      assert.equal(ok.json.limiteGastoIaUsd, 25, "límite por defecto del PRD");
      const miembros = (await llamar("GET", `/clientes/${ok.json.id}/miembros`, DIEGO)).json.datos;
      assert.deepEqual(miembros.map((m: any) => [m.email, m.rol, m.invitacionPendiente]), [["ana@hidraulicasur.pe", "ADMIN_CLIENTE", true]]);
      const ev = await eventos();
      assert.equal(ev.find((e) => e.tipo === "cliente.creado")?.datos.slug, "hidraulica-sur");
      assert.equal(ev.find((e) => e.tipo === "miembro.invitado")?.datos.email, "ana@hidraulicasur.pe");
      assert.ok((await llamar("GET", "/clientes", DIEGO)).json.datos.some((c: any) => c.id === ok.json.id));
    });

    test("20 nov: «Creado por», responsable operativo en el equipo del proyecto y transcripciones largas en el ingreso", async () => {
      await reiniciar();
      const base = { servicios: ["Desarrollo web"], objetivos: "Vender en línea", fechaReunionBrief: "2026-10-20", tipoWeb: "Web e-commerce", estructuraWeb: "CMS (Elementor, Shopify, WordPress)", cantidadProductos: 40 };
      const larga = "Cliente: queremos vender en línea. ".repeat(1600); // ~56.000 caracteres
      const ok = await llamar("POST", "/clientes", DIEGO, { nombre: "Retail Sur", ingreso: { ...base, transcripcion: larga, resumen: larga.slice(0, 20_000) }, responsableProyectosId: uid(1, 6) });
      assert.equal(ok.status, 201, JSON.stringify(ok.json.errores ?? ok.json.title));
      assert.deepEqual([ok.json.creadoPor?.nombre, ok.json.responsableOperativo?.nombre], ["Diego Castro", "Camila Paredes"]);
      assert.equal(ok.json.ingreso.respuestas.transcripcion.length, larga.length, "la transcripción completa se guarda");
      const servicio = (await llamar("GET", `/clientes/${ok.json.id}/servicios`, DIEGO)).json.servicios[0];
      const equipoDe = async () => (await llamar("GET", `/servicios-contratados/${servicio.servicioContratadoId}/miembros`, DIEGO)).json.datos.map((m: any) => m.persona?.nombre ?? m.nombre);
      assert.ok((await equipoDe()).includes("Camila Paredes"), "el responsable operativo está en el equipo del proyecto");

      const muyLarga = await llamar("POST", "/clientes", DIEGO, { nombre: "Retail Norte", ingreso: { ...base, resumen: "x".repeat(60_001) }, responsableProyectosId: uid(1, 6) });
      assert.equal(muyLarga.status, 422);
      assert.match(muyLarga.json.errores[0].mensaje, /60[.,]?001 caracteres y el máximo es 60[.,]?000/);

      const cambio = await llamar("PATCH", `/clientes/${ok.json.id}`, DIEGO, { responsableOperativoId: uid(1, 3) });
      assert.deepEqual([cambio.status, cambio.json.responsableOperativo?.nombre, cambio.json.creadoPor?.nombre], [200, "Diego Castro", "Diego Castro"]);
      assert.ok((await equipoDe()).includes("Diego Castro"), "al cambiarlo, el nuevo entra al equipo");
      assert.equal((await llamar("PATCH", `/clientes/${ok.json.id}`, DIEGO, { responsableOperativoId: "no-es-alguien" })).status, 422);
      assert.equal((await llamar("PATCH", `/clientes/${ok.json.id}`, DIEGO, { responsableOperativoId: null })).json.responsableOperativo, null);
    });

    test("20 nov: novedades por sección: cliente nuevo en «Mi panel», tarea asignada en «Mi trabajo», y el contador vuelve a cero al verlas", async () => {
      await reiniciar();
      const CAMILA = `demo.${uid(1, 6)}`;
      const antes = (await llamar("GET", "/me/novedades", CAMILA)).json;
      const ok = await llamar("POST", "/clientes", DIEGO, { nombre: "Retail Oeste", responsableOperativoId: uid(1, 6) });
      assert.equal(ok.status, 201);
      const nov = (await llamar("GET", "/me/novedades", CAMILA)).json;
      assert.equal(nov.panel, antes.panel + 1);
      assert.match(nov.clientes[0].titulo, /^Nuevo cliente agregado: Retail Oeste/);
      assert.equal(nov.clientes[0].enlace, `/equipo/clientes/${ok.json.id}`);
      assert.equal((await llamar("GET", "/me/novedades", DIEGO)).json.clientes.some((n: any) => n.titulo.includes("Retail Oeste")), false, "a quien lo crea no le avisa");
      assert.equal((await llamar("POST", "/me/novedades/vistas", CAMILA, { modulo: "PANEL" })).status, 204);
      assert.equal((await llamar("GET", "/me/novedades", CAMILA)).json.panel, 0);
      assert.equal((await llamar("POST", "/me/novedades/vistas", CAMILA, { modulo: "OTRO" })).status, 422);

      // Un ítem de un tablero asignado a Camila suma en «Mi trabajo».
      const item = (await llamar("GET", "/tableros/PROJ-MKT01", DIEGO)).json.items[0];
      const trabajo = (await llamar("GET", "/me/novedades", CAMILA)).json.trabajo;
      assert.equal((await llamar("PATCH", `/tableros/PROJ-MKT01/items/${item.id}`, DIEGO, { responsableId: "EMP-003" })).status, 200);
      assert.equal((await llamar("GET", "/me/novedades", CAMILA)).json.trabajo, trabajo + 1);
      await llamar("POST", "/me/novedades/vistas", CAMILA, { modulo: "TRABAJO" });
      assert.equal((await llamar("GET", "/me/novedades", CAMILA)).json.trabajo, 0);

      // Asignarle una cuenta existente también le avisa.
      await llamar("PATCH", `/clientes/${ok.json.id}`, DIEGO, { responsableOperativoId: null });
      await llamar("PATCH", `/clientes/${ok.json.id}`, DIEGO, { responsableOperativoId: uid(1, 6) });
      assert.match((await llamar("GET", "/me/novedades", CAMILA)).json.clientes[0].titulo, /^Te asignaron el cliente: Retail Oeste/);
      assert.equal((await llamar("GET", "/me/novedades", VALERIA)).status, 403, "solo el equipo");
    });

    test("20 nov: alta con proyectos personalizados: un tablero vacío por servicio, con el servicio como etiqueta y sin servicio con plantilla", async () => {
      await reiniciar();
      const ingreso = { servicios: ["Desarrollo web"], objetivos: "Vender", fechaReunionBrief: "2026-10-20", tipoWeb: "Landing page", estructuraWeb: "Código" };
      const ok = await llamar("POST", "/clientes", DIEGO, { nombre: "Retail Este", ingreso, responsableProyectosId: uid(1, 6), proyectosPersonalizados: true });
      assert.equal(ok.status, 201, JSON.stringify(ok.json.errores ?? ok.json.title));
      assert.deepEqual([ok.json.proyectosCreados, ok.json.sinProyecto], [1, []]);
      assert.equal((await llamar("GET", `/clientes/${ok.json.id}/servicios`, DIEGO)).json.servicios.length, 0, "sin plantilla: no se crea el servicio");
      const t = (await llamar("GET", "/tableros", DIEGO)).json.datos.find((x: any) => x.nombre === "Desarrollo web · Retail Este");
      assert.ok(t, "el tablero existe");
      assert.deepEqual([t.cliente, t.etiquetas], ["Retail Este", ["Desarrollo web"]]);
    });

    test("alta con el ingreso de cliente (antes en Monday): cada servicio pide lo suyo y solo lo ve el equipo", async () => {
      await reiniciar();
      assert.equal((await llamar("GET", "/formularios/ingreso-cliente", VALERIA)).status, 403);
      const campos = (await llamar("GET", "/formularios/ingreso-cliente", DIEGO)).json.campos;
      assert.deepEqual(campos.find((c: any) => c.clave === "tipoWeb").mostrarSi, { campo: "servicios", valores: ["Desarrollo web"] });
      const ingreso = { servicios: ["Desarrollo web"], objetivos: "Vender en línea", fechaReunionBrief: "2026-10-20" };
      const incompleto = await llamar("POST", "/clientes", DIEGO, { nombre: "Hidráulica Sur", ingreso });
      assert.deepEqual(incompleto.json.errores.map((e: any) => e.campo), ["ingreso.tipoWeb", "ingreso.estructuraWeb"]);
      const completo = { ...ingreso, tipoWeb: "Web e-commerce", estructuraWeb: "CMS (Elementor, Shopify, WordPress)", cantidadProductos: 40, paqueteSocial: "Pro óptimo" };
      const sinResponsable = await llamar("POST", "/clientes", DIEGO, { nombre: "Hidráulica Sur", ingreso: completo });
      assert.deepEqual(sinResponsable.json.errores.map((e: any) => e.campo), ["responsableProyectosId"], "sin una persona de Inoo no se crea el proyecto");
      const ok = await llamar("POST", "/clientes", DIEGO, { nombre: "Hidráulica Sur", ingreso: completo, responsableProyectosId: uid(1, 6) });
      assert.equal(ok.status, 201);
      assert.equal(ok.json.proyectosCreados, 1);
      assert.deepEqual(ok.json.ingreso.respuestas, { servicios: ["Desarrollo web"], objetivos: "Vender en línea", fechaReunionBrief: "2026-10-20", tipoWeb: "Web e-commerce", estructuraWeb: "CMS (Elementor, Shopify, WordPress)", cantidadProductos: 40 }, "el paquete de Social Media no aplica: no se guarda");
      assert.equal(ok.json.ingreso.registradoPor.nombre, "Diego Castro");
      const corregido = await llamar("PATCH", `/clientes/${ok.json.id}`, DIEGO, { ingreso: { ...completo, servicios: ["SEO"], webSeo: "https://hidraulicasur.pe" } });
      assert.deepEqual(Object.keys(corregido.json.ingreso.respuestas).sort(), ["fechaReunionBrief", "objetivos", "servicios", "webSeo"]);
      assert.equal((await llamar("GET", `/clientes/${CASA_OLIVA}`, VALERIA)).json.ingreso, undefined, "el cliente no ve su ingreso");
    });

    test("alta con servicios marcados: se crean sus proyectos, a cargo de alguien de Inoo, y aparecen en Proyectos", async () => {
      await reiniciar();
      const ingreso = { servicios: ["Branding", "Social Media", "SEO"], objetivos: "Lanzar la marca", fechaReunionBrief: "2026-10-20", paqueteBranding: "Paquete 03 (Rebranding)", paqueteSocial: "Pro óptimo", redes: "https://instagram.com/sap", webSeo: "https://sap.pe" };
      const r = await llamar("POST", "/clientes", DIEGO, { nombre: "SAP Salud", ingreso, responsableProyectosId: uid(1, 6) });
      assert.equal(r.status, 201);
      assert.deepEqual([r.json.proyectosCreados, r.json.sinProyecto], [2, ["SEO"]], "SEO todavía no tiene servicio en el catálogo");
      const servicios = (await llamar("GET", `/clientes/${r.json.id}/servicios`, DIEGO)).json.servicios;
      assert.deepEqual(servicios.map((x: any) => [x.codigo, x.variante?.codigo ?? null, x.responsable?.nombre]).sort(), [["BRANDFORMANCE", "REBRANDING", "Camila Paredes"], ["SOCIAL_MEDIA_PRO", null, "Camila Paredes"]]);
      const pipeline = (await llamar("GET", "/panel/proyectos", DIEGO)).json.datos.filter((x: any) => x.clienteId === r.json.id);
      assert.equal(pipeline.length, 2, "aparecen en Proyectos");
      // Un proyecto sin nadie de Inoo: no.
      await llamar("PATCH", `/clientes/${r.json.id}`, DIEGO, { accountManagerId: null });
      const sinNadie = await llamar("POST", `/clientes/${r.json.id}/servicios`, DIEGO, { servicioCodigo: "PAID_MEDIA", fechaInicio: "2026-10-20" });
      assert.ok(sinNadie.json.errores?.some((e: any) => e.campo === "responsableId") || sinNadie.status === 404, "sin responsable no se contrata");
    });

    test("alta por un account manager de Administración con nivel ADMIN (9 nov): crea el cliente, su acceso y sus proyectos", async () => {
      await reiniciar();
      const ADMIN = `demo.${uid(1, 4)}`;
      // Como Joaquín: rol de account manager, área Administración y nivel Administrador elegido por un super usuario.
      assert.equal((await llamar("PATCH", `/panel/equipo/${uid(1, 3)}`, ADMIN, { area: "ADMINISTRACION", nivel: "ADMIN" })).status, 200);
      const ingreso = { servicios: ["Branding", "Social Media"], objetivos: "Lanzar la marca", fechaReunionBrief: "2026-11-20", paqueteBranding: "Paquete 03 (Rebranding)", paqueteSocial: "Pro óptimo", redes: "https://instagram.com/sol" };
      const r = await llamar("POST", "/clientes", DIEGO, { nombre: "Ferretería Sol", limiteGastoIaUsd: 25, canales: ["INSTAGRAM"], ingreso, responsableProyectosId: uid(1, 6), contacto: { nombre: "Ana Sol", email: "ana@ferresol.pe" } }, { "idempotency-key": "alta-ferreteria-sol" });
      assert.equal(r.status, 201, JSON.stringify(r.json));
      assert.equal(r.json.proyectosCreados, 2);
      assert.ok((await llamar("GET", `/clientes/${r.json.id}`, DIEGO)).status === 200, "la ve después de crearla");
    });

    test("alta: solo AM/ADMIN, valida, no duplica y no usa correos del equipo", async () => {
      await reiniciar();
      assert.equal((await llamar("POST", "/clientes", VALERIA, { nombre: "Nueva" })).status, 403);
      const mal = await llamar("POST", "/clientes", DIEGO, { nombre: " ", limiteGastoIaUsd: 0 });
      assert.deepEqual(mal.json.errores.map((e: any) => e.campo).sort(), ["limiteGastoIaUsd", "nombre"]);
      assert.equal((await llamar("POST", "/clientes", DIEGO, { nombre: "casa oliva" })).json.codigo, "CLIENTE_DUPLICADO");
      const equipo = await llamar("POST", "/clientes", DIEGO, { nombre: "Taller Norte", contacto: { nombre: "Diego Castro", email: "diego.castro@inoo.pe" } });
      assert.equal(equipo.json.codigo, "USUARIO_DE_EQUIPO");
    });

    test("editar ficha: merge parcial de tono, aniversario y límite; el cliente no edita", async () => {
      await reiniciar();
      assert.equal((await llamar("PATCH", `/clientes/${CASA_OLIVA}`, VALERIA, { nombre: "X" })).status, 403);
      const r = await llamar("PATCH", `/clientes/${CASA_OLIVA}`, DIEGO, { tono: { etiquetas: ["Cercano"] }, limiteGastoIaUsd: 70, fechaAniversario: "2024-10-07" });
      assert.equal(r.status, 200);
      assert.deepEqual(r.json.tono.etiquetas, ["Cercano"]);
      assert.equal(r.json.tono.ejemplo, "«Entre tantos pendientes, regálate una pausa.»", "merge parcial");
      assert.deepEqual([r.json.limiteGastoIaUsd, r.json.fechaAniversario], [70, "2024-10-07"]);
      assert.equal((await llamar("PATCH", `/clientes/${CASA_OLIVA}`, DIEGO, { fechaAniversario: "7 de octubre" })).status, 422);
    });

    test("usuarios: la administradora invita a su cuenta; no sube de rol, no sale de su cliente ni borra", async () => {
      await reiniciar();
      const CAMILA = `demo.${uid(1, 6)}`;
      assert.equal((await llamar("GET", `/clientes/${CASA_OLIVA}/miembros`, MARTIN_LECTOR)).status, 403);
      assert.deepEqual((await llamar("GET", `/clientes/${CASA_OLIVA}/miembros`, VALERIA)).json.datos.map((m: any) => m.rol), ["ADMIN_CLIENTE", "LECTOR"]);
      // Solo su cliente. El equipo mirando como cliente no invita por esta vía, y un correo del equipo tampoco.
      assert.equal((await llamar("POST", `/clientes/${NATIVA}/miembros`, VALERIA, { email: "rosa@casaoliva.pe", nombre: "Rosa Paz", rol: "LECTOR" })).status, 404);
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, CAMILA, { email: "rosa@casaoliva.pe", nombre: "Rosa Paz", rol: "LECTOR" }, { "x-en-nombre-de": CASA_OLIVA })).status, 403);
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, VALERIA, { email: "diego.castro@inoo.pe", nombre: "D", rol: "LECTOR" })).json.codigo, "USUARIO_DE_EQUIPO");
      const alto = await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, VALERIA, { email: "otra@casaoliva.pe", nombre: "Otra Admin", rol: "ADMIN_CLIENTE" });
      assert.equal(alto.status, 422);
      assert.equal(alto.json.errores[0].campo, "rol");
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, VALERIA, { email: "x", rol: "JEFE" })).status, 422);

      const inv = await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, VALERIA, { email: "rosa@casaoliva.pe", nombre: "Rosa Paz", rol: "APROBADOR" });
      assert.equal(inv.status, 201);
      assert.equal(inv.json.rol, "APROBADOR");
      assert.equal(inv.json.invitacionPendiente, true);
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, VALERIA, { email: "rosa@casaoliva.pe", nombre: "Rosa", rol: "LECTOR" })).json.codigo, "YA_ES_MIEMBRO");
      assert.ok((await eventos()).some((e) => e.tipo === "miembro.invitado" && e.datos.email === "rosa@casaoliva.pe"));
      // Quien entra con un rol menor no invita, y la administradora no cambia permisos ni quita.
      const ROSA = `demo.${inv.json.usuarioId}`;
      assert.equal((await llamar("GET", "/me", ROSA)).json.clientes[0].rol, "APROBADOR");
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, ROSA, { email: "mas@casaoliva.pe", nombre: "Más Gente", rol: "LECTOR" })).status, 403);
      assert.equal((await llamar("PATCH", `/clientes/${CASA_OLIVA}/miembros/${inv.json.usuarioId}`, VALERIA, { rol: "LECTOR" })).status, 403);
      assert.equal((await llamar("DELETE", `/clientes/${CASA_OLIVA}/miembros/${uid(1, 2)}`, VALERIA)).status, 403);

      // Un correo de otra cuenta no se jala; el equipo sí puede sumarlo, y sigue nombrando administradores.
      const otra = await llamar("POST", "/clientes", DIEGO, { nombre: "Hidráulica Sur", contacto: { nombre: "Ana Quispe", email: "ana@hidraulicasur.pe" } });
      assert.equal(otra.status, 201, JSON.stringify(otra.json.errores ?? otra.json.title));
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, VALERIA, { email: "ana@hidraulicasur.pe", nombre: "Ana Quispe", rol: "LECTOR" })).json.codigo, "CORREO_DE_OTRA_CUENTA");
      assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, DIEGO, { email: "ana@hidraulicasur.pe", nombre: "Ana Quispe", rol: "LECTOR" })).status, 201);
      const adminInv = await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, DIEGO, { email: "lucia@casaoliva.pe", nombre: "Lucía Admin", rol: "ADMIN_CLIENTE" });
      assert.deepEqual([adminInv.status, adminInv.json.rol], [201, "ADMIN_CLIENTE"]);

      const martin = uid(1, 2);
      assert.equal((await llamar("PATCH", `/clientes/${CASA_OLIVA}/miembros/${martin}`, DIEGO, { rol: "APROBADOR" })).json.rol, "APROBADOR");
      assert.equal((await llamar("GET", `/piezas/${TU_RITUAL}`, MARTIN_LECTOR)).json.acciones[0], "APROBAR", "el nuevo rol aplica de inmediato");
      assert.equal((await llamar("PATCH", `/clientes/${CASA_OLIVA}/miembros/${uid(1, 1)}`, DIEGO, { rol: "LECTOR" })).json.codigo, "ULTIMO_ADMINISTRADOR");
      assert.equal((await llamar("DELETE", `/clientes/${CASA_OLIVA}/miembros/${uid(1, 1)}`, DIEGO)).json.codigo, "ULTIMO_ADMINISTRADOR");
      assert.equal((await llamar("DELETE", `/clientes/${CASA_OLIVA}/miembros/${martin}`, VALERIA)).status, 403);
      assert.equal((await llamar("DELETE", `/clientes/${CASA_OLIVA}/miembros/${martin}`, DIEGO)).status, 204);
      assert.equal((await llamar("GET", `/clientes/${CASA_OLIVA}/inicio`, MARTIN_LECTOR)).status, 404, "sin acceso tras quitarlo");
      assert.equal((await llamar("DELETE", `/clientes/${CASA_OLIVA}/miembros/${martin}`, DIEGO)).status, 404);
    });

    test("la administradora no invita el correo de un invitado de tablero", async () => {
      await reiniciar();
      const antes = process.env.SESION_SECRETO;
      process.env.SESION_SECRETO ??= "s".repeat(40);
      try {
        const t = await llamar("POST", "/tableros/PROJ-OPS01/enlaces", DIEGO, { audiencia: "INVITADO", permiso: "COMENTADOR" });
        assert.equal(t.status, 200, JSON.stringify(t.json));
        const token = t.json.enlaces.find((e: any) => e.audiencia === "INVITADO").token;
        const r = await llamar("POST", "/sesion/invitado", undefined, { token, nombre: "Ana Libre", email: "ana@libre.pe", clave: "ClaveSegura123" });
        assert.equal(r.status, 200, JSON.stringify(r.json));
        assert.equal((await llamar("POST", `/clientes/${CASA_OLIVA}/miembros`, VALERIA, { email: "ana@libre.pe", nombre: "Ana Libre", rol: "LECTOR" })).json.codigo, "CORREO_NO_DISPONIBLE");
      } finally {
        if (antes === undefined) delete process.env.SESION_SECRETO;
      }
    });
  });

  describe(`Inicio y actividad · ${nombre}`, () => {
    test("Inicio = «Tu cuenta»: servicios contratados, equipo, Drive, marca solo si aplica y pagos solo para quien administra", async () => {
      await reiniciar();
      const r = (await llamar("GET", `/clientes/${CASA_OLIVA}/inicio?periodo=2026-10`, VALERIA)).json;
      assert.equal(r.periodo, "2026-10");
      assert.deepEqual(r.servicios.map((s: any) => s.codigo), ["SOCIAL_MEDIA_PRO", "WEB", "CRM_IMPLEMENTACION", "SOPORTE_CONTINUO"]);
      assert.equal(r.servicios.find((s: any) => s.codigo === "CRM_IMPLEMENTACION").titulo, "Implementación de CRM - Casa Oliva");
      assert.equal(r.indicadores.serviciosActivos, 4);
      assert.equal(r.indicadores.porAprobar, r.pendientes.length + 1, "las piezas por revisar y el flujograma de la web (fase 11)");
      assert.ok(r.pendientes.every((x: any) => x.estado === "LISTO_REVISION" && x.tipo !== "BLOG"));
      assert.ok(r.indicadores.requerimientosPendientes >= 1);
      assert.equal(r.cuenta.responsable.nombre, "Diego Castro");
      assert.match(r.cuenta.driveUrl, /^https:\/\/drive\.google\.com/);
      assert.equal(r.marca.mensajeCentral, "Cuida tu piel. Vuelve a ti.");
      assert.ok(r.actividad.length <= 4);
      assert.equal(r.pagos, undefined, "en Inicio no hay montos ni lista de pagos");
      assert.equal((await llamar("GET", `/clientes/${CASA_OLIVA}/inicio`, MARTIN_LECTOR)).json.avisoPago, null, "solo quien administra la cuenta ve pagos");
      assert.equal((await llamar("GET", `/clientes/${NATIVA}/inicio`, DIEGO)).json.marca, null, "sin servicios de marca no hay «Tu marca»");
      assert.equal((await llamar("GET", `/clientes/${NATIVA}/inicio`, VALERIA)).status, 404);
    });

    test("Inicio: un aviso general del equipo para este cliente aparece mientras está vigente", async () => {
      await reiniciar();
      const hoy = (await llamar("GET", `/clientes/${CASA_OLIVA}/inicio`, VALERIA)).json.avisos;
      const aviso = await llamar("POST", "/avisos", DIEGO, { tipo: "GENERAL", titulo: "Cambio de horario", clienteId: CASA_OLIVA, fechaInicio: "2026-01-01", fechaFin: "2099-12-31", visibleDesde: "2026-01-01" });
      assert.equal(aviso.status, 201);
      const despues = (await llamar("GET", `/clientes/${CASA_OLIVA}/inicio`, VALERIA)).json.avisos;
      assert.equal(despues.length, hoy.length + 1);
      assert.ok(despues.some((a: any) => a.titulo === "Cambio de horario"));
      assert.ok(!(await llamar("GET", `/clientes/${NATIVA}/inicio`, DIEGO)).json.avisos.some((a: any) => a.titulo === "Cambio de horario"));
    });

    test("actividad de la ficha: solo el equipo, con quién hizo qué sobre cada pieza", async () => {
      await reiniciar();
      assert.equal((await llamar("GET", `/clientes/${CASA_OLIVA}/actividad`, VALERIA)).status, 403);
      const r = (await llamar("GET", `/clientes/${CASA_OLIVA}/actividad`, DIEGO)).json.datos;
      assert.ok(r.length > 0);
      assert.ok(r.every((x: any) => x.fecha && x.descripcion));
      assert.ok(r.some((x: any) => x.etiqueta === "APROBADA" && /Aprobó la versión 1 de «Tu ritual, tu momento»/.test(x.descripcion)));
    });
  });
}
