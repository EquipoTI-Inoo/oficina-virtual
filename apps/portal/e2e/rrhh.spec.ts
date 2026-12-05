import { expect, test, type Browser, type Page } from "@playwright/test";
import { reiniciar, USUARIOS } from "./utilidades";

/**
 * RRHH y asistencia de la fusión InooWork → portal (decisiones del 4 dic 2026).
 *
 * Escrito desde el plan, sin las pantallas: por eso cada caso es `test.fixme`.
 * Cuando el núcleo las publique, reemplazar `test.fixme` por `test` (un solo
 * reemplazo en este archivo) y correr:
 *   npx playwright test e2e/rrhh.spec.ts
 *
 * Selectores por rol y texto visible, en español. Los nombres viven en `UI`:
 * si una pantalla usa otra palabra, se cambia ahí.
 *
 * Jornada que asume el reloj (America/Lima, la zona de playwright.config):
 * entrada 09:00, salida 18:00. Hasta el minuto 10 (09:10) es a tiempo; desde
 * el minuto 11 (09:11) es tarde. La salida de las 19:00 es tardía y ofrece
 * horas extra ya llenadas.
 *
 * «Por aprobar» (Mi trabajo) es lo que te pidieron aprobar: el jefe directo,
 * un aprobador agregado a mano, o uno mismo en el caso de Ernesto.
 * «Solicitudes del equipo» y «Asistencia del equipo» son el RRHH completo:
 * Admin, Administración y Finanzas, y los super usuarios (Ernesto y Omar).
 */

const CLAVE = "demo1234";
const ENTRADA_HORA = 9;
const SALIDA_HORA = 18;

/**
 * Personas del organigrama del 4 dic que hoy no están en el backend simulado.
 * El nombre es el texto exacto de la opción del aprobador y de la ficha. Clave: demo1234.
 * Correos propuestos: si los reales son otros, se cambian aquí.
 */
const GENTE = {
  audiovisual: { email: "colaborador.audiovisual@inoo.pe", nombre: "Colaborador de Audiovisual", area: "Audiovisual", reportaA: "Ricardo" },
  ricardo: { email: "ricardo.av@inoo.pe", nombre: "Ricardo", area: "Audiovisual", reportaA: "Hugo" },
  hugo: { email: "hugo.diseno@inoo.pe", nombre: "Hugo", area: "Diseño", reportaA: "Ernesto" },
  arleth: { email: "arleth.mkt@inoo.pe", nombre: "Arleth", area: "Marketing", reportaA: "Ernesto" },
  francisco: { email: "francisco.olaya@inoo.pe", nombre: "Francisco Olaya", area: "CRM", reportaA: "Ernesto" },
  omar: { email: "omar.suyo@inoo.pe", nombre: "Omar Suyo", area: "Administración", reportaA: "Ernesto" },
  ernesto: { email: "ernesto.vasquez@inoo.pe", nombre: "Ernesto Vasquez Rojas", area: "Comercial", reportaA: "Ernesto Vasquez Rojas" },
} as const;

/** Cliente APROBADOR: no hay uno en la semilla actual (sí ADMIN_CLIENTE y LECTOR). */
const APROBADOR_CLIENTE = "aprobador@casaoliva.pe";

const UI = {
  asistencia: "Asistencia",
  semana: "Semana",
  marcarEntrada: "Marcar entrada",
  marcarSalida: "Marcar salida",
  aTiempo: "A tiempo",
  tarde: "Tarde",
  foto: "Foto",
  misSolicitudes: "Mis solicitudes",
  loPedido: "Lo pedido",
  tipo: "Tipo de solicitud",
  fecha: "Fecha",
  desde: "Desde",
  hasta: "Hasta",
  horas: "Horas",
  motivo: "Motivo",
  certificado: "Certificado",
  enviar: "Enviar solicitud",
  enviada: "Solicitud enviada",
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  aprobadores: "Aprobadores",
  agregarAprobador: "Agregar aprobador",
  aprobador: "Aprobador",
  porAprobar: "Por aprobar",
  aprobar: "Aprobar",
  rechazar: "Rechazar",
  rechazarSolicitud: "Rechazar solicitud",
  razon: "Razón",
  razonObligatoria: "Escribe la razón.",
  saldo: "Saldo de horas",
  horasExtra: "Horas extra",
  solicitudesEquipo: "Solicitudes del equipo",
  asistenciaEquipo: "Asistencia del equipo",
  vacaciones: "Vacaciones",
  mes: "Mes",
} as const;

