"use client";
/**
 * Sección «Jarvis» de la barra lateral del equipo (2 nov 2026, pedido de Ernesto), al estilo de Grok Bot:
 * a la izquierda, los bots de MI área (solo esos) y el «+» para crear uno; a la derecha, el chat con el bot
 * elegido. Arriba del chat, el nombre del bot abre sus opciones (editar, nueva conversación, eliminar).
 * Cada bot tiene su trabajo (instrucciones) y su memoria; cada conversación es una sesión de Hermes.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LuBookmarkPlus, LuCheck, LuChevronDown, LuWrench, LuCircleAlert, LuHand, LuLoader, LuMessageSquarePlus, LuPaperclip, LuSparkles, LuPencil, LuPlus, LuSend, LuShare2, LuSquare, LuTrash2, LuX } from "react-icons/lu";
import { api, BASE, Enlace, fDiaHora, leerSesion, ProblemaApi, useConsulta, type S } from "../base";
import { Cargando, ErrorCarga, Estructura, Modal, useAviso, usePortal, confirmar } from "../componentes";
import { AREAS, NOMBRE_AREA, COLORES_BOT, FORMAS_BOT, PERSONAJES_BOT, saludoInicial, sesionConfiguracion, sinBloqueTrabajo, type PersonajeBot } from "../dominio/ia-equipo";
import { EstadoArea, usd } from "./jarvis";
import { ACEPTA_ADJUNTOS, leerAdjunto, type Adjunto } from "./leer-archivos";
import { GuardarEnBiblioteca, HerramientasDelBot, PanelJarvisAvanzado, VISTAS_JARVIS, type VistaJarvis } from "./jarvis-avanzado";

type Bot = S<"BotJarvis">;

export function PantallaJarvis() {
  return (
    <Estructura espacio="equipo" migas="Jarvis">
      <SeccionJarvis />
    </Estructura>
  );
}

export type EstadoAvatarBot = "idle" | "thinking" | "working" | "happy";

export function AvatarBot({ bot, tam = 30, estado = "idle" }: { bot: Pick<Bot, "nombre" | "color" | "forma"> & { personaje?: Bot["personaje"] }; tam?: number; estado?: EstadoAvatarBot }) {
  // 8 nov: con personaje, la mascota sobre un círculo de su color (más amigable que la inicial).
  const mascota = bot.personaje ? PERSONAJES_BOT[bot.personaje as PersonajeBot] : null;
  if (mascota) {
    return (
      <span className={`avatar-bot avatar-bot--personaje avatar-bot--${estado}`} aria-hidden style={{ width: tam, height: tam, background: `${bot.color}26`, boxShadow: `inset 0 0 0 2px ${bot.color}`, borderRadius: "50%", fontSize: Math.round(tam * 0.58) }}>
        {mascota}
      </span>
    );
  }
  const radio = bot.forma === "CIRCULO" ? "50%" : bot.forma === "CUADRADO" ? "8px" : "4px";
  return (
    <span className={`avatar-bot avatar-bot--${estado}`} aria-hidden style={{ width: tam, height: tam, background: bot.color, borderRadius: radio, transform: bot.forma === "ROMBO" ? "rotate(45deg) scale(0.8)" : undefined }}>
      <span style={{ transform: bot.forma === "ROMBO" ? "rotate(-45deg)" : undefined }}>{bot.nombre.trim()[0]?.toUpperCase()}</span>
    </span>
  );
}

// ───────────────────────────── Jarvis desde Chrome (16 nov, Ernesto)
// La extensión (o el favorito) abre /equipo/jarvis?contexto={t, u, s}: título, enlace y lo seleccionado de la página.
// Se guarda en la pestaña y el primer chat que se abre lo deja escrito en el mensaje, listo para preguntar.
const CLAVE_CONTEXTO = "inoo.jarvis.contexto";
function guardarContextoDeLaUrl(): boolean {
  if (typeof window === "undefined") return false;
  const u = new URL(window.location.href);
  const crudo = u.searchParams.get("contexto");
  if (!crudo) return false;
  u.searchParams.delete("contexto");
  window.history.replaceState(window.history.state, "", u);
  try {
    const c = JSON.parse(crudo) as { t?: unknown; u?: unknown; s?: unknown };
    const titulo = typeof c.t === "string" ? c.t.slice(0, 300) : "";
    const enlace = typeof c.u === "string" && /^https?:\/\//.test(c.u) ? c.u.slice(0, 2000) : "";
    const sel = typeof c.s === "string" ? c.s.trim().slice(0, 6000) : "";
    const texto = [`Sobre esta página${titulo ? `: «${titulo}»` : ""}`, enlace, sel ? `\n${sel.split("\n").map((l) => `> ${l}`).join("\n")}` : "", "\n"].filter(Boolean).join("\n");
    sessionStorage.setItem(CLAVE_CONTEXTO, texto);
    return true;
  } catch {
    return false;
  }
}
function tomarContexto(): string {
  try {
    const t = sessionStorage.getItem(CLAVE_CONTEXTO) ?? "";
    sessionStorage.removeItem(CLAVE_CONTEXTO);
    return t;
  } catch {
    return "";
  }
}

const CLAVE_ULTIMO_CHAT = "inoo.jarvis.ultimo";
const CLAVES_VISTA = new Set<string>(VISTAS_JARVIS.map((v) => v.clave));

function leerUltimoChat(): { botId: string; sesion: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(CLAVE_ULTIMO_CHAT);
    if (!raw) return null;
    const x = JSON.parse(raw) as { botId?: unknown; sesion?: unknown };
    return typeof x.botId === "string" && typeof x.sesion === "string" && x.botId && x.sesion
      ? { botId: x.botId, sesion: x.sesion }
      : null;
  } catch {
    return null;
  }
}

function sincronizarUrlJarvis(next: { area?: string | null; vista?: VistaJarvis; botId?: string | null; sesion?: string | null }) {
  if (typeof window === "undefined") return;
  const u = new URL(window.location.href);
  if (next.area !== undefined) {
    if (next.area) u.searchParams.set("area", next.area);
    else u.searchParams.delete("area");
  }
  if (next.vista !== undefined) {
    if (next.vista !== "CHATS") u.searchParams.set("vista", next.vista);
    else u.searchParams.delete("vista");
  }
  if (next.botId !== undefined || next.sesion !== undefined) {
    if (next.botId && next.sesion) {
      u.searchParams.set("bot", next.botId);
      u.searchParams.set("chat", next.sesion);
      try { sessionStorage.setItem(CLAVE_ULTIMO_CHAT, JSON.stringify({ botId: next.botId, sesion: next.sesion })); } catch { /* sin almacenamiento */ }
    } else {
      u.searchParams.delete("bot");
      u.searchParams.delete("chat");
      try { sessionStorage.removeItem(CLAVE_ULTIMO_CHAT); } catch { /* sin almacenamiento */ }
    }
  }
  window.history.replaceState(window.history.state, "", u);
}

