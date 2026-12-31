/**
 * Empaqueta ../../extensiones/jarvis-chrome en public/descargas/jarvis-chrome.zip.
 * Si no existe la carpeta fuente (p. ej. dentro del build Docker cuyo contexto es apps/portal),
 * sale con código 0 sin error.
 */
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const raizPortal = process.cwd();
const origen = path.resolve(raizPortal, "../../extensiones/jarvis-chrome");
const destinoDir = path.join(raizPortal, "public", "descargas");
const destinoZip = path.join(destinoDir, "jarvis-chrome.zip");

if (!existsSync(origen)) {
  console.log("[empaquetar-extension] Carpeta fuente no disponible, se omite:", origen);
  process.exit(0);
}

mkdirSync(destinoDir, { recursive: true });
if (existsSync(destinoZip)) rmSync(destinoZip, { force: true });

if (process.platform === "win32") {
  const r = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-Command", `Compress-Archive -Path '${origen.replace(/'/g, "''")}' -DestinationPath '${destinoZip.replace(/'/g, "''")}' -Force`],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    console.error("[empaquetar-extension] Compress-Archive falló:", (r.stderr || r.stdout || "").trim());
    process.exit(r.status ?? 1);
  }
} else {
  const r = spawnSync("zip", ["-rq", destinoZip, "jarvis-chrome"], {
    cwd: path.dirname(origen),
    encoding: "utf8",
  });
  if (r.status !== 0) {
    console.error("[empaquetar-extension] zip falló:", (r.stderr || r.stdout || "").trim());
    process.exit(r.status ?? 1);
  }
}

console.log("[empaquetar-extension] Generado:", destinoZip);
