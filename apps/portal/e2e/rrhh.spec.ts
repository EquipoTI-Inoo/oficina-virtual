import { expect, test, type Browser, type Page } from "@playwright/test";
import { reiniciar, USUARIOS } from "./utilidades";

/**
 * RRHH y asistencia de la fusión InooWork → portal (decisiones del 4 dic 2026).
 *
 * Selectores alineados con las pantallas de #7 (comentario en el PR). Siguen en
 * `test.fixme` porque esta rama no trae esas pantallas. Para correrlas cuando
 * estén en la misma base: reemplazar `test.fixme` por `test` y
 *   npx playwright test e2e/rrhh.spec.ts
 *
 * Jornada asumida (America/Lima): entrada 09:00, salida 18:00. Minuto 10 (09:10)
 * es a tiempo; minuto 11 (09:11) es tarde. Las 19:00 es salida tardía.
 *
 * Los flujos que pueden correr con la semilla actual usan a Camila (Diseño, reporta
 * a Admin Inoo), Diego (lead de CRM), Rosa (Finanzas, nivel ADMIN) y Admin.
 * El organigrama del 4 dic (Ricardo, Hugo, Arleth, Francisco, Omar, Ernesto) no
 * está en el simulado: esos casos quedan escritos y piden esa semilla.
 */

const CLAVE = "demo1234";
const ENTRADA_HORA = 9;
const SALIDA_HORA = 18;

const NOMBRE = {
  camila: "Camila Paredes",
  diego: "Diego Castro",
  rosa: "Rosa Paredes",
  admin: "Admin Inoo",
} as const;

/**
 * Personas del organigrama del 4 dic. No están en el backend simulado.
 * El nombre es el texto del chip `button[aria-pressed]`. Clave: demo1234.
 */
const GENTE = {
  audiovisual: { email: "colaborador.audiovisual@inoo.pe", nombre: "Colaborador de Audiovisual", area: "Audiovisual" },
  ricardo: { email: "ricardo.av@inoo.pe", nombre: "Ricardo", area: "Audiovisual" },
  hugo: { email: "hugo.diseno@inoo.pe", nombre: "Hugo", area: "Diseño" },
  arleth: { email: "arleth.mkt@inoo.pe", nombre: "Arleth", area: "Marketing" },
  francisco: { email: "francisco.olaya@inoo.pe", nombre: "Francisco Olaya", area: "CRM" },
  omar: { email: "omar.suyo@inoo.pe", nombre: "Omar Suyo", area: "Administración" },
  ernesto: { email: "ernesto.vasquez@inoo.pe", nombre: "Ernesto Vasquez Rojas", area: "Comercial" },
} as const;

/** Cliente APROBADOR: no hay uno en la semilla (sí ADMIN_CLIENTE y LECTOR). */
const APROBADOR_CLIENTE = "aprobador@casaoliva.pe";

const MINUTOS = {
  extra: "Horas extra trabajadas (en minutos)",
  canje: "Horas a canjear (en minutos)",
  ausencia: "Horas que no estarás (en minutos)",
} as const;

type Persona = keyof typeof GENTE;
type Campos = {
  motivo: string;
  fecha?: string;
  desde?: string;
  hasta?: string;
  /** Etiqueta del campo en minutos y el valor (el formulario habla en minutos). */
  minutos?: { etiqueta: string; valor: string };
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

/** Quién pide, a quién le llega, y quién de otra área no la tiene en «Por aprobar». */
const RUTA: { pide: Persona; jefe: Persona; no: Persona[] }[] = [
  { pide: "audiovisual", jefe: "ricardo", no: ["hugo", "arleth"] },
  { pide: "ricardo", jefe: "hugo", no: ["arleth", "francisco"] },
  { pide: "hugo", jefe: "ernesto", no: ["ricardo", "arleth"] },
  { pide: "arleth", jefe: "ernesto", no: ["hugo", "ricardo"] },
  { pide: "francisco", jefe: "ernesto", no: ["arleth", "ricardo"] },
  { pide: "omar", jefe: "ernesto", no: ["francisco", "hugo"] },
];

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

function tarjeta(page: Page) {
  return page.locator("[aria-label='Asistencia de hoy']");
}

async function marcarEntrada(page: Page) {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: -12.046374, longitude: -77.042793 });
  await page.goto("/equipo/mi-panel");
  await page.getByRole("button", { name: "Marcar entrada" }).click({ timeout: 30_000 });
  const dialogo = page.getByRole("dialog", { name: "Foto de entrada" });
  await expect(dialogo.getByRole("button", { name: "Subir una foto" })).toBeVisible();
  await dialogo.locator("input[type=file]").setInputFiles(FOTO);
  await expect(dialogo).toBeHidden({ timeout: 20_000 });
}

