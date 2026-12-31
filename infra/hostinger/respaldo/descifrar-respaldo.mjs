/**
 * Descifra un respaldo generado por `respaldar.mjs` con `RESPALDO_CIFRADO_CLAVE`.
 * Formato INOOENC1: "INOOENC1" (8 B) + salt (16 B) + iv (12 B) + authTag (16 B) + ciphertext.
 *
 * Uso:
 *   RESPALDO_CIFRADO_CLAVE=... node descifrar-respaldo.mjs <entrada.enc> <salida>
 */
import { createDecipheriv, scryptSync } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const CABECERA = Buffer.from("INOOENC1", "ascii");

export function descifrarBuffer(buf, clave) {
  if (!clave || !clave.trim()) throw new Error("Falta RESPALDO_CIFRADO_CLAVE");
  if (buf.length < 8 + 16 + 12 + 16) throw new Error("Archivo demasiado corto para ser un respaldo cifrado INOOENC1");
  if (!buf.subarray(0, 8).equals(CABECERA)) throw new Error("Cabecera inválida (se esperaba INOOENC1)");
  const salt = buf.subarray(8, 24);
  const iv = buf.subarray(24, 36);
  const tag = buf.subarray(36, 52);
  const cuerpo = buf.subarray(52);
  const llave = scryptSync(clave, salt, 32);
  const decipher = createDecipheriv("aes-256-gcm", llave, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(cuerpo), decipher.final()]);
}

const [entrada, salida] = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}` || (process.argv[1] && process.argv[1].endsWith("descifrar-respaldo.mjs"))) {
  if (!entrada || !salida) {
    console.error("Uso: RESPALDO_CIFRADO_CLAVE=... node descifrar-respaldo.mjs <entrada.enc> <salida>");
    process.exit(1);
  }
  const clave = process.env.RESPALDO_CIFRADO_CLAVE;
  const plano = descifrarBuffer(readFileSync(entrada), clave);
  writeFileSync(salida, plano);
  console.log(`Descifrado OK: ${salida} (${plano.length} bytes)`);
}