function SeccionJarvis() {
  // 16 nov: lo que mandó la extensión de Chrome (se toma una vez).
  const [conContexto] = useState(guardarContextoDeLaUrl);
  // 8 nov: los super usuarios ven todas las áreas y Gerencia; los leads, también las áreas que lideran.
  const [espacio, setEspacio] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("area") || null;
  });
  const r = useConsulta<S<"BotsDelArea">>(espacio ? `/jarvis/bots?area=${espacio}` : "/jarvis/bots");
  // 8 nov: el bot elegido y qué conversación está abierta (su configuración o uno de sus chats).
  const [elegido, setElegido] = useState<{ botId: string; sesion: string } | null>(() => {
    // 9 nov: la notificación de una rutina o automatización abre su chat (?bot=…&chat=…).
    if (typeof window === "undefined") return null;
    const q = new URLSearchParams(window.location.search);
    if (q.get("bot") && q.get("chat")) return { botId: q.get("bot")!, sesion: q.get("chat")! };
    return leerUltimoChat();
  });
  const [abiertos, setAbiertos] = useState<string[]>(() => (elegido ? [elegido.botId] : []));
  const [vista, setVista] = useState<VistaJarvis>(() => {
    if (typeof window === "undefined") return "CHATS";
    const v = new URLSearchParams(window.location.search).get("vista");
    return v && CLAVES_VISTA.has(v) ? (v as VistaJarvis) : "CHATS";
  });
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState<Bot | "nuevo" | null>(null);
  const [compartiendo, setCompartiendo] = useState<Bot | null>(null);
  // Un bot prestado no se configura aquí: al elegirlo se abre un chat nuevo.
  const [chatSuelto] = useState(() => crypto.randomUUID());
  if (r.error) return <ErrorCarga error={r.error} reintentar={r.recargar} />;
  if (!r.datos) return <Cargando />;
  const d = r.datos;
  const bot = d.bots.find((b) => b.id === elegido?.botId) ?? d.bots[0] ?? null;
  const inicioDe = (b: Bot) => (b.prestadoDe ? chatSuelto : sesionConfiguracion(b.id));
  const sesion = bot ? (elegido?.botId === bot.id ? elegido.sesion : inicioDe(bot)) : "";
  const abrir = (botId: string, s: string) => {
    setElegido({ botId, sesion: s });
    setAbiertos((xs) => (xs.includes(botId) ? xs : [...xs, botId]));
    sincronizarUrlJarvis({ botId, sesion: s });
  };

  if (!d.area) {
    return (
      <div className="tarjeta" style={{ padding: 24 }}>
        <p className="texto-sm">Todavía no tienes un área asignada, así que no ves bots. Pídele al ADMIN que te asigne una en «Equipo».</p>
      </div>
    );
  }
  const nombreEspacio = d.espacios.find((e) => e.clave === d.espacio)?.nombre ?? d.consumo?.nombre;
  const cambiarEspacio = (e: string) => {
    if (e === d.espacio) return;
    setEspacio(e);
    setElegido(null);
    setAbiertos([]);
    sincronizarUrlJarvis({ area: e, botId: null, sesion: null });
  };
  const abrirChat = (botId: string, s: string) => {
    setVista("CHATS");
    setElegido({ botId, sesion: s });
    setAbiertos((xs) => (xs.includes(botId) ? xs : [...xs, botId]));
    sincronizarUrlJarvis({ vista: "CHATS", botId, sesion: s });
  };
  return (
    <div className="pila" style={{ gap: 12 }}>
    <h1 className="sr-only">Jarvis</h1>
    {conContexto && <p role="status" className="texto-sm fila-suave">La página que mandaste desde Chrome quedó escrita en el mensaje: abre el chat de un bot y agrégale tu pregunta.</p>}
    {d.espacios.length > 1 && (
      <div className="pestanas" role="tablist" aria-label="Áreas de Jarvis">
        {d.espacios.map((e) => (
          <button key={e.clave} role="tab" type="button" aria-selected={e.clave === d.espacio} className={`pestana${e.clave === d.espacio ? " activa" : ""}`} onClick={() => cambiarEspacio(e.clave)}>
            {e.nombre}
          </button>
        ))}
      </div>
    )}
    <div className="pestanas" role="tablist" aria-label="Secciones de Jarvis">
      {VISTAS_JARVIS.map((v) => (
        <button key={v.clave} role="tab" type="button" aria-selected={v.clave === vista} className={`pestana${v.clave === vista ? " activa" : ""}`} onClick={() => { setVista(v.clave); sincronizarUrlJarvis({ vista: v.clave }); }}>
          {v.nombre}
        </button>
      ))}
    </div>
    {vista !== "CHATS" ? (
      <PanelJarvisAvanzado vista={vista} espacio={d.espacio} bots={d.bots} alAbrirChat={abrirChat} />
    ) : (
    <div className="jarvis">
      <aside className="jarvis-lista" aria-label={`Bots de ${nombreEspacio}`}>
        <div className="fila entre" style={{ padding: "4px 6px 10px" }}>
          <span className="jarvis-lista-titulo">Bots de {nombreEspacio}</span>
          <button className="boton-icono" aria-label="Crear un bot" title="Crear un bot" onClick={() => setEditor("nuevo")}>
            <LuPlus size={16} />
          </button>
        </div>
        {d.bots.length === 0 && <p className="texto-xs texto-muted" style={{ padding: "0 6px" }}>{d.espacio === "GERENCIA" ? "Gerencia" : "Esta área"} aún no tiene bots. Crea el primero con «+».</p>}
        {d.bots.map((b) => {
          const abierto = abiertos.includes(b.id);
          return (
            <div key={b.id} className="jarvis-grupo">
              <span className="fila" style={{ gap: 2 }}>
                <button className="jarvis-item" style={{ flex: 1 }} aria-current={bot?.id === b.id && sesion === inicioDe(b) ? "true" : undefined}
                  onClick={() => abrir(b.id, b.prestadoDe ? crypto.randomUUID() : sesionConfiguracion(b.id))} title={b.prestadoDe ? `Prestado por ${b.prestadoDe.nombre}: abre un chat` : "Configurar el bot"}>
                  <AvatarBot bot={b} tam={26} />
                  <span className="jarvis-item-nombre">{b.nombre}</span>
                  {b.prestadoDe && <span className="etiqueta etiqueta--gris" style={{ fontSize: "var(--t-xs)", padding: "1px 6px" }}>de {b.prestadoDe.nombre}</span>}
                </button>
                <button className="boton-icono" aria-expanded={abierto} aria-label={`${abierto ? "Ocultar" : "Ver"} los chats de ${b.nombre}`}
                  onClick={() => setAbiertos((xs) => (abierto ? xs.filter((x) => x !== b.id) : [...xs, b.id]))}>
                  <LuChevronDown size={15} style={{ transform: abierto ? "rotate(180deg)" : undefined, transition: "transform .15s" }} />
                </button>
              </span>
              {abierto && <ChatsDelBot bot={b} espacio={d.espacio} activa={bot?.id === b.id ? sesion : null} version={version} alAbrir={(x) => abrir(b.id, x)} alNuevo={() => abrir(b.id, crypto.randomUUID())} />}
            </div>
          );
        })}
        {d.consumo && (
          <div className="jarvis-consumo">
            <EstadoArea a={d.consumo} />
            <span className="texto-xs texto-muted">
              Hoy {usd(d.consumo.gastoDiaUsd)} de {usd(d.consumo.topeDiarioUsd)} · mes {usd(d.consumo.gastoMesUsd)} de {usd(d.consumo.topeMensualUsd)}
            </span>
          </div>
        )}
      </aside>
      <section className="jarvis-chat">
        {bot ? (
          <ChatBot
            key={`${bot.id}:${sesion}`} bot={bot} espacio={d.espacio} conectado={d.conectado} sesion={sesion} configurar={sesion === sesionConfiguracion(bot.id)}
            alCompartir={() => setCompartiendo(bot)} alEditar={() => setEditor(bot)} alCambiar={() => void r.recargar()} alNuevoChat={() => abrir(bot.id, crypto.randomUUID())} alTerminar={() => setVersion((n) => n + 1)}
          />
        ) : (
          <div className="jarvis-vacio">
            <p className="texto-sm texto-muted">Crea un bot para {d.espacio === "GERENCIA" ? "Gerencia" : nombreEspacio}: dale un nombre y cuéntale cuál es su trabajo.</p>
            <button className="boton boton--primario" onClick={() => setEditor("nuevo")}>
              <LuPlus size={14} /> Crear un bot
            </button>
          </div>
        )}
      </section>
      {compartiendo && (
        <CompartirBot bot={compartiendo} conGerencia={d.espacios.some((e) => e.clave === "GERENCIA")} alCerrar={() => setCompartiendo(null)} alCambiar={() => void r.recargar()} />
      )}
      {editor && (
        <EditorBot
          bot={editor === "nuevo" ? null : editor}
          espacio={d.espacio}
          alCerrar={() => setEditor(null)}
          alGuardar={(b) => {
            setEditor(null);
            abrir(b.id, sesionConfiguracion(b.id));
            void r.recargar();
          }}
        />
      )}
    </div>
    )}
    </div>
  );
}

