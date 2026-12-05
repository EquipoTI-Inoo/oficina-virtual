"use client";
/**
 * RRHH en el portal (fusión InooWork → portal, 5 dic 2026). Lo que antes era una app aparte:
 *  · Tarjeta de asistencia en Mi panel: marcar entrada (con foto y ubicación) y salida.
 *  · Solicitudes (/equipo/solicitudes): las mías con el saldo de horas, y las que me piden aprobar.
 *  · Asistencia del equipo (/equipo/asistencia): Administración ve a todos; un lead, a la gente de sus áreas.
 * Pensado primero para el celular.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LuCamera, LuCheck, LuClock, LuDownload, LuExternalLink, LuFileText, LuLogIn, LuLogOut, LuPaperclip, LuPencil, LuPlus, LuTrash2, LuX } from "react-icons/lu";
import { api, descargarDesde, fCorta, fDiaHora, ProblemaApi, useConsulta, type S } from "../base";
import { Cabecera, Cargando, ErrorCarga, Estructura, Etiqueta, Modal, useAviso, usePortal } from "../componentes";
import { AREAS, NOMBRE_AREA, type Area } from "../dominio/ia-equipo";
import { DESCUENTAN_AUSENCIA, DIAS_SEMANA, NOMBRE_TIPO_SOLICITUD, TIPOS_SOLICITUD, type TipoSolicitud } from "../dominio/rrhh";

const hora = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(new Date(iso).getTime() - 5 * 3_600_000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
/** 1,5 → «1 h 30 min». */
export const textoHoras = (h: number) => {
  const neg = h < 0;
  const min = Math.round(Math.abs(h) * 60);
  const t = min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`;
  return neg ? `−${t}` : t;
};
const ESTADO_ASISTENCIA: Record<S<"Asistencia">["estado"], [string, "verde" | "ambar" | "azul"]> = {
  A_TIEMPO: ["A tiempo", "verde"], TARDE: ["Tarde", "ambar"], JUSTIFICADO: ["Justificado", "azul"],
};
const ESTADO_SOLICITUD: Record<S<"SolicitudRrhh">["estado"], [string, "ambar" | "verde" | "rojo"]> = {
  PENDIENTE: ["Pendiente", "ambar"], APROBADA: ["Aprobada", "verde"], RECHAZADA: ["Rechazada", "rojo"],
};
const mensaje = (x: unknown) => (x instanceof ProblemaApi ? x.errores[0]?.mensaje ?? x.titulo : undefined);

// ───────────────────────────── foto: cámara del celular o de la compu, comprimida en el navegador

/** La foto a WebP de hasta 640 px (unos 40 KB): así no pesa en el servidor. */
async function comprimir(origen: CanvasImageSource, ancho: number, alto: number) {
  const escala = Math.min(1, 640 / Math.max(ancho, alto));
  const c = document.createElement("canvas");
  c.width = Math.round(ancho * escala);
  c.height = Math.round(alto * escala);
  c.getContext("2d")!.drawImage(origen, 0, 0, c.width, c.height);
  const webp = c.toDataURL("image/webp", 0.6);
  return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/jpeg", 0.6);
}
const ubicacion = () => new Promise<{ lat: number; lng: number } | null>((resolve) => {
  if (!navigator.geolocation) return resolve(null);
  // 13 nov (InooWork): sin tiempo límite, algunos celulares nunca respondían y no se podía marcar.
  navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve(null), { timeout: 10_000, maximumAge: 60_000 });
});

function TomarFoto({ alTomar, alCerrar }: { alTomar: (foto: string) => void; alCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let flujo: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then((f) => { flujo = f; if (video.current) video.current.srcObject = f; })
      .catch(() => setError("No pudimos abrir la cámara. Revisa el permiso del navegador o sube una foto."));
    return () => flujo?.getTracks().forEach((t) => t.stop());
  }, []);
  const capturar = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    alTomar(await comprimir(v, v.videoWidth, v.videoHeight));
  };
  const desdeArchivo = async (f: File | undefined) => {
    if (!f) return;
    const img = await createImageBitmap(f).catch(() => null);
    if (!img) return setError("Esa imagen no se pudo abrir");
    alTomar(await comprimir(img, img.width, img.height));
  };
  return (
    <div className="pila" style={{ gap: 12 }}>
      <h2 className="seccion-titulo">Foto de entrada</h2>
      {error ? <p className="texto-sm" role="alert">{error}</p> : (
        <video ref={video} autoPlay playsInline muted style={{ width: "100%", borderRadius: 12, background: "var(--c-fondo-2, #111)", aspectRatio: "1 / 1", objectFit: "cover" }} />
      )}
      <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
        {!error && <button className="boton boton--primario" onClick={() => void capturar()}><LuCamera size={16} /> Tomar foto</button>}
        <label className="boton">
          Subir una foto
          <input type="file" accept="image/*" capture="user" hidden onChange={(e) => void desdeArchivo(e.target.files?.[0])} />
        </label>
        <button className="boton" onClick={alCerrar}>Cancelar</button>
      </div>
    </div>
  );
}

// ───────────────────────────── tarjeta de Mi panel

export function TarjetaAsistencia() {
  const avisar = useAviso();
  const { datos: d, error, recargar } = useConsulta<S<"MiAsistencia">>("/rrhh/asistencia/mia");
  const [foto, setFoto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [extra, setExtra] = useState<number | null>(null);
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (error) return null; // sin RRHH (p. ej. un servicio) no estorba el panel
  if (!d) return null;
  const entrar = async (f: string) => {
    setFoto(false);
    setOcupado(true);
    try {
      const a = await api<S<"Asistencia">>("/rrhh/asistencia/entrada", { metodo: "POST", cuerpo: { foto: f, ubicacion: await ubicacion() } });
      avisar({ titulo: a.estado === "TARDE" ? `Entrada marcada a las ${hora(a.entrada)} (tarde)` : `Entrada marcada a las ${hora(a.entrada)}` });
      recargar();
    } catch (x) {
      avisar({ titulo: "No pudimos marcar tu entrada", texto: mensaje(x), error: true });
    } finally {
      setOcupado(false);
    }
  };
  const salir = async () => {
    setOcupado(true);
    try {
      const r = await api<S<"SalidaMarcada">>("/rrhh/asistencia/salida", { metodo: "POST" });
      avisar({ titulo: `Salida marcada a las ${hora(r.asistencia.salida)}`, texto: `Jornada de ${textoHoras(r.asistencia.horas)}.` });
      if (r.horasExtraSugeridas > 0) setExtra(r.horasExtraSugeridas);
      recargar();
    } catch (x) {
      avisar({ titulo: "No pudimos marcar tu salida", texto: mensaje(x), error: true });
    } finally {
      setOcupado(false);
    }
  };
  const hoy = d.datos.filter((a) => a.fecha === d.hoy);
  const abierta = d.abierta;
  const desde = abierta?.entrada ? textoHoras((ahora.getTime() - new Date(abierta.entrada).getTime()) / 3_600_000) : null;
  return (
    <section className="tarjeta asistencia-tarjeta" aria-label="Asistencia de hoy" style={{ padding: "16px 18px", marginBottom: 18 }}>
      <div className="fila entre" style={{ gap: 12, flexWrap: "wrap" }}>
        <div className="pila" style={{ gap: 4 }}>
          <span className="texto-xs texto-muted">Hoy · tu horario {d.horario.inicio} a {d.horario.fin} · {d.toleranciaMinutos} min de tolerancia</span>
          {abierta ? (
            <strong>En jornada desde las {hora(abierta.entrada)} <span className="texto-muted" style={{ fontWeight: 400 }}>({desde})</span></strong>
          ) : hoy.some((a) => a.salida) ? (
            <strong>Jornada cerrada · {textoHoras(hoy.reduce((t, a) => t + a.horas, 0))}</strong>
          ) : (
            <strong>Todavía no marcas tu entrada</strong>
          )}
          {hoy.map((a) => (
            <span key={a.id} className="texto-xs fila" style={{ gap: 6 }}>
              <Etiqueta tono={ESTADO_ASISTENCIA[a.estado][1]}>{ESTADO_ASISTENCIA[a.estado][0]}</Etiqueta>
              {hora(a.entrada)} → {hora(a.salida)}
            </span>
          ))}
        </div>
        {abierta ? (
          <button className="boton boton--primario" disabled={ocupado} onClick={() => void salir()}><LuLogOut size={16} /> Marcar salida</button>
        ) : (
          <button className="boton boton--primario" disabled={ocupado} onClick={() => setFoto(true)}><LuLogIn size={16} /> Marcar entrada</button>
        )}
      </div>
      <Modal abierto={foto} alCerrar={() => setFoto(false)} etiqueta="Foto de entrada" ancho={420}>
        {foto && <TomarFoto alTomar={(f) => void entrar(f)} alCerrar={() => setFoto(false)} />}
      </Modal>
      <Modal abierto={extra !== null} alCerrar={() => setExtra(null)} etiqueta="Horas extra" ancho={460}>
        {extra !== null && <NuevaSolicitud inicial={{ tipo: "HORAS_EXTRA", fecha: d.hoy, horas: extra }} alTerminar={() => setExtra(null)} titulo={`Saliste ${textoHoras(extra)} después de tu hora. ¿Pides horas extra?`} />}
      </Modal>
    </section>
  );
}

// ───────────────────────────── nueva solicitud

function NuevaSolicitud({ inicial, alTerminar, titulo }: { inicial?: { tipo?: TipoSolicitud; fecha?: string; horas?: number }; alTerminar: (creada: boolean) => void; titulo?: string }) {
  const avisar = useAviso();
  const aprobadores = useConsulta<{ datos: { id: string; nombre: string; cargo: string | null }[] }>("/rrhh/aprobadores");
  const [tipo, setTipo] = useState<TipoSolicitud>(inicial?.tipo ?? "PERMISO");
  const [fecha, setFecha] = useState(inicial?.fecha ?? "");
  const [fechaFin, setFechaFin] = useState("");
  const [motivo, setMotivo] = useState("");
  const [minutos, setMinutos] = useState(inicial?.horas ? Math.round(inicial.horas * 60) : 60);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [adjunto, setAdjunto] = useState<{ nombre: string; url: string } | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const conHoras = tipo === "HORAS_EXTRA" || tipo === "CANJE" || DESCUENTAN_AUSENCIA.includes(tipo);
  const etiquetaHoras = tipo === "HORAS_EXTRA" ? "Horas extra trabajadas" : tipo === "CANJE" ? "Horas a canjear" : tipo === "TARDANZA" ? "Cuánto llegas tarde" : "Horas que no estarás";
  const elegirArchivo = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 3 * 1024 * 1024) return setErrores({ adjunto: "Hasta 3 MB" });
    const r = new FileReader();
    r.onload = () => setAdjunto({ nombre: f.name, url: String(r.result) });
    r.readAsDataURL(f);
  };
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setErrores({});
    const horas = Math.round((minutos / 60) * 10_000) / 10_000;
    try {
      await api("/rrhh/solicitudes", {
        metodo: "POST",
        cuerpo: {
          tipo, fecha, fechaFin: tipo === "VACACIONES" ? fechaFin : null, motivo, aprobadores: elegidos,
          horas: tipo === "HORAS_EXTRA" || tipo === "CANJE" ? horas : 0, horasAusencia: DESCUENTAN_AUSENCIA.includes(tipo) ? horas : 0,
          adjuntoNombre: adjunto?.nombre ?? null, adjuntoUrl: adjunto?.url ?? null,
        },
      });
      avisar({ titulo: "Solicitud enviada", texto: "Les llegó un aviso a quienes elegiste." });
      alTerminar(true);
    } catch (x) {
      if (x instanceof ProblemaApi && x.errores.length) setErrores(Object.fromEntries(x.errores.map((y) => [y.campo, y.mensaje])));
      else avisar({ titulo: "No pudimos enviarla", texto: mensaje(x), error: true });
    } finally {
      setEnviando(false);
    }
  };
  const error = (k: string) => errores[k] && <p className="texto-xs" role="alert" style={{ color: "var(--c-alerta)" }}>{errores[k]}</p>;
  return (
    <form className="pila" style={{ gap: 12 }} onSubmit={enviar}>
      <h2 className="seccion-titulo">{titulo ?? "Nueva solicitud"}</h2>
      <div className="campo">
        <label htmlFor="sol-tipo">Qué pides</label>
        <div className="entrada">
          <select id="sol-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoSolicitud)}>
            {TIPOS_SOLICITUD.map((t) => <option key={t} value={t}>{NOMBRE_TIPO_SOLICITUD[t]}</option>)}
          </select>
        </div>
      </div>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <div className="campo">
          <label htmlFor="sol-fecha">{tipo === "VACACIONES" ? "Desde" : "Fecha"}</label>
          <div className="entrada"><input id="sol-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required /></div>
          {error("fecha")}
        </div>
        {tipo === "VACACIONES" && (
          <div className="campo">
            <label htmlFor="sol-fin">Hasta</label>
            <div className="entrada"><input id="sol-fin" type="date" value={fechaFin} min={fecha || undefined} onChange={(e) => setFechaFin(e.target.value)} required /></div>
            {error("fechaFin")}
          </div>
        )}
        {conHoras && (
          <div className="campo">
            <label htmlFor="sol-min">{etiquetaHoras} (en minutos)</label>
            <div className="entrada"><input id="sol-min" type="number" min={1} max={1440} step={1} value={minutos} onChange={(e) => setMinutos(Number(e.target.value))} /></div>
            <span className="texto-xs texto-muted">{minutos > 0 ? `= ${textoHoras(minutos / 60)}` : "—"}</span>
            {error("horas")}{error("horasAusencia")}
          </div>
        )}
      </div>
      <div className="campo">
        <label htmlFor="sol-motivo">Motivo</label>
        <div className="entrada"><textarea id="sol-motivo" rows={3} maxLength={2000} value={motivo} onChange={(e) => setMotivo(e.target.value)} required /></div>
        {error("motivo")}
      </div>
      <fieldset className="campo" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="texto-sm" style={{ fontWeight: 600, marginBottom: 6 }}>Quién la aprueba</legend>
        <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
          {(aprobadores.datos?.datos ?? []).map((a) => {
            const si = elegidos.includes(a.id);
            return (
              <button key={a.id} type="button" className="chip" aria-pressed={si} onClick={() => setElegidos((xs) => (si ? xs.filter((x) => x !== a.id) : [...xs, a.id]))} title={a.cargo ?? undefined}>
                {si && <LuCheck size={12} />} {a.nombre}
              </button>
            );
          })}
        </div>
        {error("aprobadores")}
      </fieldset>
      {(tipo === "MEDICA" || tipo === "PERMISO" || tipo === "OTRA") && (
        <div className="campo">
          <label className="boton boton--chico" style={{ justifySelf: "start" }}>
            <LuPaperclip size={13} /> {adjunto ? adjunto.nombre : "Adjuntar certificado (PDF o imagen)"}
            <input type="file" accept="application/pdf,image/*" hidden onChange={(e) => elegirArchivo(e.target.files?.[0])} />
          </label>
          {error("adjunto")}
        </div>
      )}
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton boton--primario" disabled={enviando}>Enviar solicitud</button>
        <button type="button" className="boton" onClick={() => alTerminar(false)}>Cancelar</button>
      </div>
    </form>
  );
}

// ───────────────────────────── /equipo/solicitudes

async function abrirAdjunto(s: S<"SolicitudRrhh">) {
  const r = await api<Blob | { url: string }>(s.adjunto!.ruta).catch(() => null);
  if (!r) return;
  const url = r instanceof Blob ? URL.createObjectURL(r) : r.url;
  window.open(url, "_blank", "noopener");
}

function FilaSolicitud({ s, conPersona, alDecidir }: { s: S<"SolicitudRrhh">; conPersona?: boolean; alDecidir?: (s: S<"SolicitudRrhh">, aprobar: boolean) => void }) {
  const [texto, tono] = ESTADO_SOLICITUD[s.estado];
  const horas = s.horas > 0 ? s.horas : s.horasAusencia;
  return (
    <li className="tarjeta" style={{ padding: "12px 14px", display: "grid", gap: 6 }}>
      <div className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <strong className="texto-sm">{conPersona && `${s.persona} · `}{NOMBRE_TIPO_SOLICITUD[s.tipo]}</strong>
        <Etiqueta tono={tono}>{texto}</Etiqueta>
      </div>
      <span className="texto-xs texto-muted">
        {fCorta(s.fecha)}{s.fechaFin ? ` al ${fCorta(s.fechaFin)}` : ""}{horas > 0 ? ` · ${textoHoras(horas)}` : ""} · pedida el {fDiaHora(s.creadoEn)}
      </span>
      {s.motivo && <p className="texto-sm" style={{ margin: 0 }}>{s.motivo}</p>}
      {s.estado === "RECHAZADA" && s.motivoRechazo && <p className="texto-sm" style={{ margin: 0, color: "var(--c-alerta)" }}>Motivo del rechazo: {s.motivoRechazo}</p>}
      <span className="texto-xs texto-muted">
        {s.revisadoPor ? `${s.estado === "APROBADA" ? "Aprobó" : "Rechazó"} ${s.revisadoPor.nombre}` : `Aprueba: ${s.aprobadores.map((a) => a.nombre).join(", ") || "—"}`}
      </span>
      <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
        {s.adjunto && <button className="boton boton--chico" onClick={() => void abrirAdjunto(s)}><LuFileText size={13} /> {s.adjunto.nombre}</button>}
        {s.puedeDecidir && alDecidir && (
          <>
            <button className="boton boton--chico boton--primario" onClick={() => alDecidir(s, true)}><LuCheck size={13} /> Aprobar</button>
            <button className="boton boton--chico" onClick={() => alDecidir(s, false)}><LuX size={13} /> Rechazar</button>
          </>
        )}
      </div>
    </li>
  );
}

function MisSolicitudes() {
  const { datos: d, error, recargar } = useConsulta<S<"MisSolicitudesRrhh">>("/rrhh/solicitudes/mias");
  const [nueva, setNueva] = useState(false);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const s = d.saldo;
  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="fila entre" style={{ gap: 12, flexWrap: "wrap" }}>
        <p className="resumen-linea" style={{ margin: 0 }}>
          <span><LuClock size={14} /> Saldo de horas: <strong className={s.neto < 0 ? "texto-alerta" : undefined}>{s.neto < 0 ? `debes ${textoHoras(-s.neto)}` : textoHoras(s.neto)}</strong></span>
          {(s.extra > 0 || s.canjeadas > 0 || s.ausencias > 0) && <span className="texto-muted texto-xs">{textoHoras(s.extra)} extra − {textoHoras(s.canjeadas)} canjeadas − {textoHoras(s.ausencias)} de permisos</span>}
        </p>
        <button className="boton boton--primario" onClick={() => setNueva(true)}>Nueva solicitud</button>
      </div>
      {!d.datos.length ? <p className="texto-sm texto-muted">Todavía no pides nada.</p> : (
        <ul className="pila" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
          {d.datos.map((x) => <FilaSolicitud key={x.id} s={x} />)}
        </ul>
      )}
      <Modal abierto={nueva} alCerrar={() => setNueva(false)} etiqueta="Nueva solicitud" ancho={520}>
        {nueva && <NuevaSolicitud alTerminar={(creada) => { setNueva(false); if (creada) recargar(); }} />}
      </Modal>
    </div>
  );
}

function PorAprobar() {
  const avisar = useAviso();
  const { datos: d, error, recargar } = useConsulta<S<"PorAprobarRrhh">>("/rrhh/solicitudes/por-aprobar");
  const [rechazando, setRechazando] = useState<S<"SolicitudRrhh"> | null>(null);
  const [motivo, setMotivo] = useState("");
  const [verTodas, setVerTodas] = useState(false);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const decidir = async (s: S<"SolicitudRrhh">, aprobar: boolean, m?: string) => {
    try {
      await api(`/rrhh/solicitudes/${s.id}/decision`, { metodo: "POST", cuerpo: { aprobar, motivo: m } });
      avisar({ titulo: aprobar ? `Aprobaste la solicitud de ${s.persona}` : `Rechazaste la solicitud de ${s.persona}`, texto: "Le llegó un aviso." });
      setRechazando(null);
      setMotivo("");
      recargar();
    } catch (x) {
      avisar({ titulo: "No pudimos guardarlo", texto: mensaje(x), error: true });
    }
  };
  const pendientes = d.datos.filter((s) => s.estado === "PENDIENTE");
  const resto = d.datos.filter((s) => s.estado !== "PENDIENTE");
  return (
    <div className="pila" style={{ gap: 14 }}>
      {d.todas && <p className="texto-xs texto-muted" style={{ margin: 0 }}>Ves todas las solicitudes del equipo porque estás en Administración.</p>}
      <h2 className="seccion-titulo">Pendientes ({pendientes.length})</h2>
      {!pendientes.length ? <p className="texto-sm texto-muted">No tienes nada por aprobar.</p> : (
        <ul className="pila" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
          {pendientes.map((s) => <FilaSolicitud key={s.id} s={s} conPersona alDecidir={(x, si) => (si ? void decidir(x, true) : setRechazando(x))} />)}
        </ul>
      )}
      {resto.length > 0 && (
        <>
          <button className="enlace texto-sm" style={{ justifySelf: "start" }} onClick={() => setVerTodas((x) => !x)}>
            {verTodas ? "Ocultar las ya decididas" : `Ver las ya decididas (${resto.length})`}
          </button>
          {verTodas && (
            <ul className="pila" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
              {resto.map((s) => <FilaSolicitud key={s.id} s={s} conPersona />)}
            </ul>
          )}
        </>
      )}
      <Modal abierto={!!rechazando} alCerrar={() => setRechazando(null)} etiqueta="Rechazar solicitud" ancho={440}>
        {rechazando && (
          <form className="pila" style={{ gap: 12 }} onSubmit={(e) => { e.preventDefault(); void decidir(rechazando, false, motivo); }}>
            <h2 className="seccion-titulo">Rechazar: {NOMBRE_TIPO_SOLICITUD[rechazando.tipo]} de {rechazando.persona}</h2>
            <div className="campo">
              <label htmlFor="rechazo">Por qué (le llega a {rechazando.persona.split(" ")[0]})</label>
              <div className="entrada"><textarea id="rechazo" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} required /></div>
            </div>
            <div className="fila" style={{ gap: 8 }}>
              <button className="boton boton--primario" disabled={!motivo.trim()}>Rechazar</button>
              <button type="button" className="boton" onClick={() => setRechazando(null)}>Cancelar</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function PantallaSolicitudes() {
  const [ver, setVer] = useState<"MIAS" | "APROBAR">("MIAS");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("ver") === "por-aprobar") setVer("APROBAR");
  }, []);
  return (
    <Estructura espacio="equipo" migas="Solicitudes">
      <Cabecera titulo="Solicitudes" bajada="Horas extra, permisos, vacaciones, canjes y trabajo remoto. Lo que pides y lo que te piden aprobar." />
      <div className="segmentado" role="tablist" aria-label="Qué solicitudes" style={{ marginBottom: 14 }}>
        <button role="tab" aria-selected={ver === "MIAS"} className={ver === "MIAS" ? "activo" : undefined} onClick={() => setVer("MIAS")}>Mis solicitudes</button>
        <button role="tab" aria-selected={ver === "APROBAR"} className={ver === "APROBAR" ? "activo" : undefined} onClick={() => setVer("APROBAR")}>Por aprobar</button>
      </div>
      {ver === "MIAS" ? <MisSolicitudes /> : <PorAprobar />}
    </Estructura>
  );
}

// ───────────────────────────── /equipo/asistencia

const AUSENCIA: Partial<Record<TipoSolicitud, string>> = { VACACIONES: "Vacaciones", MEDICA: "Descanso médico", REMOTO: "Remoto", PERMISO: "Permiso" };

/** Corregir o agregar una jornada (Administración), siempre con el motivo. */
function CorregirJornada({ persona, fecha, jornada, alTerminar }: { persona: { usuarioId: string; nombre: string }; fecha: string; jornada: S<"Asistencia"> | null; alTerminar: (cambio: boolean) => void }) {
  const avisar = useAviso();
  const [entrada, setEntrada] = useState(jornada?.entrada ? hora(jornada.entrada) : "09:00");
  const [salida, setSalida] = useState(jornada?.salida ? hora(jornada.salida) : "");
  const [motivo, setMotivo] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const cuerpo = { entrada, salida: salida || null, motivo };
      if (jornada) await api(`/rrhh/asistencia/${jornada.id}`, { metodo: "PATCH", cuerpo });
      else await api("/rrhh/asistencia/manual", { metodo: "POST", cuerpo: { ...cuerpo, usuarioId: persona.usuarioId, fecha } });
      avisar({ titulo: jornada ? `Corregiste la jornada de ${persona.nombre}` : `Agregaste la jornada de ${persona.nombre}` });
      alTerminar(true);
    } catch (x) {
      if (x instanceof ProblemaApi && x.errores.length) setErrores(Object.fromEntries(x.errores.map((y) => [y.campo, y.mensaje])));
      else avisar({ titulo: "No pudimos guardarla", texto: mensaje(x), error: true });
    }
  };
  return (
    <form className="pila" style={{ gap: 12 }} onSubmit={guardar}>
      <h2 className="seccion-titulo">{jornada ? "Corregir" : "Agregar"} jornada · {persona.nombre} · {fCorta(fecha)}</h2>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
        <div className="campo"><label htmlFor="cj-e">Entrada</label><div className="entrada"><input id="cj-e" type="time" value={entrada} onChange={(e) => setEntrada(e.target.value)} required /></div>{errores.entrada && <p className="texto-xs" role="alert">{errores.entrada}</p>}</div>
        <div className="campo"><label htmlFor="cj-s">Salida</label><div className="entrada"><input id="cj-s" type="time" value={salida} onChange={(e) => setSalida(e.target.value)} /></div>{errores.salida && <p className="texto-xs" role="alert">{errores.salida}</p>}</div>
      </div>
      <div className="campo">
        <label htmlFor="cj-m">Motivo (queda registrado)</label>
        <div className="entrada"><input id="cj-m" value={motivo} maxLength={500} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: se cayó el sistema, olvidó marcar la salida" required /></div>
        {errores.motivo && <p className="texto-xs" role="alert">{errores.motivo}</p>}
      </div>
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton boton--primario" disabled={!motivo.trim()}>Guardar</button>
        <button type="button" className="boton" onClick={() => alTerminar(false)}>Cancelar</button>
      </div>
    </form>
  );
}

function AsistenciaEquipo() {
  const avisar = useAviso();
  const hoy = new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
  const [fecha, setFecha] = useState(hoy);
  const [editando, setEditando] = useState<{ persona: { usuarioId: string; nombre: string }; jornada: S<"Asistencia"> | null } | null>(null);
  const admin = usePortal().sesion?.usuario.nivelAcceso === "ADMIN";
  const { datos: d, error, recargar } = useConsulta<S<"AsistenciaEquipo">>(`/rrhh/asistencia/equipo?fecha=${fecha}`);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const excel = async () => {
    const mes = fecha.slice(0, 7);
    try {
      const b = await api<Blob>(`/rrhh/asistencia/reporte?mes=${mes}`);
      const url = URL.createObjectURL(b);
      descargarDesde(url, `asistencia-${mes}.xlsx`);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (x) {
      avisar({ titulo: "No pudimos armar el reporte", texto: mensaje(x), error: true });
    }
  };
  const marcaron = d.personas.filter((p) => p.jornadas.some((j) => j.entrada));
  const tarde = marcaron.filter((p) => p.jornadas.some((j) => j.estado === "TARDE"));
  const faltan = d.personas.filter((p) => !p.jornadas.length && !p.ausencia);
  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="fila entre" style={{ gap: 12, flexWrap: "wrap" }}>
        <p className="resumen-linea" style={{ margin: 0 }}>
          <span><strong>{marcaron.length}</strong> de {d.personas.length} marcaron</span>
          {tarde.length > 0 && <span className="texto-alerta"><strong>{tarde.length}</strong> tarde</span>}
          {faltan.length > 0 && <span><strong>{faltan.length}</strong> sin marcar</span>}
        </p>
        <div className="fila" style={{ gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div className="campo" style={{ margin: 0 }}>
            <label htmlFor="asis-fecha" className="texto-xs">Día</label>
            <div className="entrada"><input id="asis-fecha" type="date" value={fecha} max={hoy} onChange={(e) => e.target.value && setFecha(e.target.value)} /></div>
          </div>
          <button className="boton" onClick={() => void excel()} title="Resumen por persona y detalle de cada jornada"><LuDownload size={15} /> Excel del mes</button>
        </div>
      </div>
      <div className="tabla-envoltura">
        <table className="tabla">
          <thead><tr><th>Persona</th><th>Área</th><th>Entrada</th><th>Salida</th><th>Horas</th><th>Estado</th>{admin && <th><span className="sr-only">Acciones</span></th>}</tr></thead>
          <tbody>
            {d.personas.map((p) => {
              const j = p.jornadas;
              const horas = j.reduce((t, a) => t + a.horas, 0);
              return (
                <tr key={p.usuarioId}>
                  <td>{p.nombre}</td>
                  <td className="texto-sm texto-muted">{p.area ? NOMBRE_AREA[p.area as Area] ?? p.area : "—"}</td>
                  <td>{j.map((a) => hora(a.entrada)).join(" · ") || "—"}</td>
                  <td>{j.map((a) => hora(a.salida)).join(" · ") || "—"}</td>
                  <td>{horas > 0 ? textoHoras(horas) : "—"}</td>
                  <td>
                    {j.length ? j.map((a) => <Etiqueta key={a.id} tono={ESTADO_ASISTENCIA[a.estado][1]}>{ESTADO_ASISTENCIA[a.estado][0]}{a.manual ? " (manual)" : ""}</Etiqueta>)
                      : p.ausencia ? <Etiqueta tono="azul">{AUSENCIA[p.ausencia] ?? NOMBRE_TIPO_SOLICITUD[p.ausencia]}</Etiqueta>
                      : <Etiqueta tono="gris">Sin marcar</Etiqueta>}
                  </td>
                  {admin && (
                    <td>
                      <span className="fila" style={{ gap: 6, justifyContent: "flex-end" }}>
                        {j.filter((a) => a.entrada).map((a) => (
                          <button key={a.id} className="boton boton--chico" aria-label={`Corregir la jornada de ${p.nombre}`} onClick={() => setEditando({ persona: p, jornada: a })}><LuPencil size={13} /> Corregir</button>
                        ))}
                        <button className="boton boton--chico" aria-label={`Agregar una jornada a ${p.nombre}`} onClick={() => setEditando({ persona: p, jornada: null })}><LuPlus size={13} /> Agregar</button>
                      </span>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="texto-xs texto-muted" style={{ margin: 0 }}>Desde el minuto {d.toleranciaMinutos + 1} después de su hora de entrada cuenta como tarde. Las ausencias vienen de solicitudes aprobadas.</p>
      <Modal abierto={!!editando} alCerrar={() => setEditando(null)} etiqueta="Corregir jornada" ancho={460}>
        {editando && <CorregirJornada persona={editando.persona} fecha={fecha} jornada={editando.jornada} alTerminar={(cambio) => { setEditando(null); if (cambio) recargar(); }} />}
      </Modal>
    </div>
  );
}

export function PantallaAsistenciaEquipo() {
  return (
    <Estructura espacio="equipo" migas="Asistencia del equipo">
      <Cabecera titulo="Asistencia del equipo" bajada="Quién entró, quién llegó tarde y quién falta, día por día." />
      <AsistenciaEquipo />
    </Estructura>
  );
}

// ───────────────────────────── ficha de RRHH (Administración, desde Equipo)

const CAMPOS: [keyof S<"FichaRrhh">, string, string][] = [
  ["fechaIngreso", "Fecha de ingreso", "date"], ["contratoTipo", "Tipo de contrato", "text"], ["contratoDuracion", "Duración del contrato", "text"], ["sede", "Sede", "text"],
  ["nacimiento", "Cumpleaños", "date"], ["genero", "Género", "text"], ["telefono", "Teléfono", "tel"], ["contactoEmergencia", "Contacto de emergencia", "text"], ["infoMedica", "Información médica", "text"],
];
export function EditorFichaRrhh({ usuarioId, alCerrar }: { usuarioId: string; alCerrar: () => void }) {
  const avisar = useAviso();
  const { datos, error } = useConsulta<S<"FichaRrhh">>(`/rrhh/fichas/${usuarioId}`);
  const [f, setF] = useState<S<"FichaRrhh"> | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  useEffect(() => { if (datos) setF(datos); }, [datos]);
  if (error) return <ErrorCarga error={error} reintentar={alCerrar} />;
  if (!f) return <Cargando />;
  const bloque = (i: number, cambio: Partial<S<"FichaRrhh">["horario"][number]>) => setF({ ...f, horario: f.horario.map((b, j) => (j === i ? { ...b, ...cambio } : b)) });
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api(`/rrhh/fichas/${usuarioId}`, { metodo: "PUT", cuerpo: f });
      avisar({ titulo: `Guardaste la ficha de ${f.nombre}` });
      alCerrar();
    } catch (x) {
      if (x instanceof ProblemaApi && x.errores.length) setErrores(Object.fromEntries(x.errores.map((y) => [y.campo, y.mensaje])));
      else avisar({ titulo: "No pudimos guardarla", texto: mensaje(x), error: true });
    }
  };
  return (
    <form className="pila" style={{ gap: 14 }} onSubmit={guardar}>
      <h2 className="seccion-titulo">Ficha de RRHH · {f.nombre}</h2>
      <fieldset className="pila" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
        <legend className="texto-sm" style={{ fontWeight: 600, marginBottom: 4 }}>Horario (de aquí sale la hora de entrada y la tardanza; sin horario, 9:00 a 18:00)</legend>
        {f.horario.map((b, i) => (
          <div key={i} className="fila" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <div className="entrada" style={{ flex: "1 1 120px" }}>
              <select aria-label="Día" value={b.dia} onChange={(e) => bloque(i, { dia: e.target.value as typeof b.dia })}>{DIAS_SEMANA.map((d) => <option key={d}>{d}</option>)}</select>
            </div>
            <div className="entrada" style={{ flex: "1 1 100px" }}><input aria-label="Entrada" type="time" value={b.inicio} onChange={(e) => bloque(i, { inicio: e.target.value })} /></div>
            <div className="entrada" style={{ flex: "1 1 100px" }}><input aria-label="Salida" type="time" value={b.fin} onChange={(e) => bloque(i, { fin: e.target.value })} /></div>
            <div className="entrada" style={{ flex: "1 1 110px" }}>
              <select aria-label="Modalidad" value={b.tipo ?? "presencial"} onChange={(e) => bloque(i, { tipo: e.target.value as "presencial" | "remoto" })}><option value="presencial">Presencial</option><option value="remoto">Remoto</option></select>
            </div>
            <button type="button" className="boton-icono" aria-label={`Quitar el bloque del ${b.dia}`} onClick={() => setF({ ...f, horario: f.horario.filter((_, j) => j !== i) })}><LuTrash2 size={15} /></button>
          </div>
        ))}
        <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="boton boton--chico" onClick={() => setF({ ...f, horario: [...f.horario, { dia: "Lunes", inicio: "09:00", fin: "18:00", tipo: "presencial" }] })}><LuPlus size={13} /> Agregar bloque</button>
          {!f.horario.length && (
            <button type="button" className="boton boton--chico" onClick={() => setF({ ...f, horario: DIAS_SEMANA.slice(0, 5).map((dia) => ({ dia, inicio: "09:00", fin: "18:00", tipo: "presencial" as const })) })}>Lunes a viernes, 9 a 18</button>
          )}
        </div>
        {errores.horario && <p className="texto-xs" role="alert">{errores.horario}</p>}
      </fieldset>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {CAMPOS.map(([k, etiqueta, tipo]) => (
          <div key={k} className="campo">
            <label htmlFor={`ficha-${k}`}>{etiqueta}</label>
            <div className="entrada"><input id={`ficha-${k}`} type={tipo} value={(f[k] as string | null) ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value || null })} /></div>
            {errores[k] && <p className="texto-xs" role="alert">{errores[k]}</p>}
          </div>
        ))}
      </div>
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton boton--primario">Guardar ficha</button>
        <button type="button" className="boton" onClick={alCerrar}>Cancelar</button>
      </div>
    </form>
  );
}

// ───────────────────────────── /equipo/bienvenida: videos de onboarding

function NuevoVideo({ alTerminar }: { alTerminar: (creado: boolean) => void }) {
  const avisar = useAviso();
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [url, setUrl] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api("/rrhh/bienvenida", { metodo: "POST", cuerpo: { titulo, descripcion, url, areas } });
      avisar({ titulo: "Video publicado" });
      alTerminar(true);
    } catch (x) {
      if (x instanceof ProblemaApi && x.errores.length) setErrores(Object.fromEntries(x.errores.map((y) => [y.campo, y.mensaje])));
      else avisar({ titulo: "No pudimos publicarlo", texto: mensaje(x), error: true });
    }
  };
  return (
    <form className="pila" style={{ gap: 12 }} onSubmit={guardar}>
      <h2 className="seccion-titulo">Nuevo video de bienvenida</h2>
      <div className="campo"><label htmlFor="v-t">Título</label><div className="entrada"><input id="v-t" value={titulo} maxLength={200} onChange={(e) => setTitulo(e.target.value)} required /></div>{errores.titulo && <p className="texto-xs" role="alert">{errores.titulo}</p>}</div>
      <div className="campo"><label htmlFor="v-u">Enlace (YouTube o Drive)</label><div className="entrada"><input id="v-u" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" required /></div>{errores.url && <p className="texto-xs" role="alert">{errores.url}</p>}</div>
      <div className="campo"><label htmlFor="v-d">Descripción</label><div className="entrada"><textarea id="v-d" rows={2} maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></div></div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="texto-sm" style={{ fontWeight: 600, marginBottom: 6 }}>Para quién (sin elegir, para todo el equipo)</legend>
        <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
          {AREAS.map((a) => {
            const si = areas.includes(a);
            return <button key={a} type="button" className="chip" aria-pressed={si} onClick={() => setAreas((xs) => (si ? xs.filter((x) => x !== a) : [...xs, a]))}>{si && <LuCheck size={12} />} {NOMBRE_AREA[a]}</button>;
          })}
        </div>
      </fieldset>
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton boton--primario">Publicar</button>
        <button type="button" className="boton" onClick={() => alTerminar(false)}>Cancelar</button>
      </div>
    </form>
  );
}

function Bienvenida() {
  const avisar = useAviso();
  const { datos: d, error, recargar } = useConsulta<S<"VideosBienvenida">>("/rrhh/bienvenida");
  const [nuevo, setNuevo] = useState(false);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const activar = async (v: S<"VideoBienvenida">) => {
    try {
      await api(`/rrhh/bienvenida/${v.id}`, { metodo: "PATCH", cuerpo: { activo: !v.activo } });
      recargar();
    } catch (x) {
      avisar({ titulo: "No pudimos cambiarlo", texto: mensaje(x), error: true });
    }
  };
  return (
    <div className="pila" style={{ gap: 14 }}>
      {d.puedeEditar && <button className="boton boton--primario" style={{ justifySelf: "start" }} onClick={() => setNuevo(true)}><LuPlus size={15} /> Nuevo video</button>}
      {!d.datos.length ? <p className="texto-sm texto-muted">Todavía no hay videos de bienvenida.</p> : (
        <ul style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", listStyle: "none", padding: 0, margin: 0 }}>
          {d.datos.map((v) => (
            <li key={v.id} className="tarjeta" style={{ padding: "14px 16px", display: "grid", gap: 8, opacity: v.activo ? 1 : 0.6 }}>
              <strong>{v.titulo}</strong>
              {v.descripcion && <p className="texto-sm" style={{ margin: 0 }}>{v.descripcion}</p>}
              <span className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
                <Etiqueta tono={v.areas.length ? "violeta" : "verde"}>{v.areas.length ? v.areas.map((a) => NOMBRE_AREA[a as Area] ?? a).join(", ") : "Todo el equipo"}</Etiqueta>
                {!v.activo && <Etiqueta tono="gris">Oculto</Etiqueta>}
              </span>
              <span className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
                <a className="boton boton--chico" href={v.url} target="_blank" rel="noreferrer"><LuExternalLink size={13} /> Ver video</a>
                {d.puedeEditar && <button className="boton boton--chico" onClick={() => void activar(v)}>{v.activo ? "Ocultar" : "Mostrar"}</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Modal abierto={nuevo} alCerrar={() => setNuevo(false)} etiqueta="Nuevo video" ancho={480}>
        {nuevo && <NuevoVideo alTerminar={(creado) => { setNuevo(false); if (creado) recargar(); }} />}
      </Modal>
    </div>
  );
}

export function PantallaBienvenida() {
  return (
    <Estructura espacio="equipo" migas="Bienvenida">
      <Cabecera titulo="Bienvenida" bajada="Videos para conocer Inoo y las herramientas de tu área." />
      <Bienvenida />
    </Estructura>
  );
}