type Persona = keyof typeof GENTE;

/** Quién pide, a quién le llega, y quién de otra área no la tiene en «Por aprobar». */
const RUTA: { pide: Persona; jefe: Persona; no: Persona[] }[] = [
  { pide: "audiovisual", jefe: "ricardo", no: ["hugo", "arleth"] },
  { pide: "ricardo", jefe: "hugo", no: ["arleth", "francisco"] },
  { pide: "hugo", jefe: "ernesto", no: ["ricardo", "arleth"] },
  { pide: "arleth", jefe: "ernesto", no: ["hugo", "ricardo"] },
  { pide: "francisco", jefe: "ernesto", no: ["arleth", "ricardo"] },
  { pide: "omar", jefe: "ernesto", no: ["francisco", "hugo"] },
];

type Campos = {
  motivo: string;
  fecha?: string;
  desde?: string;
  hasta?: string;
  horas?: string;
  certificado?: boolean;
};

const FOTO = {
  name: "marca.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAEklEQVR42mNk+M9Qz0AEYBxVSFIAAPNbB/3E14+zAAAAAElFTkSuQmCC",
    "base64",
  ),
};

const CERTIFICADO = {
  name: "descanso.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.1\n"),
};

function instante(hora: number, minuto: number) {
  const p = (n: number) => String(n).padStart(2, "0");
  return new Date(`2026-12-05T${p(hora)}:${p(minuto)}:00-05:00`);
}

async function entrarCon(page: Page, email: string) {
  const r = await page.request.post("/api/v1/__pruebas/ingresar", { data: { email, clave: CLAVE } });
  expect(
    r.ok(),
    `No pude entrar como ${email}. Si es del organigrama o el cliente APROBADOR, falta en la semilla del backend simulado.`,
  ).toBeTruthy();
  const s = await r.json();
  await page.addInitScript((sesion) => window.localStorage.setItem("inoo.sesion", JSON.stringify(sesion)), s);
}

async function sesion(browser: Browser, baseURL: string | undefined, email: string) {
  const contexto = await browser.newContext({
    baseURL: baseURL ?? "http://localhost:3000",
    locale: "es-PE",
    timezoneId: "America/Lima",
  });
  const page = await contexto.newPage();
  await entrarCon(page, email);
  return page;
}

async function fijarReloj(page: Page, hora: number, minuto: number) {
  await page.clock.install({ time: instante(hora, minuto) });
}

async function marcar(page: Page, cual: "entrada" | "salida") {
  const nombre = cual === "entrada" ? UI.marcarEntrada : UI.marcarSalida;
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: -12.046374, longitude: -77.042793 });
  await page.goto("/equipo/mi-panel");
  await page.getByRole("button", { name: nombre }).click({ timeout: 30_000 });
  // La tarjeta abre un diálogo con el mismo nombre: foto y confirmar.
  const dialogo = page.getByRole("dialog", { name: nombre });
  await dialogo.getByLabel(UI.foto, { exact: true }).setInputFiles(FOTO);
  await dialogo.getByRole("button", { name: nombre }).click();
  await expect(dialogo).toHaveCount(0);
}

function tarjeta(page: Page) {
  return page.getByRole("region", { name: UI.asistencia });
}

async function abrirSolicitudes(page: Page) {
  await page.goto("/equipo/mi-panel");
  await page.getByRole("link", { name: UI.misSolicitudes }).click();
  await expect(page.getByRole("heading", { name: UI.misSolicitudes })).toBeVisible({ timeout: 30_000 });
}

async function elegirTipo(page: Page, tipo: string) {
  await page.getByRole("radiogroup", { name: UI.tipo }).getByRole("radio", { name: tipo, exact: true }).click();
}

async function llenar(page: Page, tipo: string, campos: Campos) {
  await abrirSolicitudes(page);
  await elegirTipo(page, tipo);
  if (campos.fecha) await page.getByLabel(UI.fecha, { exact: true }).fill(campos.fecha);
  if (campos.desde) await page.getByLabel(UI.desde, { exact: true }).fill(campos.desde);
  if (campos.hasta) await page.getByLabel(UI.hasta, { exact: true }).fill(campos.hasta);
  if (campos.horas) await page.getByLabel(UI.horas, { exact: true }).fill(campos.horas);
  if (campos.certificado) await page.getByLabel(UI.certificado, { exact: true }).setInputFiles(CERTIFICADO);
  await page.getByLabel(UI.motivo, { exact: true }).fill(campos.motivo);
}