/** Los chats de trabajo de un bot, debajo de su nombre (8 nov). Son del área: cualquiera los abre y los sigue. */
function ChatsDelBot({ bot, espacio, activa, version, alAbrir, alNuevo }: { bot: Bot; espacio: string | null; activa: string | null; version: number; alAbrir: (sesion: string) => void; alNuevo: () => void }) {
  const lista = useConsulta<{ datos: S<"ConversacionJarvis">[] }>(`/jarvis/bots/${bot.id}/conversaciones${espacio ? `?area=${espacio}` : ""}`);
  const avisar = useAviso();
  const { recargar } = lista;
  useEffect(() => {
    if (version) void recargar();
  }, [version, recargar]);
  const renombrar = async (c: S<"ConversacionJarvis">) => {
    const titulo = window.prompt("Nombre del chat", c.titulo)?.trim();
    if (!titulo || titulo === c.titulo) return;
    try {
      await api(`/jarvis/conversaciones/${encodeURIComponent(c.id)}`, { metodo: "PATCH", cuerpo: { titulo } });
      void recargar();
    } catch (e) {
      avisar({ titulo: "No pudimos renombrarlo", texto: e instanceof ProblemaApi ? e.titulo : undefined });
    }
  };
  const borrar = async (c: S<"ConversacionJarvis">) => {
    if (!(await confirmar(`¿Borrar el chat «${c.titulo}»? No se puede deshacer.`))) return;
    try {
      await api(`/jarvis/conversaciones/${encodeURIComponent(c.id)}`, { metodo: "DELETE" });
      if (c.id === activa) alNuevo();
      void recargar();
    } catch (e) {
      avisar({ titulo: "No pudimos borrarlo", texto: e instanceof ProblemaApi ? e.titulo : undefined });
    }
  };
  return (
    <div className="jarvis-chats" role="group" aria-label={`Chats de ${bot.nombre}`}>
      <button className="jarvis-chat-item jarvis-chat-nuevo" onClick={alNuevo}><LuMessageSquarePlus size={13} /> Nuevo chat</button>
      {lista.datos?.datos.map((c) => (
        <span key={c.id} className={`jarvis-chat-item${c.id === activa ? " activa" : ""}`}>
          <button className="jarvis-chat-abrir" onClick={() => alAbrir(c.id)} title={`${c.titulo} · ${fDiaHora(c.ultimoUso)}${c.ultimaPersona ? ` · ${c.ultimaPersona}` : ""}`}>{c.titulo}</button>
          <button className="boton-icono" aria-label={`Renombrar ${c.titulo}`} onClick={() => void renombrar(c)}><LuPencil size={12} /></button>
          <button className="boton-icono" aria-label={`Borrar ${c.titulo}`} onClick={() => void borrar(c)}><LuTrash2 size={12} /></button>
        </span>
      ))}
    </div>
  );
}

/**
 * Tanda 3 (8 nov): compartir el bot con otra área. Prestarlo: la usa sin editarla y paga su gasto (con chats, ve
 * también los de esta área). Copiarlo: le da un bot igual que ya es suyo (con chats, copia el historial).
 */