async function marcarSalida(page: Page) {
  await page.getByRole("button", { name: "Marcar salida" }).click();
}

async function abrirSolicitudes(page: Page) {
  await page.goto("/equipo/solicitudes");
  await expect(page.getByRole("tab", { name: "Mis solicitudes" })).toBeVisible({ timeout: 30_000 });
}

async function irAPorAprobar(page: Page) {
  await page.goto("/equipo/solicitudes?ver=por-aprobar");
  await expect(page.getByRole("tab", { name: "Por aprobar", selected: true })).toBeVisible({ timeout: 30_000 });
}

function fila(page: Page, motivo: string) {
  return page.locator("li.tarjeta").filter({ hasText: motivo });
}

function quienesAprueban(page: Page) {
  return page.getByRole("group", { name: "Quién la aprueba" });
}

async function elegirTipo(page: Page, tipo: string) {
  await page.getByLabel("Qué pides").selectOption({ label: tipo });
}

async function llenar(page: Page, tipo: string, campos: Campos) {
  await abrirSolicitudes(page);
  await elegirTipo(page, tipo);
  if (campos.fecha) await page.getByLabel("Fecha", { exact: true }).fill(campos.fecha);
  if (campos.desde) await page.getByLabel("Desde", { exact: true }).fill(campos.desde);
  if (campos.hasta) await page.getByLabel("Hasta", { exact: true }).fill(campos.hasta);
  if (campos.minutos) await page.getByLabel(campos.minutos.etiqueta, { exact: true }).fill(campos.minutos.valor);
  if (campos.certificado) {
    await page.getByRole("button", { name: "Adjuntar certificado (PDF o imagen)" }).locator("input[type=file]").setInputFiles(CERTIFICADO);
  }
  await page.getByLabel("Motivo", { exact: true }).fill(campos.motivo);
}

async function enviar(page: Page, motivo: string) {
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByText("Solicitud enviada")).toBeVisible();
  const item = fila(page, motivo);
  await expect(item).toContainText("Pendiente");
  return item;
}

async function pedir(page: Page, tipo: string, campos: Campos) {
  await llenar(page, tipo, campos);
  return enviar(page, campos.motivo);
}

async function campana(page: Page) {
  await page.getByRole("button", { name: /notificaciones/i }).click();
  return page.getByRole("dialog", { name: "Notificaciones" });
}

async function expectSaldo(page: Page, horas: string) {
  await abrirSolicitudes(page);
  await elegirTipo(page, "Canje de horas");
  await expect(page.getByText(new RegExp(`Saldo de horas:\\s*${horas}\\b`))).toBeVisible();
}

