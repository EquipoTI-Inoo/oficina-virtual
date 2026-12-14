"use client";
/**
 * Equipo · gestión de un proyecto (servicio contratado): lo que alimenta el perfil que ve el cliente.
 * Mover etapas, fijar el siguiente paso y el estado, registrar reuniones (de ahí salen las métricas) y
 * conversar con el cliente o dejar notas internas. Desde la ficha del cliente se contratan servicios
 * nuevos a partir de su plantilla.
 */
import { requerimientosAlContratar } from "../dominio/requerimientos";
import { CeldasColumnasEtapa, EncabezadosColumnasEtapa } from "./columnas-etapas";
import { EquipoAsignado } from "./accesos";
import { useState, type ReactNode } from "react";
import { LuCalendarPlus, LuExternalLink, LuFileSpreadsheet, LuFlagTriangleRight, LuLock, LuPlus, LuSparkles, LuTrash2, LuWallet, LuSquareKanban, LuArrowDown, LuArrowUp, LuGripVertical } from "react-icons/lu";
import { FormulariosDelProyecto } from "./requerimientos";
import { api, Enlace, fCorta, fDiaHora, nombreMes, PERIODO_PORTAL, type ProblemaApi, useConsulta, useNavegacion, type S } from "../base";
import { entrarComoCliente } from "../base";
import { AvanceLineal, Aviso, Cabecera, Cargando, detalleServicio, ErrorCarga, Estructura, Etiqueta, Modal, useAviso, usePortal, confirmar } from "../componentes";
import { ROLES_FINANZAS } from "../dominio/pagos";
import { CAUSAS_ATRASO, ETIQUETA_CAUSA } from "../dominio/kpis";
import { archivoReporte } from "../dominio/reporte";
import { TareasDelProyecto } from "./tareas";
import { CMS, TAMANO, TextoComentario } from "./proyecto";
import { EntregablesEquipo } from "./entregables";
import { ConsumoDelServicio, TicketsDelSoporte } from "./consumo";
import { BlogsDelSoporte, KanbanPiezas } from "./piezas-proyecto";
import { BOLSAS_POR_PLAN, bolsaDe, esPorConsumo } from "../dominio/consumo";
import { esServicioCrm } from "../dominio/servicios";
import { CalendarioProyecto, eventosDeEtapas, eventosDeReuniones, GanttEtapas, SelectorVista, type EventoCalendario, type VistaCronograma } from "./cronograma";

type Perfil = S<"PerfilProyecto">;
const ESTADOS_ETAPA: [S<"EstadoHito">, string][] = [
  ["SIN_INICIAR", "Sin iniciar"],
  ["EN_PROGRESO", "En curso"],
  ["EN_REVISION", "En revisión"],
  ["BLOQUEADO", "Bloqueada"],
  ["COMPLETADO", "Completada"],
];
const errorDe = (e: unknown) => (e as ProblemaApi).errores?.[0]?.mensaje ?? (e as ProblemaApi).titulo;

export function PantallaProyectoEquipo() {
  return (
    <Estructura espacio="equipo" migas="Proyecto">
      <ProyectoEquipo />
    </Estructura>
  );
}

type Pestana = "AVANCE" | "TAREAS" | "ENTREGABLES" | "COMENTARIOS";
const PESTANAS: [Pestana, string][] = [["AVANCE", "Avance"], ["TAREAS", "Tareas"], ["ENTREGABLES", "Entregables"], ["COMENTARIOS", "Comentarios"]];

/**
 * 25 nov (fusión): la parte del cliente de un proyecto. Sola (en /equipo/proyectos/:id) o dentro del tablero, en su
 * pestaña «Para el cliente» (`incrustado`: sin el «volver»).
 */
