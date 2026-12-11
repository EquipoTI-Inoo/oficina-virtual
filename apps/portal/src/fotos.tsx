"use client";
/**
 * Fotos del equipo (7 dic 2026, pedido de Ernesto: «que se usen de la misma forma que en InooWork»). Cada persona
 * sube la suya en Mi cuenta (Administración puede ponerla desde Equipo) y se ve en la esquina de arriba, en Equipo,
 * en el panel de RRHH, en cumpleaños y vacaciones y al elegir a quién pedirle algo. Sin foto, las iniciales sobre un
 * color fijo por persona. Desde el 11 dic también los logos de los clientes (LogoCliente), con el mismo mecanismo.
 *
 * La API pide la sesión en la cabecera, así que una <img> no puede ir directo: se baja cada foto una vez y se guarda
 * como URL local (blob:) hasta que cambie su versión.
 */
import { useEffect, useRef, useState } from "react";
import { LuCamera, LuImage } from "react-icons/lu";
import { api, ProblemaApi } from "./base";

/**
 * Una galería: la lista de quién tiene imagen (con su versión) y cada imagen guardada como blob: hasta que cambie.
 * La usan las fotos del equipo y, desde el 11 dic, los logos de los clientes.
 */
function galeria(rutaLista: string, campo: "usuarioId" | "clienteId", rutaImagen: (id: string) => string) {
  let versiones: Promise<Map<string, string>> | null = null;
  const urls = new Map<string, Promise<string | null>>(); // «id@version» → blob:
  const oyentes = new Set<() => void>();
  const leer = () => {
    versiones ??= api<{ datos: Record<string, string>[] }>(rutaLista)
      .then((r) => new Map(r.datos.map((f) => [f[campo], f.version])))
      .catch(() => new Map());
    return versiones;
  };
  const imagen = (id: string, version: string) => {
    const clave = `${id}@${version}`;
    if (!urls.has(clave)) urls.set(clave, api<Blob>(`${rutaImagen(id)}?v=${version}`).then((b) => (b instanceof Blob ? URL.createObjectURL(b) : null)).catch(() => null));
    return urls.get(clave)!;
  };
  return {
    /** Tras subir o quitar: se vuelve a pedir la lista y se repinta todo. */
    refrescar() { versiones = null; oyentes.forEach((f) => f()); },
    useImagen(id: string | null | undefined) {
      const [url, setUrl] = useState<string | null>(null);
      const [vuelta, setVuelta] = useState(0);
      useEffect(() => {
        const f = () => setVuelta((n) => n + 1);
        oyentes.add(f);
        return () => { oyentes.delete(f); };
      }, []);
      useEffect(() => {
        let vivo = true;
        if (!id) { setUrl(null); return; }
        void leer().then((vs) => {
          const v = vs.get(id);
          if (!v) { if (vivo) setUrl(null); return; }
          void imagen(id, v).then((u) => { if (vivo) setUrl(u); });
        });
        return () => { vivo = false; };
      }, [id, vuelta]);
      return url;
    },
  };
}

const fotos = galeria("/personas/fotos", "usuarioId", (id) => `/personas/${id}/foto`);
const logos = galeria("/clientes/logos", "clienteId", (id) => `/clientes/${id}/logo`);
export const refrescarFotos = () => fotos.refrescar();
/** La foto de una persona (blob:) o null si no tiene. */
export const useFoto = (id: string | null | undefined) => fotos.useImagen(id);
/** El logo de un cliente (blob:) o null si no tiene. Solo el equipo los ve. */
export const useLogo = (id: string | null | undefined) => logos.useImagen(id);

export const inicialesDe = (nombre: string) => nombre.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "··";
/** Un color por persona (siempre el mismo), para que las iniciales no se vean todas iguales. */
const colorDe = (clave: string) => [...clave].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7) % 6;

export function Avatar({ id, nombre, tam = 32, className = "", decorativo = true }: { id?: string | null; nombre: string; tam?: number; className?: string; decorativo?: boolean }) {
  const url = useFoto(id);
  return (
    <span className={`avatar avatar--c${colorDe(id || nombre)}${className ? ` ${className}` : ""}`} style={{ width: tam, height: tam, fontSize: tam >= 48 ? tam * 0.36 : undefined }}
      aria-hidden={decorativo || undefined} role={decorativo ? undefined : "img"} aria-label={decorativo ? undefined : `Foto de ${nombre}`}>
      {url ? <img src={url} alt="" width={tam} height={tam} /> : inicialesDe(nombre)}
    </span>
  );
}

/** Recorta al centro y achica a 256 px (JPEG): pesa poco y se ve bien en todos los tamaños. */
export async function prepararFoto(archivo: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) throw new Error("Elige una imagen JPG, PNG o WebP");
  const bmp = await createImageBitmap(archivo);
  const lado = Math.min(bmp.width, bmp.height);
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 256;
  lienzo.getContext("2d")!.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, 256, 256);
  bmp.close();
  return lienzo.toDataURL("image/jpeg", 0.85);
}