async function calendarioDiciembre(page: Page) {
  await page.goto("/equipo/mi-panel");
  await page.locator(".nav-item", { hasText: "Calendario" }).click();
  await page.getByRole("tab", { name: "Mes" }).click();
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
      await marcarEntrada(page);
      await expect(tarjeta(page).getByText("A tiempo", { exact: true })).toBeVisible();
    });

    test.fixme("el minuto 11 de la entrada es tarde", async ({ page }) => {
      await fijarReloj(page, ENTRADA_HORA, 11);
      await entrarCon(page, USUARIOS.operativo.email);
      await marcarEntrada(page);
      await expect(tarjeta(page).getByText("Tarde", { exact: true })).toBeVisible();
      await expect(tarjeta(page).getByText("A tiempo", { exact: true })).toHaveCount(0);
    });

    test.fixme("marcar entrada y después salida", async ({ page }) => {
      await fijarReloj(page, ENTRADA_HORA, 0);
      await entrarCon(page, USUARIOS.operativo.email);
      await marcarEntrada(page);
      await expect(tarjeta(page).getByText("A tiempo", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Marcar salida" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Marcar entrada" })).toHaveCount(0);
      await page.clock.setFixedTime(instante(SALIDA_HORA, 0));
      await marcarSalida(page);
      await expect(tarjeta(page)).toContainText("18:00");
      await expect(page.getByRole("button", { name: "Marcar salida" })).toHaveCount(0);
    });

    test.fixme("una salida tardía ofrece las horas extra ya llenadas", async ({ page }) => {
      await fijarReloj(page, ENTRADA_HORA, 0);
      await entrarCon(page, USUARIOS.operativo.email);
      await marcarEntrada(page);
      await page.clock.setFixedTime(instante(19, 0));
      await marcarSalida(page);
      const horas = page.getByLabel(MINUTOS.extra, { exact: true });
      await expect(horas).toBeVisible();
      await expect(horas).not.toHaveValue("");
      await page.getByRole("button", { name: "Enviar solicitud" }).click();
      await expect(page.getByText("Solicitud enviada")).toBeVisible();
    });
  });

  test.describe("cada tipo en Mis solicitudes", () => {
    const pedidos: { tipo: string; campos: Campos; vacaciones?: boolean; canje?: boolean }[] = [
      { tipo: "Permiso", campos: { fecha: "2026-12-07", motivo: "Trámite en el banco", minutos: { etiqueta: MINUTOS.ausencia, valor: "60" }, certificado: true } },
      { tipo: "Horas extra", campos: { fecha: "2026-12-07", motivo: "Cierre de campaña", minutos: { etiqueta: MINUTOS.extra, valor: "120" } } },
      { tipo: "Canje de horas", campos: { motivo: "Canje de una hora", minutos: { etiqueta: MINUTOS.canje, valor: "60" } }, canje: true },
      { tipo: "Trabajo remoto", campos: { fecha: "2026-12-08", motivo: "Trabajo desde casa" } },
      { tipo: "Médica", campos: { fecha: "2026-12-09", motivo: "Descanso por indicación", certificado: true } },
      { tipo: "Vacaciones", campos: { desde: "2026-12-14", hasta: "2026-12-16", motivo: "Vacaciones de diciembre" }, vacaciones: true },
      { tipo: "Otra", campos: { motivo: "Cambio de horario del jueves" } },
    ];

    for (const pedido of pedidos) {
      test.fixme(`pedir ${pedido.tipo}`, async ({ page }) => {
        await entrarCon(page, USUARIOS.operativo.email);
        await llenar(page, pedido.tipo, pedido.campos);
        if (pedido.canje) await expect(page.getByText(/Saldo de horas:/)).toBeVisible();
        if (pedido.vacaciones) {
          await expect(page.getByLabel("Desde", { exact: true })).toHaveValue("2026-12-14");
          await expect(page.getByLabel("Hasta", { exact: true })).toHaveValue("2026-12-16");
          await expect(page.getByText(/saldo de (días|vacaciones)/i)).toHaveCount(0);
          await expect(page.getByText(/días (disponibles|ganados)/i)).toHaveCount(0);
        }
        const item = await enviar(page, pedido.campos.motivo);
        await expect(item).toContainText(pedido.tipo);
      });
    }
  });

  test.describe("la solicitud le llega al jefe directo", () => {
    test.fixme("Camila le llega a Admin Inoo, que es su jefe en la semilla actual", async ({ browser, baseURL }) => {
      const motivo = "Permiso de Camila para su jefe";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await llenar(camila, "Permiso", { fecha: "2026-12-09", motivo, minutos: { etiqueta: MINUTOS.ausencia, valor: "90" } });
      await expect(quienesAprueban(camila).getByRole("button", { name: NOMBRE.admin, pressed: true })).toBeVisible();
      await enviar(camila, motivo);

      const admin = await sesion(browser, baseURL, USUARIOS.admin.email);
      await irAPorAprobar(admin);
      await expect(fila(admin, motivo)).toBeVisible();
      await expect((await campana(admin)).getByText(motivo)).toBeVisible();

      const diego = await sesion(browser, baseURL, USUARIOS.equipo.email);
      await irAPorAprobar(diego);
      await expect(fila(diego, motivo)).toHaveCount(0);

      await camila.context().close();
      await admin.context().close();
      await diego.context().close();
    });

    test.fixme("se suma otro aprobador presionando su chip", async ({ browser, baseURL }) => {
      const motivo = "Permiso con un segundo aprobador";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await llenar(camila, "Permiso", { fecha: "2026-12-11", motivo, minutos: { etiqueta: MINUTOS.ausencia, valor: "60" } });
      const quienes = quienesAprueban(camila);
      await expect(quienes.getByRole("button", { name: NOMBRE.admin, pressed: true })).toBeVisible();
      await quienes.getByRole("button", { name: NOMBRE.diego }).click();
      await expect(quienes.getByRole("button", { name: NOMBRE.diego, pressed: true })).toBeVisible();
      await enviar(camila, motivo);

      const diego = await sesion(browser, baseURL, USUARIOS.equipo.email);
      await irAPorAprobar(diego);
      await expect(fila(diego, motivo)).toBeVisible();
      const admin = await sesion(browser, baseURL, USUARIOS.admin.email);
      await irAPorAprobar(admin);
      await expect(fila(admin, motivo)).toBeVisible();

      await camila.context().close();
      await diego.context().close();
      await admin.context().close();
    });

    for (const caso of RUTA) {
      const quien = GENTE[caso.pide];
      const jefe = GENTE[caso.jefe];
      test.fixme(`${quien.nombre} (${quien.area}) le llega a ${jefe.nombre}`, async ({ browser, baseURL }) => {
        const motivo = `Permiso de ${quien.nombre}`;
        const pide = await sesion(browser, baseURL, quien.email);
        await llenar(pide, "Permiso", { fecha: "2026-12-09", motivo, minutos: { etiqueta: MINUTOS.ausencia, valor: "60" } });
        await expect(quienesAprueban(pide).getByRole("button", { name: jefe.nombre, pressed: true })).toBeVisible();
        await enviar(pide, motivo);

        const recibe = await sesion(browser, baseURL, jefe.email);
        await irAPorAprobar(recibe);
        await expect(fila(recibe, motivo)).toBeVisible();
        await expect((await campana(recibe)).getByText(motivo)).toBeVisible();

        for (const otro of caso.no) {
          const ajena = await sesion(browser, baseURL, GENTE[otro].email);
          await irAPorAprobar(ajena);
          await expect(fila(ajena, motivo)).toHaveCount(0);
          await ajena.context().close();
        }
        await pide.context().close();
        await recibe.context().close();
      });
    }

    test.fixme("Ernesto se aprueba a sí mismo", async ({ browser, baseURL }) => {
      const motivo = "Permiso de Ernesto";
      const ernesto = await sesion(browser, baseURL, GENTE.ernesto.email);
      await llenar(ernesto, "Permiso", { fecha: "2026-12-11", motivo, minutos: { etiqueta: MINUTOS.ausencia, valor: "60" } });
      await expect(quienesAprueban(ernesto).getByRole("button", { name: /Ernesto/, pressed: true })).toBeVisible();
      await enviar(ernesto, motivo);
      await irAPorAprobar(ernesto);
      await fila(ernesto, motivo).getByRole("button", { name: "Aprobar" }).click();
      await abrirSolicitudes(ernesto);
      await expect(fila(ernesto, motivo)).toContainText("Aprobada");
      await ernesto.context().close();
    });
  });

  test.describe("aprobar y rechazar", () => {
    test.fixme("aprobar desde la pestaña Por aprobar", async ({ browser, baseURL }) => {
      const motivo = "Horas extra del cierre";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await pedir(camila, "Horas extra", { fecha: "2026-12-05", motivo, minutos: { etiqueta: MINUTOS.extra, valor: "120" } });
      const admin = await sesion(browser, baseURL, USUARIOS.admin.email);
      await irAPorAprobar(admin);
      await fila(admin, motivo).getByRole("button", { name: "Aprobar" }).click();
      await expect(fila(admin, motivo)).toHaveCount(0);
      await abrirSolicitudes(camila);
      await expect(fila(camila, motivo)).toContainText("Aprobada");
      await camila.context().close();
      await admin.context().close();
    });

    test.fixme("rechazar exige una razón y le llega al colaborador en la campana", async ({ browser, baseURL }) => {
      const motivo = "Salida para un trámite";
      const razon = "Falta el sustento del trámite";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await pedir(camila, "Permiso", { fecha: "2026-12-09", motivo, minutos: { etiqueta: MINUTOS.ausencia, valor: "60" } });
      const admin = await sesion(browser, baseURL, USUARIOS.admin.email);
      await irAPorAprobar(admin);
      await fila(admin, motivo).getByRole("button", { name: "Rechazar" }).click();
      const dialogo = admin.getByRole("dialog", { name: /^Rechazar:/ });
      const confirmar = dialogo.getByRole("button", { name: "Rechazar" });
      await expect(confirmar).toBeDisabled();
      await dialogo.getByLabel(/Por qué \(le llega a/).fill(razon);
      await expect(confirmar).toBeEnabled();
      await confirmar.click();
      await expect(fila(admin, motivo)).toHaveCount(0);

      await abrirSolicitudes(camila);
      await expect(fila(camila, motivo)).toContainText("Rechazada");
      await expect((await campana(camila)).getByText(razon)).toBeVisible();
      await camila.context().close();
      await admin.context().close();
    });
  });

  test.describe("saldo de horas", () => {
    test.fixme("es las horas extra aprobadas menos las canjeadas, y se ve al pedir el canje", async ({ browser, baseURL }) => {
      const extra = "Horas extra del viernes";
      const canje = "Canje del viernes";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await expectSaldo(camila, "0");

      // 180 minutos = 3 horas. Mientras no se aprueba, el saldo no se mueve.
      await pedir(camila, "Horas extra", { fecha: "2026-12-05", motivo: extra, minutos: { etiqueta: MINUTOS.extra, valor: "180" } });
      await expectSaldo(camila, "0");

      const admin = await sesion(browser, baseURL, USUARIOS.admin.email);
      await irAPorAprobar(admin);
      await fila(admin, extra).getByRole("button", { name: "Aprobar" }).click();
      await expectSaldo(camila, "3");

      await pedir(camila, "Canje de horas", { motivo: canje, minutos: { etiqueta: MINUTOS.canje, valor: "60" } });
      await expectSaldo(camila, "3");
      await irAPorAprobar(admin);
      await fila(admin, canje).getByRole("button", { name: "Aprobar" }).click();
      await expectSaldo(camila, "2");

      await camila.context().close();
      await admin.context().close();
    });
  });

  test.describe("vacaciones", () => {
    test.fixme("el rango aprobado se pinta en el calendario y avisa al equipo, sin saldo de días", async ({ browser, baseURL }) => {
      const motivo = "Vacaciones de mitad de diciembre";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await llenar(camila, "Vacaciones", { desde: "2026-12-14", hasta: "2026-12-16", motivo });
      await expect(camila.getByText(/saldo de (días|vacaciones)/i)).toHaveCount(0);
      await expect(camila.getByText(/días (disponibles|ganados)/i)).toHaveCount(0);
      await enviar(camila, motivo);

      const admin = await sesion(browser, baseURL, USUARIOS.admin.email);
      await irAPorAprobar(admin);
      await fila(admin, motivo).getByRole("button", { name: "Aprobar" }).click();
      await expect((await campana(admin)).getByText(/vacaciones/i)).toBeVisible();

      const cal = await calendarioDiciembre(camila);
      await expect(cal.getByText("Vacaciones").first()).toBeVisible();
      await camila.context().close();
      await admin.context().close();
    });
  });

  test.describe("quién ve qué", () => {
    test.fixme("un colaborador solo ve lo suyo", async ({ browser, baseURL }) => {
      const deCamila = "Trámite de Camila";
      const deDiego = "Trámite de Diego";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await camila.goto("/equipo/mi-panel");
      await expect(camila.getByRole("button", { name: "Marcar entrada" })).toBeVisible({ timeout: 30_000 });
      await pedir(camila, "Permiso", { fecha: "2026-12-10", motivo: deCamila, minutos: { etiqueta: MINUTOS.ausencia, valor: "60" } });

      const diego = await sesion(browser, baseURL, USUARIOS.equipo.email);
      await pedir(diego, "Permiso", { fecha: "2026-12-10", motivo: deDiego, minutos: { etiqueta: MINUTOS.ausencia, valor: "60" } });

      await abrirSolicitudes(camila);
      await expect(fila(camila, deCamila)).toBeVisible();
      await expect(fila(camila, deDiego)).toHaveCount(0);
      await camila.getByRole("button", { name: "Abrir mi cuenta" }).click();
      await expect(camila.getByRole("menuitem", { name: /asistencia/i })).toHaveCount(0);

      await abrirSolicitudes(diego);
      await expect(fila(diego, deDiego)).toBeVisible();
      await expect(fila(diego, deCamila)).toHaveCount(0);
      await irAPorAprobar(diego);
      await expect(fila(diego, deCamila)).toHaveCount(0);

      await camila.context().close();
      await diego.context().close();
    });

    test.fixme("el lead de otra área no la ve; Admin y Finanzas ven todas en Por aprobar", async ({ browser, baseURL }) => {
      const motivo = "Permiso visible para administración";
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await fijarReloj(camila, ENTRADA_HORA, 0);
      await marcarEntrada(camila);
      await pedir(camila, "Permiso", { fecha: "2026-12-10", motivo, minutos: { etiqueta: MINUTOS.ausencia, valor: "30" } });

      const diego = await sesion(browser, baseURL, USUARIOS.equipo.email);
      await irAPorAprobar(diego);
      await expect(fila(diego, motivo)).toHaveCount(0);

      for (const email of [USUARIOS.admin.email, USUARIOS.finanzas.email]) {
        const quien = await sesion(browser, baseURL, email);
        await irAPorAprobar(quien);
        await expect(fila(quien, motivo)).toBeVisible();
        await quien.goto("/equipo/asistencia");
        const tabla = quien.getByRole("table");
        await expect(tabla.getByRole("columnheader", { name: "Persona" })).toBeVisible();
        await expect(tabla.getByRole("columnheader", { name: "Área" })).toBeVisible();
        await expect(tabla.getByRole("columnheader", { name: "Entrada" })).toBeVisible();
        await expect(tabla.getByRole("columnheader", { name: "Salida" })).toBeVisible();
        await expect(tabla.getByRole("columnheader", { name: "Horas" })).toBeVisible();
        await expect(tabla.getByRole("columnheader", { name: "Estado" })).toBeVisible();
        await expect(tabla.getByRole("row", { name: new RegExp(NOMBRE.camila) })).toBeVisible();
        await expect(quien.getByRole("button", { name: "Agregar" })).toBeVisible();
        await expect(quien.getByRole("button", { name: "Excel del mes" })).toBeVisible();
        await quien.context().close();
      }

      await camila.goto("/equipo/asistencia");
      await expect(camila.getByRole("columnheader", { name: "Persona" })).toHaveCount(0);
      await camila.context().close();
      await diego.context().close();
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
        await expect(page.getByRole("button", { name: "Marcar entrada" })).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Marcar salida" })).toHaveCount(0);
        await expect(page.getByRole("tab", { name: "Mis solicitudes" })).toHaveCount(0);
        await page.goto("/equipo/mi-panel");
        await expect(page).toHaveURL(/\/inicio$/, { timeout: 30_000 });
        await page.goto("/equipo/solicitudes");
        await expect(page).toHaveURL(/\/inicio$/);
        await page.goto("/equipo/asistencia");
        await expect(page).toHaveURL(/\/inicio$/);
      });
    }

    test.fixme("propuesta: el lead ve la asistencia de su gente y no la de otra área", async ({ browser, baseURL }) => {
      // Por confirmar en el plan. Diego es lead de CRM; Camila es de Diseño.
      const camila = await sesion(browser, baseURL, USUARIOS.operativo.email);
      await fijarReloj(camila, ENTRADA_HORA, 0);
      await marcarEntrada(camila);

      const diego = await sesion(browser, baseURL, USUARIOS.equipo.email);
      await diego.goto("/equipo/mi-panel");
      await diego.getByRole("button", { name: "Abrir mi cuenta" }).click();
      await diego.getByRole("menuitem", { name: /asistencia/i }).click();
      await expect(diego).toHaveURL(/\/equipo\/asistencia/);
      await expect(diego.getByRole("table").getByRole("row", { name: new RegExp(NOMBRE.camila) })).toHaveCount(0);

      const admin = await sesion(browser, baseURL, USUARIOS.admin.email);
      await admin.goto("/equipo/asistencia");
      await expect(admin.getByRole("table").getByRole("row", { name: new RegExp(NOMBRE.camila) })).toBeVisible();
      await expect(admin.getByRole("button", { name: "Corregir" }).first()).toBeVisible();

      await camila.context().close();
      await diego.context().close();
      await admin.context().close();
    });

    test.fixme("Omar, como RRHH, ve en Por aprobar una solicitud que no le pidieron", async ({ browser, baseURL }) => {
      const motivo = "Permiso que RRHH ve aunque no sea el jefe";
      const av = await sesion(browser, baseURL, GENTE.audiovisual.email);
      await pedir(av, "Permiso", { fecha: "2026-12-10", motivo, minutos: { etiqueta: MINUTOS.ausencia, valor: "45" } });
      const omar = await sesion(browser, baseURL, GENTE.omar.email);
      await irAPorAprobar(omar);
      await expect(fila(omar, motivo)).toBeVisible();
      await omar.goto("/equipo/asistencia");
      await expect(omar.getByRole("button", { name: "Excel del mes" })).toBeVisible();
      await av.context().close();
      await omar.context().close();
    });
  });
});