function CompartirBot({ bot, conGerencia, alCerrar, alCambiar }: { bot: Bot; conGerencia: boolean; alCerrar: () => void; alCambiar: () => void }) {
  const opciones = [...AREAS.map((a) => ({ clave: a as string, nombre: NOMBRE_AREA[a] })), ...(conGerencia ? [{ clave: "GERENCIA", nombre: "Gerencia" }] : [])];
  const [espacio, setEspacio] = useState("");
  const [modo, setModo] = useState<"PRESTAR" | "COPIAR">("PRESTAR");
  const [conChats, setConChats] = useState(false);
  const [prestamos, setPrestamos] = useState(bot.prestamos);
  const [err, setErr] = useState<string | null>(null);
  const avisar = useAviso();
  const compartir = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const r = await api<Bot>(`/jarvis/bots/${bot.id}/compartir`, { metodo: "POST", cuerpo: { espacio, modo, conChats } });
      const destino = opciones.find((o) => o.clave === espacio)?.nombre;
      avisar({ titulo: modo === "PRESTAR" ? `${bot.nombre} quedó prestado a ${destino}` : `${destino} ya tiene su copia de ${bot.nombre}` });
      if (modo === "PRESTAR") setPrestamos(r.prestamos);
      alCambiar();
      if (modo === "COPIAR") alCerrar();
    } catch (e2) {
      setErr(e2 instanceof ProblemaApi ? e2.errores[0]?.mensaje ?? e2.titulo : "No pudimos compartirlo");
    }
  };
  const quitar = async (clave: string) => {
    if (!(await confirmar("¿Dejar de prestar este bot a esa área?"))) return;
    try {
      await api(`/jarvis/bots/${bot.id}/compartir/${clave}`, { metodo: "DELETE" });
      setPrestamos((xs) => xs.filter((x) => x.clave !== clave));
      alCambiar();
    } catch (e2) {
      avisar({ titulo: "No pudimos dejar de prestarlo", texto: e2 instanceof ProblemaApi ? e2.titulo : undefined });
    }
  };
  return (
    <Modal abierto alCerrar={alCerrar} etiqueta={`Compartir ${bot.nombre}`}>
      <form className="pila" style={{ gap: 14 }} onSubmit={(e) => void compartir(e)}>
        <div className="fila" style={{ gap: 12 }}>
          <AvatarBot bot={bot} tam={40} />
          <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>Compartir {bot.nombre}</h2>
        </div>
        <div className="campo">
          <label htmlFor="compartir-area">¿Con qué área?</label>
          <select id="compartir-area" className="input" value={espacio} onChange={(e) => setEspacio(e.target.value)}>
            <option value="">Elige un área…</option>
            {opciones.map((o) => <option key={o.clave} value={o.clave}>{o.nombre}</option>)}
          </select>
        </div>
        <fieldset className="campo" style={{ border: 0, padding: 0, display: "grid", gap: 8 }}>
          <legend>Cómo</legend>
          <label className="fila" style={{ gap: 8, alignItems: "flex-start" }}>
            <input type="radio" name="modo" checked={modo === "PRESTAR"} onChange={() => setModo("PRESTAR")} />
            <span><span className="negrita">Prestarlo</span><br /><span className="texto-xs texto-muted">Lo usan tal cual, sin poder cambiarlo. Si lo ajustas, el cambio les llega. Su gasto va a su área.</span></span>
          </label>
          <label className="fila" style={{ gap: 8, alignItems: "flex-start" }}>
            <input type="radio" name="modo" checked={modo === "COPIAR"} onChange={() => setModo("COPIAR")} />
            <span><span className="negrita">Darles una copia</span><br /><span className="texto-xs texto-muted">Un bot igual que pasa a ser suyo: lo pueden cambiar sin tocar el tuyo.</span></span>
          </label>
        </fieldset>
        <label className="fila" style={{ gap: 8 }}>
          <input type="checkbox" checked={conChats} onChange={(e) => setConChats(e.target.checked)} />
          <span className="texto-sm">{modo === "PRESTAR" ? "Que vean también los chats de tu área con el bot" : "Copiar también los chats (como historial)"}</span>
        </label>
        {err && <p className="texto-xs" role="alert" style={{ color: "var(--c-alerta)" }}>{err}</p>}
        <button className="boton boton--primario boton--bloque" type="submit" disabled={!espacio}>
          <LuShare2 size={14} /> {modo === "PRESTAR" ? "Prestar" : "Copiar"}
        </button>
        {prestamos.length > 0 && (
          <div className="pila" style={{ gap: 6 }}>
            <p className="texto-xs texto-muted negrita">Prestado a</p>
            {prestamos.map((x) => (
              <span key={x.clave} className="fila entre" style={{ gap: 8 }}>
                <span className="texto-sm">{x.nombre}{x.conChats ? " · con chats" : ""}</span>
                <button type="button" className="boton boton--chico" onClick={() => void quitar(x.clave)}>Dejar de prestar</button>
              </span>
            ))}
          </div>
        )}
      </form>
    </Modal>
  );
}

