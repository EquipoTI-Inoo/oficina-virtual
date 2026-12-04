/**
 * Columna «Archivos» de los tableros (11 nov 2026): subir, ver, bajar y quitar, con versiones (V1, V2…) y
 * comentarios por archivo, como en Monday. InooWork no guarda archivos: los bytes quedan en el portal y el ítem
 * solo guarda la lista. La comparten la API simulada y el backend real.
 */
import type { crearTableros, Yo } from "./tableros";

export const MAX_BYTES_ARCHIVO_TABLERO = 50 * 1024 * 1024;
export const MAX_ARCHIVOS_COLUMNA = 30;
export const MAX_VERSIONES = 100;

/** enDrive (18 nov): un video guardado en el Drive de la organización, que se reproduce por tramos. */
export interface VersionArchivo { id: string; version: number; nombre: string; mime: string; bytes: number; en: string; por: string | null; enDrive?: boolean }
/** Lo que guarda el ítem: el archivo con los datos de su última versión y la lista de versiones. */
export interface ArchivoColumna { id: string; nombre: string; mime: string; bytes: number; version: number; versiones: VersionArchivo[]; enDrive?: boolean }
/** 16 nov: para las @menciones en comentarios de archivos (lo mismo que usan las actualizaciones). */
export interface AvisosArchivo {
  equipo(): Promise<{ id: string; nombre: string }[]>;
  avisar(usuarioId: string, titulo: string, cuerpo: string, enlace: string): Promise<void>;
}
/** 16 nov (tanda 5): el punto del comentario en la imagen o el cuadro (0 a 1) y, en videos, el segundo. */
export interface AnclaComentario { x: number; y: number; t: number | null }
/** 18 nov: autorId (para saber de quién es) y editadoEn (se muestra «editado»). */
export interface ComentarioArchivo { id: string; version: number; autor: string; texto: string; en: string; ancla: AnclaComentario | null; autorId?: string | null; editadoEn?: string | null }
export interface RepoArchivosTablero {
  guardar(a: { id: string; archivoId: string; version: number; nombre: string; mime: string; bytes: number; proyectoId: string; itemId: string; columnaId: string }, contenido: Uint8Array): Promise<void>;
  leer(proyectoId: string, id: string): Promise<{ nombre: string; mime: string; contenido: Uint8Array } | null>;
  borrar(proyectoId: string, archivoId: string): Promise<void>;
  /** 18 nov: una versión que vive en Drive (videos): se guarda solo su id de Drive. */
  guardarDrive(a: { id: string; archivoId: string; version: number; nombre: string; mime: string; bytes: number; proyectoId: string; itemId: string; columnaId: string }, driveId: string): Promise<void>;
  /** El id de Drive de una versión, o null si sus bytes están en el portal. */
  driveDe(proyectoId: string, versionId: string): Promise<{ nombre: string; mime: string; driveId: string } | null>;
  comentarios(proyectoId: string, archivoId: string): Promise<ComentarioArchivo[]>;
  comentar(c: { proyectoId: string; archivoId: string; version: number; autor: string; texto: string; ancla: AnclaComentario | null }): Promise<void>;
  /** 18 nov: corregir y borrar un comentario (la regla de quién puede la pone el dominio). */
  editarComentario(proyectoId: string, archivoId: string, id: string, texto: string): Promise<void>;
  borrarComentario(proyectoId: string, archivoId: string, id: string): Promise<void>;
}
type Fallar = (status: number, codigo: string, titulo: string, errores?: { campo: string; mensaje: string }[]) => Error;
type Tableros = ReturnType<typeof crearTableros>;

const texto = (xs: ArchivoColumna[]) => (!xs.length ? "" : xs.length === 1 ? xs[0].nombre : `${xs.length} archivos`);
const nombreSeguro = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim().slice(0, 200);
const INLINE = /^(image\/(png|jpe?g|gif|webp)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|wav|ogg)|application\/pdf)$/;

function desdeBase64(b64: string): Uint8Array | null {
  const limpio = b64.replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(limpio)) return null;
  return new Uint8Array(Buffer.from(limpio, "base64"));
}

