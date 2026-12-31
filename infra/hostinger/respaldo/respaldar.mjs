/**
 * Respaldo diario de la base del portal (6 nov 2026): pg_dump en /respaldos (se guardan 14 días) y una copia en el
 * Google Drive de Inoo, carpeta «Respaldos del portal» (se guardan los últimos 30). Así un problema del VPS no se
 * lleva también los respaldos. Usa la misma credencial de Drive del portal (scope drive.file: solo ve lo que crea).
 * Sin las variables DRIVE_*, solo respalda en el servidor. Corre en el servicio «respaldo» del compose.
 *
 * 23 nov 2026: también la base de InooWork (users.db, SQLite), desde que se mudó al VPS. Se copia con el respaldo
 * en caliente de SQLite (no se corrompe aunque esté en uso), comprimida, a la carpeta «Respaldos de InooWork».
 */
import { createCipheriv, randomBytes, scryptSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";

const CABECERA_ENC = Buffer.from("INOOENC1", "ascii");
function cifrarArchivo(origen, destino, clave) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const llave = scryptSync(clave, salt, 32);
  const cipher = createCipheriv("aes-256-gcm", llave, iv);
  const cifrado = Buffer.concat([cipher.update(readFileSync(origen)), cipher.final()]);
  writeFileSync(destino, Buffer.concat([CABECERA_ENC, salt, iv, cipher.getAuthTag(), cifrado]));
}

const e = process.env;
const DIR = "/respaldos";
const CARPETA = "Respaldos del portal";
const CARPETA_INOOWORK = "Respaldos de InooWork";
const BASE_INOOWORK = "/inoowork/users.db";
const QUEDAN_EN_DRIVE = 30;
const DIAS_LOCAL = 14;
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function notificarFallo(contexto, detalle) {
  console.error(new Date().toISOString(), "[ERROR]", contexto, detalle);
  const webhook = e.RESPALDO_ALERTA_WEBHOOK_URL?.trim();
  if (!webhook) return;
  try {
    await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: `[Respaldo Portal Inoo] ${contexto}: ${detalle}`,
        contexto,
        detalle,
        fecha: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error(new Date().toISOString(), "no se pudo enviar la alerta de respaldo:", err?.message ?? err);
  }
}

async function accesoDrive() {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: e.DRIVE_REFRESH_TOKEN, client_id: e.DRIVE_CLIENT_ID, client_secret: e.DRIVE_CLIENT_SECRET }),
  });
  const t = await r.json();
  if (!t.access_token) throw new Error(`Google no dio acceso: ${t.error ?? r.status}`);
  return { authorization: `Bearer ${t.access_token}` };
}

async function subirADrive(ruta, nombre, CARPETA) {
  const h = await accesoDrive();
  const api = "https://www.googleapis.com/drive/v3/files";
  const q = (s) => `${api}?q=${encodeURIComponent(s)}&fields=files(id,name,createdTime)&orderBy=createdTime desc&pageSize=200`;
  let carpeta = (await (await fetch(q(`name='${CARPETA}' and mimeType='application/vnd.google-apps.folder' and trashed=false`), { headers: h })).json()).files?.[0]?.id;
  if (!carpeta) {
    const c = await (await fetch(`${api}?fields=id`, { method: "POST", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify({ name: CARPETA, mimeType: "application/vnd.google-apps.folder" }) })).json();
    carpeta = c.id;
    if (!carpeta) throw new Error("No se pudo crear la carpeta en Drive");
  }
  const fd = new FormData();
  fd.append("metadata", new Blob([JSON.stringify({ name: nombre, parents: [carpeta] })], { type: "application/json" }));
  fd.append("file", new Blob([readFileSync(ruta)], { type: "application/octet-stream" }));
  const s = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size", { method: "POST", headers: h, body: fd });
  if (!s.ok) throw new Error(`Drive respondió ${s.status} al subir`);
  const subido = await s.json().catch(() => ({}));
  log("subido a Drive:", nombre);
  // Si el contenedor se reinició el mismo día, reemplaza duplicados con el mismo nombre antes de aplicar retención.
  const todos = (await (await fetch(q(`'${carpeta}' in parents and trashed=false`), { headers: h })).json()).files ?? [];
  const sinDuplicados = [];
  for (const f of todos) {
    if (f.name === nombre && subido.id && f.id !== subido.id) {
      await fetch(`${api}/${f.id}`, { method: "PATCH", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify({ trashed: true }) });
      log("duplicado a la papelera de Drive:", f.name);
      continue;
    }
    sinDuplicados.push(f);
  }
  // Los más viejos, a la papelera de Drive (se pueden recuperar 30 días más).
  for (const f of sinDuplicados.slice(QUEDAN_EN_DRIVE)) {
    await fetch(`${api}/${f.id}`, { method: "PATCH", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify({ trashed: true }) });
    log("a la papelera de Drive:", f.name);
  }
}

