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
  await expect(page.getByText("Rosa Paz", { exact: true })).toBeVisible();
  await expect(page.getByText("Invitación pendiente")).toBeVisible();
});

test("móvil: los grupos se reordenan, el nuevo queda primero y se contraen todos", async ({ page, request }) => {
  test.setTimeout(120_000);
  await reiniciar(request);
  await entrarComo(page, "equipo");
  await page.goto("/equipo/proyectos/tableros/PROJ-MKT01");
  const orden = () => page.locator("section.tablero-grupo").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  await expect.poll(orden, { timeout: 30_000 }).toEqual(["Grupo Octubre", "Grupo Noviembre"]);
  await page.getByRole("button", { name: "Nuevo grupo" }).click();
  await expect.poll(orden, { timeout: 20_000 }).toEqual(["Grupo Nuevo grupo", "Grupo Octubre", "Grupo Noviembre"]);
  await page.getByRole("button", { name: "Contraer grupos" }).click();
  await expect(page.locator(".tabla-tablero")).toHaveCount(0);
  const asa = page.getByRole("button", { name: "Arrastrar el grupo Noviembre" });
  const destino = page.getByRole("region", { name: "Grupo Nuevo grupo" });
  await asa.scrollIntoViewIfNeeded();
  const a = (await asa.boundingBox())!;
  const d = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(d.x + 28, d.y + 14, { steps: 18 });
  await page.mouse.up();
  const reordenado = ["Grupo Noviembre", "Grupo Nuevo grupo", "Grupo Octubre"];
  await expect.poll(orden, { timeout: 20_000 }).toEqual(reordenado);
  await page.reload();
  await expect.poll(orden, { timeout: 30_000 }).toEqual(reordenado);
  await page.getByRole("button", { name: "Contraer grupos" }).click();
  await page.getByRole("button", { name: "Desplegar grupos" }).click();
  await expect(page.locator(".tabla-tablero").first()).toBeVisible();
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