/** Los archivos guardados antes de las versiones (o importados) se leen como una V1. */
export function normalizarArchivos(dato: unknown): ArchivoColumna[] {
  return (Array.isArray(dato) ? dato : []).map((a: Partial<ArchivoColumna>) => ({
    id: String(a.id), nombre: String(a.nombre ?? "archivo"), mime: String(a.mime ?? "application/octet-stream"), bytes: Number(a.bytes ?? 0), version: Number(a.version ?? 1),
    versiones: a.versiones?.length ? a.versiones : [{ id: String(a.id), version: 1, nombre: String(a.nombre ?? "archivo"), mime: String(a.mime ?? "application/octet-stream"), bytes: Number(a.bytes ?? 0), en: "", por: null }],
  }));
}

export function crearArchivosTablero(fallar: Fallar, tableros: Tableros) {
  const leerArchivo = (b: { nombre?: unknown; mime?: unknown; base64?: unknown }) => {
    const errores: { campo: string; mensaje: string }[] = [];
    const nombre = typeof b.nombre === "string" ? nombreSeguro(b.nombre) : "";
    if (!nombre) errores.push({ campo: "nombre", mensaje: "Falta el nombre del archivo" });
    const mime = typeof b.mime === "string" && /^[\w.+-]+\/[\w.+-]+$/.test(b.mime) && b.mime.length <= 120 ? b.mime : "application/octet-stream";
    const bytes = typeof b.base64 === "string" ? desdeBase64(b.base64) : null;
    if (!bytes) errores.push({ campo: "base64", mensaje: "Falta el archivo" });
    else if (bytes.byteLength > MAX_BYTES_ARCHIVO_TABLERO) errores.push({ campo: "base64", mensaje: "Hasta 50 MB por archivo" });
    if (errores.length) throw fallar(422, "VALIDACION", "Revisa el archivo", errores);
    return { nombre, mime, bytes: bytes! };
  };
  /** El archivo tiene que estar en algún ítem del tablero (y quien pide, poder ver el tablero). */
  const archivoDelTablero = async (proyectoId: string, archivoId: string, yo: Yo) => {
    const t = await tableros.ver(proyectoId, yo);
    const archivos = new Set(t.columnas.filter((c) => c.tipo === "file").map((c) => c.id));
    for (const it of t.items) for (const [col, d] of Object.entries(it.datos ?? {})) {
      if (!archivos.has(col)) continue;
      const a = normalizarArchivos(d).find((x) => x.id === archivoId);
      if (a) return a;
    }
    throw fallar(404, "NO_ENCONTRADO", "No encontramos ese archivo");
  };

  return {
    subir: async (repo: RepoArchivosTablero, proyectoId: string, itemId: string, columnaId: string, yo: Yo, b: { nombre?: unknown; mime?: unknown; base64?: unknown }) => {
      const f = leerArchivo(b);
      const id = crypto.randomUUID();
      const v: VersionArchivo = { id, version: 1, nombre: f.nombre, mime: f.mime, bytes: f.bytes.byteLength, en: new Date().toISOString(), por: yo.nombre ?? null };
      const a: ArchivoColumna = { id, nombre: f.nombre, mime: f.mime, bytes: v.bytes, version: 1, versiones: [v] };
      // Primero el ítem (revisa permisos y el límite); en el backend real todo va en la misma transacción.
      const t = await tableros.cambiarDatoColumna(proyectoId, itemId, columnaId, yo, (dato) => {
        const xs = normalizarArchivos(dato);
        if (xs.length >= MAX_ARCHIVOS_COLUMNA) throw fallar(409, "DEMASIADOS_ARCHIVOS", `Hasta ${MAX_ARCHIVOS_COLUMNA} archivos por celda`);
        const nuevos = [...xs, a];
        return { texto: texto(nuevos), dato: nuevos };
      });
      await repo.guardar({ id, archivoId: id, version: 1, nombre: f.nombre, mime: f.mime, bytes: v.bytes, proyectoId, itemId, columnaId }, f.bytes);
      return t;
    },
    /** Una versión nueva del mismo archivo (V2, V3…): las anteriores se conservan. */
    nuevaVersion: async (repo: RepoArchivosTablero, proyectoId: string, itemId: string, columnaId: string, archivoId: string, yo: Yo, b: { nombre?: unknown; mime?: unknown; base64?: unknown }) => {
      const f = leerArchivo(b);
      const id = crypto.randomUUID();
      let numero = 0;
      const t = await tableros.cambiarDatoColumna(proyectoId, itemId, columnaId, yo, (dato) => {
        const xs = normalizarArchivos(dato);
        const a = xs.find((x) => x.id === archivoId);
        if (!a) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese archivo");
        if (a.versiones.length >= MAX_VERSIONES) throw fallar(409, "DEMASIADAS_VERSIONES", `Hasta ${MAX_VERSIONES} versiones por archivo`);
        numero = Math.max(...a.versiones.map((x) => x.version)) + 1;
        const v: VersionArchivo = { id, version: numero, nombre: f.nombre, mime: f.mime, bytes: f.bytes.byteLength, en: new Date().toISOString(), por: yo.nombre ?? null };
        Object.assign(a, { nombre: f.nombre, mime: f.mime, bytes: v.bytes, version: numero, versiones: [...a.versiones, v] });
        return { texto: texto(xs), dato: xs };
      });
      await repo.guardar({ id, archivoId, version: numero, nombre: f.nombre, mime: f.mime, bytes: f.bytes.byteLength, proyectoId, itemId, columnaId }, f.bytes);
      return t;
    },
    /**
     * 18 nov: un video ya subido a Drive entra a la celda como un archivo más (o como su versión nueva). Los bytes no
     * pasan por el portal; queda su id de Drive.
     */
    registrarDrive: async (repo: RepoArchivosTablero, proyectoId: string, itemId: string, columnaId: string, yo: Yo, f: { nombre: string; mime: string; bytes: number; driveId: string; archivoId?: string | null }) => {
      const nombre = nombreSeguro(f.nombre) || "video";
      const id = crypto.randomUUID();
      let archivoId = f.archivoId ?? id;
      let numero = 1;
      const t = await tableros.cambiarDatoColumna(proyectoId, itemId, columnaId, yo, (dato) => {
        const xs = normalizarArchivos(dato);
        const v: VersionArchivo = { id, version: 1, nombre, mime: f.mime, bytes: f.bytes, en: new Date().toISOString(), por: yo.nombre ?? null, enDrive: true };
        if (f.archivoId) {
          const a = xs.find((x) => x.id === f.archivoId);
          if (!a) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese archivo");
          if (a.versiones.length >= MAX_VERSIONES) throw fallar(409, "DEMASIADAS_VERSIONES", `Hasta ${MAX_VERSIONES} versiones por archivo`);
          numero = Math.max(...a.versiones.map((x) => x.version)) + 1;
          v.version = numero;
          Object.assign(a, { nombre, mime: f.mime, bytes: f.bytes, version: numero, versiones: [...a.versiones, v], enDrive: true });
          return { texto: texto(xs), dato: xs };
        }
        if (xs.length >= MAX_ARCHIVOS_COLUMNA) throw fallar(409, "DEMASIADOS_ARCHIVOS", `Hasta ${MAX_ARCHIVOS_COLUMNA} archivos por celda`);
        archivoId = id;
        const nuevos = [...xs, { id, nombre, mime: f.mime, bytes: f.bytes, version: 1, versiones: [v], enDrive: true }];
        return { texto: texto(nuevos), dato: nuevos };
      });
      try {
        await repo.guardarDrive({ id, archivoId, version: numero, nombre, mime: f.mime, bytes: f.bytes, proyectoId, itemId, columnaId }, f.driveId);
      } catch (e) {
        // 4 dic: si no se pudo registrar, la celda no se queda con un video que no abre (pasó con los de +50 MB).
        await tableros.cambiarDatoColumna(proyectoId, itemId, columnaId, yo, (dato) => {
          const xs = normalizarArchivos(dato)
            .map((a) => (a.versiones.some((v) => v.id === id) ? { ...a, versiones: a.versiones.filter((v) => v.id !== id) } : a))
            .filter((a) => a.versiones.length)
            .map((a) => { const u = a.versiones[a.versiones.length - 1]; return a.version === numero && u.version !== numero ? { ...a, nombre: u.nombre, mime: u.mime, bytes: u.bytes, version: u.version } : a; });
          return { texto: texto(xs), dato: xs };
        }).catch(() => undefined);
        throw e;
      }
      return t;
    },
    quitar: async (repo: RepoArchivosTablero, proyectoId: string, itemId: string, columnaId: string, archivoId: string, yo: Yo) => {
      let estaba = false;
      const t = await tableros.cambiarDatoColumna(proyectoId, itemId, columnaId, yo, (dato) => {
        const xs = normalizarArchivos(dato);
        estaba = xs.some((x) => x.id === archivoId);
        const quedan = xs.filter((x) => x.id !== archivoId);
        return { texto: texto(quedan), dato: quedan.length ? quedan : undefined };
      });
      if (!estaba) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese archivo");
      await repo.borrar(proyectoId, archivoId);
      return t;
    },
    /** Una versión (por su id). Con `enLinea`, imágenes, videos, audio y PDF se muestran en el visor. */
    bajar: async (repo: RepoArchivosTablero, proyectoId: string, versionId: string, yo: Yo, enLinea = false) => {
      await tableros.ver(proyectoId, yo);
      const f = /^[0-9a-f-]{36}$/i.test(versionId) ? await repo.leer(proyectoId, versionId) : null;
      if (!f) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese archivo");
      const enLineaSeguro = enLinea && INLINE.test(f.mime);
      return new Response(f.contenido as BodyInit, {
        headers: {
          "content-type": enLineaSeguro ? f.mime : "application/octet-stream", "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox",
          "content-disposition": `${enLineaSeguro ? "inline" : "attachment"}; filename="${encodeURIComponent(f.nombre)}"; filename*=UTF-8''${encodeURIComponent(f.nombre)}`,
        },
      });
    },
    comentarios: async (repo: RepoArchivosTablero, proyectoId: string, archivoId: string, yo: Yo, avisos?: AvisosArchivo) => {
      const a = await archivoDelTablero(proyectoId, archivoId, yo);
      const equipo = avisos ? await avisos.equipo() : [];
      return { archivo: a, datos: vistaComentarios(await repo.comentarios(proyectoId, archivoId), yo), equipo: equipo.map((p) => ({ id: p.id, nombre: p.nombre })) };
    },
    /** 18 nov: quien lo escribió lo corrige. */
    editarComentario: async (repo: RepoArchivosTablero, proyectoId: string, archivoId: string, id: string, yo: Yo, b: { texto?: unknown }, avisos?: AvisosArchivo) => {
      const a = await archivoDelTablero(proyectoId, archivoId, yo);
      const c = (await repo.comentarios(proyectoId, archivoId)).find((x) => x.id === id);
      if (!c) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese comentario");
      if (!yo.usuarioId || c.autorId !== yo.usuarioId) throw fallar(403, "SIN_PERMISO", "Solo quien lo escribió lo puede corregir");
      const t = typeof b.texto === "string" ? b.texto.trim() : "";
      if (!t || t.length > 5000) throw fallar(422, "VALIDACION", "Revisa el comentario", [{ campo: "texto", mensaje: "Escribe el comentario (hasta 5000 caracteres)" }]);
      await repo.editarComentario(proyectoId, archivoId, id, t);
      const equipo = avisos ? await avisos.equipo() : [];
      return { archivo: a, datos: vistaComentarios(await repo.comentarios(proyectoId, archivoId), yo), equipo: equipo.map((p) => ({ id: p.id, nombre: p.nombre })) };
    },
    /** 18 nov: lo borra quien lo escribió o un admin. */
    borrarComentario: async (repo: RepoArchivosTablero, proyectoId: string, archivoId: string, id: string, yo: Yo, avisos?: AvisosArchivo) => {
      const a = await archivoDelTablero(proyectoId, archivoId, yo);
      const c = (await repo.comentarios(proyectoId, archivoId)).find((x) => x.id === id);
      if (!c) throw fallar(404, "NO_ENCONTRADO", "No encontramos ese comentario");
      if (!(yo.esAdmin || (!!yo.usuarioId && c.autorId === yo.usuarioId))) throw fallar(403, "SIN_PERMISO", "Solo quien lo escribió (o un admin) lo puede borrar");
      await repo.borrarComentario(proyectoId, archivoId, id);
      const equipo = avisos ? await avisos.equipo() : [];
      return { archivo: a, datos: vistaComentarios(await repo.comentarios(proyectoId, archivoId), yo), equipo: equipo.map((p) => ({ id: p.id, nombre: p.nombre })) };
    },
    comentar: async (repo: RepoArchivosTablero, proyectoId: string, archivoId: string, yo: Yo, b: { texto?: unknown; version?: unknown; mencionIds?: unknown; ancla?: unknown }, avisos?: AvisosArchivo) => {
      const tablero = await tableros.ver(proyectoId, yo);
      if (tablero.miPermiso === "LECTOR") throw fallar(403, "SIN_PERMISO", "Tienes permiso de lector: no puedes comentar");
      const a = await archivoDelTablero(proyectoId, archivoId, yo);
      const t = typeof b.texto === "string" ? b.texto.trim() : "";
      const errores: { campo: string; mensaje: string }[] = [];
      const equipo = avisos ? await avisos.equipo() : [];
      const menciones = Array.isArray(b.mencionIds) ? [...new Set(b.mencionIds as unknown[])] : [];
      if (menciones.length > 30 || menciones.some((x) => typeof x !== "string" || !equipo.some((p) => p.id === x))) errores.push({ campo: "mencionIds", mensaje: "Solo puedes mencionar a personas del equipo" });
      if (!t || t.length > 5000) errores.push({ campo: "texto", mensaje: "Escribe el comentario (hasta 5000 caracteres)" });
      const version = b.version === undefined ? a.version : Number(b.version);
      if (!a.versiones.some((v) => v.version === version)) errores.push({ campo: "version", mensaje: "Esa versión no existe" });
      // 16 nov (tanda 5): el punto va de 0 a 1; el segundo, solo en videos.
      let ancla: AnclaComentario | null = null;
      if (b.ancla !== undefined && b.ancla !== null) {
        const x = b.ancla as { x?: unknown; y?: unknown; t?: unknown };
        const dentro = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
        const mime = a.versiones.find((v) => v.version === version)?.mime ?? a.mime;
        const t = x.t === undefined || x.t === null ? null : x.t;
        if (typeof x !== "object" || !dentro(x.x) || !dentro(x.y)) errores.push({ campo: "ancla", mensaje: "El punto va de 0 a 1 en x e y" });
        else if (t !== null && !(typeof t === "number" && Number.isFinite(t) && t >= 0 && t <= 86400 && /^video\//.test(mime))) errores.push({ campo: "ancla", mensaje: "El segundo solo va en videos" });
        else if (!/^(image|video)\//.test(mime)) errores.push({ campo: "ancla", mensaje: "Solo se comenta en un punto de imágenes y videos" });
        else ancla = { x: x.x as number, y: x.y as number, t: t as number | null };
      }
      if (errores.length) throw fallar(422, "VALIDACION", "Revisa el comentario", errores);
      await repo.comentar({ proyectoId, archivoId, version, autor: yo.nombre ?? "Alguien del equipo", texto: t, ancla });
      if (avisos) {
        const item = tablero.items.find((i) => Object.values(i.datos ?? {}).some((d) => normalizarArchivos(d).some((x) => x.id === archivoId)));
        const enlace = `/equipo/proyectos/tableros/${proyectoId}${item ? `?item=${encodeURIComponent(item.id)}` : ""}`;
        for (const m of menciones as string[]) {
          if (m === yo.usuarioId) continue;
          await avisos.avisar(m, `${yo.nombre ?? "Alguien del equipo"} te mencionó en un archivo de ${tablero.nombre}`, `${a.nombre}: «${t.length > 120 ? `${t.slice(0, 119)}…` : t}»`, enlace);
        }
      }
      return { archivo: a, datos: vistaComentarios(await repo.comentarios(proyectoId, archivoId), yo), equipo: equipo.map((p) => ({ id: p.id, nombre: p.nombre })) };
    },
  };
}

/** Lo que ve cada quien: si el comentario es suyo (lo corrige) y si lo puede borrar (suyo, o es admin). */
function vistaComentarios(xs: ComentarioArchivo[], yo: Yo) {
  return xs.map(({ autorId, ...x }) => {
    const mio = !!yo.usuarioId && autorId === yo.usuarioId;
    return { ...x, editadoEn: x.editadoEn ?? null, esMio: mio, puedeBorrar: mio || yo.esAdmin };
  });
}