async function respaldar() {
  const nombre = `oficina_${new Date().toISOString().slice(0, 10)}.dump`;
  const ruta = `${DIR}/${nombre}`;
  const d = spawnSync("pg_dump", ["-h", "postgres", "-U", e.POSTGRES_USER, "-Fc", "-f", ruta, e.POSTGRES_DB], { encoding: "utf8", env: { ...e, PGPASSWORD: e.POSTGRES_PASSWORD } });
  if (d.status !== 0) return notificarFallo("pg_dump falló", (d.stderr ?? "").trim());
  log("respaldo local:", nombre, `${Math.round(statSync(ruta).size / 1024)} KB`);
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(".dump"))) {
    if (Date.now() - statSync(`${DIR}/${f}`).mtimeMs > DIAS_LOCAL * 86_400_000) unlinkSync(`${DIR}/${f}`);
  }
  if (!e.DRIVE_CLIENT_ID || !e.DRIVE_CLIENT_SECRET || !e.DRIVE_REFRESH_TOKEN) return log("sin Drive: el respaldo queda solo en el servidor");
  let rutaSubida = ruta;
  let nombreSubida = nombre;
  const claveCifrado = e.RESPALDO_CIFRADO_CLAVE?.trim();
  if (claveCifrado) {
    rutaSubida = `${ruta}.enc`;
    nombreSubida = `${nombre}.enc`;
    cifrarArchivo(ruta, rutaSubida, claveCifrado);
  } else {
    log("AVISO: RESPALDO_CIFRADO_CLAVE no está definida; el respaldo sube sin cifrar a Drive.");
  }
  try {
    await subirADrive(rutaSubida, nombreSubida, CARPETA);
  } catch (x) {
    await notificarFallo("No se pudo subir respaldo Postgres a Drive (queda en el servidor)", x.message);
  } finally {
    if (claveCifrado && existsSync(rutaSubida)) unlinkSync(rutaSubida);
  }
}

/**
 * 26 nov (una fila borrada por accidente): además del diario, InooWork se respalda cada hora en el servidor. Los de
 * cada hora se guardan 2 días y no suben a Drive.
 */
async function respaldarInooworkHora() {
  if (!existsSync(BASE_INOOWORK)) return;
  const ruta = `${DIR}/inoowork-hora_${new Date().toISOString().slice(0, 13).replace("T", "_")}.db`;
  if (existsSync(ruta)) unlinkSync(ruta);
  const b = spawnSync("sqlite3", ["-readonly", BASE_INOOWORK, `.backup '${ruta}'`], { encoding: "utf8" });
  if (b.status !== 0) return notificarFallo("Respaldo de InooWork (hora) falló", (b.stderr ?? "").trim());
  if (existsSync(`${ruta}.gz`)) unlinkSync(`${ruta}.gz`);
  const z = spawnSync("gzip", ["-9", ruta], { encoding: "utf8" });
  if (z.status !== 0) return notificarFallo("No se pudo comprimir el respaldo de InooWork (hora)", (z.stderr ?? "").trim());
  for (const f of readdirSync(DIR).filter((x) => x.startsWith("inoowork-hora_"))) {
    if (Date.now() - statSync(`${DIR}/${f}`).mtimeMs > 2 * 86_400_000) unlinkSync(`${DIR}/${f}`);
  }
}

async function respaldarInoowork() {
  if (!existsSync(BASE_INOOWORK)) return log("sin la base de InooWork montada: se omite");
  const nombre = `inoowork_${new Date().toISOString().slice(0, 10)}.db`;
  const ruta = `${DIR}/${nombre}`;
  if (existsSync(ruta)) unlinkSync(ruta);
  const b = spawnSync("sqlite3", ["-readonly", BASE_INOOWORK, `.backup '${ruta}'`], { encoding: "utf8" });
  if (b.status !== 0) return notificarFallo("Respaldo de InooWork falló", (b.stderr ?? "").trim());
  if (existsSync(`${ruta}.gz`)) unlinkSync(`${ruta}.gz`);
  const z = spawnSync("gzip", ["-9", ruta], { encoding: "utf8" });
  if (z.status !== 0) return notificarFallo("No se pudo comprimir el respaldo de InooWork", (z.stderr ?? "").trim());
  log("respaldo local:", `${nombre}.gz`, `${Math.round(statSync(`${ruta}.gz`).size / 1024)} KB`);
  for (const f of readdirSync(DIR).filter((x) => x.startsWith("inoowork_") && x.endsWith(".db.gz"))) {
    if (Date.now() - statSync(`${DIR}/${f}`).mtimeMs > DIAS_LOCAL * 86_400_000) unlinkSync(`${DIR}/${f}`);
  }
  if (!e.DRIVE_CLIENT_ID || !e.DRIVE_CLIENT_SECRET || !e.DRIVE_REFRESH_TOKEN) return;
  let rutaSubida = `${ruta}.gz`;
  let nombreSubida = `${nombre}.gz`;
  const claveCifrado = e.RESPALDO_CIFRADO_CLAVE?.trim();
  if (claveCifrado) {
    rutaSubida = `${ruta}.gz.enc`;
    nombreSubida = `${nombre}.gz.enc`;
    cifrarArchivo(`${ruta}.gz`, rutaSubida, claveCifrado);
  } else {
    log("AVISO: RESPALDO_CIFRADO_CLAVE no está definida; el respaldo de InooWork sube sin cifrar a Drive.");
  }
  try {
    await subirADrive(rutaSubida, nombreSubida, CARPETA_INOOWORK);
  } catch (x) {
    await notificarFallo("No se pudo subir respaldo de InooWork a Drive (queda en el servidor)", x.message);
  } finally {
    if (claveCifrado && existsSync(rutaSubida)) unlinkSync(rutaSubida);
  }
}

