/** Videos en Drive (4 dic): si registrar el video falla, la celda no se queda con un archivo que no abre. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { crearArchivosTablero, normalizarArchivos } from "../../src/servidor/archivos-tablero";

type Cambio = (dato: unknown) => { texto: string; dato: unknown };

const montar = (falla: boolean) => {
  let dato: unknown = [];
  const tableros = { cambiarDatoColumna: async (_p: string, _i: string, _c: string, _yo: unknown, fn: Cambio) => { const r = fn(dato); dato = r.dato; return r; } };
  const guardados: string[] = [];
  const repo = { guardarDrive: async (a: { id: string }) => { if (falla) throw new Error("check constraint"); guardados.push(a.id); } };
  const fallar = (status: number, codigo: string, titulo: string) => Object.assign(new Error(titulo), { status, codigo });
  const archivos = crearArchivosTablero(fallar, tableros as never);
  const yo = { nombre: "Prueba" } as never;
  const subir = (archivoId?: string) => archivos.registrarDrive(repo as never, "p", "i", "c", yo, { nombre: "video.mp4", mime: "video/mp4", bytes: 200_000_000, driveId: "d1", archivoId });
  return { subir, celda: () => normalizarArchivos(dato), guardados };
};

test("un video registrado queda en la celda", async () => {
  const m = montar(false);
  await m.subir();
  assert.equal(m.celda().length, 1);
  assert.equal(m.guardados.length, 1);
});

test("si el registro falla, la celda vuelve a como estaba y el error sigue", async () => {
  const m = montar(true);
  await assert.rejects(m.subir(), /check constraint/);
  assert.deepEqual(m.celda(), []);
});

test("si falla una versión nueva, el archivo vuelve a su versión anterior", async () => {
  const bien = montar(false);
  await bien.subir();
  const id = bien.celda()[0].id;
  // Mismo tablero, pero ahora el registro falla.
  let dato: unknown = bien.celda();
  const tableros = { cambiarDatoColumna: async (_p: string, _i: string, _c: string, _yo: unknown, fn: Cambio) => { const r = fn(dato); dato = r.dato; return r; } };
  const archivos = crearArchivosTablero((s, c, t) => new Error(t), tableros as never);
  const repo = { guardarDrive: async () => { throw new Error("falló"); } };
  await assert.rejects(archivos.registrarDrive(repo as never, "p", "i", "c", { nombre: "P" } as never, { nombre: "v2.mp4", mime: "video/mp4", bytes: 1, driveId: "d2", archivoId: id }), /falló/);
  const [a] = normalizarArchivos(dato);
  assert.equal(a.versiones.length, 1);
  assert.equal(a.version, 1);
  assert.equal(a.nombre, "video.mp4");
});