/** Botón para subir o quitar la foto (la propia en Mi cuenta; Administración, la de cualquiera desde Equipo). */
export function CambiarFoto({ usuarioId, nombre, tieneFoto, alCambiar, chico }: { usuarioId: string; nombre: string; tieneFoto: boolean; alCambiar?: (r: { ok: boolean; mensaje: string }) => void; chico?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const subir = async (archivo: File | undefined) => {
    if (!archivo) return;
    setOcupado(true);
    try {
      const foto = await prepararFoto(archivo);
      await api(`/personas/${usuarioId}/foto`, { metodo: "PUT", cuerpo: { foto } });
      refrescarFotos();
      alCambiar?.({ ok: true, mensaje: "Foto actualizada" });
    } catch (e) {
      alCambiar?.({ ok: false, mensaje: e instanceof ProblemaApi ? e.errores[0]?.mensaje ?? e.titulo : e instanceof Error ? e.message : "No pudimos subir la foto" });
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  };
  const quitar = async () => {
    setOcupado(true);
    try {
      await api(`/personas/${usuarioId}/foto`, { metodo: "DELETE" });
      refrescarFotos();
      alCambiar?.({ ok: true, mensaje: "Foto quitada" });
    } catch (e) {
      alCambiar?.({ ok: false, mensaje: e instanceof ProblemaApi ? e.titulo : "No pudimos quitar la foto" });
    } finally {
      setOcupado(false);
    }
  };
  const clase = `boton${chico ? " boton--chico" : ""}`;
  return (
    <span className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
      <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void subir(e.target.files?.[0])} />
      <button type="button" className={clase} disabled={ocupado} onClick={() => entrada.current?.click()} aria-label={`${tieneFoto ? "Cambiar" : "Subir"} la foto de ${nombre}`}>
        <LuCamera size={chico ? 13 : 15} /> {ocupado ? "Subiendo…" : tieneFoto ? "Cambiar foto" : "Subir foto"}
      </button>
      {tieneFoto && !chico && <button type="button" className="enlace texto-sm" disabled={ocupado} onClick={() => void quitar()}>Quitar foto</button>}
    </span>
  );
}

/**
 * Logo de un cliente (11 dic, Ernesto: «como la foto de cada colaborador»): cuadrado, el logo entero sobre blanco
 * (no se recorta); sin logo, las iniciales de siempre.
 */
export function LogoCliente({ id, nombre, tam = 32, className = "" }: { id?: string | null; nombre: string; tam?: number; className?: string }) {
  const url = useLogo(id);
  return (
    <span className={`avatar avatar--cuadrado avatar--cliente${url ? " avatar--logo" : ""}${className ? ` ${className}` : ""}`} style={{ width: tam, height: tam }} aria-hidden>
      {url ? <img src={url} alt="" width={tam} height={tam} /> : inicialesDe(nombre)}
    </span>
  );
}

/** Achica el logo para que entre en 256 px sin recortarlo; WebP (o PNG si el navegador no sabe) para no perder la transparencia. */
export async function prepararLogo(archivo: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) throw new Error("Elige una imagen JPG, PNG o WebP");
  const bmp = await createImageBitmap(archivo);
  const escala = Math.min(1, 256 / Math.max(bmp.width, bmp.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(bmp.width * escala));
  lienzo.height = Math.max(1, Math.round(bmp.height * escala));
  lienzo.getContext("2d")!.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
  bmp.close();
  const webp = lienzo.toDataURL("image/webp", 0.9);
  return webp.startsWith("data:image/webp") ? webp : lienzo.toDataURL("image/png");
}

/** Subir, cambiar o quitar el logo desde la ficha del cliente (quien lleva la cuenta o Administración). */
export function CambiarLogo({ clienteId, nombre, alCambiar }: { clienteId: string; nombre: string; alCambiar?: (r: { ok: boolean; mensaje: string }) => void }) {
  const tiene = !!useLogo(clienteId);
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const hacer = async (paso: () => Promise<unknown>, ok: string) => {
    setOcupado(true);
    try {
      await paso();
      logos.refrescar();
      alCambiar?.({ ok: true, mensaje: ok });
    } catch (e) {
      alCambiar?.({ ok: false, mensaje: e instanceof ProblemaApi ? e.errores[0]?.mensaje ?? e.titulo : e instanceof Error ? e.message : "No pudimos guardar el logo" });
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  };
  const subir = (archivo: File | undefined) => archivo && void hacer(async () => api(`/clientes/${clienteId}/logo`, { metodo: "PUT", cuerpo: { logo: await prepararLogo(archivo) } }), "Logo actualizado");
  return (
    <span className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
      <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => subir(e.target.files?.[0])} />
      <button type="button" className="boton boton--chico" disabled={ocupado} onClick={() => entrada.current?.click()} aria-label={`${tiene ? "Cambiar" : "Subir"} el logo de ${nombre}`}>
        <LuImage size={13} /> {ocupado ? "Subiendo…" : tiene ? "Cambiar logo" : "Subir logo"}
      </button>
      {tiene && <button type="button" className="enlace texto-xs" disabled={ocupado} onClick={() => void hacer(() => api(`/clientes/${clienteId}/logo`, { metodo: "DELETE" }), "Logo quitado")}>Quitar</button>}
    </span>
  );
}