async function verificarRespaldos() {
  const envPg = { ...e, PGPASSWORD: e.POSTGRES_PASSWORD };
  const dumps = readdirSync(DIR).filter((x) => x.startsWith("oficina_") && x.endsWith(".dump")).sort();
  if (dumps.length) {
    const ultimo = `${DIR}/${dumps[dumps.length - 1]}`;
    const tmpDb = "oficina_verificacion_tmp";
    try {
      spawnSync("psql", ["-h", "postgres", "-U", e.POSTGRES_USER, "-d", "postgres", "-c", `DROP DATABASE IF EXISTS ${tmpDb};`], { encoding: "utf8", env: envPg });
      const cr = spawnSync("psql", ["-h", "postgres", "-U", e.POSTGRES_USER, "-d", "postgres", "-c", `CREATE DATABASE ${tmpDb};`], { encoding: "utf8", env: envPg });
      if (cr.status !== 0) throw new Error(`No se pudo crear ${tmpDb}: ${(cr.stderr ?? "").trim()}`);
      const rs = spawnSync("pg_restore", ["-h", "postgres", "-U", e.POSTGRES_USER, "--no-owner", "--no-privileges", "-d", tmpDb, ultimo], { encoding: "utf8", env: envPg });
      if (rs.status !== 0) throw new Error(`pg_restore salió ${rs.status}: ${(rs.stderr ?? "").trim().slice(0, 400)}`);
      const q = spawnSync("psql", ["-h", "postgres", "-U", e.POSTGRES_USER, "-d", tmpDb, "-tAc", "SELECT 'usuarios=' || (SELECT count(*) FROM usuario) || ', clientes=' || (SELECT count(*) FROM cliente);"], { encoding: "utf8", env: envPg });
      if (q.status !== 0) throw new Error(`No se pudo consultar ${tmpDb}: ${(q.stderr ?? "").trim()}`);
      log("verificación Postgres OK:", dumps[dumps.length - 1], (q.stdout ?? "").trim());
    } catch (err) {
      await notificarFallo("Verificación de restauración Postgres falló", err?.message ?? String(err));
    } finally {
      spawnSync("psql", ["-h", "postgres", "-U", e.POSTGRES_USER, "-d", "postgres", "-c", `DROP DATABASE IF EXISTS ${tmpDb};`], { encoding: "utf8", env: envPg });
    }
  } else {
    log("verificación Postgres omitida: no hay archivos .dump en", DIR);
  }

  const iw = readdirSync(DIR).filter((x) => x.startsWith("inoowork_") && x.endsWith(".db.gz")).sort();
  if (iw.length) {
    const ultimoIw = `${DIR}/${iw[iw.length - 1]}`;
    const tmpIw = "/tmp/inoowork_check.db";
    try {
      const gt = spawnSync("gzip", ["-t", ultimoIw], { encoding: "utf8" });
      if (gt.status !== 0) throw new Error(`gzip -t falló: ${(gt.stderr ?? "").trim()}`);
      const gd = spawnSync("sh", ["-c", `gzip -dc '${ultimoIw}' > '${tmpIw}'`], { encoding: "utf8" });
      if (gd.status !== 0) throw new Error(`descompresión falló: ${(gd.stderr ?? "").trim()}`);
      const ic = spawnSync("sqlite3", [tmpIw, "PRAGMA integrity_check;"], { encoding: "utf8" });
      const res = (ic.stdout ?? "").trim();
      if (ic.status !== 0 || res !== "ok") throw new Error(`integrity_check devolvió: ${res || (ic.stderr ?? "").trim()}`);
      log("verificación InooWork OK:", iw[iw.length - 1]);
    } catch (err) {
      await notificarFallo("Verificación de respaldo InooWork falló", err?.message ?? String(err));
    } finally {
      if (existsSync(tmpIw)) unlinkSync(tmpIw);
    }
  }
}

if (process.argv.includes("--verificar")) {
  await verificarRespaldos();
  process.exit(0);
}

// Una vez al día los dos completos (y a Drive); cada 7 días verificación real de restauración; cada hora, InooWork local.
let ciclo = 0;
for (;;) {
  await respaldar();
  await respaldarInoowork();
  ciclo++;
  if (ciclo % 7 === 0) await verificarRespaldos();
  for (let h = 0; h < 24; h++) {
    await new Promise((r) => setTimeout(r, 3_600_000));
    if (h < 23) await respaldarInooworkHora().catch((x) => log("respaldo de InooWork (hora) falló:", x.message));
  }
}
