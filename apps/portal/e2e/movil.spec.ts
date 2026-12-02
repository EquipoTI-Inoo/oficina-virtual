import { expect, test } from "@playwright/test";
import { entrarComo, reiniciar } from "./utilidades";

test("móvil: la administradora invita sin salirse de la pantalla", async ({ page, request }) => {
  await reiniciar(request);
  await entrarComo(page, "cliente");
  await page.goto("/cuenta/usuarios");
  const boton = page.getByRole("button", { name: "Invitar" });
  await expect(boton).toBeVisible();
  const bb = await boton.boundingBox();
  expect(bb!.x).toBeGreaterThanOrEqual(0);
  expect(bb!.x + bb!.width).toBeLessThanOrEqual(390);
  await boton.click();
  const form = page.getByRole("form", { name: "Invitar a tu equipo" });
  const correo = form.getByLabel("Correo");
  await expect(correo).toBeVisible();
  const c = await correo.boundingBox();
  expect(c!.width).toBeGreaterThan(200);
  expect(c!.x).toBeGreaterThanOrEqual(8);
  expect(c!.x + c!.width).toBeLessThanOrEqual(390);
  const opciones = await form.getByLabel("Permiso").locator("option").allTextContents();
  expect(opciones).toEqual(["Aprueba entregables", "Solo lectura"]);
  await form.getByLabel("Nombre").fill("Rosa Paz");
  await correo.fill("rosa.movil@casaoliva.pe");
  await form.getByRole("button", { name: "Enviar invitación" }).click();
  await expect(page.getByText("Rosa Paz")).toBeVisible();
  await expect(page.getByText("Invitación pendiente")).toBeVisible();
});

test("móvil: menú lateral y proyectos en una columna", async ({ page, request }) => {
  await reiniciar(request);
  await entrarComo(page, "cliente");
  await page.goto("/inicio");
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await expect(page.locator(".cajon").getByText("Mis proyectos")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar menú" }).click();
  // 2 nov: el inicio se centra en el avance; en celular, una tarjeta de proyecto debajo de otra.
  const proyectos = page.locator(".proyecto-cliente");
  const [a, b] = [await proyectos.nth(0).boundingBox(), await proyectos.nth(1).boundingBox()];
  expect(Math.round(a!.x)).toBe(Math.round(b!.x));
  expect(b!.y).toBeGreaterThan(a!.y);
});