async function enviar(page: Page, motivo: string) {
  await page.getByRole("button", { name: UI.enviar }).click();
  await expect(page.getByText(UI.enviada)).toBeVisible();
  const fila = page.getByRole("region", { name: UI.loPedido }).getByRole("listitem").filter({ hasText: motivo });
  await expect(fila).toContainText(UI.pendiente);
  return fila;
}

async function pedir(page: Page, tipo: string, campos: Campos) {
  await llenar(page, tipo, campos);
  return enviar(page, campos.motivo);
}

function filaPorAprobar(page: Page, motivo: string) {
  return page.getByRole("region", { name: UI.porAprobar }).getByRole("listitem").filter({ hasText: motivo });
}

async function irAPorAprobar(page: Page) {
  await page.goto("/equipo/mi-trabajo");
  await expect(page.getByRole("region", { name: UI.porAprobar })).toBeVisible({ timeout: 30_000 });
}

async function campana(page: Page) {
  await page.getByRole("button", { name: /notificaciones/i }).click();
  return page.getByRole("dialog", { name: "Notificaciones" });
}

async function expectSaldo(page: Page, horas: string) {
  await abrirSolicitudes(page);
  await elegirTipo(page, "Canje de horas");
  // Texto del saldo: «2» o «2 horas».
  await expect(page.getByRole("status", { name: UI.saldo })).toHaveText(new RegExp(`^${horas}(\\s*horas)?$`, "i"));
}

async function calendarioDiciembre(page: Page) {
  await page.goto("/equipo/mi-panel");
  await page.locator(".nav-item", { hasText: "Calendario" }).click();
  await page.getByRole("tab", { name: UI.mes }).click();
  const grid = () => page.getByRole("grid", { name: /diciembre 2026/i });
  for (let i = 0; i < 8 && (await grid().count()) === 0; i++) {
    await page.getByRole("button", { name: "Mes siguiente" }).click();
  }
  await expect(grid()).toBeVisible({ timeout: 20_000 });
  return grid();
}

