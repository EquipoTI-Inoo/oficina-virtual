/**
 * Barrido automático de desborde horizontal, errores de ejecución y accesibilidad WCAG 2.2 AA
 * (`@axe-core/playwright`) en rutas clave de Cliente y Equipo (escritorio 1440 px y móvil 390 px).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { entrarComo, reiniciar } from "./utilidades";

const RUTAS_CLIENTE = ["/inicio", "/entregables", "/requerimientos", "/soporte"];
const RUTAS_EQUIPO = [
  "/equipo/mi-panel",
  "/equipo/clientes",
  "/equipo/proyectos",
  "/equipo/boveda",
  "/equipo/jarvis",
];

async function auditarRuta(page: Page, ruta: string, correrAxe = false) {
  const errores: string[] = [];
  const fallosRed: string[] = [];
  const onError = (e: Error) => errores.push(e.message);
  const onResponse = (r: { status: () => number; url: () => string }) => {
    if (r.status() >= 500) fallosRed.push(`${r.status()} ${r.url()}`);
  };
  page.on("pageerror", onError);
  page.on("response", onResponse);

  try {
    await page.goto(ruta, { waitUntil: "networkidle" });
    await page.waitForTimeout(200);

    const reporte = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const tieneMain = Boolean(document.querySelector("main"));
      const h1Visible = Array.from(document.querySelectorAll("h1")).some((el) => {
        const st = window.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 0;
      });
      const imgsSinAlt = Array.from(document.querySelectorAll("img"))
        .filter((img) => {
          const r = img.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && !img.hasAttribute("alt");
        })
        .map((img) => img.getAttribute("src") ?? "(sin src)");
      const botonesSinNombre = Array.from(document.querySelectorAll("button"))
        .filter((b) => {
          const st = window.getComputedStyle(b);
          const r = b.getBoundingClientRect();
          if (st.display === "none" || st.visibility === "hidden" || r.width === 0 || r.height === 0) return false;
          const texto = (b.innerText || "").trim();
          const aria = (b.getAttribute("aria-label") || "").trim();
          const labelled = (b.getAttribute("aria-labelledby") || "").trim();
          const title = (b.getAttribute("title") || "").trim();
          return !texto && !aria && !labelled && !title;
        })
        .map((b) => b.className || "(button)");
      return { overflow, tieneMain, h1Visible, imgsSinAlt, botonesSinNombre };
    });

    expect(errores, `${ruta}: pageerror`).toEqual([]);
    expect(fallosRed, `${ruta}: HTTP >= 500`).toEqual([]);
    expect(reporte.overflow, `${ruta}: desborde horizontal (${reporte.overflow}px)`).toBeLessThanOrEqual(1);
    expect(reporte.tieneMain, `${ruta}: falta <main>`).toBe(true);
    expect(reporte.h1Visible, `${ruta}: falta <h1> visible`).toBe(true);
    expect(reporte.imgsSinAlt, `${ruta}: imágenes sin alt`).toEqual([]);
    expect(reporte.botonesSinNombre, `${ruta}: botones sin nombre accesible`).toEqual([]);

    if (correrAxe) {
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      const criticas = axe.violations.filter((v) => v.impact === "critical");
      expect(
        criticas.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`),
        `${ruta}: violaciones críticas WCAG 2.2 AA`,
      ).toEqual([]);
    }
  } finally {
    page.off("pageerror", onError);
    page.off("response", onResponse);
  }
}

test("auditoría UI cliente (escritorio y móvil + WCAG 2.2 AA)", async ({ page, request }) => {
  await reiniciar(request);
  await entrarComo(page, "cliente");
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const r of RUTAS_CLIENTE) await auditarRuta(page, r, true);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const r of RUTAS_CLIENTE) await auditarRuta(page, r, false);
});

test("auditoría UI equipo (escritorio y móvil + WCAG 2.2 AA)", async ({ page, request }) => {
  await reiniciar(request);
  await entrarComo(page, "admin");
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const r of RUTAS_EQUIPO) await auditarRuta(page, r, true);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const r of RUTAS_EQUIPO) await auditarRuta(page, r, false);
});