export function ProyectoEquipo({ id, incrustado }: { id?: string; incrustado?: boolean } = {}) {
  const { params } = useNavegacion();
  const portalVolver = usePortal();
  const avisar = useAviso();
  const servicioId = id ?? params.id;
  const perfil = useConsulta<Perfil>(`/servicios-contratados/${servicioId}`);
  // El perfil calcula el estado por etapas; si ya se cerró (FINALIZADO) lo dice el cierre.
  const cierre = useConsulta<S<"CierreProyecto">>(`/servicios-contratados/${servicioId}/cierre`);
  const cerrado = !!cierre.datos?.cerrado;
  const [paso, setPaso] = useState<string | null>(null);
  const [vista, setVista] = useState<VistaCronograma>("TABLA");
  const [versionBolsa, setVersionBolsa] = useState(0);
  const [cerrando, setCerrando] = useState(false);
  // 13 nov (auditoría): el detalle era una sola columna muy larga; ahora va en pestañas (con ?pestana= para enlazar).
  const [pestana, setPestana] = useState<Pestana>(() => {
    const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("pestana")?.toUpperCase() : null;
    return PESTANAS.some(([k]) => k === q) ? (q as Pestana) : "AVANCE";
  });
  const elegirPestana = (k: Pestana) => {
    setPestana(k);
    const u = new URL(window.location.href);
    if (k === "AVANCE") u.searchParams.delete("pestana"); else u.searchParams.set("pestana", k.toLowerCase());
    window.history.replaceState(window.history.state, "", u);
  };
  // Los hooks van antes de cualquier return (25 nov: el de arrastrar etapas estaba después y rompía la página).
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const d = perfil.datos;
  if (perfil.error) return <ErrorCarga error={perfil.error} reintentar={perfil.recargar} />;
  if (!d) return <Cargando />;

  const actualizar = async (cuerpo: Record<string, unknown>, aviso: string) => {
    try {
      perfil.setDatos(await api<Perfil>(`/servicios-contratados/${d.servicioContratadoId}`, { metodo: "PATCH", cuerpo }));
      if ("estado" in cuerpo) void cierre.recargar();
      avisar({ titulo: aviso });
    } catch (e) {
      avisar({ titulo: "No se pudo guardar", texto: errorDe(e) });
    }
  };
  const moverEtapa = async (etapa: S<"EtapaProyecto">, cuerpo: Record<string, unknown>) => {
    try {
      const av = await api<S<"AvanceServicio">>(`/servicios-contratados/${d.servicioContratadoId}/etapas/${etapa.id}`, { metodo: "PATCH", cuerpo });
      perfil.setDatos({ ...d, ...av });
    } catch (e) {
      avisar({ titulo: "No se pudo mover la etapa", texto: errorDe(e) });
    }
  };
  // 13 nov (pedido): agregar y quitar etapas después de contratar.
  const agregarEtapa = async (cuerpo: Record<string, unknown>) => {
    try {
      const av = await api<S<"AvanceServicio">>(`/servicios-contratados/${d.servicioContratadoId}/etapas`, { metodo: "POST", cuerpo });
      perfil.setDatos({ ...d, ...av });
      avisar({ titulo: "Etapa agregada" });
      return true;
    } catch (e) {
      avisar({ titulo: "No se pudo agregar la etapa", texto: errorDe(e) });
      return false;
    }
  };
  // 25 nov (Ernesto): las etapas se reordenan arrastrando la fila (o con subir y bajar).
  const reordenar = async (etapaId: string, antesDe: string | null) => {
    try {
      const av = await api<S<"AvanceServicio">>(`/servicios-contratados/${d.servicioContratadoId}/etapas/${etapaId}/mover`, { metodo: "POST", cuerpo: { antesDe } });
      perfil.setDatos({ ...d, ...av });
    } catch (e) {
      avisar({ titulo: "No se pudo mover la etapa", texto: errorDe(e) });
    }
  };
  const quitarEtapa = async (etapa: S<"EtapaProyecto">) => {
    if (!(await confirmar(`¿Quitar la etapa «${etapa.nombre}»? Las tareas y entregables que tenga quedan sin etapa.`))) return;
    try {
      const av = await api<S<"AvanceServicio">>(`/servicios-contratados/${d.servicioContratadoId}/etapas/${etapa.id}`, { metodo: "DELETE" });
      perfil.setDatos({ ...d, ...av });
      avisar({ titulo: "Etapa quitada" });
    } catch (e) {
      avisar({ titulo: "No se pudo quitar", texto: errorDe(e) });
    }
  };
  const textoPaso = (d.siguientePaso?.texto ?? "").replace(/^Siguiente paso: /, "") ?? "";
  const descargarReporte = async () => {
    try {
      const xlsx = await api<Blob>(`/servicios-contratados/${d.servicioContratadoId}/reporte`);
      const url = URL.createObjectURL(xlsx);
      const a = document.createElement("a");
      a.href = url;
      a.download = archivoReporte(d.titulo);
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      avisar({ titulo: "No pudimos generar el reporte", texto: errorDe(e) });
    }
  };

  return (
    <>
      {/* 13 nov (auditoría): quien trabaja por proyecto no ve la ficha del cliente (le daba error); vuelve a Proyectos. */}
      {!incrustado && (portalVolver?.sesion?.usuario.nivelAcceso === "PROYECTO"
        ? <Enlace a="/equipo/proyectos" className="volver">← Proyectos</Enlace>
        : <Enlace a={`/equipo/clientes/${d.clienteId}`} className="volver">← Ficha del cliente</Enlace>)}
      {/* 25 nov (fusión): el servicio es la parte «Para el cliente» de un proyecto; el trabajo del equipo está en su tablero. */}
      {!incrustado && d.tableroId && (
        <div className="aviso" role="status" style={{ marginBottom: 16 }}>
          <LuSquareKanban size={18} />
          <div>
            <strong>Es la parte del cliente de un proyecto.</strong> El tablero con el trabajo del equipo está en el proyecto.{" "}
            <Enlace a={`/equipo/proyectos/tableros/${d.tableroId}?parte=cliente`} className="enlace">Abrir el proyecto</Enlace>
          </div>
        </div>
      )}
      {cerrando && (
        <CerrarProyecto
          servicioId={d.servicioContratadoId}
          titulo={d.titulo}
          alCerrar={() => setCerrando(false)}
          alTerminar={() => {
            setCerrando(false);
            avisar({ titulo: "Proyecto cerrado", texto: "El cliente ve tu mensaje y le llega el agradecimiento con la encuesta." });
            void perfil.recargar();
            void cierre.recargar();
          }}
        />
      )}
      {(() => {
        const acciones = (
            <span className="fila" style={{ gap: 10 }}>
              {/* 13 nov (auditoría): «Finalizado» y «Cerrar proyecto» eran dos caminos distintos; ahora finalizar es cerrar (con mensaje y encuesta). */}
              <select className="input" aria-label="Estado del servicio" value={cerrado ? "FINALIZADO" : d.estado === "COMPLETADO" || d.estado === "EN_CURSO" || d.estado === "SIN_INICIAR" ? "ACTIVO" : d.estado}
                onChange={(e) => (e.target.value === "FINALIZADO" ? setCerrando(true) : void actualizar({ estado: e.target.value }, "Estado actualizado"))} style={{ width: 150 }}>
                <option value="ACTIVO">Activo</option>
                <option value="PAUSADO">En pausa</option>
                <option value="STANDBY">Standby</option>
                <option value="FINALIZADO">Finalizado</option>
              </select>
              <button className="boton boton--chico" onClick={() => void descargarReporte()}>
                <LuFileSpreadsheet size={14} /> Reporte en Excel
              </button>
              {d.codigo === "WEB" && (
                <Enlace a={`/equipo/proyectos/${d.servicioContratadoId}/taller-web`} className="boton boton--chico boton--primario">
                  <LuSparkles size={14} /> Taller web
                </Enlace>
              )}
              <Enlace a={`/servicios/${d.servicioContratadoId}`} className="boton boton--chico" onClick={() => entrarComoCliente(d.clienteId)}>
                <LuExternalLink size={14} /> Ver como cliente
              </Enlace>
              {!cerrado && (
                <button className="boton boton--chico" onClick={() => setCerrando(true)}>
                  <LuFlagTriangleRight size={14} /> Cerrar proyecto
                </button>
              )}
            </span>
        );
        // 25 nov (fusión): dentro del tablero va como subtítulo; la página ya tiene el nombre del proyecto.
        return incrustado ? (
          <div className="fila entre" style={{ gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
            <h2 className="tarjeta-titulo">{d.titulo}</h2>
            {acciones}
          </div>
        ) : <Cabecera antetitulo={detalleServicio({ ...d, cantidadMensual: d.progreso?.totales ?? 0, unidad: "piezas" }) || undefined} titulo={d.titulo} accion={acciones} />;
      })()}
      <div className="con-lateral">
        <div className="pila">
          <div className="segmentado" role="tablist" aria-label="Secciones del proyecto" style={{ justifySelf: "start" }}>
            {/* 26 nov (fusión completa): con tablero, las tareas son las filas del tablero. */}
            {PESTANAS.filter(([k]) => !(k === "TAREAS" && d.tableroId)).map(([k, t]) => (
              <button key={k} role="tab" aria-selected={pestana === k} className={pestana === k ? "activo" : undefined} onClick={() => elegirPestana(k)}>{t}</button>
            ))}
          </div>
          {pestana === "AVANCE" && (esPorConsumo(d.codigo) ? (
            <section className="tarjeta" style={{ padding: "20px 18px", display: "grid", gap: 16 }}>
              <h2 className="tarjeta-titulo">Bolsa del mes</h2>
              <ConsumoDelServicio servicioId={d.servicioContratadoId} version={`${versionBolsa}-${JSON.stringify(d.detalle?.bolsa ?? {})}`} />
              <TicketsDelSoporte clienteId={d.clienteId} servicioId={d.servicioContratadoId} alCambiar={() => setVersionBolsa((v) => v + 1)} />
            </section>
          ) : (
          <section className="tarjeta" style={{ padding: "20px 18px", display: "grid", gap: 14 }}>
            <div className="fila entre" style={{ gap: 10, flexWrap: "wrap" }}>
              <h2 className="tarjeta-titulo">{d.avance.periodo ? "Etapas del mes" : "Etapas del proyecto"}</h2>
              <SelectorVista vista={vista} alCambiar={setVista} opciones={[["TABLA", "Tabla"], ["GANTT", "Gantt"], ["CALENDARIO", "Calendario"]]} />
            </div>
            <AvanceLineal avance={d.avance} />
            {vista === "GANTT" && <GanttEtapas etapas={d.etapas} reuniones={d.reuniones.filter((r) => r.estado !== "CANCELADA")} />}
            {vista === "CALENDARIO" && <CalendarioEquipo d={d} irA={(k) => (k === "ETAPAS" ? setVista("TABLA") : elegirPestana(k))} />}
            {vista === "TABLA" && (
              <div className="tabla-envoltura">
                <table className="tabla tabla--tarjetas" style={{ fontSize: "var(--t-xs)" }}>
                  <thead>
                    <tr>
                      <th>Etapa</th>
                      <th style={{ width: 150 }}>Estado</th>
                      <th style={{ width: 170 }}>Fechas</th>
                      <th style={{ width: 100 }}>Lista el</th>
                      <EncabezadosColumnasEtapa servicioId={d.servicioContratadoId} columnas={d.columnas ?? []} etapas={d.etapas} alCambiar={(av) => perfil.setDatos({ ...d, ...av })} />
                      <th style={{ width: 104 }}><span className="sr-only">Orden y quitar</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.etapas.map((e, k) => (
                      <tr key={e.id} style={{ cursor: "default" }} className={arrastrando === e.id ? "fila-arrastrando" : undefined}
                        onDragOver={(x) => { if (arrastrando && arrastrando !== e.id) x.preventDefault(); }}
                        onDrop={(x) => { x.preventDefault(); const id = arrastrando; setArrastrando(null); if (id && id !== e.id) void reordenar(id, d.etapas.findIndex((y) => y.id === id) < k ? d.etapas[k + 1]?.id ?? null : e.id); }}>
                        <td>
                          {/* 13 nov (mapeo de lo editable): la etapa sale de la plantilla pero se puede renombrar. */}
                          <input key={e.nombre} className="celda-texto negrita" aria-label={`Nombre de la etapa ${e.nombre}`} defaultValue={e.nombre}
                            onBlur={(x) => { const v = x.target.value.trim(); if (v.length >= 2 && v !== e.nombre) void moverEtapa(e, { nombre: v }); else x.target.value = e.nombre; }}
                            onKeyDown={(x) => x.key === "Enter" && (x.target as HTMLInputElement).blur()} />
                          <span className="texto-xs texto-muted fila" style={{ gap: 8, flexWrap: "wrap" }}>
                            {e.avancePct} %{e.atrasada ? " · con retraso" : ""}
                            <label className="fila" style={{ gap: 4 }}>
                              <input type="checkbox" checked={!!e.esperaCliente} onChange={(x) => void moverEtapa(e, { esperaCliente: x.target.checked })} /> depende del cliente
                            </label>
                          </span>
                          {e.reunionClave && <span className="texto-xs texto-primario" style={{ display: "block" }}>Reunión clave: {e.reunionClave}</span>}
                          {(e.atrasada || e.causaAtraso) && <CausaAtraso etapa={e} alGuardar={(cuerpo) => moverEtapa(e, cuerpo)} />}
                        </td>
                        <td>
                          <select className="input" aria-label={`Estado de ${e.nombre}`} value={e.estado} onChange={(x) => void moverEtapa(e, { estado: x.target.value })}>
                            {ESTADOS_ETAPA.map(([v, t]) => (
                              <option key={v} value={v}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <FechasEtapa e={e} mover={(cuerpo) => void moverEtapa(e, cuerpo)} />
                        </td>
                        <td className="texto-muted">{e.fechaFin ? fCorta(e.fechaFin) : "—"}</td>
                        <CeldasColumnasEtapa columnas={d.columnas ?? []} etapa={e} clienteId={d.clienteId} mover={(cuerpo) => moverEtapa(e, cuerpo)} />
                        <td>
                          <span className="fila" style={{ gap: 2 }}>
                            <span className="asa-fila" draggable role="button" tabIndex={-1} aria-label={`Arrastrar la etapa ${e.nombre}`} title="Arrastra para cambiar el orden"
                              onDragStart={(x) => { x.dataTransfer.setData("text/plain", e.id); x.dataTransfer.effectAllowed = "move"; setArrastrando(e.id); }} onDragEnd={() => setArrastrando(null)}><LuGripVertical size={14} /></span>
                            <button className="boton-icono" aria-label={`Subir la etapa ${e.nombre}`} disabled={k === 0} onClick={() => void reordenar(e.id, d.etapas[k - 1].id)}><LuArrowUp size={13} /></button>
                            <button className="boton-icono" aria-label={`Bajar la etapa ${e.nombre}`} disabled={k === d.etapas.length - 1} onClick={() => void reordenar(e.id, d.etapas[k + 2]?.id ?? null)}><LuArrowDown size={13} /></button>
                          </span>
                          {e.estado === "SIN_INICIAR" && d.etapas.length > 1 && (
                            <button className="boton-icono" aria-label={`Quitar la etapa ${e.nombre}`} title="Quitar etapa (solo si no empezó)" onClick={() => void quitarEtapa(e)}>
                              <LuTrash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {vista === "TABLA" && <AgregarEtapa etapas={d.etapas} alAgregar={(cuerpo) => agregarEtapa(cuerpo)} />}
            <div className="campo">
              <label htmlFor="siguiente-paso">Siguiente paso (lo ve el cliente)</label>
              <div className="fila" style={{ gap: 8 }}>
                <div className="entrada" style={{ flex: 1 }}>
                  <input id="siguiente-paso" value={paso ?? textoPaso} onChange={(e) => setPaso(e.target.value)} />
                </div>
                <button className="boton" disabled={paso === null || paso === textoPaso} onClick={() => void actualizar({ siguientePaso: paso }, "Siguiente paso actualizado").then(() => setPaso(null))}>
                  Guardar
                </button>
              </div>
            </div>
          </section>
          ))}
          {pestana === "AVANCE" && (d.codigo === "SOCIAL_MEDIA_PRO" || d.codigo === "PAID_MEDIA") && (
            <section className="tarjeta" style={{ padding: "20px 18px", display: "grid", gap: 14 }} aria-label="Piezas del mes">
              <h2 className="tarjeta-titulo">Piezas de {nombreMes(PERIODO_PORTAL)}</h2>
              <KanbanPiezas clienteId={d.clienteId} servicioId={d.servicioContratadoId} />
            </section>
          )}
          {pestana === "TAREAS" && <TareasDelProyecto servicioId={d.servicioContratadoId} etapas={d.etapas} />}
          {pestana === "ENTREGABLES" && <EntregablesEquipo servicioId={d.servicioContratadoId} etapas={d.etapas} />}
          {pestana === "COMENTARIOS" && <ComentariosEquipo servicioId={d.servicioContratadoId} />}
        </div>
        <aside className="pila">
          <EquipoAsignado ruta={`/servicios-contratados/${d.servicioContratadoId}/miembros`} titulo="Equipo del proyecto" ayuda="Quienes trabajan en el proyecto. Cada lead asigna a la gente de su área." />
          <KpisDelProyecto servicioId={d.servicioContratadoId} version={d.etapas.map((e) => e.estado + e.fechaEstimada).join()} />
          <div className="tarjeta" style={{ padding: "18px 16px", display: "grid", gap: 8 }}>
            <h3 className="tarjeta-titulo" style={{ fontSize: "var(--t-md)" }}>Métricas que ve el cliente</h3>
            {d.metricas.map((m) => (
              <div key={m.clave} className="fila entre texto-sm">
                <span className="texto-muted">{m.etiqueta}</span>
                <span className="negrita" style={m.alerta ? { color: "var(--c-alerta)" } : undefined}>{m.valor}</span>
              </div>
            ))}
          </div>
          <DetallesDelProyecto d={d} alGuardar={(cuerpo) => actualizar(cuerpo, "Detalles del proyecto guardados")} />
          {d.codigo === "SOPORTE_CONTINUO" && d.variante?.codigo === "WEB" && <BlogsDelSoporte clienteId={d.clienteId} servicioId={d.servicioContratadoId} incluidos={d.progreso?.totales ?? 0} />}
          <FormulariosDelProyecto clienteId={d.clienteId} servicioContratadoId={d.servicioContratadoId} codigoServicio={d.codigo} />
          <ReunionesEquipo servicioId={d.servicioContratadoId} alCambiar={() => void perfil.recargar()} />
        </aside>
      </div>
    </>
  );
}

/** Calendario del equipo: fines de etapa, reuniones, tareas y lo que se le pidió al cliente. */
/** 13 nov (pedido): una etapa nueva, después de la que se elija (por defecto, al final). */
function AgregarEtapa({ etapas, alAgregar }: { etapas: S<"EtapaProyecto">[]; alAgregar: (cuerpo: Record<string, unknown>) => Promise<boolean> }) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [despues, setDespues] = useState(etapas.at(-1)?.id ?? "");
  const [fecha, setFecha] = useState("");
  const [cliente, setCliente] = useState(false);
  if (!abierto) {
    return (
      <button className="boton boton--chico" style={{ justifySelf: "start" }} onClick={() => { setDespues(etapas.at(-1)?.id ?? ""); setAbierto(true); }}>
        <LuPlus size={14} /> Agregar etapa
      </button>
    );
  }
  const guardar = async () => {
    if (await alAgregar({ nombre, despuesDe: despues || null, fechaEstimada: fecha || null, esperaCliente: cliente })) {
      setNombre(""); setFecha(""); setCliente(false); setAbierto(false);
    }
  };
  return (
    <div className="fila-suave pila" style={{ gap: 10, padding: 12 }} role="group" aria-label="Nueva etapa">
      <div className="grid-2" style={{ gap: 10 }}>
        <label className="campo"><span>Nombre de la etapa</span>
          <div className="entrada"><input autoFocus value={nombre} maxLength={120} onChange={(x) => setNombre(x.target.value)} placeholder="Ej.: Fotos de producto" /></div></label>
        <label className="campo"><span>Va después de</span>
          <select className="input" value={despues} onChange={(x) => setDespues(x.target.value)}>
            {etapas.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select></label>
        <label className="campo"><span>Fin previsto (opcional)</span>
          <div className="entrada"><input type="date" value={fecha} onChange={(x) => setFecha(x.target.value)} /></div></label>
        <label className="fila texto-sm" style={{ gap: 8, alignSelf: "end", paddingBottom: 10 }}>
          <input type="checkbox" checked={cliente} onChange={(x) => setCliente(x.target.checked)} /> Depende del cliente
        </label>
      </div>
      <span className="fila" style={{ gap: 8 }}>
        <button className="boton boton--chico boton--primario" disabled={nombre.trim().length < 2} onClick={() => void guardar()}>Agregar</button>
        <button className="boton boton--chico" onClick={() => setAbierto(false)}>Cancelar</button>
      </span>
    </div>
  );
}

function CalendarioEquipo({ d, irA }: { d: Perfil; irA: (k: Pestana | "ETAPAS") => void }) {
  const tareas = useConsulta<{ datos: S<"Tarea">[] }>(`/servicios-contratados/${d.servicioContratadoId}/tareas`);
  const reqs = useConsulta<{ datos: S<"Requerimiento">[] }>(`/clientes/${d.clienteId}/requerimientos?servicioContratadoId=${d.servicioContratadoId}`);
  const reuniones = useConsulta<{ datos: S<"Reunion">[] }>(`/servicios-contratados/${d.servicioContratadoId}/reuniones`);
  const eventos: EventoCalendario[] = [
    ...eventosDeEtapas(d.etapas).map((e) => ({ ...e, ir: { texto: "Ver etapas", accion: () => irA("ETAPAS") } })),
    ...eventosDeReuniones(reuniones.datos?.datos ?? d.reuniones),
    ...(tareas.datos?.datos ?? []).filter((t) => t.fechaLimite && t.estado !== "HECHA").map((t): EventoCalendario => ({ fecha: t.fechaLimite!, texto: `${t.hora ? `${t.hora} · ` : ""}${t.titulo}`, tipo: "TAREA", alerta: t.vencida, ir: { texto: "Ver tareas", accion: () => irA("TAREAS") } })),
    ...(reqs.datos?.datos ?? []).filter((r) => r.estado === "PENDIENTE" || r.estado === "OBSERVADO").map((r): EventoCalendario => ({ fecha: r.fechaLimite, texto: r.titulo, tipo: "REQUERIMIENTO", alerta: r.diasAtraso > 0 })),
  ];
  return <CalendarioProyecto eventos={eventos} />;
}

const TONO_NIVEL: Record<S<"KpiProyecto">["nivel"], "verde" | "ambar" | "rojo"> = { OK: "verde", ALERTA: "ambar", CRITICO: "rojo" };

/** KPIs internos (reunión 15 oct): miden cómo trabaja Inoo. El cliente no los ve. */
export function KpisDelProyecto({ servicioId, version = "" }: { servicioId: string; version?: string }) {
  const { datos } = useConsulta<{ datos: S<"KpiProyecto">[] }>(`/servicios-contratados/${servicioId}/kpis?v=${encodeURIComponent(version)}`);
  return (
    <div className="tarjeta" style={{ padding: "18px 16px", display: "grid", gap: 10 }}>
      <h3 className="tarjeta-titulo" style={{ fontSize: "var(--t-md)" }}>
        KPIs internos <span className="texto-xs texto-muted">· <LuLock size={11} /> el cliente no los ve</span>
      </h3>
      {!datos ? (
        <Cargando />
      ) : (
        datos.datos.map((k) => (
          <div key={k.clave} style={{ display: "grid", gap: 2 }}>
            <div className="fila entre texto-sm">
              <span className="texto-muted">{k.etiqueta}</span>
              <Etiqueta tono={TONO_NIVEL[k.nivel]}>{k.valor}</Etiqueta>
            </div>
            <span className="texto-xs texto-muted">{k.detalle}</span>
          </div>
        ))
      )}
    </div>
  );
}

/** Por qué se atrasó la etapa (reunión 15 oct). CLIENTE se pone solo cuando un requerimiento atrasado corre el cronograma. */
/**
 * 20 nov (Alonso): cada etapa elige qué clase de fecha es. Varios días = inicio y fin (barra en el Gantt); hito = un
 * día (punto); reunión = un día con hora (punto y reunión en el calendario).
 */
const TIPOS_FECHA: [S<"TipoFechaEtapa">, string][] = [["RANGO", "Varios días"], ["HITO", "Hito"], ["REUNION", "Reunión"]];
function FechasEtapa({ e, mover }: { e: S<"EtapaProyecto">; mover: (cuerpo: Record<string, unknown>) => void }) {
  const tipo = e.tipoFecha ?? "RANGO";
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <select className="input" style={{ height: 32 }} aria-label={`Tipo de fecha de ${e.nombre}`} value={tipo} onChange={(x) => mover({ tipoFecha: x.target.value })}>
        {TIPOS_FECHA.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {tipo === "RANGO" ? (
        <span style={{ display: "grid", gap: 4 }}>
          <input className="input" type="date" style={{ height: 32 }} aria-label={`Inicio de ${e.nombre}`} value={e.fechaInicio ?? ""} max={e.fechaEstimada ?? undefined} onChange={(x) => x.target.value && mover({ fechaInicio: x.target.value })} />
          <input className="input" type="date" style={{ height: 32 }} aria-label={`Fin previsto de ${e.nombre}`} value={e.fechaEstimada ?? ""} min={e.fechaInicio ?? undefined} onChange={(x) => x.target.value && mover({ fechaEstimada: x.target.value })} />
        </span>
      ) : (
        <span style={{ display: "grid", gap: 4 }}>
          <input className="input" type="date" style={{ height: 32 }} aria-label={`${tipo === "HITO" ? "Fecha del hito" : "Fecha de la reunión"} ${e.nombre}`} value={e.fechaEstimada ?? ""} onChange={(x) => x.target.value && mover({ fechaEstimada: x.target.value })} />
          {tipo === "REUNION" && (
            <input className="input" type="time" style={{ height: 32 }} aria-label={`Hora de ${e.nombre}`} value={e.hora ?? ""} onChange={(x) => mover({ hora: x.target.value || null })} />
          )}
        </span>
      )}
    </div>
  );
}

function CausaAtraso({ etapa: e, alGuardar }: { etapa: S<"EtapaProyecto">; alGuardar: (cuerpo: Record<string, unknown>) => Promise<void> }) {
  const [texto, setTexto] = useState(e.justificacionAtraso ?? "");
  return (
    <span className="causa-atraso">
      {!!e.diasCorridosCliente && (
        <span className="texto-xs texto-muted">
          {/* 24 nov: «se corrió 3 días» sonaba mal; ahora es un dato neutro. */}
          +{e.diasCorridosCliente} {e.diasCorridosCliente === 1 ? "día hábil" : "días hábiles"} esperando al cliente
        </span>
      )}
      <span className="fila" style={{ gap: 6 }}>
        <select className="input" aria-label={`Causa del atraso de ${e.nombre}`} value={e.causaAtraso ?? ""} style={{ width: 120 }} onChange={(x) => void alGuardar({ causaAtraso: x.target.value || null })}>
          <option value="">¿Causa?</option>
          {CAUSAS_ATRASO.map((c) => (
            <option key={c} value={c}>
              {ETIQUETA_CAUSA[c]}
            </option>
          ))}
        </select>
        <span className="entrada" style={{ flex: 1 }}>
          <input aria-label={`Justificación del atraso de ${e.nombre}`} placeholder="Justificación (interna)" value={texto} onChange={(x) => setTexto(x.target.value)}
            onBlur={() => texto !== (e.justificacionAtraso ?? "") && void alGuardar({ justificacionAtraso: texto || null })} />
        </span>
      </span>
    </span>
  );
}

function ReunionesEquipo({ servicioId, alCambiar }: { servicioId: string; alCambiar: () => void }) {
  const avisar = useAviso();
  const lista = useConsulta<{ datos: S<"Reunion">[] }>(`/servicios-contratados/${servicioId}/reuniones`);
  const [nueva, setNueva] = useState(false);
  const [cerrar, setCerrar] = useState<S<"Reunion"> | null>(null);
  const [f, setF] = useState({ titulo: "", fecha: "", duracion: "60", realizada: false, conAcuerdos: true, resumen: "" });
  const [error, setError] = useState<string | null>(null);
  const recargar = () => {
    void lista.recargar();
    alCambiar();
  };
  const guardarNueva = async () => {
    setError(null);
    try {
      await api(`/servicios-contratados/${servicioId}/reuniones`, {
        metodo: "POST",
        cuerpo: { titulo: f.titulo, fecha: f.fecha ? new Date(f.fecha).toISOString() : undefined, duracionMin: Number(f.duracion) || undefined, estado: f.realizada ? "REALIZADA" : "PROGRAMADA", conAcuerdos: f.realizada ? f.conAcuerdos : undefined, resumen: f.resumen || undefined },
      });
      setNueva(false);
      setF({ titulo: "", fecha: "", duracion: "60", realizada: false, conAcuerdos: true, resumen: "" });
      recargar();
    } catch (e) {
      setError(errorDe(e));
    }
  };
  const marcar = async (r: S<"Reunion">, cuerpo: Record<string, unknown>) => {
    try {
      const hecha = await api<S<"Reunion">>(`/reuniones/${r.id}`, { metodo: "PATCH", cuerpo });
      setCerrar(null);
      recargar();
      const p = hecha.pendientesCreados;
      if (p) avisar({ titulo: "Reunión cerrada", texto: `Pendientes: ${p.requerimientos} para el cliente y ${p.tareas} para Inoo.` });
    } catch (e) {
      avisar({ titulo: "No se pudo guardar la reunión", texto: errorDe(e) });
    }
  };
  return (
    <div className="tarjeta" style={{ padding: "18px 16px", display: "grid", gap: 12 }}>
      <div className="fila entre">
        <h3 className="tarjeta-titulo" style={{ fontSize: "var(--t-md)" }}>Reuniones</h3>
        <button className="boton boton--chico" onClick={() => setNueva(true)}>
          <LuCalendarPlus size={14} /> Registrar
        </button>
      </div>
      {!lista.datos ? (
        <Cargando />
      ) : (
        lista.datos.datos.map((r) => (
          <div key={r.id} style={{ display: "grid", gap: 4 }}>
            <span className="fila entre" style={{ gap: 8 }}>
              <span className="negrita texto-sm">{r.titulo}</span>
              <Etiqueta tono={r.estado === "REALIZADA" ? (r.conAcuerdos ? "verde" : "ambar") : r.estado === "CANCELADA" ? "gris" : "azul"}>
                {r.estado === "REALIZADA" ? (r.conAcuerdos ? "Con acuerdos" : "Sin acuerdos") : r.estado === "CANCELADA" ? "Cancelada" : "Programada"}
              </Etiqueta>
            </span>
            <span className="texto-xs texto-muted">
              {fDiaHora(r.fecha)}
              {r.duracionMin ? ` · ${r.duracionMin} min` : ""}
            </span>
            {r.resumen && <span className="texto-xs texto-muted">{r.resumen}</span>}
            {r.estado === "PROGRAMADA" && (
              <span className="fila" style={{ gap: 12 }}>
                <button className="enlace texto-xs" onClick={() => setCerrar(r)}>
                  Marcar realizada
                </button>
                <button className="enlace texto-xs" style={{ color: "var(--c-muted)" }} onClick={() => void marcar(r, { estado: "CANCELADA" })}>
                  Cancelar
                </button>
              </span>
            )}
          </div>
        ))
      )}
      <Modal abierto={nueva} alCerrar={() => setNueva(false)} etiqueta="Registrar reunión">
        <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>Registrar reunión</h2>
        <div className="campo">
          <label htmlFor="reu-titulo">Tema</label>
          <div className="entrada">
            <input id="reu-titulo" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} />
          </div>
        </div>
        <div className="campo">
          <label htmlFor="reu-fecha">Fecha y hora</label>
          <div className="entrada">
            <input id="reu-fecha" type="datetime-local" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
          </div>
        </div>
        <div className="campo">
          <label htmlFor="reu-duracion">Duración (minutos)</label>
          <div className="entrada">
            <input id="reu-duracion" type="number" min={15} max={480} step={15} value={f.duracion} onChange={(e) => setF({ ...f, duracion: e.target.value })} />
          </div>
        </div>
        <label className="fila texto-sm" style={{ gap: 8 }}>
          <input type="checkbox" checked={f.realizada} onChange={(e) => setF({ ...f, realizada: e.target.checked })} /> Ya se realizó
        </label>
        {f.realizada && (
          <>
            <label className="fila texto-sm" style={{ gap: 8 }}>
              <input type="checkbox" checked={f.conAcuerdos} onChange={(e) => setF({ ...f, conAcuerdos: e.target.checked })} /> Terminó con acuerdos
            </label>
            <div className="campo">
              <label htmlFor="reu-resumen">Resumen (lo ve el cliente)</label>
              <div className="entrada">
                <textarea id="reu-resumen" rows={2} value={f.resumen} onChange={(e) => setF({ ...f, resumen: e.target.value })} />
              </div>
            </div>
          </>
        )}
        {error && (
          <span className="ayuda-campo" role="alert" style={{ color: "var(--c-alerta)" }}>
            {error}
          </span>
        )}
        <button className="boton boton--primario boton--bloque" onClick={() => void guardarNueva()}>
          Guardar reunión
        </button>
      </Modal>
      <CerrarReunion servicioId={servicioId} reunion={cerrar} alCerrar={() => setCerrar(null)} alGuardar={(cuerpo) => (cerrar ? marcar(cerrar, { estado: "REALIZADA", ...cuerpo }) : Promise.resolve())} />
    </div>
  );
}

const PENDIENTE_CIERRE: [keyof S<"CierreProyecto">["pendientes"], string, string][] = [
  ["etapas", "etapa sin completar", "etapas sin completar"],
  ["tareas", "tarea abierta", "tareas abiertas"],
  ["entregables", "entregable sin aprobar", "entregables sin aprobar"],
  ["requerimientos", "requerimiento que el cliente no entregó", "requerimientos que el cliente no entregó"],
];

/** Cierre de proyecto (fase 17): lo que falta, el mensaje para el cliente y, con pendientes, confirmar. */
function CerrarProyecto({ servicioId, titulo, alCerrar, alTerminar }: { servicioId: string; titulo: string; alCerrar: () => void; alTerminar: () => void }) {
  const estado = useConsulta<S<"CierreProyecto">>(`/servicios-contratados/${servicioId}/cierre`);
  const [mensaje, setMensaje] = useState("¡Terminamos! Gracias por confiar en Inoo. Te vamos a enviar una breve encuesta para saber cómo te fue con nosotros.");
  const [forzar, setForzar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = estado.datos;
  const cerrar = async () => {
    setError(null);
    try {
      await api(`/servicios-contratados/${servicioId}/cierre`, { metodo: "POST", cuerpo: { mensaje, forzar } });
      alTerminar();
    } catch (e) {
      setError(errorDe(e) ?? "No se pudo cerrar");
    }
  };
  return (
    <Modal abierto alCerrar={alCerrar} etiqueta="Cerrar proyecto">
      <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>Cerrar {titulo}</h2>
      {!c ? (
        <Cargando />
      ) : c.cerrado ? (
        <p className="texto-sm">Este proyecto ya está cerrado.</p>
      ) : c.listo ? (
        <p className="texto-sm" style={{ color: "var(--c-exito)" }}>No queda nada abierto: el proyecto está listo para cerrarse.</p>
      ) : (
        <div className="pila" style={{ gap: 6 }}>
          <p className="texto-sm negrita">Todavía queda:</p>
          <ul className="texto-sm" style={{ margin: 0, paddingLeft: 18 }}>
            {PENDIENTE_CIERRE.filter(([k]) => c.pendientes[k] > 0).map(([k, uno, varios]) => (
              <li key={k}>{c.pendientes[k]} {c.pendientes[k] === 1 ? uno : varios}</li>
            ))}
          </ul>
          <label className="fila texto-sm" style={{ gap: 8 }}>
            <input type="checkbox" checked={forzar} onChange={(e) => setForzar(e.target.checked)} /> Cerrarlo igual
          </label>
        </div>
      )}
      <div className="campo">
        <label htmlFor="cierre-mensaje">Mensaje para el cliente</label>
        <div className="entrada">
          <textarea id="cierre-mensaje" rows={3} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
        </div>
        <span className="ayuda-campo">Lo ve en su proyecto. Al cerrar le llega el agradecimiento con la encuesta de satisfacción.</span>
      </div>
      {error && <p className="texto-xs" style={{ color: "var(--c-alerta)" }}>{error}</p>}
      <button className="boton boton--primario boton--bloque" disabled={!c || c.cerrado || (!c.listo && !forzar) || mensaje.trim().length < 10} onClick={() => void cerrar()}>
        Cerrar proyecto
      </button>
    </Modal>
  );
}

type FilaPendiente = { texto: string; de: "CLIENTE" | "INOO"; responsableId: string };

/**
 * Cerrar una reunión (reunión 15 oct): cada reunión tiene un objetivo y se documenta. El resumen es
 * obligatorio; lo que quedó pendiente se le pide al cliente (requerimiento) o se asigna en Inoo (tarea).
 */
function CerrarReunion({ servicioId, reunion, alCerrar, alGuardar }: { servicioId: string; reunion: S<"Reunion"> | null; alCerrar: () => void; alGuardar: (cuerpo: Record<string, unknown>) => Promise<void> }) {
  const equipo = useConsulta<{ datos: S<"PersonaEquipo">[] }>(reunion ? "/panel/equipo" : null);
  const [acuerdos, setAcuerdos] = useState(true);
  const [resumen, setResumen] = useState("");
  const [pendientes, setPendientes] = useState<FilaPendiente[]>([]);
  // Fase 18: con la transcripción se propone el resumen y los pendientes; se revisan antes de cerrar.
  const [transcripcion, setTranscripcion] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const avisar = useAviso();
  const proponer = async () => {
    setLeyendo(true);
    setAviso(null);
    try {
      const { propuesta: x, conIa } = await api<{ propuesta: S<"PropuestaResumenReunion">; conIa: boolean }>(`/servicios-contratados/${servicioId}/reuniones/propuesta`, { metodo: "POST", cuerpo: { transcripcion } });
      setResumen(x.resumen);
      setAcuerdos(x.conAcuerdos);
      setPendientes(x.pendientes.map((p) => ({ texto: p.texto, de: p.de, responsableId: "" })));
      setAviso(conIa ? "Revisa el resumen y los pendientes antes de cerrar." : "Borrador básico (la IA no estaba disponible): revísalo antes de cerrar.");
    } catch (e) {
      avisar({ titulo: "No pudimos leer la transcripción", texto: (e as ProblemaApi).errores?.[0]?.mensaje ?? (e as ProblemaApi).titulo });
    } finally {
      setLeyendo(false);
    }
  };
  const cambiar = (i: number, x: Partial<FilaPendiente>) => setPendientes(pendientes.map((p, j) => (j === i ? { ...p, ...x } : p)));
  const corto = resumen.trim().length < 10;
  const guardar = async () => {
    await alGuardar({
      conAcuerdos: acuerdos, resumen,
      pendientes: pendientes.filter((p) => p.texto.trim()).map((p) => (p.de === "INOO" ? { texto: p.texto, de: p.de, responsableId: p.responsableId || null } : { texto: p.texto, de: p.de })),
    });
    setResumen("");
    setPendientes([]);
    setTranscripcion("");
    setAviso(null);
  };
  return (
    <Modal abierto={!!reunion} alCerrar={alCerrar} etiqueta="Marcar reunión realizada">
      <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>{reunion?.titulo}</h2>
      <details className="desde-transcripcion">
        <summary><LuSparkles size={14} /> Resumir desde la transcripción</summary>
        <div className="campo">
          <label htmlFor="cerrar-transcripcion">Transcripción de la reunión</label>
          <div className="entrada">
            <textarea id="cerrar-transcripcion" rows={4} value={transcripcion} placeholder="Pega lo que se dijo (Meet, Zoom…)" onChange={(e) => setTranscripcion(e.target.value)} />
          </div>
        </div>
        <button className="boton" disabled={leyendo || transcripcion.trim().length < 120} onClick={() => void proponer()}>
          <LuSparkles size={14} /> {leyendo ? "Leyendo la reunión…" : "Proponer resumen y pendientes"}
        </button>
        {aviso && <p className="texto-xs" role="status" style={{ color: "var(--c-exito)" }}>{aviso}</p>}
      </details>
      <label className="fila texto-sm" style={{ gap: 8 }}>
        <input type="checkbox" checked={acuerdos} onChange={(e) => setAcuerdos(e.target.checked)} /> Terminó con acuerdos
      </label>
      <div className="campo">
        <label htmlFor="cerrar-resumen">Resumen (obligatorio, lo ve el cliente)</label>
        <div className="entrada">
          <textarea id="cerrar-resumen" rows={3} value={resumen} placeholder="Qué se vio y qué se acordó" onChange={(e) => setResumen(e.target.value)} />
        </div>
      </div>
      <div className="campo">
        <span className="rotulo">Pendientes</span>
        {pendientes.map((p, i) => (
          <div key={i} className="fila" style={{ gap: 6, alignItems: "center" }}>
            <div className="entrada" style={{ flex: 1 }}>
              <input aria-label={`Pendiente ${i + 1}`} value={p.texto} placeholder="Qué falta" onChange={(e) => cambiar(i, { texto: e.target.value })} />
            </div>
            <select className="input" aria-label={`De quién es el pendiente ${i + 1}`} style={{ width: 110 }} value={p.de} onChange={(e) => cambiar(i, { de: e.target.value as FilaPendiente["de"] })}>
              <option value="CLIENTE">Cliente</option>
              <option value="INOO">Inoo</option>
            </select>
            {p.de === "INOO" && (
              <select className="input" aria-label={`Responsable del pendiente ${i + 1}`} style={{ width: 130 }} value={p.responsableId} onChange={(e) => cambiar(i, { responsableId: e.target.value })}>
                <option value="">Sin asignar</option>
                {equipo.datos?.datos.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                  </option>
                ))}
              </select>
            )}
            <button className="boton boton--chico" aria-label={`Quitar pendiente ${i + 1}`} onClick={() => setPendientes(pendientes.filter((_, j) => j !== i))}>
              <LuTrash2 size={13} />
            </button>
          </div>
        ))}
        <button className="enlace texto-xs" style={{ justifySelf: "start" }} onClick={() => setPendientes([...pendientes, { texto: "", de: "CLIENTE", responsableId: "" }])}>
          + Agregar pendiente
        </button>
        <span className="ayuda-campo">Los del cliente le llegan como requerimiento; los de Inoo, como tareas del proyecto.</span>
      </div>
      <button className="boton boton--primario boton--bloque" disabled={corto} onClick={() => void guardar()}>
        Cerrar reunión
      </button>
    </Modal>
  );
}

/** Detalles del proyecto (reunión 15 oct): responsable, alcance y lo propio de cada servicio. */
function DetallesDelProyecto({ d, alGuardar }: { d: Perfil; alGuardar: (cuerpo: Record<string, unknown>) => Promise<void> }) {
  const equipo = useConsulta<{ datos: S<"PersonaEquipo">[] }>("/panel/equipo");
  const [editando, setEditando] = useState(false);
  const inicial = () => ({
    responsableId: d.responsable?.id ?? "", alcance: d.alcance ?? "", tamano: d.detalle?.tamano ?? "", cms: d.detalle?.cms ?? "", alcanceWeb: d.detalle?.alcanceWeb ?? "",
    paginas: d.detalle?.paginas?.toString() ?? "", productos: d.detalle?.productos?.toString() ?? "", agenteIa: !!d.detalle?.agenteIa, whatsappApi: !!d.detalle?.whatsappApi,
    enlaceCosmiq: d.detalle?.enlaceCosmiq ?? "",
    ...Object.fromEntries(Object.entries(bolsaDe(d.variante?.codigo, d.detalle)).map(([k, v]) => [`bolsa.${k}`, typeof v === "boolean" ? v : String(v)])),
  });
  const [f, setF] = useState<ReturnType<typeof inicial> & Record<string, string | boolean>>(inicial);
  const esWeb = d.codigo === "WEB";
  const esCrm = d.codigo === "CRM_IMPLEMENTACION" || d.codigo === "CRM_INTEGRACION";
  const esSoporte = esPorConsumo(d.codigo);
  const conCosmiq = esServicioCrm(d.codigo, d.variante?.codigo ?? null);
  const delPlan = BOLSAS_POR_PLAN[d.variante?.codigo === "CRM" ? "CRM" : "WEB"];
  const guardar = async () => {
    const detalle: Record<string, unknown> = { ...d.detalle };
    if (esSoporte) {
      detalle.bolsa = {
        ticketsComplejos: Number(f["bolsa.ticketsComplejos"]), ticketsBasicos: Number(f["bolsa.ticketsBasicos"]),
        horasMeet: Number(String(f["bolsa.horasMeet"]).replace(",", ".")), whatsappIlimitado: f["bolsa.whatsappIlimitado"] === true,
      };
    }
    const poner = (k: string, v: unknown) => (v === "" || v === undefined ? delete detalle[k] : (detalle[k] = v));
    poner("tamano", f.tamano);
    if (esWeb) {
      poner("cms", f.cms);
      poner("alcanceWeb", f.alcanceWeb);
      poner("paginas", f.paginas === "" ? "" : Number(f.paginas));
      poner("productos", f.productos === "" ? "" : Number(f.productos));
    }
    if (esCrm) {
      detalle.agenteIa = f.agenteIa;
      detalle.whatsappApi = f.whatsappApi;
    }
    if (conCosmiq) poner("enlaceCosmiq", String(f.enlaceCosmiq).trim());
    await alGuardar({ responsableId: f.responsableId || null, alcance: f.alcance || null, detalle });
    setEditando(false);
  };
  const opciones = (id: string, etiqueta: string, valor: string, cambiar: (v: string) => void, xs: Record<string, string>) => (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <select id={id} className="input" value={valor} onChange={(e) => cambiar(e.target.value)}>
        <option value="">—</option>
        {Object.entries(xs).map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <div className="tarjeta" style={{ padding: "18px 16px", display: "grid", gap: 8 }}>
      <div className="fila entre">
        <h3 className="tarjeta-titulo" style={{ fontSize: "var(--t-md)" }}>Detalles del proyecto</h3>
        <button className="boton boton--chico" onClick={() => { setF(inicial()); setEditando(true); }}>
          Editar
        </button>
      </div>
      <div className="fila entre texto-sm">
        <span className="texto-muted">Responsable</span>
        <span className="negrita">{d.responsable?.nombre ?? "Sin asignar"}</span>
      </div>
      {d.detalle?.tamano && (
        <div className="fila entre texto-sm">
          <span className="texto-muted">Tamaño</span>
          <span className="negrita">{TAMANO[d.detalle.tamano]}</span>
        </div>
      )}
      {d.detalle?.cms && (
        <div className="fila entre texto-sm">
          <span className="texto-muted">Plataforma</span>
          <span className="negrita">{CMS[d.detalle.cms]}</span>
        </div>
      )}
      {conCosmiq && d.detalle?.enlaceCosmiq && (
        <div className="fila entre texto-sm">
          <span className="texto-muted">Cosmiq</span>
          <a className="negrita" href={d.detalle.enlaceCosmiq} target="_blank" rel="noreferrer">
            Abrir cuenta <LuExternalLink size={12} />
          </a>
        </div>
      )}
      {d.alcance && <p className="texto-xs texto-muted">{d.alcance}</p>}
      <Modal abierto={editando} alCerrar={() => setEditando(false)} etiqueta="Detalles del proyecto">
        <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>Detalles del proyecto</h2>
        {opciones("dp-responsable", "Responsable en Inoo", f.responsableId, (v) => setF({ ...f, responsableId: v }), Object.fromEntries((equipo.datos?.datos ?? []).map((u) => [u.id, u.nombre])))}
        {opciones("dp-tamano", "Tamaño", f.tamano, (v) => setF({ ...f, tamano: v }), TAMANO)}
        {esWeb && (
          <>
            {opciones("dp-cms", "Plataforma", f.cms, (v) => setF({ ...f, cms: v }), CMS)}
            {opciones("dp-alcance-web", "¿Qué incluye?", f.alcanceWeb, (v) => setF({ ...f, alcanceWeb: v }), { SOLO_WEB: "Solo el sitio", WEB_Y_CMS: "Sitio y panel de administración" })}
            <div className="fila" style={{ gap: 8 }}>
              <div className="campo" style={{ flex: 1 }}>
                <label htmlFor="dp-paginas">Páginas</label>
                <div className="entrada">
                  <input id="dp-paginas" type="number" min={0} value={f.paginas} onChange={(e) => setF({ ...f, paginas: e.target.value })} />
                </div>
              </div>
              <div className="campo" style={{ flex: 1 }}>
                <label htmlFor="dp-productos">Productos</label>
                <div className="entrada">
                  <input id="dp-productos" type="number" min={0} value={f.productos} onChange={(e) => setF({ ...f, productos: e.target.value })} />
                </div>
              </div>
            </div>
          </>
        )}
        {esSoporte && (
          <div className="campo">
            <span className="rotulo">Bolsa del mes (del plan: {delPlan.ticketsComplejos} complejos, {delPlan.ticketsBasicos} básicos, {delPlan.horasMeet} h de Meet)</span>
            <div className="fila" style={{ gap: 8 }}>
              {(
                [
                  ["bolsa.ticketsComplejos", "Complejos"],
                  ["bolsa.ticketsBasicos", "Básicos"],
                  ["bolsa.horasMeet", "Horas de Meet"],
                ] as const
              ).map(([k, t]) => (
                <div key={k} className="campo" style={{ flex: 1 }}>
                  <label htmlFor={`dp-${k}`}>{t}</label>
                  <div className="entrada">
                    <input id={`dp-${k}`} type="number" min={0} step={k === "bolsa.horasMeet" ? 0.5 : 1} value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
                  </div>
                </div>
              ))}
            </div>
            <label className="fila texto-sm" style={{ gap: 8 }}>
              <input type="checkbox" checked={f["bolsa.whatsappIlimitado"] === true} onChange={(e) => setF({ ...f, "bolsa.whatsappIlimitado": e.target.checked })} /> WhatsApp ilimitado
            </label>
          </div>
        )}
        {esCrm && (
          <>
            <label className="fila texto-sm" style={{ gap: 8 }}>
              <input type="checkbox" checked={f.agenteIa} onChange={(e) => setF({ ...f, agenteIa: e.target.checked })} /> Incluye agente de IA
            </label>
            <label className="fila texto-sm" style={{ gap: 8 }}>
              <input type="checkbox" checked={f.whatsappApi} onChange={(e) => setF({ ...f, whatsappApi: e.target.checked })} /> Incluye WhatsApp API
            </label>
          </>
        )}
        {conCosmiq && (
          <div className="campo">
            <label htmlFor="dp-cosmiq">Enlace a la cuenta en Cosmiq (lo ve el cliente)</label>
            <div className="entrada">
              <input id="dp-cosmiq" type="url" placeholder="https://" value={String(f.enlaceCosmiq)} onChange={(e) => setF({ ...f, enlaceCosmiq: e.target.value })} />
            </div>
          </div>
        )}
        <div className="campo">
          <label htmlFor="dp-alcance">Alcance prometido (lo ve el cliente)</label>
          <div className="entrada">
            <textarea id="dp-alcance" rows={3} value={f.alcance} onChange={(e) => setF({ ...f, alcance: e.target.value })} />
          </div>
        </div>
        <button className="boton boton--primario boton--bloque" onClick={() => void guardar()}>
          Guardar
        </button>
      </Modal>
    </div>
  );
}

function ComentariosEquipo({ servicioId }: { servicioId: string }) {
  const avisar = useAviso();
  const lista = useConsulta<{ datos: S<"ComentarioProyecto">[] }>(`/servicios-contratados/${servicioId}/comentarios`);
  const [texto, setTexto] = useState("");
  const [interno, setInterno] = useState(false);
  const enviar = async () => {
    try {
      await api(`/servicios-contratados/${servicioId}/comentarios`, { metodo: "POST", cuerpo: { texto, interno }, idempotente: true });
      setTexto("");
      void lista.recargar();
    } catch (e) {
      avisar({ titulo: "No se pudo enviar", texto: errorDe(e) });
    }
  };
  return (
    <section className="tarjeta" style={{ padding: "20px 18px", display: "grid", gap: 12 }}>
      <h2 className="tarjeta-titulo">Comentarios y consultas</h2>
      {lista.datos?.datos.map((c) => (
        <div key={c.id} style={{ display: "grid", gap: 2, padding: c.interno ? "8px 10px" : 0, borderRadius: 10, background: c.interno ? "var(--c-fondo)" : undefined }}>
          <span className="negrita texto-sm">
            {c.autor.nombre}
            {c.deEquipo ? <span className="texto-primario"> · Inoo</span> : <span className="texto-muted"> · cliente</span>}
            {c.interno && (
              <span className="texto-muted texto-xs">
                {" "}
                <LuLock size={11} /> nota interna
              </span>
            )}
          </span>
          <span className="texto-xs texto-muted">{fDiaHora(c.creadoEn)}{c.editadoEn ? <span title={`Corregido el ${fDiaHora(c.editadoEn)}`}> · editado</span> : null}</span>
          <TextoComentario servicioId={servicioId} c={c} alCambiar={() => void lista.recargar()} />
        </div>
      ))}
      <div className="entrada">
        <textarea aria-label="Comentario" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Responde al cliente o deja una nota para el equipo…" />
      </div>
      <div className="fila entre">
        <label className="fila texto-sm" style={{ gap: 8 }}>
          <input type="checkbox" checked={interno} onChange={(e) => setInterno(e.target.checked)} /> Nota interna (el cliente no la ve)
        </label>
        <button className="boton" disabled={texto.trim().length < 2} onClick={() => void enviar()}>
          Enviar
        </button>
      </div>
    </section>
  );
}

// ═════════════════════════════════════════════ Ficha: contratar un servicio desde su plantilla

/**
 * Contrata un servicio del catálogo (proyecto predeterminado, con las etapas de su plantilla). Desde la ficha del
 * cliente llega `clienteId`; desde «Proyectos → Nuevo proyecto» (8 nov) llega `clientes` y se elige de la lista.
 */
export function NuevoServicio({ clienteId, clientes, cabecera, abierto, alCerrar, alCrear, tableroId }: {
  clienteId?: string; clientes?: { id: string; nombre: string }[]; cabecera?: ReactNode; abierto: boolean; alCerrar: () => void; alCrear: (s: S<"ServicioCliente">) => void;
  /** 25 nov (fusión): el proyecto (tablero) del que este servicio es la parte del cliente. */
  tableroId?: string;
}) {
  const avisar = useAviso();
  const [cid, setCid] = useState(clienteId ?? "");
  const catalogo = useConsulta<{ datos: S<"ServicioCatalogo">[] }>(abierto ? "/servicios" : null);
  const vacio = { servicio: "", variante: "", fechaInicio: "", marca: "", crm: "", licencias: "", usuarios: "", piezas: "", tamano: "MEDIANO", responsableId: "", alcance: "" };
  const [f, setF] = useState(vacio);
  const [personalizado, setPersonalizado] = useState(false);
  const [sinPedidos, setSinPedidos] = useState(false);
  const [etapas, setEtapas] = useState([{ nombre: "", avancePct: "", diasHabiles: "", reunionClave: "" }]);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const cat = catalogo.datos?.datos.find((c) => c.codigo === f.servicio);
  const plantillas = useConsulta<{ datos: S<"PlantillaProyecto">[] }>(abierto && f.servicio ? `/plantillas?servicio=${f.servicio}` : null);
  const reqs = useConsulta<{ datos: S<"PlantillaRequerimiento">[] }>(abierto ? "/plantillas-requerimiento" : null);
  const equipo = useConsulta<{ datos: S<"PersonaEquipo">[] }>(abierto ? "/panel/equipo" : null);
  const plantilla = plantillas.datos?.datos.find((p) => p.variante === (f.variante || null)) ?? plantillas.datos?.datos.find((p) => p.variante === null);
  const aPedir = requerimientosAlContratar(plantilla?.requerimientos ?? []).map((c) => reqs.datos?.datos.find((r) => r.codigo === c)?.nombre ?? c);
  const esCrm = f.servicio === "CRM_IMPLEMENTACION" || f.servicio === "CRM_INTEGRACION";
  const esProyecto = cat?.modalidad === "PROYECTO";
  const contratar = async () => {
    setErrores({});
    if (!cid) {
      setErrores({ cliente: "Elige el cliente" });
      return;
    }
    const detalle: Record<string, unknown> = {};
    if (esCrm && f.crm) detalle.crm = f.crm;
    if (esCrm && f.licencias) detalle.licencias = Number(f.licencias);
    if (esCrm && f.usuarios) detalle.usuarios = Number(f.usuarios);
    if (esProyecto && !personalizado) detalle.tamano = f.tamano;
    try {
      const creado = await api<S<"ServicioCliente">>(`/clientes/${cid}/servicios`, {
        metodo: "POST",
        cuerpo: {
          servicioCodigo: f.servicio || undefined, variante: f.variante || null, fechaInicio: f.fechaInicio || undefined, marca: f.marca || null, detalle,
          responsableId: f.responsableId || null, alcance: f.alcance || null,
          etapas: personalizado ? etapas.map((e) => ({ nombre: e.nombre, avancePct: Number(e.avancePct), diasHabiles: Number(e.diasHabiles), reunionClave: e.reunionClave || null })) : undefined,
          entregables: f.servicio === "SOCIAL_MEDIA_PRO" && f.piezas ? [{ tipoPieza: "COPY", cantidadMensual: Number(f.piezas) }] : undefined,
          ...(tableroId ? { inooworkProyectoId: tableroId } : {}),
          ...(sinPedidos ? { sinPedidos: true } : {}),
        },
      });
      avisar({ titulo: tableroId ? "Compartido con el cliente" : "Servicio contratado", texto: aPedir.length && !sinPedidos ? `Se le pidió al cliente: ${aPedir.join(", ")}.` : "El cliente ya lo ve en su portal." });
      setF(vacio);
      setPersonalizado(false);
      alCrear(creado);
      alCerrar();
    } catch (e) {
      const p = e as ProblemaApi;
      setErrores(Object.fromEntries(p.errores.map((x) => [x.campo, x.mensaje])));
      if (!p.errores.length) avisar({ titulo: p.titulo });
    }
  };
  const err = (k: string) =>
    errores[k] ? (
      <span className="ayuda-campo" role="alert" style={{ color: "var(--c-alerta)" }}>
        {errores[k]}
      </span>
    ) : null;
  const campo = (k: keyof typeof f, etiqueta: string, tipo = "text") => (
    <div className="campo">
      <label htmlFor={`ns-${k}`}>{etiqueta}</label>
      <div className="entrada">
        <input id={`ns-${k}`} type={tipo} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      </div>
      {err(k === "licencias" || k === "usuarios" ? `detalle.${k}` : k)}
    </div>
  );
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} etiqueta="Nuevo servicio">
      {cabecera ?? <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>Nuevo servicio</h2>}
      {clientes && (
        <div className="campo">
          <label htmlFor="ns-cliente">Cliente</label>
          <select id="ns-cliente" className="input" value={cid} onChange={(e) => setCid(e.target.value)}>
            <option value="">Elige el cliente</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          {err("cliente")}
        </div>
      )}
      <div className="campo">
        <label htmlFor="ns-servicio">Servicio</label>
        <select id="ns-servicio" className="input" value={f.servicio} onChange={(e) => setF({ ...f, servicio: e.target.value, variante: "" })}>
          <option value="">Elige un servicio</option>
          {catalogo.datos?.datos.map((c) => (
            <option key={c.codigo} value={c.codigo}>
              {c.nombre}
            </option>
          ))}
        </select>
        {err("servicioCodigo")}
      </div>
      {!!cat?.variantes.length && (
        <div className="campo">
          <label htmlFor="ns-variante">Tipo</label>
          <select id="ns-variante" className="input" value={f.variante} onChange={(e) => setF({ ...f, variante: e.target.value })}>
            <option value="">Elige el tipo</option>
            {cat.variantes.map((v) => (
              <option key={v.codigo} value={v.codigo}>
                {v.nombre}
              </option>
            ))}
          </select>
          {err("variante")}
        </div>
      )}
      {campo("fechaInicio", "Fecha de inicio", "date")}
      {campo("marca", "Marca (opcional, va en el título)")}
      {esCrm && (
        <>
          {campo("crm", "CRM")}
          {campo("licencias", "Licencias", "number")}
          {campo("usuarios", "Usuarios", "number")}
        </>
      )}
      {f.servicio === "SOCIAL_MEDIA_PRO" && campo("piezas", "Piezas al mes", "number")}
      <div className="campo">
        <label htmlFor="ns-responsable">Responsable en Inoo</label>
        <select id="ns-responsable" className="input" value={f.responsableId} onChange={(e) => setF({ ...f, responsableId: e.target.value })}>
          <option value="">El responsable de la cuenta (si tiene uno)</option>
          {equipo.datos?.datos.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
        {err("responsableId")}
      </div>
      <div className="campo">
        <label htmlFor="ns-alcance">Alcance prometido (opcional, lo ve el cliente)</label>
        <div className="entrada">
          <textarea id="ns-alcance" rows={2} value={f.alcance} placeholder="Ej.: e-commerce mediano, 15 páginas y 50 productos" onChange={(e) => setF({ ...f, alcance: e.target.value })} />
        </div>
      </div>
      {esProyecto && (
        <label className="fila texto-sm" style={{ gap: 8 }}>
          <input type="checkbox" checked={personalizado} onChange={(e) => setPersonalizado(e.target.checked)} /> Proyecto personalizado (etapas propias)
        </label>
      )}
      {esProyecto && !personalizado && (
        <div className="campo">
          <span className="rotulo" id="ns-tamano">Tamaño</span>
          <div className="chips" role="radiogroup" aria-labelledby="ns-tamano">
            {Object.entries(TAMANO).map(([v, t]) => (
              <button key={v} type="button" className="chip" aria-pressed={f.tamano === v} onClick={() => setF({ ...f, tamano: v })}>
                {t}
              </button>
            ))}
          </div>
          <span className="ayuda-campo">Ajusta los días de cada etapa de la plantilla.</span>
        </div>
      )}
      {personalizado && (
        <div className="campo">
          <span className="rotulo">Etapas (el % acumulado termina en 100)</span>
          {etapas.map((e, i) => (
            <div key={i} className="fila" style={{ gap: 6 }}>
              <div className="entrada" style={{ flex: 2 }}>
                <input aria-label={`Nombre de la etapa ${i + 1}`} placeholder="Nombre" value={e.nombre} onChange={(x) => setEtapas(etapas.map((y, j) => (j === i ? { ...y, nombre: x.target.value } : y)))} />
              </div>
              <div className="entrada" style={{ width: 70 }}>
                <input aria-label={`% de la etapa ${i + 1}`} placeholder="%" type="number" value={e.avancePct} onChange={(x) => setEtapas(etapas.map((y, j) => (j === i ? { ...y, avancePct: x.target.value } : y)))} />
              </div>
              <div className="entrada" style={{ width: 70 }}>
                <input aria-label={`Días de la etapa ${i + 1}`} placeholder="días" type="number" value={e.diasHabiles} onChange={(x) => setEtapas(etapas.map((y, j) => (j === i ? { ...y, diasHabiles: x.target.value } : y)))} />
              </div>
              <div className="entrada" style={{ flex: 2 }}>
                <input aria-label={`Reunión clave de la etapa ${i + 1}`} placeholder="Reunión clave (opcional)" value={e.reunionClave} onChange={(x) => setEtapas(etapas.map((y, j) => (j === i ? { ...y, reunionClave: x.target.value } : y)))} />
              </div>
            </div>
          ))}
          <button className="enlace texto-xs" style={{ justifySelf: "start" }} onClick={() => setEtapas([...etapas, { nombre: "", avancePct: "", diasHabiles: "", reunionClave: "" }])}>
            + Agregar etapa
          </button>
          {Object.entries(errores).filter(([k]) => k.startsWith("etapas")).slice(0, 1).map(([k, m]) => (
            <span key={k} className="ayuda-campo" role="alert" style={{ color: "var(--c-alerta)" }}>
              {m}
            </span>
          ))}
        </div>
      )}
      {plantilla && !personalizado && (
        <p className="texto-xs texto-muted">
          {plantilla.etapas?.length ? <>{plantilla.etapas.length} etapas · {plantilla.reunionesOptimas} reuniones clave</> : "Sin etapas: se mide por consumo cada mes"}
          {aPedir.length > 0 && !sinPedidos && <> · Se le pedirá al cliente: {aPedir.join(", ")}</>}
        </p>
      )}
      <label className="fila texto-sm" style={{ gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" checked={sinPedidos} onChange={(e) => setSinPedidos(e.target.checked)} style={{ marginTop: 3 }} />
        <span>No pedirle nada al cliente ahora <span className="texto-muted">(un proyecto que ya está en marcha: sin formularios ni aviso)</span></span>
      </label>
      <button className="boton boton--primario boton--bloque" onClick={() => void contratar()}>
        <LuPlus size={16} /> {tableroId ? "Compartir con el cliente" : "Contratar"}
      </button>
    </Modal>
  );
}

// ═════════════════════════════════════════════ Ficha: estado de pago (reunión 15 oct)
// Exclusivo de Administración y Finanzas: «Al día» o «Atrasado» desde una fecha, sin cuotas ni montos.
// El resto del equipo solo ve la alerta cuando el atraso llega al umbral, para coordinar antes de seguir.

export function EstadoPagoDelCliente({ clienteId }: { clienteId: string }) {
  const { sesion } = usePortal();
  const esFinanzas = ROLES_FINANZAS.includes(sesion?.usuario.rolEquipo ?? "");
  const { datos: d, recargar } = useConsulta<S<"EstadoPago">>(`/clientes/${clienteId}/estado-pago`);
  const [abierto, setAbierto] = useState(false);
  if (!d) return null;
  if (!esFinanzas) {
    if (!d.alertaOperaciones) return null;
    return (
      <Aviso icono={<LuWallet size={18} />} tono="alerta" titulo={`Pago atrasado ${d.diasAtraso} días`}>
        Coordina con Finanzas antes de seguir con el proyecto.
      </Aviso>
    );
  }
  const atrasado = d.situacion === "ATRASADO";
  return (
    <div className="tarjeta" style={{ padding: "22px 16px", display: "grid", gap: 10 }}>
      <div className="fila entre">
        <h3 className="tarjeta-titulo">Estado de pago</h3>
        <button className="boton boton--chico" onClick={() => setAbierto(true)}>
          Cambiar estado
        </button>
      </div>
      <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
        <Etiqueta tono={atrasado ? "rojo" : "verde"}>{atrasado ? `Atrasado · ${d.diasAtraso} ${d.diasAtraso === 1 ? "día" : "días"}` : "Al día"}</Etiqueta>
        {d.alertaOperaciones && <span className="texto-xs" style={{ color: "var(--c-error)" }}>Operaciones ve la alerta (desde {d.umbralDias} días)</span>}
      </div>
      {atrasado && d.atrasadoDesde && <p className="texto-xs texto-muted">Sin pagar desde el {fCorta(d.atrasadoDesde)}</p>}
      {d.nota && <p className="texto-sm">{d.nota}</p>}
      {d.actualizadoPor && d.actualizadoEn && (
        <p className="texto-xs texto-muted">
          Actualizado por {d.actualizadoPor.nombre} · {fDiaHora(d.actualizadoEn)}
        </p>
      )}
      <p className="texto-xs texto-muted">El cliente solo ve «Al día» o «Atrasado», sin montos.</p>
      <CambiarEstadoPago clienteId={clienteId} actual={d} abierto={abierto} alCerrar={() => setAbierto(false)} alGuardar={() => void recargar()} />
    </div>
  );
}

function CambiarEstadoPago({ clienteId, actual, abierto, alCerrar, alGuardar }: { clienteId: string; actual: S<"EstadoPago">; abierto: boolean; alCerrar: () => void; alGuardar: () => void }) {
  const avisar = useAviso();
  const [situacion, setSituacion] = useState<S<"SituacionPago">>(actual.situacion);
  const [desde, setDesde] = useState(actual.atrasadoDesde ?? "");
  const [nota, setNota] = useState(actual.nota ?? "");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const guardar = async () => {
    setErrores({});
    try {
      await api(`/clientes/${clienteId}/estado-pago`, { metodo: "PUT", cuerpo: situacion === "ATRASADO" ? { situacion, atrasadoDesde: desde || undefined, nota: nota || null } : { situacion, nota: nota || null } });
      avisar({ titulo: situacion === "ATRASADO" ? "Marcado como atrasado" : "Marcado al día" });
      alGuardar();
      alCerrar();
    } catch (e) {
      setErrores(Object.fromEntries((e as ProblemaApi).errores.map((x) => [x.campo, x.mensaje])));
    }
  };
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} etiqueta="Estado de pago">
      <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600 }}>Estado de pago</h2>
      <div className="campo">
        <span className="rotulo" id="pago-situacion">¿Cómo está el cliente?</span>
        <div className="chips" role="radiogroup" aria-labelledby="pago-situacion">
          {(
            [
              ["AL_DIA", "Al día"],
              ["ATRASADO", "Atrasado"],
            ] as const
          ).map(([v, t]) => (
            <button key={v} type="button" className="chip" aria-pressed={situacion === v} onClick={() => setSituacion(v)}>
              {t}
            </button>
          ))}
        </div>
        {errores.situacion && <span className="ayuda-campo" role="alert" style={{ color: "var(--c-alerta)" }}>{errores.situacion}</span>}
      </div>
      {situacion === "ATRASADO" && (
        <div className="campo">
          <label htmlFor="pago-desde">Sin pagar desde</label>
          <div className="entrada">
            <input id="pago-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
          </div>
          {errores.atrasadoDesde && <span className="ayuda-campo" role="alert" style={{ color: "var(--c-alerta)" }}>{errores.atrasadoDesde}</span>}
        </div>
      )}
      <div className="campo">
        <label htmlFor="pago-nota">Nota interna (opcional)</label>
        <div className="entrada">
          <textarea id="pago-nota" rows={2} placeholder="Qué cuota es o qué se conversó con el cliente" value={nota} onChange={(e) => setNota(e.target.value)} />
        </div>
      </div>
      <button className="boton boton--primario boton--bloque" onClick={() => void guardar()}>
        Guardar
      </button>
    </Modal>
  );
}