test.describe("RRHH y asistencia", () => {
  test.describe.configure({ timeout: 120_000 });
  test.beforeEach(async ({ request }) => {
    await reiniciar(request);
  });

  test.describe("marcar desde Mi panel", () => {
    test.fixme("el minuto 10 de la entrada es a tiempo", async ({ page }) => {
      await fijarReloj(page, ENTRADA_HORA, 10);
      await entrarCon(page, USUARIOS.operativo.email);
      await marcar(page, "entrada");
      await expect(tarjeta(page).getByText(UI.aTiempo, { exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: UI.semana })).toBeVisible();
    });

    test.fixme("el minuto 11 de la entrada es tarde", async ({ page }) => {
      await fijarReloj(page, ENTRADA_HORA, 11);
      await entrarCon(page, USUARIOS.operativo.email);
      await marcar(page, "entrada");
      await expect(tarjeta(page).getByText(UI.tarde, { exact: true })).toBeVisible();
      await expect(tarjeta(page).getByText(UI.aTiempo, { exact: true })).toHaveCount(0);
    });

    test.fixme("marcar entrada y después salida", async ({ page }) => {
      await fijarReloj(page, ENTRADA_HORA, 0);
      await entrarCon(page, USUARIOS.operativo.email);
      await marcar(page, "entrada");
      await expect(tarjeta(page).getByText(UI.aTiempo, { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: UI.marcarSalida })).toBeVisible();
      await expect(page.getByRole("button", { name: UI.marcarEntrada })).toHaveCount(0);
      await page.clock.setFixedTime(instante(SALIDA_HORA, 0));
      await marcar(page, "salida");
      await expect(tarjeta(page)).toContainText("18:00");
      await expect(page.getByRole("button", { name: UI.marcarSalida })).toHaveCount(0);
    });

    test.fixme("una salida tardía ofrece las horas extra ya llenadas", async ({ page }) => {
      await fijarReloj(page, ENTRADA_HORA, 0);
      await entrarCon(page, USUARIOS.operativo.email);
      await marcar(page, "entrada");
      await page.clock.setFixedTime(instante(19, 0));
      await marcar(page, "salida");
      const oferta = page.getByRole("dialog", { name: UI.horasExtra });
      await expect(oferta).toBeVisible();
      await expect(oferta.getByLabel(UI.horas, { exact: true })).not.toHaveValue("");
      await expect(oferta.getByLabel(UI.fecha, { exact: true })).not.toHaveValue("");
      await oferta.getByRole("button", { name: UI.enviar }).click();
      await expect(page.getByText(UI.enviada)).toBeVisible();
    });
  });

  test.describe("cada tipo en Mis solicitudes", () => {
    const pedidos: { tipo: string; campos: Campos; vacaciones?: boolean; canje?: boolean }[] = [
      { tipo: "Permiso", campos: { fecha: "2026-12-07", motivo: "Trámite en el banco" } },
      { tipo: "Horas extra", campos: { fecha: "2026-12-07", horas: "2", motivo: "Cierre de campaña" } },
      { tipo: "Canje de horas", campos: { horas: "1", motivo: "Canje de una hora" }, canje: true },
      { tipo: "Trabajo remoto", campos: { fecha: "2026-12-08", motivo: "Trabajo desde casa" } },
      { tipo: "Médica", campos: { fecha: "2026-12-09", motivo: "Descanso por indicación", certificado: true } },
      { tipo: "Vacaciones", campos: { desde: "2026-12-14", hasta: "2026-12-16", motivo: "Vacaciones de diciembre" }, vacaciones: true },
      { tipo: "Otra", campos: { motivo: "Cambio de horario del jueves" } },
    ];

    for (const pedido of pedidos) {
      test.fixme(`pedir ${pedido.tipo}`, async ({ page }) => {
        await entrarCon(page, USUARIOS.operativo.email);
        await llenar(page, pedido.tipo, pedido.campos);
        if (pedido.canje) await expect(page.getByRole("status", { name: UI.saldo })).toBeVisible();
        if (pedido.vacaciones) {
          await expect(page.getByLabel(UI.desde, { exact: true })).toHaveValue("2026-12-14");
          await expect(page.getByLabel(UI.hasta, { exact: true })).toHaveValue("2026-12-16");
          await expect(page.getByText(/saldo de (días|vacaciones)/i)).toHaveCount(0);
          await expect(page.getByText(/días (disponibles|ganados)/i)).toHaveCount(0);
        }
        const fila = await enviar(page, pedido.campos.motivo);
        await expect(fila).toContainText(pedido.tipo);
      });
    }
  });

  test.describe("la solicitud le llega al jefe directo", () => {
    for (const caso of RUTA) {
      const quien = GENTE[caso.pide];
      const jefe = GENTE[caso.jefe];
      test.fixme(`${quien.nombre} (${quien.area}) le llega a ${jefe.nombre}`, async ({ browser, baseURL }) => {
        const motivo = `Permiso de ${quien.nombre}`;
        const pide = await sesion(browser, baseURL, quien.email);
        await llenar(pide, "Permiso", { fecha: "2026-12-09", motivo });
        const aprobadores = pide.getByRole("group", { name: UI.aprobadores });
        await expect(aprobadores).toContainText(jefe.nombre);
        await enviar(pide, motivo);

        const recibe = await sesion(browser, baseURL, jefe.email);
        await irAPorAprobar(recibe);
        await expect(filaPorAprobar(recibe, motivo)).toBeVisible();
        await expect((await campana(recibe)).getByText(motivo)).toBeVisible();

        for (const otro of caso.no) {
          const ajena = await sesion(browser, baseURL, GENTE[otro].email);
          await irAPorAprobar(ajena);
          await expect(filaPorAprobar(ajena, motivo)).toHaveCount(0);
          await ajena.context().close();
        }
        await pide.context().close();
        await recibe.context().close();
      });
    }

    test.fixme("se puede sumar otro aprobador a mano", async ({ browser, baseURL }) => {
      const motivo = "Permiso con un segundo aprobador";
      const pide = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await llenar(pide, "Permiso", { fecha: "2026-12-11", motivo });
      const aprobadores = pide.getByRole("group", { name: UI.aprobadores });
      await expect(aprobadores).toContainText(GENTE.ricardo.nombre);
      await pide.getByRole("button", { name: UI.agregarAprobador }).click();
      await pide.getByLabel(UI.aprobador, { exact: true }).selectOption({ label: GENTE.hugo.nombre });
      await expect(aprobadores).toContainText(GENTE.hugo.nombre);
      await enviar(pide, motivo);

      for (const [email, debe] of [
        [GENTE.ricardo.email, true],
        [GENTE.hugo.email, true],
        [GENTE.arleth.email, false],
      ] as const) {
        const revisor = await sesion(browser, baseURL, email);
        await irAPorAprobar(revisor);
        const fila = filaPorAprobar(revisor, motivo);
        if (debe) await expect(fila).toBeVisible();
        else await expect(fila).toHaveCount(0);
        await revisor.context().close();
      }
      await pide.context().close();
    });

    test.fixme("Ernesto se aprueba a sí mismo", async ({ browser, baseURL }) => {
      const motivo = "Permiso de Ernesto";
      const ernesto = await sesion(browser, baseURL, GENTE.ernesto.email);
      await llenar(ernesto, "Permiso", { fecha: "2026-12-11", motivo });
      await expect(ernesto.getByRole("group", { name: UI.aprobadores })).toContainText("Ernesto");
      await enviar(ernesto, motivo);
      await irAPorAprobar(ernesto);
      await filaPorAprobar(ernesto, motivo).getByRole("button", { name: UI.aprobar }).click();
      await abrirSolicitudes(ernesto);
      await expect(ernesto.getByRole("region", { name: UI.loPedido }).getByRole("listitem").filter({ hasText: motivo })).toContainText(UI.aprobada);
      await ernesto.context().close();
    });
  });

  test.describe("aprobar y rechazar", () => {
    test.fixme("aprobar desde Mi trabajo, en Por aprobar", async ({ browser, baseURL }) => {
      const motivo = "Horas extra del cierre";
      const pide = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await pedir(pide, "Horas extra", { fecha: "2026-12-05", horas: "2", motivo });
      const jefe = await sesion(browser, baseURL, GENTE.ricardo.email);
      await irAPorAprobar(jefe);
      await filaPorAprobar(jefe, motivo).getByRole("button", { name: UI.aprobar }).click();
      await expect(filaPorAprobar(jefe, motivo)).toHaveCount(0);
      await abrirSolicitudes(pide);
      await expect(pide.getByRole("region", { name: UI.loPedido }).getByRole("listitem").filter({ hasText: motivo })).toContainText(UI.aprobada);
      await pide.context().close();
      await jefe.context().close();
    });

    test.fixme("rechazar exige una razón y le llega al colaborador en la campana", async ({ browser, baseURL }) => {
      const motivo = "Salida para un trámite";
      const razon = "Falta el sustento del trámite";
      const pide = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await pedir(pide, "Permiso", { fecha: "2026-12-09", motivo });
      const jefe = await sesion(browser, baseURL, GENTE.ricardo.email);
      await irAPorAprobar(jefe);
      await filaPorAprobar(jefe, motivo).getByRole("button", { name: UI.rechazar }).click();
      const dialogo = jefe.getByRole("dialog", { name: UI.rechazarSolicitud });
      await dialogo.getByRole("button", { name: UI.rechazar }).click();
      await expect(dialogo.getByText(UI.razonObligatoria)).toBeVisible();
      await dialogo.getByLabel(UI.razon, { exact: true }).fill(razon);
      await dialogo.getByRole("button", { name: UI.rechazar }).click();
      await expect(filaPorAprobar(jefe, motivo)).toHaveCount(0);

      await abrirSolicitudes(pide);
      await expect(pide.getByRole("region", { name: UI.loPedido }).getByRole("listitem").filter({ hasText: motivo })).toContainText(UI.rechazada);
      await expect((await campana(pide)).getByText(razon)).toBeVisible();
      await pide.context().close();
      await jefe.context().close();
    });
  });

  test.describe("saldo de horas", () => {
    test.fixme("es las horas extra aprobadas menos las canjeadas, y se ve al pedir el canje", async ({ browser, baseURL }) => {
      const extra = "Horas extra del viernes";
      const canje = "Canje del viernes";
      const pide = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await expectSaldo(pide, "0");

      await pedir(pide, "Horas extra", { fecha: "2026-12-05", horas: "3", motivo: extra });
      await expectSaldo(pide, "0");

      const jefe = await sesion(browser, baseURL, GENTE.ricardo.email);
      await irAPorAprobar(jefe);
      await filaPorAprobar(jefe, extra).getByRole("button", { name: UI.aprobar }).click();
      await expectSaldo(pide, "3");

      await pedir(pide, "Canje de horas", { horas: "1", motivo: canje });
      await expectSaldo(pide, "3");
      await irAPorAprobar(jefe);
      await filaPorAprobar(jefe, canje).getByRole("button", { name: UI.aprobar }).click();
      await expectSaldo(pide, "2");

      await pide.context().close();
      await jefe.context().close();
    });
  });

  test.describe("vacaciones", () => {
    test.fixme("el rango aprobado se pinta en el calendario y avisa al equipo, sin saldo de días", async ({ browser, baseURL }) => {
      const motivo = "Vacaciones de mitad de diciembre";
      const pide = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await llenar(pide, "Vacaciones", { desde: "2026-12-14", hasta: "2026-12-16", motivo });
      await expect(pide.getByText(/saldo de (días|vacaciones)/i)).toHaveCount(0);
      await expect(pide.getByText(/días (disponibles|ganados)/i)).toHaveCount(0);
      const fila = await enviar(pide, motivo);
      await expect(fila).toContainText(/14[\s\S]{0,80}16/);

      const jefe = await sesion(browser, baseURL, GENTE.ricardo.email);
      await irAPorAprobar(jefe);
      await filaPorAprobar(jefe, motivo).getByRole("button", { name: UI.aprobar }).click();
      await expect((await campana(jefe)).getByText(/vacaciones/i)).toBeVisible();

      for (const quien of [pide, jefe]) {
        const cal = await calendarioDiciembre(quien);
        await expect(cal.getByText(UI.vacaciones).first()).toBeVisible();
      }
      await pide.context().close();
      await jefe.context().close();
    });
  });

  test.describe("quién ve qué", () => {
    test.fixme("un colaborador solo ve lo suyo", async ({ browser, baseURL }) => {
      const deCamila = "Trámite de Camila";
      const deDiego = "Trámite de Diego";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await camila.goto("/equipo/mi-panel");
      await expect(camila.getByRole("button", { name: UI.marcarEntrada })).toBeVisible({ timeout: 30_000 });
      await pedir(camila, "Permiso", { fecha: "2026-12-10", motivo: deCamila });

      const diego = await sesion(browser, baseURL, USUARIOS.equipo.email);
      await pedir(diego, "Permiso", { fecha: "2026-12-10", motivo: deDiego });

      await abrirSolicitudes(camila);
      const suyas = camila.getByRole("region", { name: UI.loPedido });
      await expect(suyas).toContainText(deCamila);
      await expect(suyas).not.toContainText(deDiego);
      await expect(camila.getByRole("link", { name: UI.solicitudesEquipo })).toHaveCount(0);
      await expect(camila.getByRole("link", { name: UI.asistenciaEquipo })).toHaveCount(0);

      await abrirSolicitudes(diego);
      const deEl = diego.getByRole("region", { name: UI.loPedido });
      await expect(deEl).toContainText(deDiego);
      await expect(deEl).not.toContainText(deCamila);
      await irAPorAprobar(diego);
      await expect(filaPorAprobar(diego, deCamila)).toHaveCount(0);

      await camila.context().close();
      await diego.context().close();
    });

    test.fixme("el lead ve las solicitudes de su gente y no las de otra área", async ({ browser, baseURL }) => {
      // Camila es de Diseño: según el 4 dic reporta a Hugo. Hoy la semilla la deja con Admin Inoo.
      const deCamila = "Permiso de Camila para su lead";
      const deAv = "Permiso de Audiovisual para su lead";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await pedir(camila, "Permiso", { fecha: "2026-12-10", motivo: deCamila });
      const av = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await pedir(av, "Permiso", { fecha: "2026-12-10", motivo: deAv });

      const ricardo = await sesion(browser, baseURL, GENTE.ricardo.email);
      await irAPorAprobar(ricardo);
      await expect(filaPorAprobar(ricardo, deAv)).toBeVisible();
      await expect(filaPorAprobar(ricardo, deCamila)).toHaveCount(0);

      const hugo = await sesion(browser, baseURL, GENTE.hugo.email);
      await irAPorAprobar(hugo);
      await expect(filaPorAprobar(hugo, deCamila)).toBeVisible();
      await expect(filaPorAprobar(hugo, deAv)).toHaveCount(0);

      await camila.context().close();
      await av.context().close();
      await ricardo.context().close();
      await hugo.context().close();
    });

    test.fixme("Admin, Administración y Finanzas, y los super usuarios ven todas", async ({ browser, baseURL }) => {
      const motivo = "Permiso visible para RRHH";
      const av = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await fijarReloj(av, ENTRADA_HORA, 0);
      await marcar(av, "entrada");
      await pedir(av, "Permiso", { fecha: "2026-12-10", motivo });

      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await fijarReloj(camila, ENTRADA_HORA, 0);
      await marcar(camila, "entrada");
      await abrirSolicitudes(camila);
      await expect(camila.getByRole("region", { name: UI.loPedido })).not.toContainText(motivo);

      for (const email of [USUARIOS.admin.email, USUARIOS.finanzas.email, GENTE.omar.email, GENTE.ernesto.email]) {
        const quien = await sesion(browser, baseURL, email);
        await quien.goto("/equipo/mi-panel");
        await quien.getByRole("link", { name: UI.solicitudesEquipo }).click();
        await expect(quien.getByRole("region", { name: UI.solicitudesEquipo })).toContainText(motivo);
        await quien.getByRole("link", { name: UI.asistenciaEquipo }).click();
        const tablero = quien.getByRole("region", { name: UI.asistenciaEquipo });
        await expect(tablero).toContainText(GENTE.audiovisual.nombre);
        await expect(tablero).toContainText("Camila Paredes");
        await quien.context().close();
      }
      await av.context().close();
      await camila.context().close();
    });

    for (const [rol, email] of [
      ["ADMIN_CLIENTE", USUARIOS.cliente.email],
      ["LECTOR", USUARIOS.lector.email],
      ["APROBADOR", APROBADOR_CLIENTE],
    ] as const) {
      test.fixme(`un cliente ${rol} no ve RRHH ni asistencia`, async ({ page }) => {
        await entrarCon(page, email);
        await page.goto("/inicio");
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 30_000 });
        for (const nombre of [UI.marcarEntrada, UI.marcarSalida, UI.misSolicitudes, UI.solicitudesEquipo, UI.asistenciaEquipo, UI.saldo]) {
          await expect(page.getByRole("link", { name: nombre })).toHaveCount(0);
          await expect(page.getByRole("button", { name: nombre })).toHaveCount(0);
        }
        await page.goto("/equipo/mi-panel");
        await expect(page).toHaveURL(/\/inicio$/, { timeout: 30_000 });
        await expect(page.getByRole("button", { name: UI.marcarEntrada })).toHaveCount(0);
      });
    }

    test.fixme("propuesta: el lead ve la asistencia de su gente y no la de otra área", async ({ browser, baseURL }) => {
      // Por confirmar en el plan. El lead ve la asistencia de su gente; Admin la de todos.
      const av = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await fijarReloj(av, ENTRADA_HORA, 0);
      await marcar(av, "entrada");
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await fijarReloj(camila, ENTRADA_HORA, 0);
      await marcar(camila, "entrada");

      const ricardo = await sesion(browser, baseURL, GENTE.ricardo.email);
      await ricardo.goto("/equipo/mi-panel");
      await ricardo.getByRole("link", { name: UI.asistenciaEquipo }).click();
      const deRicardo = ricardo.getByRole("region", { name: UI.asistenciaEquipo });
      await expect(deRicardo).toContainText(GENTE.audiovisual.nombre);
      await expect(deRicardo).not.toContainText("Camila Paredes");

      const hugo = await sesion(browser, baseURL, GENTE.hugo.email);
      await hugo.goto("/equipo/mi-panel");
      await hugo.getByRole("link", { name: UI.asistenciaEquipo }).click();
      await expect(hugo.getByRole("region", { name: UI.asistenciaEquipo })).not.toContainText(GENTE.audiovisual.nombre);

      await av.context().close();
      await camila.context().close();
      await ricardo.context().close();
      await hugo.context().close();
    });
  });
});