function EditorBot({ bot, espacio, alCerrar, alGuardar }: { bot: Bot | null; espacio?: string | null; alCerrar: () => void; alGuardar: (b: Bot) => void }) {
  const [nombre, setNombre] = useState(bot?.nombre ?? "");
  const [color, setColor] = useState<string>(bot?.color ?? COLORES_BOT[0]);
  const [forma, setForma] = useState<Bot["forma"]>(bot?.forma ?? "CIRCULO");
  // 8 nov: los bots nuevos nacen con una mascota (se puede cambiar o quitar).
  const [personaje, setPersonaje] = useState<Bot["personaje"]>(bot ? bot.personaje ?? null : "ROBOT");
  const [instrucciones, setInstrucciones] = useState(bot?.instrucciones ?? "");
  const [err, setErr] = useState<Record<string, string>>({});
  const avisar = useAviso();
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setErr({});
    try {
      const cuerpo = { nombre, color, forma, personaje, instrucciones };
      const b = bot ? await api<Bot>(`/jarvis/bots/${bot.id}`, { metodo: "PATCH", cuerpo }) : await api<Bot>("/jarvis/bots", { metodo: "POST", cuerpo: { ...cuerpo, ...(espacio ? { espacio } : {}) } });
      avisar({ titulo: bot ? "Bot actualizado" : `${b.nombre} está listo para configurarse` });
      alGuardar(b);
    } catch (e2) {
      if (e2 instanceof ProblemaApi && e2.errores.length) setErr(Object.fromEntries(e2.errores.map((x) => [x.campo, x.mensaje])));
      else avisar({ titulo: "No pudimos guardar el bot", texto: e2 instanceof ProblemaApi ? e2.detalle ?? e2.titulo : undefined });
    }
  };
  return (
    <Modal abierto alCerrar={alCerrar} etiqueta={bot ? "Editar bot" : "Crear un bot"}>
      <form className="pila" style={{ gap: 14 }} onSubmit={(e) => void guardar(e)}>
        <div className="fila" style={{ gap: 12 }}>
          <AvatarBot bot={{ nombre: nombre || "?", color, forma, personaje }} tam={44} />
          <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>{bot ? "Editar bot" : "Crear un bot"}</h2>
        </div>
        <div className="campo">
          <label htmlFor="bot-nombre">Nombre</label>
          <div className="entrada">
            <input id="bot-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Seguimiento de clientes" maxLength={60} />
          </div>
          {err.nombre && <p className="texto-xs" style={{ color: "var(--c-alerta)" }}>{err.nombre}</p>}
        </div>
        <div className="fila" style={{ gap: 20, flexWrap: "wrap" }}>
          <fieldset className="campo" style={{ border: 0, padding: 0 }}>
            <legend>Color</legend>
            <div className="fila" style={{ gap: 6 }}>
              {COLORES_BOT.map((c) => (
                <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={color === c} className="muestra-color" style={{ background: c, outline: color === c ? `2px solid ${c}` : undefined }} onClick={() => setColor(c)} />
              ))}
            </div>
          </fieldset>
          {!personaje && (
          <fieldset className="campo" style={{ border: 0, padding: 0 }}>
            <legend>Forma</legend>
            <div className="fila" style={{ gap: 6 }}>
              {FORMAS_BOT.map((f) => (
                <button key={f} type="button" aria-label={`Forma ${f.toLowerCase()}`} aria-pressed={forma === f} className="boton boton--chico" style={forma === f ? { borderColor: color } : undefined} onClick={() => setForma(f)}>
                  <AvatarBot bot={{ nombre: " ", color, forma: f }} tam={16} />
                </button>
              ))}
            </div>
          </fieldset>
          )}
        </div>
        <fieldset className="campo" style={{ border: 0, padding: 0 }}>
          <legend>Personaje</legend>
          <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
            <button type="button" aria-label="Sin personaje (su inicial)" aria-pressed={!personaje} className="boton boton--chico" style={!personaje ? { borderColor: color } : undefined} onClick={() => setPersonaje(null)}>
              <AvatarBot bot={{ nombre: nombre || "A", color, forma }} tam={20} />
            </button>
            {(Object.keys(PERSONAJES_BOT) as PersonajeBot[]).map((k) => (
              <button key={k} type="button" aria-label={`Personaje ${k.toLowerCase()}`} aria-pressed={personaje === k} className="boton boton--chico" style={personaje === k ? { borderColor: color } : undefined} onClick={() => setPersonaje(k)}>
                <span aria-hidden style={{ fontSize: "var(--t-xl)", lineHeight: 1 }}>{PERSONAJES_BOT[k]}</span>
              </button>
            ))}
          </div>
        </fieldset>
        {!bot && (
          <p className="texto-xs texto-muted">
            Al crearlo, te hará unas preguntas para entender en qué te ayuda y con eso arma su trabajo. Después lo puedes cambiar aquí o pedírselo en el chat.
          </p>
        )}
        {bot && (
        <div className="campo">
          <label htmlFor="bot-trabajo">Su trabajo</label>
          <textarea
            id="bot-trabajo"
            className="input"
            rows={6}
            value={instrucciones}
            onChange={(e) => setInstrucciones(e.target.value)}
            placeholder="Qué hace, con qué información trabaja y qué no debe hacer. Ej.: «Cada mañana revisa mis proyectos en el portal y dime qué está atrasado»."
            maxLength={4000}
          />
          {err.instrucciones && <p className="texto-xs" style={{ color: "var(--c-alerta)" }}>{err.instrucciones}</p>}
        </div>
        )}
        <button className="boton boton--primario boton--bloque" type="submit">
          {bot ? "Guardar" : "Crear bot"}
        </button>
      </form>
    </Modal>
  );
}

interface MensajeChat {
  rol: "yo" | "bot" | "aviso";
  texto: string;
  error?: boolean;
  /** rol «aviso»: el bot reescribió su trabajo. */
  trabajo?: TrabajoNuevo & { deshecho?: boolean };
  /** 6 nov: quién lo escribió, si fue otra persona del área (las conversaciones son del área). */
  autor?: string;
  /** rol «yo»: los archivos que iban con el mensaje (las imágenes, con su miniatura). */
  adjuntos?: { nombre: string; vista?: string }[];
  /** rol «bot»: quien chatea detuvo la respuesta. */
  detenido?: boolean;
}

/** Un paso del bot mientras trabaja (eventos hermes.tool.progress); se van al llegar la respuesta. */
interface Paso { id: string; etiqueta: string; listo: boolean }
type EventoPaso = { tool?: string; label?: string; toolCallId?: string; status?: string };

/** Lo que hace cada herramienta, en palabras del equipo. */
const PASOS: [RegExp, string][] = [
  [/mi_panel/, "Revisando tu panel"],
  [/mis_proyectos/, "Buscando tus proyectos"],
  [/tareas_proyecto/, "Revisando las tareas del proyecto"],
  [/requerimientos_cliente/, "Revisando lo que falta del cliente"],
  [/proyecto/, "Leyendo el proyecto"],
  [/web_search|search_web/, "Buscando en internet"],
  [/web_extract|fetch|browse|browser/, "Leyendo una página web"],
  [/memory|memoria/, "Consultando su memoria"],
  [/read_file|file_read|search_files/, "Leyendo archivos"],
  [/write_file|patch/, "Escribiendo un archivo"],
  [/terminal|shell|execute/, "Ejecutando un comando"],
  [/skill/, "Usando una habilidad"],
  [/todo/, "Ordenando sus pendientes"],
  [/tool_describe|tool_search|list_tools/, "Revisando sus herramientas"],
  [/clarify/, "Preparando una pregunta"],
];
const etiquetaPaso = (e: EventoPaso) => PASOS.find(([r]) => r.test(e.tool ?? ""))?.[1] ?? "Usando una herramienta";

/** Lee el SSE de Hermes (formato OpenAI) y entrega cada pedazo de texto. */
type TrabajoNuevo = { anterior: string; nuevo: string };

async function leerRespuesta(cuerpo: ReadableStream<Uint8Array>, alTexto: (t: string) => void, alTrabajo: (t: TrabajoNuevo) => void, alPaso: (p: EventoPaso) => void) {
  const lector = cuerpo.getReader();
  const dec = new TextDecoder();
  let resto = "";
  let evento = "";
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    resto += dec.decode(value, { stream: true });
    const lineas = resto.split("\n");
    resto = lineas.pop() ?? "";
    for (const l of lineas) {
      if (!l.trim()) evento = "";
      if (l.startsWith("event:")) evento = l.slice(6).trim();
      if (!l.startsWith("data:")) continue;
      const dato = l.slice(5).trim();
      if (!dato || dato === "[DONE]") continue;
      if (evento === "hermes.tool.progress") {
        try {
          alPaso(JSON.parse(dato) as EventoPaso);
        } catch {
          /* paso ilegible: no se muestra */
        }
        continue;
      }
      let j: { choices?: { delta?: { content?: string } }[]; error?: { message?: string }; inoo?: { trabajo?: TrabajoNuevo } };
      try {
        j = JSON.parse(dato);
      } catch {
        continue;
      }
      if (j.error?.message) throw new Error(j.error.message);
      if (j.inoo?.trabajo) alTrabajo(j.inoo.trabajo);
      const c = j.choices?.[0]?.delta?.content;
      if (c) alTexto(c);
    }
  }
}

