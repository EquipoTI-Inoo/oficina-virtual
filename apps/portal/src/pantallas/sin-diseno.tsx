"use client";
/**
 * Pantallas que el contrato necesita pero que no tienen frame en Figma (arquitectura §8, «Pantallas que
 * faltan»). Reutilizan los componentes y tokens del resto del portal; ver docs/diseno.md antes de
 * tomarlas como diseño final.
 */
import { useRef, useState, type FormEvent } from "react";
import { LuCheck, LuChevronLeft, LuChevronRight, LuPaperclip, LuPencil, LuPlus, LuSparkles, LuTriangleAlert, LuUpload, LuX } from "react-icons/lu";
import { api, CLIENTE_DEMO, clienteActivo, Enlace, fCorta, fDiaHora, fMesAnio, PERIODO_PORTAL, ProblemaApi, useConsulta, type S, rolCliente } from "../base";
import { Aviso, Barra, Cabecera, Cargando, ErrorCarga, Estructura, Etiqueta, EtiquetaPieza, Modal, useAviso, usePortal } from "../componentes";
import { LIMITE_TEXTO_LARGO, respuestaVacia } from "../dominio/requerimientos";
import { FORMATOS_PERMITIDOS, MIME_ARCHIVO, mimeDeArchivo } from "../dominio/archivos-permitidos";
import { CamposFormulario, Contador, subidaDeCliente } from "./requerimientos";
import { JarvisPorArea } from "./jarvis";

const usd = (n: number) => `US$ ${n.toFixed(2).replace(".", ",")}`;
const errores = (x: unknown) => Object.fromEntries((x as ProblemaApi).errores.map((e) => [e.campo, e.mensaje]));

function Ayuda({ error, texto }: { error?: string; texto?: string }) {
  if (!error && !texto) return null;
  return (
    <span className="ayuda-campo" role={error ? "alert" : undefined} style={error ? { color: "var(--c-alerta)" } : undefined}>
      {error || texto}
    </span>
  );
}

/** Selector con el mismo aspecto que los filtros de la bandeja de producción. */
function Selector({ etiqueta, valor, alCambiar, opciones }: { etiqueta: string; valor: string; alCambiar: (v: string) => void; opciones: [string, string][] }) {
  return (
    <label className="boton" style={{ position: "relative" }}>
      <select aria-label={etiqueta} value={valor} onChange={(e) => alCambiar(e.target.value)} style={{ appearance: "none", border: 0, background: "none", fontWeight: 600, outline: "none", cursor: "pointer" }}>
        {opciones.map(([v, t]) => (
          <option key={v} value={v}>{t}</option>
        ))}
      </select>
    </label>
  );
}

// ═════════════════════════════════════════════ Cliente · Biblioteca (PMD-01)

export function PantallaBiblioteca() {
  return (
    <Estructura espacio="cliente" migas="Biblioteca">
      <Biblioteca />
    </Estructura>
  );
}

const TIPO_PIEZA: Record<string, string> = { COPY: "Pieza para redes", CARRUSEL: "Carrusel", ESTATICO: "Pieza estática", GUION: "Guion de reel", BLOG: "Artículo de blog", ANUNCIO: "Anuncio" };