/**
 * Lo que Jarvis propuso en esta conversación (6 nov): nada se hace hasta que la persona lo aprueba aquí.
 * Al aprobar, el portal lo hace como ella, con sus permisos.
 */
function PropuestasJarvis({ sesion, version }: { sesion: string; version: number }) {
  const r = useConsulta<{ datos: S<"AccionJarvis">[] }>(`/me/jarvis/propuestas?conversacion=${encodeURIComponent(sesion)}`);
  const avisar = useAviso();
  const [decidiendo, setDecidiendo] = useState<string | null>(null);
  const { recargar } = r;
  useEffect(() => {
    if (version) void recargar();
  }, [version, recargar]);
  const decidir = async (a: S<"AccionJarvis">, aprobar: boolean) => {
    setDecidiendo(a.id);
    try {
      const x = await api<S<"AccionJarvis">>(`/me/jarvis/propuestas/${a.id}/decision`, { metodo: "POST", cuerpo: { aprobar } });
      avisar(x.estado === "APROBADA" ? { titulo: "Hecho" } : x.estado === "FALLIDA" ? { titulo: "No se pudo hacer", texto: x.error ?? undefined } : { titulo: "Propuesta rechazada" });
    } catch (e) {
      avisar({ titulo: "No pudimos decidir", texto: e instanceof ProblemaApi ? e.titulo : undefined });
    } finally {
      setDecidiendo(null);
      void recargar();
    }
  };
  const xs = [...(r.datos?.datos ?? [])].reverse();
  if (!xs.length) return null;
  return (
    <div className="pila" style={{ gap: 8 }} aria-label="Propuestas de Jarvis" role="region">
      {xs.map((a) => (
        <div key={a.id} className={`propuesta-jarvis propuesta-jarvis--${a.estado.toLowerCase()}`}>
          <span className="fila" style={{ gap: 8, alignItems: "flex-start" }}>
            <span aria-hidden style={{ display: "inline-flex", marginTop: 2 }}>
              {a.estado === "PENDIENTE" ? <LuHand size={15} /> : a.estado === "APROBADA" ? <LuCheck size={15} /> : a.estado === "FALLIDA" ? <LuCircleAlert size={15} /> : <LuX size={15} />}
            </span>
            <span style={{ minWidth: 0 }}>
              <span className="texto-xs texto-muted" style={{ display: "block" }}>
                {a.estado === "PENDIENTE" ? "Quiere hacer esto. Solo pasa si lo apruebas:" : a.estado === "APROBADA" ? "Hecho" : a.estado === "FALLIDA" ? "No se pudo hacer" : "Rechazado"}
              </span>
              <span className="texto-sm">{a.resumen}</span>
              {a.error && <span className="texto-xs" style={{ display: "block", color: "var(--c-alerta)" }}>{a.error}</span>}
              {a.estado === "APROBADA" && a.enlace && <Enlace a={a.enlace} className="enlace texto-xs">Ver dónde quedó</Enlace>}
            </span>
          </span>
          {a.estado === "PENDIENTE" && (
            <span className="fila" style={{ gap: 8 }}>
              <button className="boton boton--chico boton--primario" disabled={!!decidiendo} onClick={() => void decidir(a, true)}>Aprobar</button>
              <button className="boton boton--chico" disabled={!!decidiendo} onClick={() => void decidir(a, false)}>Rechazar</button>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * 8 nov: la conversación de configuración (al pulsar el bot) es donde se define para qué está programado; los chats
 * de trabajo (debajo del bot, en la lista) son para los pedidos y ahí el bot no se cambia a sí mismo.
 */
function ChatBot({ bot, espacio, conectado, sesion, configurar, alCompartir, alEditar, alCambiar, alNuevoChat, alTerminar }: {
  bot: Bot; espacio: string | null; conectado: boolean; sesion: string; configurar: boolean; alCompartir: () => void; alEditar: () => void; alCambiar: () => void; alNuevoChat: () => void; alTerminar: () => void;
}) {
  // Bot recién creado (sin trabajo): en su configuración saluda y empieza a preguntar, como Grok.
  const inicio = (): MensajeChat[] => (configurar && !bot.instrucciones.trim() ? [{ rol: "bot", texto: saludoInicial(bot.nombre) }] : []);
  const [mensajes, setMensajes] = useState<MensajeChat[]>(inicio);
  // 16 nov: si llegó una página desde Chrome, el mensaje empieza con ella.
  const [texto, setTexto] = useState(() => (configurar ? "" : tomarContexto()));
  const [enviando, setEnviando] = useState(false);
  const [feliz, setFeliz] = useState(false);
  const [pasos, setPasos] = useState<Paso[]>([]);
  const estadoAvatar: EstadoAvatarBot = enviando ? (pasos.length > 0 ? "working" : "thinking") : feliz ? "happy" : "idle";
  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([]);
  const [leyendo, setLeyendo] = useState(0);
  const corte = useRef<AbortController | null>(null);
  const selector = useRef<HTMLInputElement>(null);
  const [viendo, setViendo] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [herramientas, setHerramientas] = useState(false);
  const [paraGuardar, setParaGuardar] = useState<string | null>(null);
  // Sube al terminar cada respuesta: Jarvis pudo haber dejado una propuesta.
  const [vuelta, setVuelta] = useState(0);
  // 6 nov: las conversaciones se guardan. Los mensajes de la que está abierta.
  const miNombre = usePortal().sesion?.usuario.nombre;
  const soloLectura = configurar && !bot.puedeEditar;
  useEffect(() => {
    let vigente = true;
    api<{ datos: { rol: "PERSONA" | "BOT"; texto: string; adjuntos: string[]; autor?: string | null }[] }>(`/jarvis/conversaciones/${encodeURIComponent(sesion)}`)
      .then((c) => {
        if (vigente && c.datos.length) {
          setMensajes(c.datos.map((m) => (m.rol === "PERSONA"
            ? { rol: "yo" as const, texto: m.texto, adjuntos: m.adjuntos.map((nombre) => ({ nombre })), autor: m.autor && m.autor !== miNombre ? m.autor : undefined }
            : { rol: "bot" as const, texto: m.texto })));
        }
      })
      .catch(() => undefined); // conversación nueva: todavía no existe
    return () => {
      vigente = false;
    };
  }, [sesion, miNombre]);
  const avisar = useAviso();
  const fin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [mensajes]);

  const ultimo = (f: (m: MensajeChat) => MensajeChat) =>
    setMensajes((ms) => {
      const i = ms.map((m) => m.rol).lastIndexOf("bot");
      return ms.map((m, j) => (j === i ? f(m) : m));
    });
  const deshacer = async (i: number, t: TrabajoNuevo) => {
    try {
      await api(`/jarvis/bots/${bot.id}`, { metodo: "PATCH", cuerpo: { instrucciones: t.anterior } });
      setMensajes((ms) => ms.map((m, j) => (j === i && m.trabajo ? { ...m, trabajo: { ...m.trabajo, deshecho: true } } : m)));
      avisar({ titulo: "Volví a mi trabajo anterior" });
      alCambiar();
    } catch (e) {
      avisar({ titulo: "No pudimos deshacer el cambio", texto: e instanceof ProblemaApi ? e.titulo : undefined });
    }
  };
  const adjuntar = async (lista: FileList | null) => {
    const archivos = [...(lista ?? [])].slice(0, Math.max(0, 5 - adjuntos.length));
    if (lista && lista.length > archivos.length) avisar({ titulo: "Hasta 5 archivos por mensaje" });
    setLeyendo((n) => n + archivos.length);
    for (const f of archivos) {
      try {
        const a = await leerAdjunto(f);
        setAdjuntos((xs) => [...xs, a]);
      } catch (err) {
        avisar({ titulo: "No pudimos adjuntar el archivo", texto: (err as Error).message });
      } finally {
        setLeyendo((n) => n - 1);
      }
    }
  };
  const detener = () => corte.current?.abort();
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const mensaje = texto.trim();
    if ((!mensaje && !adjuntos.length) || enviando || leyendo) return;
    const van = adjuntos;
    setTexto("");
    setAdjuntos([]);
    setEnviando(true);
    setPasos([]);
    setMensajes((ms) => [
      ...ms,
      { rol: "yo", texto: mensaje, adjuntos: van.map((a) => ({ nombre: a.nombre, vista: "vista" in a ? a.vista : undefined })) },
      { rol: "bot", texto: "" },
    ]);
    const control = new AbortController();
    corte.current = control;
    try {
      const s = leerSesion();
      const r = await fetch(`${BASE}/jarvis/bots/${bot.id}/chat${espacio ? `?area=${espacio}` : ""}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(s ? { authorization: `Bearer ${s.token}` } : {}) },
        body: JSON.stringify({ mensaje, sesionId: sesion, archivos: van.map((a) => ("imagen" in a ? { nombre: a.nombre, imagen: a.imagen } : a)) }),
        signal: control.signal,
      });
      if (!r.ok || !r.body) {
        const p = await r.json().catch(() => ({}));
        throw new Error(p.detail ? `${p.title}. ${p.detail}` : (p.title ?? p.error?.message ?? `Error ${r.status}`));
      }
      await leerRespuesta(
        r.body,
        (t) => ultimo((m) => ({ ...m, texto: m.texto + t })),
        (trabajo) => setMensajes((ms) => [...ms, { rol: "aviso", texto: trabajo.anterior ? "Actualicé mi trabajo." : "Listo, ya tengo mi trabajo configurado.", trabajo }]),
        (p) => {
          const id = p.toolCallId ?? `${p.tool}-${Date.now()}`;
          setPasos((ps) => (p.status === "completed"
            ? ps.map((x) => (x.id === id ? { ...x, listo: true } : x))
            : ps.some((x) => x.id === id) ? ps : [...ps, { id, etiqueta: etiquetaPaso(p), listo: false }]));
        },
      );
      alCambiar();
    } catch (err) {
      if (control.signal.aborted) ultimo((m) => ({ ...m, detenido: true }));
      else ultimo((m) => ({ ...m, texto: (err as Error).message, error: true }));
    } finally {
      corte.current = null;
      setPasos([]);
      setEnviando(false);
      setFeliz(true);
      setTimeout(() => setFeliz(false), 2500);
      setVuelta((n) => n + 1);
      alTerminar();
    }
  };
  const nuevaConversacion = () => {
    setMenu(false);
    alNuevoChat();
  };
  const eliminar = async () => {
    setMenu(false);
    if (!(await confirmar(`¿Eliminar ${bot.nombre}? Tu área deja de verlo.`))) return;
    try {
      await api(`/jarvis/bots/${bot.id}`, { metodo: "DELETE" });
      avisar({ titulo: `${bot.nombre} eliminado` });
      alCambiar();
    } catch (e) {
      avisar({ titulo: "No pudimos eliminar el bot", texto: e instanceof ProblemaApi ? e.titulo : undefined });
    }
  };

  return (
    <>
      <header className="jarvis-cabecera">
        <div style={{ position: "relative" }}>
          <button className="jarvis-nombre" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <AvatarBot bot={bot} tam={30} estado={estadoAvatar} />
            <span>{bot.nombre}</span>
            <LuChevronDown size={14} />
          </button>
          {menu && (
            <div className="jarvis-menu" role="menu">
              <button role="menuitem" onClick={nuevaConversacion}>
                <LuMessageSquarePlus size={14} /> Nuevo chat
              </button>
              {bot.puedeEditar && (
                <button role="menuitem" onClick={() => { setMenu(false); alEditar(); }}>
                  <LuPencil size={14} /> Editar bot
                </button>
              )}
              {bot.puedeEditar && !bot.prestadoDe && (
                <button role="menuitem" onClick={() => { setMenu(false); setHerramientas(true); }}>
                  <LuWrench size={14} /> Skills y conectores
                </button>
              )}
              {bot.puedeEditar && (
                <button role="menuitem" onClick={() => { setMenu(false); alCompartir(); }}>
                  <LuShare2 size={14} /> Compartir con otra área
                </button>
              )}
              {bot.puedeEditar && (
                <button role="menuitem" className="jarvis-menu-peligro" onClick={() => void eliminar()}>
                  <LuTrash2 size={14} /> Eliminar bot
                </button>
              )}
            </div>
          )}
        </div>
        <span className="fila" style={{ gap: 10 }}>
          <span className={`etiqueta ${configurar ? "etiqueta--violeta" : "etiqueta--gris"}`}>{configurar ? "Configuración" : "Chat"}</span>
          <span className="texto-xs texto-muted">{bot.prestadoDe ? `Prestado por ${bot.prestadoDe.nombre} · ` : ""}Creado por {bot.creadoPor.nombre}</span>
        </span>
      </header>
      <div className="jarvis-mensajes" aria-live="polite">
        {(mensajes.length === 0 || (!bot.instrucciones.trim() && mensajes.length === 1)) && (
          <div className="jarvis-bienvenida">
            <AvatarBot bot={bot} tam={48} />
            <p className="negrita">{bot.nombre}</p>
            <p className="texto-sm texto-muted" style={{ whiteSpace: "pre-wrap" }}>
              {configurar
                ? bot.instrucciones || "Aquí defines para qué está programado: respóndele y se configura solo."
                : "Pídele lo que necesites. Para cambiar cómo trabaja, pulsa su nombre en la lista."}
            </p>
            {soloLectura && <p className="texto-xs texto-muted">Solo quien creó el bot (o su lead) lo configura. Para pedirle algo, abre un chat nuevo debajo de su nombre.</p>}
            {!conectado && <p className="texto-xs" style={{ color: "var(--c-alerta)" }}>El Jarvis de tu área todavía no está conectado: los bots no pueden responder aún.</p>}
          </div>
        )}
        {mensajes.map((m, i) =>
          m.rol === "aviso" && m.trabajo ? (
            <div key={i} className="aviso-trabajo" role="status">
              <span className="fila" style={{ gap: 6 }}>
                <LuSparkles size={14} /> {m.trabajo.deshecho ? "Deshiciste el cambio a mi trabajo." : m.texto}
              </span>
              {!m.trabajo.deshecho && (
                <span className="fila" style={{ gap: 8 }}>
                  <button className="enlace texto-xs" onClick={() => setViendo(viendo === i ? null : i)}>{viendo === i ? "Ocultar" : "Ver"}</button>
                  {m.trabajo.anterior && bot.puedeEditar && (
                    <button className="enlace texto-xs" onClick={() => void deshacer(i, m.trabajo!)}>Deshacer</button>
                  )}
                </span>
              )}
              {viendo === i && <p className="texto-xs" style={{ whiteSpace: "pre-wrap", flexBasis: "100%" }}>{m.trabajo.nuevo}</p>}
            </div>
          ) : (
            <div key={i} className={`burbuja-jarvis burbuja-jarvis--${m.rol === "yo" ? "yo" : "jarvis"}${m.error ? " burbuja-jarvis--error" : ""}`}>
              {m.autor && <span className="texto-xs negrita" style={{ display: "block", opacity: 0.8, marginBottom: 2 }}>{m.autor}</span>}
              {!!m.adjuntos?.length && (
                <span className="jarvis-adjuntos">
                  {m.adjuntos.map((a, j) => (
                    <span key={j} className="jarvis-adjunto">
                      {a.vista ? <img src={a.vista} alt="" /> : <LuPaperclip size={12} />} {a.nombre}
                    </span>
                  ))}
                </span>
              )}
              {enviando && i === mensajes.length - 1 && m.rol === "bot" && pasos.length > 0 && (
                <ul className="jarvis-pasos" aria-label="Lo que está haciendo">
                  {pasos.map((p) => (
                    <li key={p.id} className={p.listo ? "listo" : ""}>
                      {p.listo ? <LuCheck size={12} /> : <LuLoader size={12} className="girando" />} {p.etiqueta}
                    </li>
                  ))}
                </ul>
              )}
              {(m.rol === "bot" ? sinBloqueTrabajo(m.texto) : m.texto) || (enviando && i === mensajes.length - 1 ? "Pensando…" : "")}
              {m.detenido && <span className="jarvis-detenido">Detuviste la respuesta.</span>}
              {m.rol === "bot" && !m.error && !configurar && sinBloqueTrabajo(m.texto) && !(enviando && i === mensajes.length - 1) && (
                <button className="enlace texto-xs jarvis-guardar" onClick={() => setParaGuardar(sinBloqueTrabajo(m.texto))}>
                  <LuBookmarkPlus size={12} /> Guardar en biblioteca
                </button>
              )}
            </div>
          ),
        )}
        <PropuestasJarvis sesion={sesion} version={vuelta} />
        {herramientas && <HerramientasDelBot bot={bot} espacio={espacio} alCerrar={() => setHerramientas(false)} />}
        {paraGuardar !== null && <GuardarEnBiblioteca bot={bot} espacio={espacio} sesion={sesion} contenido={paraGuardar} alCerrar={() => setParaGuardar(null)} />}
        <div ref={fin} />
      </div>
      {(adjuntos.length > 0 || leyendo > 0) && (
        <div className="jarvis-adjuntos jarvis-adjuntos--por-enviar">
          {adjuntos.map((a, j) => (
            <span key={j} className="jarvis-adjunto">
              {"vista" in a ? <img src={a.vista} alt="" /> : <LuPaperclip size={12} />} {a.nombre}
              <button type="button" className="enlace" aria-label={`Quitar ${a.nombre}`} onClick={() => setAdjuntos((xs) => xs.filter((_, k) => k !== j))}>
                <LuX size={12} />
              </button>
            </span>
          ))}
          {leyendo > 0 && <span className="jarvis-adjunto"><LuLoader size={12} className="girando" /> Leyendo…</span>}
        </div>
      )}
      <form className="jarvis-escribir jarvis-borde-ia" onSubmit={(e) => void enviar(e)}>
        <input
          ref={selector} type="file" multiple hidden accept={ACEPTA_ADJUNTOS}
          onChange={(e) => { void adjuntar(e.target.files); e.target.value = ""; }}
        />
        <button className="boton" type="button" aria-label="Adjuntar archivos" title="Texto, CSV, PDF, Word o imágenes" disabled={enviando || adjuntos.length >= 5} onClick={() => selector.current?.click()}>
          <LuPaperclip size={14} />
        </button>
        <div className="entrada" style={{ flex: 1 }}>
          <input aria-label={`Mensaje para ${bot.nombre}`} placeholder={soloLectura ? "Solo quien creó el bot lo configura" : configurar ? `Cuéntale a ${bot.nombre} cómo debe trabajar…` : `Pídele algo a ${bot.nombre}…`} value={texto} onChange={(e) => setTexto(e.target.value)} disabled={enviando || soloLectura} />
        </div>
        {enviando ? (
          <button className="boton" type="button" onClick={detener} aria-label="Detener respuesta" title="Detener">
            <LuSquare size={14} />
          </button>
        ) : (
          <button className="boton boton--primario" type="submit" disabled={leyendo > 0 || (!texto.trim() && !adjuntos.length)} aria-label="Enviar">
            <LuSend size={14} />
          </button>
        )}
      </form>
    </>
  );
}