function Biblioteca() {
  const avisar = useAviso();
  const { sesion } = usePortal();
  const [origen, setOrigen] = useState("");
  const [tipo, setTipo] = useState("");
  const [derechos, setDerechos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  const id = clienteActivo();
  const camino = `/clientes/${id}/biblioteca-paid?${origen ? `origen=${origen}&` : ""}${tipo ? `tipo=${tipo}` : ""}`;
  const { datos: d, error: errorCarga, recargar } = useConsulta<{ datos: S<"ItemBiblioteca">[] }>(camino);
  const puedeSubir = rolCliente(sesion) !== "LECTOR";

  const subir = async (lista: FileList | null) => {
    const archivos = Array.from(lista ?? []);
    if (!archivos.length) return;
    if (!derechos) {
      setError("Marca la declaración de derechos antes de subir.");
      return;
    }
    setError(null);
    setSubiendo(true);
    let subidos = 0;
    try {
      for (const f of archivos) {
        const r = await api<{ archivo: { id: string }; subida: { url: string; headers: Record<string, string> } }>(`/clientes/${id}/archivos`, {
          metodo: "POST",
          cuerpo: { nombre: f.name, mime: f.type, bytes: f.size, uso: "BIBLIOTECA", declaraDerechos: true },
          idempotente: true,
        });
        await fetch(r.subida.url, { method: "PUT", headers: r.subida.headers, body: f });
        await api(`/archivos/${r.archivo.id}/confirmar`, { metodo: "POST", cuerpo: {} });
        subidos++;
      }
      avisar({
        titulo: subidos === 1 ? "Archivo agregado" : `${subidos} archivos agregados`,
        texto: subidos === 1 ? `${archivos[0].name} ya está en tu biblioteca.` : "Ya están en tu biblioteca.",
      });
      void recargar();
    } catch (e) {
      setError((e as ProblemaApi).titulo);
      if (subidos > 0) void recargar();
    } finally {
      setSubiendo(false);
      if (archivo.current) archivo.current.value = "";
    }
  };

  return (
    <>
      <Cabecera titulo="Biblioteca" bajada="Piezas aprobadas que podemos usar en anuncios y el material que compartiste con nosotros." />
      <div className="con-lateral">
        <div className="pila">
          <div className="fila" style={{ gap: 10, flexWrap: "wrap" }}>
            <Selector etiqueta="Origen" valor={origen} alCambiar={setOrigen} opciones={[["", "Todo"], ["PIEZA", "Piezas aprobadas"], ["ARCHIVO_CLIENTE", "Tu contenido"]]} />
            <Selector etiqueta="Tipo" valor={tipo} alCambiar={setTipo} opciones={[["", "Todos los formatos"], ...Object.entries(TIPO_PIEZA).filter(([k]) => k !== "BLOG" && k !== "GUION")]} />
            {d && <span className="texto-xs texto-muted" style={{ marginLeft: "auto" }}>{d.datos.length} elementos</span>}
          </div>
          {errorCarga ? (
            <ErrorCarga error={errorCarga} reintentar={recargar} />
          ) : !d ? (
            <Cargando />
          ) : d.datos.length === 0 ? (
            <div className="tarjeta vacio">No hay elementos con esos filtros.</div>
          ) : (
            <div className="grid-3">
              {d.datos.map((x) => (
                <article key={x.id} className="tarjeta" style={{ padding: 12, display: "grid", gap: 10, alignContent: "start" }}>
                  <div style={{ height: 120, borderRadius: 12, background: x.miniaturaUrl ? `center/cover url(${x.miniaturaUrl})` : "var(--c-crema)" }} role="img" aria-label={x.titulo} />
                  <div className="fila entre">
                    <Etiqueta tono={x.origen === "PIEZA" ? "verde" : "violeta"}>{x.origen === "PIEZA" ? "Pieza aprobada" : "Tu contenido"}</Etiqueta>
                    {x.aprobadoEn && <span className="texto-xs texto-muted">{fCorta(x.aprobadoEn)}</span>}
                  </div>
                  <p className="negrita" style={{ fontSize: "var(--t-sm)" }}>{x.titulo}</p>
                  <p className="texto-xs texto-muted">{x.tipo ? TIPO_PIEZA[x.tipo] ?? x.tipo : "Archivo"}</p>
                  {(x.etiquetas ?? []).length > 0 && (
                    <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
                      {x.etiquetas!.map((e) => (
                        <span key={e} className="etiqueta etiqueta--sin-punto" style={{ background: "var(--c-fondo)" }}>{e}</span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
        <aside className="pila">
          <div className="tarjeta" style={{ padding: "22px 18px", display: "grid", gap: 14 }}>
            <h2 className="tarjeta-titulo">Agregar a tu biblioteca</h2>
            {puedeSubir ? (
              <>
                <label className="casilla" style={{ alignItems: "flex-start", fontSize: "var(--t-xs)", lineHeight: 1.6 }}>
                  <input type="checkbox" checked={derechos} onChange={(e) => setDerechos(e.target.checked)} style={{ marginTop: 3 }} />
                  Declaro que tengo los derechos de uso de este material y autorizo a Inoo a usarlo en contenidos y anuncios de la marca. *
                </label>
                <div className="zona-carga" role="button" tabIndex={0} aria-disabled={subiendo} onClick={() => archivo.current?.click()} onKeyDown={(e) => e.key === "Enter" && archivo.current?.click()} style={{ padding: 24 }}>
                  <LuUpload size={18} />
                  <strong className="texto-primario" style={{ fontSize: "var(--t-xs)" }}>{subiendo ? "Subiendo…" : "Selecciona una foto o video"}</strong>
                  <span style={{ fontSize: "var(--t-xs)" }}>JPG, PNG o MP4 · Máximo 100 MB</span>
                  <input ref={archivo} type="file" multiple hidden accept=".jpg,.jpeg,.png,.mp4" onChange={(e) => void subir(e.target.files)} />
                </div>
                <Ayuda error={error ?? undefined} />
              </>
            ) : (
              <p className="texto-xs texto-muted">Tu usuario es de solo lectura. Pide a la persona administradora de la cuenta que agregue el material.</p>
            )}
          </div>
          <Aviso icono={<LuCheck size={16} />} titulo="¿Qué aparece aquí?">
            Las piezas que aprobaste y que sirven para anuncios, y las fotos o videos que nos compartiste con tu declaración de derechos.
          </Aviso>
        </aside>
      </div>
    </>
  );
}

// ═════════════════════════════════════════════ Cliente · Usuarios y avisos (POR-01, INO-04)

// ═════════════════════════════════════════════ Equipo · Calendarios (CU-02, MKT-02)

export function PantallaCalendarioEquipo() {
  return (
    <Estructura espacio="equipo" migas="Planes de contenido">
      <CalendarioEquipo />
    </Estructura>
  );
}

const ESTADO_CAL: Record<string, [string, "ambar" | "azul" | "verde"]> = {
  PROPUESTO: ["Propuesta por revisar", "ambar"],
  CAMBIOS_SOLICITADOS: ["El agente está ajustando", "azul"],
  APROBADO_PLAN: ["Plan aprobado", "verde"],
};

function moverPeriodo(p: string, d: number) {
  const [a, m] = p.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 + d, 1));
  return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;
}

function CalendarioEquipo() {
  const avisar = useAviso();
  const clientes = useConsulta<{ datos: S<"ClienteResumen">[] }>("/clientes");
  const [elegido, setClienteId] = useState<string | null>(null);
  const clienteId = elegido ?? clientes.datos?.datos[0]?.id ?? "";
  const [periodo, setPeriodo] = useState(moverPeriodo(PERIODO_PORTAL, 1));
  const cal = useConsulta<S<"Calendario">>(clienteId ? `/clientes/${clienteId}/calendario/${periodo}` : null);
  const [cambios, setCambios] = useState(false);
  const [comentario, setComentario] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const decidir = async (accion: "aprobar" | "solicitar-cambios") => {
    if (!cal.datos) return;
    setErr(null);
    try {
      await api(`/clientes/${clienteId}/calendario/${periodo}/${accion}`, { metodo: "POST", cuerpo: { version: cal.datos.version, comentario: accion === "aprobar" ? undefined : comentario }, idempotente: true });
      avisar(accion === "aprobar" ? { titulo: "Plan aprobado", texto: "El Jefe de Marketing reparte las tareas a los agentes." } : { titulo: "Cambios enviados", texto: "El agente preparará una nueva versión." });
      setCambios(false);
      setComentario("");
      void cal.recargar();
    } catch (x) {
      setErr((x as ProblemaApi).errores[0]?.mensaje ?? (x as ProblemaApi).titulo);
    }
  };

  const d = cal.datos;
  const [et, tono] = d ? ESTADO_CAL[d.estado] : ["", "verde" as const];
  return (
    <>
      <Cabecera titulo="Planes de contenido" bajada="Revisa la propuesta mensual del Jefe de Marketing antes de que los agentes produzcan." accion={<Enlace a="/equipo/calendario" className="boton">← Mi calendario</Enlace>} />
      <div className="fila" style={{ gap: 10, flexWrap: "wrap", marginBottom: 20 }}>
        <Selector etiqueta="Cliente" valor={clienteId} alCambiar={setClienteId} opciones={(clientes.datos?.datos ?? []).map((c) => [c.id, c.nombre] as [string, string])} />
        <div className="fila" style={{ gap: 4 }}>
          <button className="boton" aria-label="Mes anterior" onClick={() => setPeriodo(moverPeriodo(periodo, -1))}>
            <LuChevronLeft size={16} />
          </button>
          <span className="boton" style={{ minWidth: 150, justifyContent: "center" }}>{fMesAnio(periodo)}</span>
          <button className="boton" aria-label="Mes siguiente" onClick={() => setPeriodo(moverPeriodo(periodo, 1))}>
            <LuChevronRight size={16} />
          </button>
        </div>
      </div>
      {cal.error ? (
        <ErrorCarga error={cal.error} reintentar={cal.recargar} />
      ) : !d ? (
        <Cargando />
      ) : d.entradas.length === 0 ? (
        <div className="tarjeta vacio">
          <p className="negrita" style={{ color: "var(--c-tinta)" }}>Sin propuesta para {fMesAnio(periodo).toLowerCase()}</p>
          <p className="texto-sm">El Jefe de Marketing la genera cuando confirmas el brief del cliente.</p>
        </div>
      ) : (
        <>
          <div className="tarjeta fila" style={{ padding: "20px 18px", gap: 16, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 260px" }}>
              <div className="fila" style={{ gap: 10 }}>
                <Etiqueta tono={tono}>{et}</Etiqueta>
                <span className="texto-xs texto-muted">Versión {d.version} · {d.entradas.length} publicaciones</span>
              </div>
              {d.resumen && <p className="texto-sm" style={{ marginTop: 10 }}>{d.resumen}</p>}
              {d.aprobadoPor && d.aprobadoEn && <p className="texto-xs texto-muted" style={{ marginTop: 6 }}>Aprobado por {d.aprobadoPor.nombre} el {fCorta(d.aprobadoEn)}</p>}
            </div>
            {d.estado === "PROPUESTO" && (
              <div className="fila" style={{ gap: 10 }}>
                <button className="boton" onClick={() => setCambios(true)}>
                  <LuPencil size={16} /> Pedir cambios
                </button>
                <button className="boton boton--primario" onClick={() => void decidir("aprobar")}>
                  <LuCheck size={16} /> Aprobar plan
                </button>
              </div>
            )}
          </div>
          {err && !cambios && <div style={{ marginTop: 12 }}><Aviso tono="alerta" icono={<LuTriangleAlert size={16} />}>{err}</Aviso></div>}
          <div className="tarjeta seccion" style={{ padding: "18px 14px" }}>
            <div className="tabla-envoltura">
              <table className="tabla tabla--tarjetas" style={{ fontSize: "var(--t-xs)" }}>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Publicación</th>
                    <th>Estado</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {d.entradas.map((p) => (
                    <tr key={p.id} style={{ cursor: "default" }}>
                      <td className="texto-muted">{p.fechaProgramada ? fCorta(p.fechaProgramada) : "—"}</td>
                      <td>
                        <p className="negrita">{p.titulo}</p>
                        <p className="texto-xs texto-muted" style={{ marginTop: 4 }}>{(p as { formato?: string }).formato} · {p.canal}</p>
                      </td>
                      <td>
                        <EtiquetaPieza p={p} />
                      </td>
                      <td>
                        <Enlace a={`/equipo/piezas/${p.id}`} className="enlace" style={{ fontSize: "var(--t-xs)" }}>
                          Abrir
                        </Enlace>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <Modal abierto={cambios} alCerrar={() => setCambios(false)} etiqueta="Pedir cambios al plan">
        <div style={{ display: "grid", gap: 14 }}>
          <h2 style={{ fontSize: "var(--t-2xl)", fontWeight: 600 }}>Pedir cambios al plan</h2>
          <div className="campo">
            <label htmlFor="cal-comentario">¿Qué debe ajustar el agente?</label>
            <div className="entrada">
              <textarea id="cal-comentario" value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Ej. Agrega un estático para el Día de la Canción Criolla." />
            </div>
            <Ayuda error={err ?? undefined} />
          </div>
          <button className="boton boton--primario" onClick={() => void decidir("solicitar-cambios")}>
            Enviar cambios
          </button>
        </div>
      </Modal>
    </>
  );
}

// ═════════════════════════════════════════════ Equipo · Costos de IA (ADM-01)

export function PantallaCostosIa() {
  return (
    <Estructura espacio="equipo" migas="Costos de IA">
      <CostosIa />
    </Estructura>
  );
}

const ESTADO_EJECUCION: Record<string, [string, "verde" | "ambar" | "azul" | "gris"]> = {
  OK: ["Completada", "verde"], ERROR: ["Error", "ambar"], EN_CURSO: ["En curso", "azul"], CANCELADA: ["Cancelada", "gris"],
};

function CostosIa() {
  const [estado, setEstado] = useState("");
  const costos = useConsulta<S<"ReporteCostos">>(`/panel/costos-ia?periodo=${PERIODO_PORTAL}`);
  const ejec = useConsulta<{ datos: S<"Ejecucion">[] }>(`/panel/ejecuciones${estado ? `?estado=${estado}` : ""}`);
  if (costos.error?.status === 403) {
    return (
      <>
        <Cabecera titulo="Costos de IA" />
        <Aviso icono={<LuTriangleAlert size={18} />} titulo="Solo para administración">
          El detalle por modelo y las ejecuciones los ve el rol ADMIN. El consumo por cliente está en <Enlace a="/equipo/clientes" className="enlace">Clientes</Enlace>.
        </Aviso>
      </>
    );
  }
  if (costos.error) return <ErrorCarga error={costos.error} reintentar={costos.recargar} />;
  if (!costos.datos) return <Cargando />;
  const r = costos.datos;
  const enAlerta = r.clientes.filter((c) => c.pctLimite >= 80).length;
  const conError = ejec.datos?.datos.filter((x) => x.estado === "ERROR").length ?? 0;
  return (
    <>
      <Cabecera titulo="Costos de IA" bajada={`Consumo de ${fMesAnio(r.periodo).toLowerCase()} por cliente y por modelo. Alerta desde el 80 % del límite.`} />
      <div className="grid-4">
        <div className="tarjeta kpi">
          <div className="kpi-cab">Gasto del mes</div>
          <div className="kpi-valor">{usd(r.totalUsd)}</div>
          <div className="kpi-pie">{r.clientes.length} clientes</div>
        </div>
        <div className="tarjeta kpi kpi--destacado">
          <div className="kpi-cab">Clientes en alerta</div>
          <div className="kpi-valor">{enAlerta}</div>
          <div className="kpi-pie">80 % o más de su límite</div>
        </div>
        <div className="tarjeta kpi">
          <div className="kpi-cab">Ejecuciones</div>
          <div className="kpi-valor">{ejec.datos?.datos.length ?? "—"}</div>
          <div className="kpi-pie">Registradas por n8n</div>
        </div>
        <div className="tarjeta kpi">
          <div className="kpi-cab">Con error</div>
          <div className="kpi-valor" style={conError ? { color: "var(--c-alerta)" } : undefined}>{conError}</div>
          <div className="kpi-pie">Revisar en n8n</div>
        </div>
      </div>
      <JarvisPorArea />
      <div className="tarjeta seccion" style={{ padding: "22px 18px" }}>
        <h2 className="tarjeta-titulo" style={{ marginBottom: 16 }}>Por cliente</h2>
        <div className="tabla-envoltura">
          <table className="tabla tabla--tarjetas" style={{ fontSize: "var(--t-xs)" }}>
            <thead>
              <tr>
                <th>Cliente</th>
                <th style={{ width: 220 }}>Gasto / límite</th>
                <th>Modelos</th>
              </tr>
            </thead>
            <tbody>
              {r.clientes.map((c) => (
                <tr key={c.clienteId} style={{ cursor: "default" }}>
                  <td className="negrita">{c.nombre}</td>
                  <td>
                    <p className="negrita" style={{ fontSize: "var(--t-xs)" }}>
                      {usd(c.gastoUsd)} / {usd(c.limiteUsd)} · {String(c.pctLimite).replace(".", ",")} %
                    </p>
                    <div style={{ marginTop: 6 }}>
                      <Barra pct={c.pctLimite} tono={c.pctLimite >= 80 ? "ambar" : undefined} />
                    </div>
                  </td>
                  <td>
                    <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
                      {c.porModelo.map((m) => (
                        <span key={m.modelo} className="etiqueta etiqueta--sin-punto" style={{ background: "var(--c-fondo)" }}>
                          {m.modelo} · {usd(m.costoUsd ?? 0)}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="tarjeta seccion" style={{ padding: "22px 18px" }}>
        <div className="fila entre" style={{ marginBottom: 16 }}>
          <h2 className="tarjeta-titulo">Ejecuciones de agentes</h2>
          <Selector etiqueta="Estado de la ejecución" valor={estado} alCambiar={setEstado} opciones={[["", "Todas"], ["OK", "Completadas"], ["ERROR", "Con error"], ["EN_CURSO", "En curso"]]} />
        </div>
        {!ejec.datos ? (
          <Cargando />
        ) : (
          <div className="tabla-envoltura">
            <table className="tabla tabla--tarjetas" style={{ fontSize: "var(--t-xs)" }}>
              <thead>
                <tr>
                  <th>Inicio</th>
                  <th>Cliente</th>
                  <th>Agente</th>
                  <th>Estado</th>
                  <th>Costo</th>
                </tr>
              </thead>
              <tbody>
                {ejec.datos.datos.map((x) => {
                  const [t, tn] = ESTADO_EJECUCION[x.estado];
                  return (
                    <tr key={x.id} style={{ cursor: "default" }}>
                      <td className="texto-muted">{fDiaHora(x.iniciadoEn)}</td>
                      <td>{x.clienteNombre}</td>
                      <td>
                        <p className="negrita">{x.agente}</p>
                        {x.error && <p className="texto-xs" style={{ color: "var(--c-alerta)", marginTop: 4 }}>{x.error}</p>}
                      </td>
                      <td>
                        <Etiqueta tono={tn}>{t}</Etiqueta>
                      </td>
                      <td>{usd(x.costoUsd ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// ═════════════════════════════════════════════ Equipo · Alta de cliente y edición de ficha

const CANALES = ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "TIKTOK", "YOUTUBE", "BLOG", "WEB"] as const;

export function NuevoCliente({ abierto, alCerrar, alCrear }: { abierto: boolean; alCerrar: () => void; alCrear: (id: string) => void }) {
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [nombre, setNombre] = useState("");
  const [limite, setLimite] = useState("25");
  const [canales, setCanales] = useState<string[]>(["INSTAGRAM"]);
  const [contacto, setContacto] = useState({ nombre: "", email: "", cargo: "" });
  const [aniversario, setAniversario] = useState("");
  const [carpeta, setCarpeta] = useState("");
  // Ingreso de cliente (antes, el formulario de Monday que llenaba Comercial): preguntas con caminos según el servicio.
  const { datos: formulario } = useConsulta<{ campos: S<"CampoFormulario">[] }>(abierto ? "/formularios/ingreso-cliente" : null);
  const [ingreso, setIngreso] = useState<Record<string, unknown>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  // 9 nov: todo lo que impide crear el cliente se ve junto al botón (antes, un error en un campo lejano parecía «no pasa nada»).
  const [motivos, setMotivos] = useState<string[]>([]);
  const [creando, setCreando] = useState(false);
  // 6 nov: lo marcado en «Servicios contratados» se crea como proyecto; alguien de Inoo tiene que llevarlo.
  const [responsableProyectos, setResponsableProyectos] = useState("");
  const [personalizados, setPersonalizados] = useState(false);
  const equipo = useConsulta<{ datos: S<"PersonaEquipo">[] }>(abierto ? "/panel/equipo" : null);
  const marcados = Array.isArray(ingreso.servicios) ? (ingreso.servicios as string[]) : [];
  const conProyecto = marcados.filter((x) => x !== "SEO");
  const avisarAlta = useAviso();
  // Fase 17: desde la transcripción de la venta se completa el formulario; Comercial lo revisa antes de crear.
  const [transcripcion, setTranscripcion] = useState("");
  // 20 nov: archivos del traspaso. El cliente todavía no existe: se suben apenas se crea y quedan en su ingreso.
  const [archivosTraspaso, setArchivosTraspaso] = useState<File[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const completar = async () => {
    setLeyendo(true);
    setAviso(null);
    setErr({});
    try {
      const { propuesta: x, conIa } = await api<{ propuesta: S<"PropuestaAltaCliente">; conIa: boolean }>("/clientes/propuesta-desde-transcripcion", { metodo: "POST", cuerpo: { transcripcion } });
      if (x.nombre) setNombre(x.nombre);
      setContacto((c) => ({ nombre: x.contacto.nombre ?? c.nombre, email: x.contacto.email ?? c.email, cargo: x.contacto.cargo ?? c.cargo }));
      const resumen = [x.ingreso.resumen, x.alcance ? `Alcance prometido: ${x.alcance}` : null].filter(Boolean).join("\n\n");
      setIngreso((r) => ({
        ...r,
        ...(x.ingreso.rubro ? { rubro: x.ingreso.rubro } : {}),
        ...(x.ingreso.servicios.length ? { servicios: x.ingreso.servicios } : {}),
        ...(x.ingreso.objetivos ? { objetivos: x.ingreso.objetivos } : {}),
        ...(x.ingreso.tipoWeb ? { tipoWeb: x.ingreso.tipoWeb } : {}),
        ...(x.ingreso.cantidadProductos ? { cantidadProductos: x.ingreso.cantidadProductos } : {}),
        ...(resumen ? { resumen } : {}),
        transcripcion: transcripcion.slice(0, LIMITE_TEXTO_LARGO),
      }));
      setAviso(conIa ? "Completamos lo que se dijo en la reunión. Revísalo antes de crear el cliente." : "Completamos un borrador básico (la IA no estaba disponible). Revísalo antes de crear el cliente.");
    } catch (x) {
      const p = x as ProblemaApi;
      setErr(p.errores?.length ? errores(x) : { transcripcion: p.titulo });
    } finally {
      setLeyendo(false);
    }
  };
  const erroresIngreso = Object.fromEntries(Object.entries(err).filter(([k]) => k.startsWith("ingreso.")).map(([k, v]) => [k.slice(8), v]));
  const crear = async (e: FormEvent) => {
    e.preventDefault();
    if (creando) return;
    setErr({});
    setMotivos([]);
    setCreando(true);
    try {
      const c = await api<S<"Cliente">>("/clientes", {
        metodo: "POST",
        cuerpo: {
          nombre, limiteGastoIaUsd: Number(limite), canales, fechaAniversario: aniversario || undefined, driveUrl: carpeta.trim() || undefined,
          ingreso: formulario ? Object.fromEntries(Object.entries(ingreso).filter(([, v]) => !respuestaVacia(v))) : undefined,
          responsableProyectosId: conProyecto.length && responsableProyectos ? responsableProyectos : undefined,
          responsableOperativoId: responsableProyectos || undefined,
          proyectosPersonalizados: conProyecto.length && personalizados ? true : undefined,
          contacto: contacto.nombre || contacto.email ? { nombre: contacto.nombre, email: contacto.email, cargo: contacto.cargo || undefined } : undefined,
        },
        idempotente: true,
      });
      const pendientes = await subirTraspaso(c.id, archivosTraspaso, Object.fromEntries(Object.entries(ingreso).filter(([, v]) => !respuestaVacia(v))));
      if (pendientes.length) {
        avisarAlta({ titulo: `${pendientes.length === 1 ? "Un archivo no se subió" : `${pendientes.length} archivos no se subieron`}`, texto: `${pendientes.join(", ")}. Súbelos desde la ficha del cliente, en «Ingreso del cliente».` });
      }
      const creados = (c as { proyectosCreados?: number }).proyectosCreados ?? 0;
      const sin = (c as { sinProyecto?: string[] }).sinProyecto ?? [];
      if (creados || sin.length) {
        avisarAlta({
          titulo: creados ? `Cliente creado con ${creados} ${creados === 1 ? "proyecto" : "proyectos"}` : "Cliente creado",
          texto: sin.length ? `${sin.join(", ")} todavía no tiene proyecto en el catálogo: anótalo en la ficha.` : "Ya aparecen en Proyectos.",
        });
      }
      setNombre("");
      setContacto({ nombre: "", email: "", cargo: "" });
      setIngreso({});
      setResponsableProyectos("");
      setPaso(1);
      alCrear(c.id);
    } catch (x) {
      const p = x as ProblemaApi;
      const mapa = p.errores?.length ? errores(x) : { nombre: p.titulo };
      setErr(mapa);
      setMotivos(p.errores?.length ? p.errores.map((y) => y.mensaje) : [[p.titulo, p.detalle].filter(Boolean).join(". ") || "No pudimos crear el cliente"]);
      const campos = Object.keys(mapa);
      if (campos.some((k) => k === "nombre" || k.startsWith("contacto.") || k === "driveUrl")) setPaso(1);
      else if (campos.some((k) => k.startsWith("ingreso."))) setPaso(2);
      else setPaso(3);
    } finally {
      setCreando(false);
    }
  };
  const cerrarModal = () => {
    setPaso(1);
    alCerrar();
  };
  const irAPaso = (destino: 1 | 2 | 3) => {
    if (destino > 1 && nombre.trim().length < 2) {
      setErr((prev) => ({ ...prev, nombre: "Escribe el nombre de la marca" }));
      setPaso(1);
      return;
    }
    setPaso(destino);
  };
  return (
    <Modal abierto={abierto} alCerrar={cerrarModal} etiqueta="Nuevo cliente">
      <form onSubmit={crear} noValidate style={{ display: "grid", gap: 14 }}>
        <h2 style={{ fontSize: "var(--t-2xl)", fontWeight: 600 }}>Nuevo cliente</h2>
        <nav className="pasos-wizard" aria-label="Pasos para crear cliente">
          {([
            [1, "1. Marca y contacto"],
            [2, "2. Ingreso y archivos"],
            [3, "3. Equipo y proyectos"],
          ] as const).map(([n, etiqueta]) => (
            <button
              key={n}
              type="button"
              className={`paso-wizard${paso === n ? " activo" : ""}`}
              aria-current={paso === n ? "step" : undefined}
              onClick={() => irAPaso(n)}
            >
              {etiqueta}
            </button>
          ))}
        </nav>
        {paso === 1 && (
          <>
            <p className="texto-xs texto-muted">Al crearlo, n8n prepara su carpeta en Drive. Si indicas su responsable, le enviamos el acceso al portal. Luego contrata sus servicios desde la ficha.</p>
            <details className="desde-transcripcion">
              <summary><LuSparkles size={14} /> Completar desde la transcripción de la venta</summary>
              <div className="campo">
                <label htmlFor="nc-transcripcion">Transcripción de la reunión</label>
                <div className="entrada">
                  <textarea id="nc-transcripcion" rows={5} value={transcripcion} placeholder="Pega lo que se dijo en la reunión de venta (Meet, Zoom…)" onChange={(e) => setTranscripcion(e.target.value)} aria-invalid={!!err.transcripcion} />
                </div>
                <Contador largo={transcripcion.length} max={LIMITE_TEXTO_LARGO} />
                <Ayuda error={err.transcripcion} texto="Llenamos la marca, el responsable, el ingreso y el alcance prometido. Nada se guarda hasta que crees el cliente." />
              </div>
              <button type="button" className="boton" disabled={leyendo || transcripcion.trim().length < 120} onClick={() => void completar()}>
                <LuSparkles size={14} /> {leyendo ? "Leyendo la reunión…" : "Completar el formulario"}
              </button>
              {aviso && <p className="texto-xs" role="status" style={{ color: "var(--c-exito)" }}>{aviso}</p>}
            </details>
            <div className="campo">
              <label htmlFor="nc-nombre">Nombre de la marca</label>
              <div className="entrada">
                <input id="nc-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-invalid={!!err.nombre} />
              </div>
              <Ayuda error={err.nombre} />
            </div>
            <div className="campo">
              <label htmlFor="nc-contacto-nombre">Responsable del cliente</label>
              <div className="entrada">
                <input id="nc-contacto-nombre" placeholder="Nombre" value={contacto.nombre} onChange={(e) => setContacto({ ...contacto, nombre: e.target.value })} aria-invalid={!!err["contacto.nombre"]} />
              </div>
              <Ayuda error={err["contacto.nombre"]} />
              <div className="entrada">
                <input id="nc-contacto-email" type="email" placeholder="Correo (recibe el acceso al portal)" value={contacto.email} onChange={(e) => setContacto({ ...contacto, email: e.target.value })} aria-invalid={!!err["contacto.email"]} />
              </div>
              <Ayuda error={err["contacto.email"]} />
              <div className="entrada">
                <input id="nc-contacto-cargo" placeholder="Cargo (opcional)" value={contacto.cargo} onChange={(e) => setContacto({ ...contacto, cargo: e.target.value })} />
              </div>
            </div>
            <div className="campo">
              <label htmlFor="nc-aniversario">Empezamos a trabajar juntos el (opcional)</label>
              <div className="entrada">
                <input id="nc-aniversario" type="date" value={aniversario} onChange={(e) => setAniversario(e.target.value)} />
              </div>
              <Ayuda texto="Cada año, ese día el portal le saluda por el aniversario." />
            </div>
            <div className="campo">
              <label htmlFor="nc-carpeta">Carpeta de Drive que ya tiene (opcional)</label>
              <div className="entrada">
                <input id="nc-carpeta" value={carpeta} placeholder="https://drive.google.com/drive/folders/…" onChange={(e) => setCarpeta(e.target.value)} aria-invalid={!!err.driveUrl} />
              </div>
              <Ayuda error={err.driveUrl} texto="Si el cliente ya tiene su carpeta, pega el enlace y no se crea otra. Si lo dejas vacío, se crea sola." />
            </div>
            {/* 13 nov (auditoría): sin «límite de IA»: la IA ya no es visible para el cliente. */}
            <div className="campo">
              <span className="rotulo" id="nc-canales">Canales</span>
              <div className="chips" role="group" aria-labelledby="nc-canales">
                {CANALES.map((c) => (
                  <button type="button" key={c} className="chip" aria-pressed={canales.includes(c)} onClick={() => setCanales((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]))}>
                    {canales.includes(c) && <LuCheck size={14} />} {c.charAt(0) + c.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="fila" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="boton" onClick={cerrarModal}>Cancelar</button>
              <button type="button" className="boton boton--primario" onClick={() => irAPaso(2)}>Siguiente: Ingreso</button>
            </div>
          </>
        )}
        {paso === 2 && (
          <>
            <div style={{ display: "grid", gap: 14 }}>
              <div>
                <h3 className="tarjeta-titulo" style={{ fontSize: "var(--t-lg)" }}>Ingreso del cliente</h3>
                <p className="texto-xs texto-muted">Lo que se habló en la venta. Cada servicio pide sus datos; solo lo ve el equipo.</p>
              </div>
              {formulario ? (
                <>
                  <CamposFormulario campos={formulario.campos.filter((c) => c.tipo !== "ARCHIVOS")} valores={ingreso} errores={erroresIngreso} soloLectura={false} alCambiar={(k, v) => setIngreso((r) => ({ ...r, [k]: v }))} />
                  <ArchivosPendientes archivos={archivosTraspaso} cambiar={setArchivosTraspaso} />
                </>
              ) : (
                <Cargando />
              )}
              {Object.keys(erroresIngreso).length > 0 && <Ayuda error="Completa el ingreso: revisa los campos marcados." />}
            </div>
            <div className="fila entre" style={{ gap: 8 }}>
              <button type="button" className="boton" onClick={() => setPaso(1)}>Anterior</button>
              <button type="button" className="boton boton--primario" onClick={() => setPaso(3)}>Siguiente: Equipo</button>
            </div>
          </>
        )}
        {paso === 3 && (
          <>
            {/* 20 nov: el responsable operativo se elige siempre; tú quedas como «Creado por». */}
            <div className="campo">
              <label htmlFor="nc-responsable-proyectos">Responsable operativo (quién lleva el proyecto){conProyecto.length > 0 && <span className="texto-primario"> *</span>}</label>
              <select id="nc-responsable-proyectos" className="input" value={responsableProyectos} onChange={(e) => setResponsableProyectos(e.target.value)} aria-invalid={!!(err.responsableProyectosId || err.responsableOperativoId)} style={{ height: 38 }}>
                <option value="">{conProyecto.length > 0 ? "Elige a una persona" : "Sin definir todavía"}</option>
                {equipo.datos?.datos.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
              </select>
              <Ayuda error={err.responsableProyectosId || err.responsableOperativoId}
                texto={conProyecto.length > 0 ? `Se crean ${conProyecto.length === 1 ? "el proyecto" : `${conProyecto.length} proyectos`} de ${conProyecto.join(", ")} a su cargo, y queda en el equipo de cada uno.` : "Entra al equipo de los proyectos del cliente. Tú quedas registrado como quien hizo el alta."} />
            </div>
            {conProyecto.length > 0 && (
              <div className="campo">
                <span className="rotulo" id="nc-tipo-proyecto">Cómo crear {conProyecto.length === 1 ? "el proyecto" : "los proyectos"}</span>
                <div className="chips" role="radiogroup" aria-labelledby="nc-tipo-proyecto">
                  <button type="button" role="radio" className="chip" aria-checked={!personalizados} aria-pressed={!personalizados} onClick={() => setPersonalizados(false)}>Predeterminado</button>
                  <button type="button" role="radio" className="chip" aria-checked={personalizados} aria-pressed={personalizados} onClick={() => setPersonalizados(true)}>Personalizado</button>
                </div>
                <Ayuda texto={personalizados ? "Tableros vacíos, sin la plantilla del servicio: armas tus grupos y columnas. No aparecen en «Mis proyectos» del cliente." : "Con las etapas de la plantilla de cada servicio. El cliente los ve en su portal y se le piden los requerimientos."} />
              </div>
            )}
            <div className="fila-suave" style={{ display: "grid", gap: 4, padding: "12px 14px", borderRadius: 12 }}>
              <strong className="texto-sm">Resumen</strong>
              <span className="texto-xs texto-muted">Marca: {nombre || "—"}</span>
              <span className="texto-xs texto-muted">Contacto: {contacto.nombre || contacto.email ? [contacto.nombre, contacto.email].filter(Boolean).join(" · ") : "Sin contacto inicial"}</span>
              <span className="texto-xs texto-muted">Servicios: {marcados.length ? marcados.join(", ") : "Ninguno marcado"}</span>
              <span className="texto-xs texto-muted">Archivos de traspaso: {archivosTraspaso.length}</span>
            </div>
            {motivos.length > 0 && (
              <div role="alert" style={{ border: "1px solid var(--c-alerta)", borderRadius: 12, padding: "10px 14px", display: "grid", gap: 4 }}>
                <strong className="texto-sm" style={{ color: "var(--c-alerta)" }}>No se creó el cliente:</strong>
                {[...new Set(motivos)].map((m) => <span key={m} className="texto-sm">· {m}</span>)}
              </div>
            )}
            <div className="fila entre" style={{ gap: 8 }}>
              <button type="button" className="boton" onClick={() => setPaso(2)}>Anterior</button>
              <button className="boton boton--primario" disabled={creando}>
                <LuPlus size={16} /> {creando ? "Creando…" : "Crear cliente"}
              </button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}

/** Archivos elegidos en el alta que se suben cuando el cliente ya existe (20 nov). */
function ArchivosPendientes({ archivos, cambiar }: { archivos: File[]; cambiar: (f: File[]) => void }) {
  const avisar = useAviso();
  const elegir = (lista: FileList | null) => {
    const nuevos: File[] = [];
    for (const f of Array.from(lista ?? [])) {
      const mime = mimeDeArchivo(f.name, f.type);
      if (!MIME_ARCHIVO.test(mime)) avisar({ titulo: `${f.name} no se puede adjuntar`, texto: `Sube ${FORMATOS_PERMITIDOS}.` });
      else if (f.size > 100 * 1024 * 1024) avisar({ titulo: `${f.name} pesa más de 100 MB`, texto: "Compártelo con un enlace de Drive en el resumen." });
      else nuevos.push(f);
    }
    cambiar([...archivos, ...nuevos]);
  };
  return (
    <div className="campo">
      <label htmlFor="nc-archivos-traspaso">Archivos del traspaso</label>
      {archivos.map((f, n) => (
        <span key={`${f.name}-${n}`} className="fila-suave texto-sm" style={{ padding: "8px 12px" }}>
          <span className="fila" style={{ gap: 6 }}><LuPaperclip size={14} /> {f.name}</span>
          <button type="button" className="enlace" aria-label={`Quitar ${f.name}`} onClick={() => cambiar(archivos.filter((_, i) => i !== n))}><LuX size={14} /></button>
        </span>
      ))}
      <input id="nc-archivos-traspaso" type="file" multiple onChange={(e) => { elegir(e.target.files); e.target.value = ""; }} />
      <Ayuda texto="Transcripción, propuesta o notas de la venta (hasta 100 MB cada uno). Se suben al crear el cliente y Operaciones los abre desde su ficha." />
    </div>
  );
}

/** Sube los archivos del alta y los deja en el ingreso del cliente. Devuelve los nombres que no se pudieron subir. */
async function subirTraspaso(clienteId: string, archivos: File[], respuestas: Record<string, unknown>): Promise<string[]> {
  if (!archivos.length) return [];
  const subida = subidaDeCliente(clienteId);
  const listos: { archivoId: string; nombre: string }[] = [];
  const fallidos: string[] = [];
  for (const f of archivos) {
    try {
      const r = await subida.iniciar({ nombre: f.name, mime: mimeDeArchivo(f.name, f.type), bytes: f.size });
      const put = await fetch(r.subida.url, { method: "PUT", headers: r.subida.headers, body: f });
      if (!put.ok) throw new Error(String(put.status));
      await subida.confirmar(r.archivo.id);
      listos.push({ archivoId: r.archivo.id, nombre: f.name });
    } catch {
      fallidos.push(f.name);
    }
  }
  if (listos.length) {
    await api(`/clientes/${clienteId}`, { metodo: "PATCH", cuerpo: { ingreso: { ...respuestas, archivosTraspaso: listos } } }).catch(() => {
      fallidos.push(...listos.map((x) => x.nombre));
    });
  }
  return fallidos;
}

/** Ingreso del cliente en su ficha (solo equipo): lo que llenó Comercial en el alta; quien gestiona la cuenta lo corrige. */
export function IngresoDelCliente({ cliente, editable, alGuardar, plano }: { cliente: S<"Cliente">; editable: boolean; alGuardar: () => void; plano?: boolean }) {
  const { datos: formulario } = useConsulta<{ campos: S<"CampoFormulario">[] }>("/formularios/ingreso-cliente");
  const [editando, setEditando] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const avisar = useAviso();
  const ingreso = cliente.ingreso ?? null;
  if (!formulario) return null;
  const guardar = async () => {
    setErr({});
    try {
      await api(`/clientes/${cliente.id}`, { metodo: "PATCH", cuerpo: { ingreso: Object.fromEntries(Object.entries(editando ?? {}).filter(([, v]) => !respuestaVacia(v))) } });
      setEditando(null);
      avisar({ titulo: "Ingreso guardado", texto: "Queda en la ficha del cliente." });
      alGuardar();
    } catch (x) {
      const p = x as ProblemaApi;
      setErr(Object.fromEntries(p.errores.map((e) => [e.campo.replace(/^ingreso\./, ""), e.mensaje])));
      if (!p.errores.length) avisar({ titulo: p.titulo, texto: p.detalle });
    }
  };
  return (
    <div className={plano ? undefined : "tarjeta"} style={plano ? { display: "grid", gap: 14, paddingTop: 16, borderTop: "1px solid var(--c-borde)" } : { padding: "22px 16px", display: "grid", gap: 14 }}>
      <div className="fila entre">
        <h3 className="tarjeta-titulo">Ingreso del cliente</h3>
        {editable && !editando && (
          <button className="boton boton--chico" onClick={() => setEditando({ ...(ingreso?.respuestas ?? {}) })}>
            {ingreso ? <><LuPencil size={14} /> Corregir</> : <><LuPlus size={14} /> Registrar ingreso</>}
          </button>
        )}
      </div>
      {editando ? (
        <>
          <CamposFormulario campos={formulario.campos} valores={editando} errores={err} soloLectura={false} alCambiar={(k, v) => setEditando((r) => ({ ...r, [k]: v }))} subida={subidaDeCliente(cliente.id)} />
          <div className="fila" style={{ gap: 10 }}>
            <button className="boton boton--primario" onClick={() => void guardar()}>Guardar ingreso</button>
            <button className="boton" onClick={() => { setEditando(null); setErr({}); }}>Cancelar</button>
          </div>
        </>
      ) : ingreso ? (
        <>
          <p className="texto-xs texto-muted">
            Registrado el {fCorta(ingreso.registradoEn)}{ingreso.registradoPor ? ` por ${ingreso.registradoPor.nombre}` : ""}.
          </p>
          <CamposFormulario campos={formulario.campos} valores={ingreso.respuestas} errores={{}} soloLectura alCambiar={() => {}} />
        </>
      ) : (
        <p className="texto-xs texto-muted">Este cliente se dio de alta sin el ingreso (servicios, paquetes y objetivos de la venta).</p>
      )}
    </div>
  );
}

type FichaEditable = S<"Cliente">;

const CANALES_FICHA: [string, string][] = [["INSTAGRAM", "Instagram"], ["FACEBOOK", "Facebook"], ["LINKEDIN", "LinkedIn"], ["TIKTOK", "TikTok"], ["YOUTUBE", "YouTube"], ["BLOG", "Blog"], ["WEB", "Web"]];
const lista = (t: string) => t.split(",").map((x) => x.trim()).filter(Boolean);

/**
 * 13 nov (auditoría): la ficha completa se edita aquí (antes solo mensaje, campaña y tono). Sin «límite de IA»: la IA
 * del cliente se eliminó el 30 oct.
 */
export function EditarFicha({ cliente, abierto, alCerrar, alGuardar }: { cliente: FichaEditable; abierto: boolean; alCerrar: () => void; alGuardar: () => void }) {
  const miembros = useConsulta<{ datos: S<"Miembro">[] }>(`/clientes/${cliente.id}/miembros`);
  const [f, setF] = useState({
    nombre: cliente.nombre,
    contacto: cliente.contactoPrincipal?.id ?? "",
    aniversario: cliente.fechaAniversario ?? "",
    web: cliente.wordpressUrl ?? "",
    descripcion: cliente.marca?.descripcion ?? "",
    mensaje: cliente.marca?.mensajeCentral ?? "",
    campana: cliente.marca?.campanaActual ?? "",
    valores: (cliente.marca?.valores ?? []).join(", "),
    tono: (cliente.tono?.etiquetas ?? []).join(", "),
    tonoDesc: cliente.tono?.descripcion ?? "",
    ejemplo: cliente.tono?.ejemplo ?? "",
    publico: cliente.publico?.descripcion ?? "",
    intereses: (cliente.publico?.intereses ?? []).join(", "),
    segmentos: cliente.publico?.segmentos ?? "",
    pilares: (cliente.pilaresContenido ?? []).join(", "),
    // Se guardan con su nombre visible («Instagram»); las casillas usan la clave.
    canales: (cliente.canales ?? []).map((c) => c.toUpperCase()),
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setErr({});
    setOcupado(true);
    try {
      await api(`/clientes/${cliente.id}`, {
        metodo: "PATCH",
        cuerpo: {
          nombre: f.nombre,
          ...(f.contacto ? { contactoPrincipalId: f.contacto } : {}),
          fechaAniversario: f.aniversario || null,
          wordpressUrl: f.web.trim() || null,
          marca: { descripcion: f.descripcion, mensajeCentral: f.mensaje, campanaActual: f.campana, valores: lista(f.valores) },
          tono: { etiquetas: lista(f.tono), descripcion: f.tonoDesc, ejemplo: f.ejemplo },
          publico: { descripcion: f.publico, intereses: lista(f.intereses), segmentos: f.segmentos.trim() || null },
          pilaresContenido: lista(f.pilares),
          canales: f.canales,
        },
      });
      alGuardar();
    } catch (x) {
      const p = x as ProblemaApi;
      setErr(p.errores.length ? errores(x) : { general: p.titulo });
    } finally {
      setOcupado(false);
    }
  };
  const campo = (id: string, etiqueta: string, k: keyof typeof f, o: { area?: boolean; tipo?: string; ayuda?: string; error?: string } = {}) => (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="entrada">
        {o.area
          ? <textarea id={id} rows={3} value={f[k] as string} onChange={cambiar(k)} />
          : <input id={id} type={o.tipo ?? "text"} value={f[k] as string} onChange={cambiar(k)} aria-invalid={!!o.error} />}
      </div>
      <Ayuda error={o.error} texto={o.ayuda} />
    </div>
  );
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} etiqueta="Editar ficha" ancho={720}>
      <form onSubmit={guardar} noValidate style={{ display: "grid", gap: 14 }}>
        <h2 style={{ fontSize: "var(--t-2xl)", fontWeight: 600 }}>Editar ficha de {cliente.nombre}</h2>

        <h3 className="ficha-seccion">Datos de la cuenta</h3>
        <div className="grid-2">
          {campo("ef-nombre", "Nombre del cliente", "nombre", { error: err.nombre })}
          <div className="campo">
            <label htmlFor="ef-contacto">Contacto principal</label>
            <select id="ef-contacto" className="input" value={f.contacto} onChange={cambiar("contacto")}>
              {!f.contacto && <option value="">Sin contacto principal</option>}
              {(miembros.datos?.datos ?? []).map((m) => <option key={m.usuarioId} value={m.usuarioId}>{m.nombre}</option>)}
              {f.contacto && !miembros.datos?.datos.some((m) => m.usuarioId === f.contacto) && <option value={f.contacto}>{cliente.contactoPrincipal?.nombre}</option>}
            </select>
            <Ayuda error={err.contactoPrincipalId} texto="Una de las personas con acceso al portal." />
          </div>
          {campo("ef-aniversario", "Aniversario (empezamos a trabajar juntos)", "aniversario", { tipo: "date", error: err.fechaAniversario })}
          {campo("ef-web", "Sitio web", "web", { tipo: "url", error: err.wordpressUrl, ayuda: "https://…" })}
        </div>

        <h3 className="ficha-seccion">Perfil de marca</h3>
        {campo("ef-desc", "Quiénes son", "descripcion", { area: true })}
        <div className="grid-2">
          {campo("ef-mensaje", "Mensaje central", "mensaje")}
          {campo("ef-campana", "Campaña actual", "campana")}
        </div>
        {campo("ef-valores", "Valores de marca", "valores", { ayuda: "Separados por comas" })}

        <h3 className="ficha-seccion">Tono de voz</h3>
        {campo("ef-tono", "Cómo suena (etiquetas)", "tono", { ayuda: "Separadas por comas: Cercano, Sereno…" })}
        <div className="grid-2">
          {campo("ef-tono-desc", "Cómo hablamos", "tonoDesc", { area: true })}
          {campo("ef-ejemplo", "Ejemplo de voz", "ejemplo", { area: true })}
        </div>

        <h3 className="ficha-seccion">Público y contenido</h3>
        {campo("ef-publico", "A quién le hablamos", "publico", { area: true })}
        <div className="grid-2">
          {campo("ef-intereses", "Intereses", "intereses", { ayuda: "Separados por comas" })}
          {campo("ef-segmentos", "Segmentos", "segmentos")}
        </div>
        {campo("ef-pilares", "Pilares de contenido", "pilares", { ayuda: "Separados por comas" })}
        <fieldset className="campo" style={{ border: 0, padding: 0 }}>
          <legend style={{ marginBottom: 6 }}>Canales</legend>
          <div className="fila" style={{ gap: 14, flexWrap: "wrap" }}>
            {CANALES_FICHA.map(([k, t]) => (
              <label key={k} className="fila texto-sm" style={{ gap: 6 }}>
                <input type="checkbox" checked={f.canales.includes(k)} onChange={(e) => setF((x) => ({ ...x, canales: e.target.checked ? [...x.canales, k] : x.canales.filter((c) => c !== k) }))} /> {t}
              </label>
            ))}
          </div>
          <Ayuda error={err.canales} />
        </fieldset>
        <Ayuda error={err.general} />
        <button className="boton boton--primario" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar cambios"}</button>
      </form>
    </Modal>
  );
}
