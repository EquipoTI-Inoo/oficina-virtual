"use client";
/**
 * RRHH con la estructura de InooWork (5 dic 2026, pedido de Joaquín tras recorrer InooWork como colaborador y como
 * Administración). Lo que el equipo ya conocía, con el estilo del portal:
 *  · Inicio: tarjetas del mes, horario semanal, calendario con marcas, cumpleaños y avisos del día.
 *  · Asistencia (reloj, foto, estado actual), Justificaciones y Horas extra (formulario + estado de mis solicitudes).
 *  · Centro de solicitudes, Comunicaciones (comunicados y encuestas), Panel de Administración, Reportes del día y el
 *    detalle de cada colaborador. Mi perfil y mi horario los cambia cada persona; el estado Activa/Receso/Ausente también.
 */
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { LuCake, LuCalendarDays, LuCamera, LuChartColumn, LuCheck, LuClock, LuDownload, LuMapPin, LuMegaphone, LuPlus, LuTriangleAlert, LuUsers, LuX, LuZap } from "react-icons/lu";
import { api, descargarDesde, Enlace, fCorta, fDiaHora, useConsulta, type S } from "../base";
import { Cabecera, Cargando, ErrorCarga, Estructura, Etiqueta, Modal, useAviso, usePortal } from "../componentes";
import { AREAS, NOMBRE_AREA, type Area } from "../dominio/ia-equipo";
import { DIAS_SEMANA, NOMBRE_TIPO_SOLICITUD, type TipoSolicitud } from "../dominio/rrhh";
import { EditorFichaRrhh, ESTADO_ASISTENCIA, FilaSolicitud, hora, mensaje, NuevaSolicitud, PorAprobar, textoHoras, TomarFoto, ubicacion } from "./rrhh";

const hoyLima = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const nombreMes = (mes: string) => { const [a, m] = mes.split("-").map(Number); return `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} de ${a}`; };
const moverMes = (mes: string, n: number) => { const [a, m] = mes.split("-").map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };
const area = (a: string | null) => (a ? NOMBRE_AREA[a as Area] ?? a : "—");

// ───────────────────────────── piezas comunes

/** Las cinco tarjetas del mes (Inicio y detalle del colaborador de InooWork). */
export function TarjetasMes({ t }: { t: S<"TarjetasMes"> }) {
  const debe = t.horasExtraDisponibles < 0;
  const items: [string, ReactNode, string, ReactNode][] = [
    ["Puntualidad", `${t.puntualidad} %`, "verde", <LuCheck key="p" size={16} />],
    ["Tardanzas", t.tardanzas, "ambar", <LuClock key="t" size={16} />],
    [debe ? "Horas que debe" : "Horas extra disponibles", textoHoras(Math.abs(t.horasExtraDisponibles)), debe ? "rojo" : "azul", <LuZap key="h" size={16} />],
    ["Justificaciones pendientes", t.justificacionesPendientes, "violeta", <LuTriangleAlert key="j" size={16} />],
    ["Días laborados", t.diasLaborados, "gris", <LuCalendarDays key="d" size={16} />],
  ];
  return (
    <div className="tarjetas-mes">
      {items.map(([titulo, valor, tono, icono]) => (
        <div key={titulo} className={`tarjeta tarjeta-mes tarjeta-mes--${tono}`}>
          <span className="tarjeta-mes-icono" aria-hidden="true">{icono}</span>
          <span className="texto-xs texto-muted">{titulo}</span>
          <strong className="tarjeta-mes-valor">{valor}</strong>
        </div>
      ))}
    </div>
  );
}

/** Horario semanal en lista (Inicio de InooWork). */
export function HorarioSemanal({ horario, titulo = "Horario semanal" }: { horario: S<"FichaRrhh">["horario"]; titulo?: string }) {
  return (
    <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label={titulo}>
      <h2 className="seccion-titulo" style={{ marginBottom: 8 }}>{titulo}</h2>
      <ul className="pila" style={{ gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
        {DIAS_SEMANA.map((d) => {
          // Sin horario cargado, de lunes a viernes de 9:00 a 18:00 (lo que usa el portal para la tardanza).
          const bs = horario.length ? horario.filter((b) => b.dia === d) : DIAS_SEMANA.indexOf(d) < 5 ? [{ dia: d, inicio: "09:00", fin: "18:00", tipo: "presencial" as const }] : [];
          return (
            <li key={d} className="fila" style={{ gap: 8, alignItems: "center" }}>
              <span className="texto-xs" style={{ width: 36, fontWeight: 600 }}>{d.slice(0, 3).toUpperCase()}</span>
              {bs.length ? bs.map((b, i) => <Etiqueta key={i} tono={b.tipo === "virtual" ? "azul" : "violeta"}>{b.inicio}–{b.fin}{b.tipo === "virtual" ? " · virtual" : ""}</Etiqueta>)
                : <span className="texto-xs texto-muted">Libre</span>}
            </li>
          );
        })}
      </ul>
      {!horario.length && <p className="texto-xs texto-muted" style={{ margin: "8px 0 0" }}>Horario por defecto. Cárgalo en Mi cuenta → Mi horario semanal.</p>}
    </section>
  );
}

const ESTILO_DIA: Record<string, [string, string]> = {
  PUNTUAL: ["Puntual", "verde"], TARDE: ["Tarde", "ambar"], VIRTUAL: ["Virtual", "azul"], VACACIONES: ["Vacaciones", "violeta"],
  JUSTIFICADO: ["Justificado", "azul"], FERIADO: ["Feriado", "gris"], FALTA: ["Falta", "rojo"], LIBRE: ["Libre", "gris"],
};
/** Calendario del mes con las marcas (registro de asistencia de InooWork). Empieza el domingo, como allá. */
export function CalendarioMes({ dias, mes, alCambiarMes }: { dias: S<"DiaMes">[]; mes: string; alCambiarMes?: (m: string) => void }) {
  const primero = new Date(`${mes}-01T12:00:00Z`).getUTCDay();
  const hoy = hoyLima();
  return (
    <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Registro de asistencia">
      <div className="fila entre" style={{ marginBottom: 8 }}>
        <h2 className="seccion-titulo" style={{ margin: 0 }}>{nombreMes(mes)}</h2>
        {alCambiarMes && (
          <span className="fila" style={{ gap: 4 }}>
            <button type="button" className="boton-icono" aria-label="Mes anterior" onClick={() => alCambiarMes(moverMes(mes, -1))}>‹</button>
            <button type="button" className="boton-icono" aria-label="Mes siguiente" onClick={() => alCambiarMes(moverMes(mes, 1))}>›</button>
          </span>
        )}
      </div>
      <div className="calendario-mes" role="grid">
        {["D", "L", "M", "X", "J", "V", "S"].map((d) => <span key={d} className="calendario-mes-cab" role="columnheader">{d}</span>)}
        {Array.from({ length: primero }, (_, i) => <span key={`v${i}`} />)}
        {dias.map((d) => {
          const [texto, tono] = d.estado ? ESTILO_DIA[d.estado] : ["", ""];
          return (
            <span key={d.fecha} role="gridcell" className={`calendario-mes-dia${tono ? ` calendario-mes-dia--${tono}` : ""}${d.fecha === hoy ? " calendario-mes-dia--hoy" : ""}`}
              title={`${fCorta(d.fecha)}${texto ? ` · ${texto}` : ""}${d.entrada ? ` · ${hora(d.entrada)}${d.salida ? `–${hora(d.salida)}` : ""}` : ""}`}>
              <span>{Number(d.fecha.slice(8))}</span>
              {d.entrada && <span className="calendario-mes-hora">{hora(d.entrada)}</span>}
              {!d.entrada && texto && d.estado !== "LIBRE" && <span className="calendario-mes-hora">{texto}</span>}
            </span>
          );
        })}
      </div>
      <p className="texto-xs texto-muted fila" style={{ gap: 10, flexWrap: "wrap", margin: "8px 0 0" }}>
        {["PUNTUAL", "TARDE", "VIRTUAL", "VACACIONES", "FALTA"].map((e) => <span key={e}><span className={`punto punto--${ESTILO_DIA[e][1]}`} /> {ESTILO_DIA[e][0]}</span>)}
      </p>
    </section>
  );
}

export function ProximosCumpleanos({ lista }: { lista: S<"Cumpleanos">[] }) {
  return (
    <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Próximos cumpleaños">
      <h2 className="seccion-titulo" style={{ marginBottom: 8 }}><LuCake size={16} /> Próximos cumpleaños</h2>
      {!lista.length ? <p className="texto-sm texto-muted">Nadie cargó su cumpleaños todavía (Mi cuenta → Mi perfil).</p> : (
        <ul className="pila" style={{ gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
          {lista.slice(0, 6).map((c) => (
            <li key={c.usuarioId} className="fila entre" style={{ gap: 8 }}>
              <span className="texto-sm">{c.nombre}</span>
              <span className="texto-xs texto-muted">{c.dias === 0 ? "¡Hoy!" : `${fCorta(c.fecha).slice(0, 6)} · en ${c.dias} ${c.dias === 1 ? "día" : "días"}`}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Lo que InooWork mostraba en ventanas emergentes (cumpleaños, comunicado, contrato, vacaciones), como franjas que se cierran por hoy. */
function AvisosDelDia({ a }: { a: S<"ResumenRrhh">["avisos"] }) {
  const clave = `inoo.avisos-rrhh.${hoyLima()}`;
  const [cerrados, setCerrados] = useState<string[]>([]);
  useEffect(() => { try { setCerrados(JSON.parse(localStorage.getItem(clave) ?? "[]")); } catch { /* sin almacenamiento */ } }, [clave]);
  const cerrar = (id: string) => {
    const xs = [...cerrados, id];
    setCerrados(xs);
    try { localStorage.setItem(clave, JSON.stringify(xs)); } catch { /* solo por esta visita */ }
  };
  const avisos: [string, ReactNode, ReactNode][] = [];
  if (a.miCumpleanos) avisos.push(["mio", <LuCake key="i" size={18} />, <><strong>¡Feliz cumpleaños!</strong> De parte de toda la familia Inoo.</>]);
  if (a.cumpleanosHoy.length) avisos.push(["cumple", <LuCake key="i" size={18} />, <>Hoy cumple{a.cumpleanosHoy.length > 1 ? "n" : ""} años <strong>{a.cumpleanosHoy.join(", ")}</strong>. ¡Salúdal{a.cumpleanosHoy.length > 1 ? "os" : "o"}!</>]);
  if (a.comunicado) avisos.push([`com-${a.comunicado.id}`, <LuMegaphone key="i" size={18} />, <><strong>{a.comunicado.titulo}</strong>{a.comunicado.mensaje ? ` · ${a.comunicado.mensaje}` : ""} <Enlace a="/equipo/comunicaciones" className="enlace">Ver</Enlace></>]);
  if (a.encuestasPendientes > 0) avisos.push(["encuestas", <LuChartColumn key="i" size={18} />, <>Tienes {a.encuestasPendientes} {a.encuestasPendientes === 1 ? "encuesta" : "encuestas"} por responder. <Enlace a="/equipo/comunicaciones" className="enlace">Responder</Enlace></>]);
  if (a.contrato && a.contrato.dias <= 15) avisos.push(["contrato", <LuTriangleAlert key="i" size={18} />, <>{a.contrato.dias < 0 ? "Tu contrato venció" : a.contrato.dias === 0 ? "Tu contrato vence hoy" : `Tu contrato vence en ${a.contrato.dias} ${a.contrato.dias === 1 ? "día" : "días"}`} ({fCorta(a.contrato.fin)}). Habla con RRHH.</>]);
  if (a.enVacaciones.length) avisos.push(["vacaciones", <LuCalendarDays key="i" size={18} />, <>De vacaciones hoy: <strong>{a.enVacaciones.join(", ")}</strong>.</>]);
  const visibles = avisos.filter(([id]) => !cerrados.includes(id));
  if (!visibles.length) return null;
  return (
    <div className="pila" style={{ gap: 8, marginBottom: 14 }}>
      {visibles.map(([id, icono, texto]) => (
        <div key={id} className="aviso-rrhh" role="status">
          {icono}
          <span style={{ flex: 1 }}>{texto}</span>
          <button type="button" className="boton-icono" aria-label="Cerrar este aviso por hoy" onClick={() => cerrar(id)}><LuX size={14} /></button>
        </div>
      ))}
    </div>
  );
}

/** El inicio de InooWork dentro de Mi panel. */
export function InicioRrhh() {
  const [mes, setMes] = useState(hoyLima().slice(0, 7));
  const { datos: d } = useConsulta<S<"ResumenRrhh">>(`/rrhh/resumen?mes=${mes}`);
  if (!d) return null;
  return (
    <section aria-label="Mi RRHH" style={{ marginBottom: 18 }}>
      <AvisosDelDia a={d.avisos} />
      <TarjetasMes t={d.tarjetas} />
      <div className="rrhh-inicio">
        <HorarioSemanal horario={d.horario} />
        <CalendarioMes dias={d.dias} mes={d.mes} alCambiarMes={setMes} />
        <ProximosCumpleanos lista={d.cumpleanos} />
      </div>
    </section>
  );
}

// ───────────────────────────── /equipo/asistencia: reloj, foto y estado actual

function MiAsistencia() {
  const avisar = useAviso();
  const { datos: d, error, recargar } = useConsulta<S<"MiAsistencia">>("/rrhh/asistencia/mia");
  const [ahora, setAhora] = useState(() => new Date());
  const [foto, setFoto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [extra, setExtra] = useState<number | null>(null);
  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 1000); return () => clearInterval(t); }, []);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const abierta = d.abierta;
  const hoy = d.datos.filter((a) => a.fecha === d.hoy);
  const entrar = async (f: string) => {
    setFoto(false);
    setOcupado(true);
    try {
      const a = await api<S<"Asistencia">>("/rrhh/asistencia/entrada", { metodo: "POST", cuerpo: { foto: f, ubicacion: await ubicacion() } });
      avisar({ titulo: `Ingreso registrado a las ${hora(a.entrada)}${a.estado === "TARDE" ? " (tarde)" : ""}` });
      recargar();
    } catch (x) {
      avisar({ titulo: "No pudimos registrar tu ingreso", texto: mensaje(x), error: true });
    } finally { setOcupado(false); }
  };
  const salir = async () => {
    setOcupado(true);
    try {
      const r = await api<S<"SalidaMarcada">>("/rrhh/asistencia/salida", { metodo: "POST" });
      avisar({ titulo: `Salida registrada a las ${hora(r.asistencia.salida)}`, texto: `Jornada de ${textoHoras(r.asistencia.horas)}.` });
      if (r.horasExtraSugeridas > 0) setExtra(r.horasExtraSugeridas);
      recargar();
    } catch (x) {
      avisar({ titulo: "No pudimos registrar tu salida", texto: mensaje(x), error: true });
    } finally { setOcupado(false); }
  };
  const lima = new Date(ahora.getTime() - 5 * 3_600_000);
  const reloj = `${String(lima.getUTCHours()).padStart(2, "0")}:${String(lima.getUTCMinutes()).padStart(2, "0")}:${String(lima.getUTCSeconds()).padStart(2, "0")}`;
  const transcurrido = abierta?.entrada ? (ahora.getTime() - new Date(abierta.entrada).getTime()) / 3_600_000 : 0;
  return (
    <div className="asistencia-pagina">
      <section className="tarjeta asistencia-reloj" aria-label="Registrar asistencia">
        <span className="texto-xs texto-muted" style={{ textTransform: "uppercase", letterSpacing: ".08em" }}>{fCorta(d.hoy)} · tu horario {d.horario.inicio} a {d.horario.fin}</span>
        <strong className="asistencia-hora" aria-live="off">{reloj}</strong>
        <span className="texto-xs texto-muted">{d.toleranciaMinutos} minutos de tolerancia</span>
        <div className="asistencia-camara">
          <LuCamera size={28} aria-hidden="true" />
          <span className="texto-sm">{abierta ? "Ya registraste tu ingreso" : "Al registrar tu ingreso te pedimos una foto en tiempo real y la ubicación"}</span>
        </div>
        {abierta ? (
          <button className="boton boton--primario boton--bloque" disabled={ocupado} onClick={() => void salir()}>Marcar salida</button>
        ) : (
          <button className="boton boton--primario boton--bloque" disabled={ocupado} onClick={() => setFoto(true)}>Marcar entrada</button>
        )}
      </section>
      <div className="pila" style={{ gap: 14 }}>
        <section className="tarjeta asistencia-estado" aria-label="Estado actual">
          <h2 className="seccion-titulo" style={{ color: "inherit" }}>Estado actual</h2>
          <dl className="asistencia-estado-lista">
            <div><dt>Entrada</dt><dd>{abierta ? hora(abierta.entrada) : "—"}</dd></div>
            <div><dt>En jornada</dt><dd>{abierta ? textoHoras(transcurrido) : "—"}</dd></div>
            <div><dt>Estado</dt><dd>{abierta ? ESTADO_ASISTENCIA[abierta.estado][0] : "Sin marcar"}</dd></div>
          </dl>
        </section>
        <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Registro de hoy">
          <h2 className="seccion-titulo">Registro de hoy</h2>
          {!hoy.length ? <p className="texto-sm texto-muted">Todavía no hay registros hoy.</p> : (
            <ul className="pila" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
              {hoy.map((a) => (
                <li key={a.id} className="fila entre" style={{ gap: 8 }}>
                  <span className="texto-sm">{hora(a.entrada)} → {hora(a.salida)}{a.horas > 0 ? ` · ${textoHoras(a.horas)}` : ""}</span>
                  <Etiqueta tono={ESTADO_ASISTENCIA[a.estado][1]}>{ESTADO_ASISTENCIA[a.estado][0]}</Etiqueta>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <Modal abierto={foto} alCerrar={() => setFoto(false)} etiqueta="Foto de entrada" ancho={420}>
        {foto && <TomarFoto alTomar={(f) => void entrar(f)} alCerrar={() => setFoto(false)} />}
      </Modal>
      <Modal abierto={extra !== null} alCerrar={() => setExtra(null)} etiqueta="Horas extra" ancho={520}>
        {extra !== null && <NuevaSolicitud inicial={{ tipo: "HORAS_EXTRA", fecha: d.hoy, horas: extra }} soloTipos={["HORAS_EXTRA"]} alTerminar={() => setExtra(null)} titulo={`Saliste ${textoHoras(extra)} después de tu hora. ¿Pides horas extra?`} />}
      </Modal>
    </div>
  );
}
export function PantallaMiAsistencia() {
  return (
    <Estructura espacio="equipo" migas="Asistencia">
      <Cabecera titulo="Asistencia" bajada="Marca tu ingreso y tu salida." />
      <MiAsistencia />
    </Estructura>
  );
}

// ───────────────────────────── /equipo/justificaciones y /equipo/horas-extra

const JUSTIFICACIONES: readonly TipoSolicitud[] = ["PERMISO", "MEDICA", "VACACIONES", "CANJE", "REMOTO", "TARDANZA", "OTRA"];
function FormularioYEstado({ tipos, titulo, bajada, vacio }: { tipos: readonly TipoSolicitud[]; titulo: string; bajada: string; vacio: string }) {
  const { datos: d, recargar } = useConsulta<S<"MisSolicitudesRrhh">>("/rrhh/solicitudes/mias");
  const mias = (d?.datos ?? []).filter((s) => tipos.includes(s.tipo));
  return (
    <div className="rrhh-formulario">
      <section className="tarjeta" style={{ padding: "18px 20px" }}>
        <NuevaSolicitud soloTipos={tipos} enPagina titulo={titulo} alTerminar={(creada) => { if (creada) recargar(); }} />
        <p className="texto-xs texto-muted" style={{ margin: "10px 0 0" }}>{bajada}</p>
      </section>
      <section className="tarjeta rrhh-estado" aria-label="Estado de mis solicitudes">
        <h2 className="seccion-titulo">Estado de mis solicitudes</h2>
        {d && tipos.includes("HORAS_EXTRA") && (
          <p className="texto-sm" style={{ margin: 0 }}>Saldo: <strong>{d.saldo.neto < 0 ? `debes ${textoHoras(-d.saldo.neto)}` : textoHoras(d.saldo.neto)}</strong></p>
        )}
        {!d ? <Cargando /> : !mias.length ? <p className="texto-sm texto-muted">{vacio}</p> : (
          <ul className="pila" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0 }}>
            {mias.map((s) => <FilaSolicitud key={s.id} s={s} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
export function PantallaJustificaciones() {
  return (
    <Estructura espacio="equipo" migas="Justificaciones">
      <Cabecera titulo="Justificaciones" bajada="Permisos, descanso médico, vacaciones, canje de horas, trabajo remoto y entradas tardías." />
      <FormularioYEstado tipos={JUSTIFICACIONES} titulo="Solicitud de justificación" vacio="Todavía no pides nada."
        bajada="Las justificaciones por motivos médicos se presentan dentro de las primeras 48 horas." />
    </Estructura>
  );
}
export function PantallaHorasExtra() {
  return (
    <Estructura espacio="equipo" migas="Horas extra">
      <Cabecera titulo="Horas extra" bajada="Pide que se validen las horas adicionales que trabajaste." />
      <FormularioYEstado tipos={["HORAS_EXTRA"]} titulo="Justificación de horas extra" vacio="No tienes horas extra registradas."
        bajada="Al aprobarse suman a tu saldo; lo canjeas desde Justificaciones." />
    </Estructura>
  );
}

/** Centro de solicitudes (InooWork): lo que me piden aprobar; Administración ve todas. */
export function PantallaCentroSolicitudes() {
  return (
    <Estructura espacio="equipo" migas="Solicitudes">
      <Cabecera titulo="Centro de solicitudes" bajada="Aprueba o rechaza asistencia, horas extra y canjes." />
      <PorAprobar />
    </Estructura>
  );
}

// ───────────────────────────── /equipo/comunicaciones

function ResponderEncuesta({ e, alResponder }: { e: S<"Encuesta">; alResponder: () => void }) {
  const avisar = useAviso();
  const [r, setR] = useState(e.miRespuesta ?? "");
  const enviar = async (x: FormEvent) => {
    x.preventDefault();
    try {
      await api(`/rrhh/encuestas/${e.id}/respuesta`, { metodo: "POST", cuerpo: { respuesta: r } });
      avisar({ titulo: "Gracias, guardamos tu respuesta" });
      alResponder();
    } catch (y) { avisar({ titulo: "No pudimos guardarla", texto: mensaje(y), error: true }); }
  };
  return (
    <form className="pila" style={{ gap: 8 }} onSubmit={enviar}>
      {e.tipo === "OPCIONES" ? (
        <div className="fila" style={{ gap: 6, flexWrap: "wrap" }} role="radiogroup" aria-label={e.pregunta}>
          {e.opciones.map((o) => <button key={o} type="button" role="radio" aria-checked={r === o} className="chip" aria-pressed={r === o} onClick={() => setR(o)}>{o}</button>)}
        </div>
      ) : (
        <div className="entrada"><textarea aria-label={e.pregunta} rows={2} value={r} maxLength={2000} onChange={(x) => setR(x.target.value)} /></div>
      )}
      <button className="boton boton--chico boton--primario" style={{ justifySelf: "start" }} disabled={!r.trim()}>{e.miRespuesta ? "Cambiar respuesta" : "Responder"}</button>
    </form>
  );
}
function Resultados({ id }: { id: string }) {
  const { datos: d } = useConsulta<S<"ResultadosEncuesta">>(`/rrhh/encuestas/${id}/resultados`);
  if (!d) return <Cargando />;
  return (
    <div className="pila" style={{ gap: 10 }}>
      <h2 className="seccion-titulo">{d.pregunta}</h2>
      <p className="texto-sm texto-muted" style={{ margin: 0 }}>{d.total} {d.total === 1 ? "respuesta" : "respuestas"}</p>
      {d.tipo === "OPCIONES" && d.conteo.map((c) => (
        <div key={c.opcion} className="pila" style={{ gap: 2 }}>
          <span className="texto-sm fila entre"><span>{c.opcion}</span><strong>{c.votos}</strong></span>
          <span className="barra-voto" style={{ width: `${d.total ? (c.votos / d.total) * 100 : 0}%` }} />
        </div>
      ))}
      <ul className="pila" style={{ gap: 4, listStyle: "none", padding: 0, margin: 0, maxHeight: 280, overflow: "auto" }}>
        {d.respuestas.map((r, i) => <li key={i} className="texto-sm"><strong>{r.nombre}:</strong> {r.respuesta}</li>)}
      </ul>
    </div>
  );
}
function NuevoComunicado({ alTerminar }: { alTerminar: (ok: boolean) => void }) {
  const avisar = useAviso();
  const [titulo, setTitulo] = useState("");
  const [msj, setMsj] = useState("");
  const [hasta, setHasta] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api("/rrhh/comunicados", { metodo: "POST", cuerpo: { titulo, mensaje: msj, hasta: hasta || null, areas } });
      avisar({ titulo: "Comunicado publicado" });
      alTerminar(true);
    } catch (x) { avisar({ titulo: "No pudimos publicarlo", texto: mensaje(x), error: true }); }
  };
  return (
    <form className="pila" style={{ gap: 10 }} onSubmit={enviar}>
      <h2 className="seccion-titulo">Crear comunicado</h2>
      <div className="campo"><label htmlFor="c-t">Título</label><div className="entrada"><input id="c-t" value={titulo} maxLength={200} onChange={(e) => setTitulo(e.target.value)} required /></div></div>
      <div className="campo"><label htmlFor="c-m">Mensaje</label><div className="entrada"><textarea id="c-m" rows={4} maxLength={4000} value={msj} onChange={(e) => setMsj(e.target.value)} /></div></div>
      <div className="campo"><label htmlFor="c-h">Visible hasta (opcional)</label><div className="entrada"><input id="c-h" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></div></div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="texto-sm" style={{ fontWeight: 600, marginBottom: 6 }}>Para quién (sin elegir, todo el equipo)</legend>
        <div className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
          {AREAS.map((a) => { const si = areas.includes(a); return <button key={a} type="button" className="chip" aria-pressed={si} onClick={() => setAreas((xs) => (si ? xs.filter((x) => x !== a) : [...xs, a]))}>{NOMBRE_AREA[a]}</button>; })}
        </div>
      </fieldset>
      <div className="fila" style={{ gap: 8 }}><button className="boton boton--primario">Publicar</button><button type="button" className="boton" onClick={() => alTerminar(false)}>Cancelar</button></div>
    </form>
  );
}
function NuevaEncuesta({ alTerminar }: { alTerminar: (ok: boolean) => void }) {
  const avisar = useAviso();
  const [pregunta, setPregunta] = useState("");
  const [tipo, setTipo] = useState<"OPCIONES" | "TEXTO">("OPCIONES");
  const [opciones, setOpciones] = useState("Sí\nNo");
  const [limite, setLimite] = useState("");
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api("/rrhh/encuestas", { metodo: "POST", cuerpo: { pregunta, tipo, opciones: opciones.split("\n"), fechaLimite: limite || null } });
      avisar({ titulo: "Encuesta publicada" });
      alTerminar(true);
    } catch (x) { avisar({ titulo: "No pudimos publicarla", texto: mensaje(x), error: true }); }
  };
  return (
    <form className="pila" style={{ gap: 10 }} onSubmit={enviar}>
      <h2 className="seccion-titulo">Nueva encuesta</h2>
      <div className="campo"><label htmlFor="e-p">Pregunta</label><div className="entrada"><input id="e-p" value={pregunta} maxLength={500} onChange={(e) => setPregunta(e.target.value)} required /></div></div>
      <div className="segmentado" role="tablist" aria-label="Tipo de respuesta">
        <button type="button" role="tab" aria-selected={tipo === "OPCIONES"} className={tipo === "OPCIONES" ? "activo" : undefined} onClick={() => setTipo("OPCIONES")}>Lista de opciones</button>
        <button type="button" role="tab" aria-selected={tipo === "TEXTO"} className={tipo === "TEXTO" ? "activo" : undefined} onClick={() => setTipo("TEXTO")}>Texto libre</button>
      </div>
      {tipo === "OPCIONES" && <div className="campo"><label htmlFor="e-o">Opciones (una por línea)</label><div className="entrada"><textarea id="e-o" rows={4} value={opciones} onChange={(e) => setOpciones(e.target.value)} /></div></div>}
      <div className="campo"><label htmlFor="e-l">Fecha límite (opcional)</label><div className="entrada"><input id="e-l" type="date" value={limite} onChange={(e) => setLimite(e.target.value)} /></div></div>
      <div className="fila" style={{ gap: 8 }}><button className="boton boton--primario">Publicar encuesta</button><button type="button" className="boton" onClick={() => alTerminar(false)}>Cancelar</button></div>
    </form>
  );
}
function Comunicaciones() {
  const avisar = useAviso();
  const { datos: d, error, recargar } = useConsulta<S<"Comunicaciones">>("/rrhh/comunicaciones");
  const [modal, setModal] = useState<"COMUNICADO" | "ENCUESTA" | { resultados: string } | null>(null);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const cambiar = async (ruta: string, cuerpo: object) => {
    try { await api(ruta, { metodo: "PATCH", cuerpo }); recargar(); } catch (x) { avisar({ titulo: "No pudimos cambiarlo", texto: mensaje(x), error: true }); }
  };
  const pendientes = d.encuestas.filter((e) => e.activa && !e.miRespuesta);
  return (
    <div className="rrhh-dos">
      <section className="tarjeta" style={{ padding: "16px 18px" }} aria-label="Comunicados">
        <div className="fila entre"><h2 className="seccion-titulo" style={{ margin: 0 }}><LuMegaphone size={16} /> Comunicados</h2>
          {d.puedeEditar && <button className="boton boton--chico" onClick={() => setModal("COMUNICADO")}><LuPlus size={13} /> Crear</button>}</div>
        {!d.comunicados.length ? <p className="texto-sm texto-muted">No hay comunicados hoy.</p> : (
          <ul className="pila" style={{ gap: 10, listStyle: "none", padding: 0, margin: "10px 0 0" }}>
            {d.comunicados.map((c) => (
              <li key={c.id} className="tarjeta" style={{ padding: "12px 14px", opacity: c.activo ? 1 : 0.6 }}>
                <strong>{c.titulo}</strong>
                {c.mensaje && <p className="texto-sm" style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{c.mensaje}</p>}
                <span className="texto-xs texto-muted">{c.autor ? `${c.autor} · ` : ""}{fDiaHora(c.creadoEn)}{c.areas.length ? ` · ${c.areas.map(area).join(", ")}` : ""}{c.hasta ? ` · hasta el ${fCorta(c.hasta)}` : ""}</span>
                {d.puedeEditar && <div><button className="enlace texto-xs" onClick={() => void cambiar(`/rrhh/comunicados/${c.id}`, { activo: !c.activo })}>{c.activo ? "Ocultar" : "Mostrar"}</button></div>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="tarjeta" style={{ padding: "16px 18px" }} aria-label="Encuestas">
        <div className="fila entre"><h2 className="seccion-titulo" style={{ margin: 0 }}><LuChartColumn size={16} /> Encuestas {pendientes.length ? `pendientes (${pendientes.length})` : ""}</h2>
          {d.puedeEditar && <button className="boton boton--chico" onClick={() => setModal("ENCUESTA")}><LuPlus size={13} /> Nueva</button>}</div>
        {!d.encuestas.length ? <p className="texto-sm texto-muted">Estás al día con todas las encuestas.</p> : (
          <ul className="pila" style={{ gap: 10, listStyle: "none", padding: 0, margin: "10px 0 0" }}>
            {d.encuestas.map((e) => (
              <li key={e.id} className="tarjeta pila" style={{ padding: "12px 14px", gap: 8, opacity: e.activa ? 1 : 0.6 }}>
                <strong>{e.pregunta}</strong>
                <span className="texto-xs texto-muted">{e.fechaLimite ? `Hasta el ${fCorta(e.fechaLimite)} · ` : ""}{e.activa ? "Abierta" : "Cerrada"}{d.puedeEditar ? ` · ${e.respuestas} ${e.respuestas === 1 ? "respuesta" : "respuestas"}` : ""}</span>
                {e.activa && <ResponderEncuesta e={e} alResponder={recargar} />}
                {d.puedeEditar && (
                  <span className="fila" style={{ gap: 8 }}>
                    <button className="enlace texto-xs" onClick={() => setModal({ resultados: e.id })}>Ver resultados</button>
                    <button className="enlace texto-xs" onClick={() => void cambiar(`/rrhh/encuestas/${e.id}`, { activa: !e.activa })}>{e.activa ? "Cerrar" : "Reabrir"}</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <Modal abierto={!!modal} alCerrar={() => setModal(null)} etiqueta="Comunicaciones" ancho={520}>
        {modal === "COMUNICADO" && <NuevoComunicado alTerminar={(ok) => { setModal(null); if (ok) recargar(); }} />}
        {modal === "ENCUESTA" && <NuevaEncuesta alTerminar={(ok) => { setModal(null); if (ok) recargar(); }} />}
        {modal && typeof modal === "object" && <Resultados id={modal.resultados} />}
      </Modal>
    </div>
  );
}
export function PantallaComunicaciones() {
  return (
    <Estructura espacio="equipo" migas="Comunicaciones">
      <Cabecera titulo="Comunicaciones" bajada="Avisos oficiales y encuestas de pulso." />
      <Comunicaciones />
    </Estructura>
  );
}

// ───────────────────────────── /equipo/rrhh: panel de Administración

function GraficoMes({ dias }: { dias: S<"PanelRrhh">["dias"] }) {
  const max = Math.max(1, ...dias.map((d) => d.puntuales + d.tardanzas + d.ausentes));
  return (
    <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Registro diario del mes">
      <h2 className="seccion-titulo">Registro diario del mes</h2>
      {!dias.length ? <p className="texto-sm texto-muted">Sin días todavía.</p> : (
        <div className="grafico-mes" role="img" aria-label="Puntuales, tardanzas y ausentes por día">
          {dias.map((d) => (
            <span key={d.fecha} className="grafico-mes-col" title={`${fCorta(d.fecha)}: ${d.puntuales} puntuales, ${d.tardanzas} tardanzas, ${d.ausentes} ausentes`}>
              <span className="grafico-mes-barra grafico-mes-barra--rojo" style={{ height: `${(d.ausentes / max) * 100}%` }} />
              <span className="grafico-mes-barra grafico-mes-barra--ambar" style={{ height: `${(d.tardanzas / max) * 100}%` }} />
              <span className="grafico-mes-barra grafico-mes-barra--verde" style={{ height: `${(d.puntuales / max) * 100}%` }} />
              <span className="grafico-mes-dia">{Number(d.fecha.slice(8))}</span>
            </span>
          ))}
        </div>
      )}
      <p className="texto-xs texto-muted fila" style={{ gap: 10, margin: "8px 0 0" }}>
        <span><span className="punto punto--verde" /> Puntuales</span><span><span className="punto punto--ambar" /> Tardanzas</span><span><span className="punto punto--rojo" /> Ausentes</span>
      </p>
    </section>
  );
}
function PanelRrhh() {
  const [mes, setMes] = useState(hoyLima().slice(0, 7));
  const { datos: d, error, recargar } = useConsulta<S<"PanelRrhh">>(`/rrhh/panel?mes=${mes}`);
  const [q, setQ] = useState("");
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const personas = d.personas.filter((p) => p.nombre.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="fila" style={{ gap: 6 }}>
          <button type="button" className="boton-icono" aria-label="Mes anterior" onClick={() => setMes(moverMes(mes, -1))}>‹</button>
          <strong>{nombreMes(mes)}</strong>
          <button type="button" className="boton-icono" aria-label="Mes siguiente" onClick={() => setMes(moverMes(mes, 1))}>›</button>
        </span>
        <span className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
          <Enlace a="/equipo/reportes" className="boton">Reporte del día</Enlace>
          <Enlace a="/equipo/solicitudes" className="boton boton--primario">Solicitudes pendientes ({d.solicitudesPendientes})</Enlace>
        </span>
      </div>
      <div className="tarjetas-mes">
        <div className="tarjeta tarjeta-mes tarjeta-mes--violeta"><span className="tarjeta-mes-icono"><LuUsers size={16} /></span><span className="texto-xs texto-muted">Total colaboradores</span><strong className="tarjeta-mes-valor">{d.totalColaboradores}</strong></div>
        <div className="tarjeta tarjeta-mes tarjeta-mes--ambar"><span className="tarjeta-mes-icono"><LuTriangleAlert size={16} /></span><span className="texto-xs texto-muted">Solicitudes pendientes</span><strong className="tarjeta-mes-valor">{d.solicitudesPendientes}</strong></div>
        <div className="tarjeta tarjeta-mes tarjeta-mes--azul"><span className="tarjeta-mes-icono"><LuZap size={16} /></span><span className="texto-xs texto-muted">Horas extra aprobadas del mes</span><strong className="tarjeta-mes-valor">{textoHoras(d.horasExtraAprobadasMes)}</strong></div>
      </div>
      <div className="rrhh-dos">
        <GraficoMes dias={d.dias} />
        <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Próximos vencimientos">
          <h2 className="seccion-titulo"><LuTriangleAlert size={16} /> Contratos por vencer</h2>
          {!d.contratos.length ? <p className="texto-sm texto-muted">Sin vencimientos próximos.</p> : (
            <ul className="pila" style={{ gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
              {d.contratos.map((c) => (
                <li key={c.usuarioId} className="fila entre" style={{ gap: 8 }}>
                  <Enlace a={`/equipo/colaborador?id=${c.usuarioId}`} className="enlace texto-sm">{c.nombre}</Enlace>
                  <Etiqueta tono={c.dias < 0 ? "rojo" : c.dias <= 10 ? "ambar" : "gris"}>{c.dias < 0 ? `Venció el ${fCorta(c.fin)}` : c.dias === 0 ? "Vence hoy" : `${fCorta(c.fin)} · en ${c.dias} d`}</Etiqueta>
                </li>
              ))}
            </ul>
          )}
          <h2 className="seccion-titulo" style={{ marginTop: 14 }}>Colaboradores recientes</h2>
          <ul className="pila" style={{ gap: 6, listStyle: "none", padding: 0, margin: 0 }}>
            {d.recientes.map((r) => <li key={r.usuarioId} className="fila entre texto-sm"><Enlace a={`/equipo/colaborador?id=${r.usuarioId}`} className="enlace">{r.nombre}</Enlace><span className="texto-xs texto-muted">{area(r.area)} · {fCorta(r.fechaIngreso)}</span></li>)}
          </ul>
        </section>
      </div>
      <ProximosCumpleanos lista={d.cumpleanos} />
      <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Colaboradores">
        <div className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <h2 className="seccion-titulo" style={{ margin: 0 }}>Colaboradores ({d.personas.length})</h2>
          <div className="entrada" style={{ maxWidth: 260 }}><input aria-label="Buscar colaborador" placeholder="Buscar por nombre…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Colaborador</th><th>Área</th><th>Estado</th><th>Puntualidad</th><th>Tardanzas</th><th>Faltas</th><th>Saldo</th></tr></thead>
            <tbody>
              {personas.map((p) => (
                <tr key={p.usuarioId}>
                  <td><Enlace a={`/equipo/colaborador?id=${p.usuarioId}`} className="enlace">{p.nombre}</Enlace>{p.cargo && <span className="texto-xs texto-muted" style={{ display: "block" }}>{p.cargo}</span>}</td>
                  <td className="texto-sm">{area(p.area)}</td>
                  <td><EtiquetaPresencia p={p.presencia} /></td>
                  <td>{p.puntualidad} %</td><td>{p.tardanzas}</td><td>{p.faltas}</td>
                  <td className={p.horasExtraDisponibles < 0 ? "texto-alerta" : undefined}>{textoHoras(p.horasExtraDisponibles)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
export function PantallaPanelRrhh() {
  return (
    <Estructura espacio="equipo" migas="Panel de RRHH">
      <Cabecera titulo="Panel de RRHH" bajada="El equipo de un vistazo: asistencia del mes, solicitudes, contratos y cumpleaños." />
      <PanelRrhh />
    </Estructura>
  );
}

// ───────────────────────────── /equipo/colaborador?id=: detalle del colaborador

function GrillaHorario({ horario }: { horario: S<"FichaRrhh">["horario"] }) {
  const desde = Math.min(7 * 60, ...horario.map((b) => Number(b.inicio.slice(0, 2)) * 60));
  const hasta = Math.max(19 * 60, ...horario.map((b) => Number(b.fin.slice(0, 2)) * 60 + 60));
  const alto = (hasta - desde) / 60;
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  return (
    <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Horario semanal">
      <h2 className="seccion-titulo">Horario semanal</h2>
      <div className="grilla-horario" style={{ gridTemplateRows: `auto repeat(${alto}, 26px)` }}>
        <span />
        {DIAS_SEMANA.slice(0, 6).map((d) => <span key={d} className="grilla-horario-cab">{d.slice(0, 3)}</span>)}
        {Array.from({ length: alto }, (_, i) => <span key={`h${i}`} className="grilla-horario-hora" style={{ gridRow: i + 2, gridColumn: 1 }}>{String(desde / 60 + i).padStart(2, "0")}:00</span>)}
        {horario.filter((b) => DIAS_SEMANA.slice(0, 6).includes(b.dia as never)).map((b, i) => (
          <span key={i} className={`grilla-horario-bloque${b.tipo === "virtual" ? " grilla-horario-bloque--virtual" : ""}`}
            style={{ gridColumn: DIAS_SEMANA.indexOf(b.dia as never) + 2, gridRow: `${Math.floor((min(b.inicio) - desde) / 60) + 2} / ${Math.ceil((min(b.fin) - desde) / 60) + 2}` }}>
            {b.inicio}–{b.fin}<br />{b.tipo === "virtual" ? "Virtual" : "Presencial"}
          </span>
        ))}
      </div>
    </section>
  );
}
function Colaborador({ id }: { id: string }) {
  const avisar = useAviso();
  const [mes, setMes] = useState(hoyLima().slice(0, 7));
  const { datos: d, error, recargar } = useConsulta<S<"PersonaRrhh">>(`/rrhh/personas/${id}?mes=${mes}`);
  const [editando, setEditando] = useState(false);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const enlaceClave = async () => {
    try {
      const x = await api<{ ruta: string; expiraEn: string }>(`/panel/personas/${id}/enlace-acceso`, { metodo: "POST" });
      await navigator.clipboard.writeText(`${window.location.origin}${x.ruta}`).catch(() => undefined);
      avisar({ titulo: "Enlace para la contraseña copiado", texto: `Sirve una sola vez y vence el ${fCorta(x.expiraEn)}.` });
    } catch (x) { avisar({ titulo: "No pudimos crear el enlace", texto: mensaje(x), error: true }); }
  };
  const p = d.persona;
  const f = d.ficha;
  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="fila entre" style={{ gap: 10, flexWrap: "wrap" }}>
        <div className="pila" style={{ gap: 2 }}>
          <span className="texto-sm texto-muted">{p.cargo ?? "Colaborador"} · {area(p.area)} · {p.correo}</span>
          <EtiquetaPresencia p={p.presencia} />
        </div>
        {d.puedeEditar && (
          <span className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
            <button className="boton" onClick={() => void enlaceClave()}>Restablecer contraseña</button>
            <button className="boton boton--primario" onClick={() => setEditando(true)}>Editar ficha y horario</button>
          </span>
        )}
      </div>
      <TarjetasMes t={d.tarjetas} />
      <div className="rrhh-dos">
        <CalendarioMes dias={d.dias} mes={d.mes} alCambiarMes={setMes} />
        <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Ficha">
          <h2 className="seccion-titulo">Contrato y contacto</h2>
          <dl className="ficha-lista">
            <div><dt>Ingreso</dt><dd>{f.fechaIngreso ? fCorta(f.fechaIngreso) : "—"}</dd></div>
            <div><dt>Contrato</dt><dd>{[f.contratoTipo, f.contratoDuracion].filter(Boolean).join(" · ") || "—"}</dd></div>
            <div><dt>Fin del contrato</dt><dd>{d.finContrato ? fCorta(d.finContrato) : "—"}</dd></div>
            <div><dt>Sede</dt><dd>{f.sede ?? "—"}</dd></div>
            <div><dt>Teléfono</dt><dd>{f.telefono ?? "—"}</dd></div>
            <div><dt>Emergencia</dt><dd>{f.contactoEmergencia ?? "—"}</dd></div>
            <div><dt>Cumpleaños</dt><dd>{f.nacimiento ? fCorta(f.nacimiento) : "—"}</dd></div>
            <div><dt>Salud</dt><dd>{f.infoMedica ?? "—"}</dd></div>
          </dl>
        </section>
      </div>
      <GrillaHorario horario={d.horario} />
      <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Historial de solicitudes">
        <h2 className="seccion-titulo">Historial de solicitudes</h2>
        {!d.solicitudes.length ? <p className="texto-sm texto-muted">Sin solicitudes.</p> : (
          <ul className="pila" style={{ gap: 8, listStyle: "none", padding: 0, margin: 0, maxHeight: 520, overflow: "auto" }}>
            {d.solicitudes.map((s) => <FilaSolicitud key={s.id} s={s} />)}
          </ul>
        )}
      </section>
      <Modal abierto={editando} alCerrar={() => setEditando(false)} etiqueta="Ficha de RRHH" ancho={640}>
        {editando && <EditorFichaRrhh usuarioId={id} alCerrar={() => { setEditando(false); recargar(); }} />}
      </Modal>
    </div>
  );
}
export function PantallaColaborador() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => setId(new URLSearchParams(window.location.search).get("id")), []);
  const { datos } = useConsulta<S<"PersonaRrhh">>(id ? `/rrhh/personas/${id}` : null);
  return (
    <Estructura espacio="equipo" migas={datos?.persona.nombre ?? "Colaborador"}>
      <Enlace a="/equipo/rrhh" className="volver">← Panel de RRHH</Enlace>
      <Cabecera titulo={datos?.persona.nombre ?? "Colaborador"} bajada="Asistencia del mes, solicitudes, horario y ficha." />
      {id ? <Colaborador id={id} /> : <Cargando />}
    </Estructura>
  );
}

// ───────────────────────────── /equipo/reportes: reporte diario de asistencia

function ReporteDiario() {
  const avisar = useAviso();
  const [fecha, setFecha] = useState(hoyLima());
  const { datos: d, error, recargar } = useConsulta<S<"AsistenciaEquipo">>(`/rrhh/asistencia/equipo?fecha=${fecha}`);
  const [q, setQ] = useState("");
  const [editando, setEditando] = useState<{ persona: { usuarioId: string; nombre: string }; jornada: S<"Asistencia"> | null } | null>(null);
  const admin = usePortal().sesion?.usuario.nivelAcceso === "ADMIN";
  const filas = useMemo(() => (d?.personas ?? []).filter((p) => p.nombre.toLowerCase().includes(q.trim().toLowerCase())), [d, q]);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!d) return <Cargando />;
  const puntuales = d.personas.filter((p) => p.jornadas.some((j) => j.entrada) && !p.jornadas.some((j) => j.estado === "TARDE")).length;
  const tardanzas = d.personas.filter((p) => p.jornadas.some((j) => j.estado === "TARDE")).length;
  const minTarde = d.personas.reduce((t, p) => t + p.jornadas.reduce((u, j) => u + (j.minutosTarde ?? 0), 0), 0);
  const ausentes = d.personas.filter((p) => p.laborable && !p.jornadas.length && !p.ausencia).length;
  const excel = async () => {
    try {
      const b = await api<Blob>(`/rrhh/asistencia/reporte?mes=${fecha.slice(0, 7)}`);
      const url = URL.createObjectURL(b);
      descargarDesde(url, `asistencia-${fecha.slice(0, 7)}.xlsx`);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (x) { avisar({ titulo: "No pudimos armar el reporte", texto: mensaje(x), error: true }); }
  };
  const verFoto = async (a: S<"Asistencia">) => {
    const b = await api<Blob>(`/rrhh/asistencia/${a.id}/foto`).catch(() => null);
    if (b instanceof Blob) window.open(URL.createObjectURL(b), "_blank", "noopener");
    else avisar({ titulo: "La foto ya no está", texto: "Se borran a los 3 meses.", error: true });
  };
  return (
    <div className="pila" style={{ gap: 14 }}>
      <div className="fila entre" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="campo" style={{ margin: 0 }}>
          <label htmlFor="rep-fecha" className="texto-xs">Día</label>
          <div className="entrada"><input id="rep-fecha" type="date" value={fecha} max={hoyLima()} onChange={(e) => e.target.value && setFecha(e.target.value)} /></div>
        </div>
        <button className="boton boton--primario" onClick={() => void excel()}><LuDownload size={15} /> Exportar a Excel</button>
      </div>
      <div className="tarjetas-mes">
        <div className="tarjeta tarjeta-mes tarjeta-mes--verde"><span className="texto-xs texto-muted">Puntuales</span><strong className="tarjeta-mes-valor">{puntuales}</strong></div>
        <div className="tarjeta tarjeta-mes tarjeta-mes--ambar"><span className="texto-xs texto-muted">Tardanzas</span><strong className="tarjeta-mes-valor">{tardanzas}</strong></div>
        <div className="tarjeta tarjeta-mes tarjeta-mes--ambar"><span className="texto-xs texto-muted">Total minutos tarde</span><strong className="tarjeta-mes-valor">{minTarde} min</strong></div>
        <div className="tarjeta tarjeta-mes tarjeta-mes--rojo"><span className="texto-xs texto-muted">Ausentes / faltas</span><strong className="tarjeta-mes-valor">{ausentes}</strong></div>
      </div>
      <section className="tarjeta" style={{ padding: "14px 16px" }} aria-label="Detalle por colaborador">
        <div className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <h2 className="seccion-titulo" style={{ margin: 0 }}>Detalle por colaborador</h2>
          <div className="entrada" style={{ maxWidth: 260 }}><input aria-label="Buscar colaborador" placeholder="Buscar colaborador…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Colaborador</th><th>Área</th><th>Ingreso</th><th>Salida</th><th>Estado</th><th>Ubicación</th><th><span className="sr-only">Acciones</span></th></tr></thead>
            <tbody>
              {filas.map((p) => {
                const j = p.jornadas;
                const ub = j.find((a) => a.ubicacion)?.ubicacion;
                return (
                  <tr key={p.usuarioId}>
                    <td><Enlace a={`/equipo/colaborador?id=${p.usuarioId}`} className="enlace">{p.nombre}</Enlace></td>
                    <td className="texto-sm texto-muted">{area(p.area)}</td>
                    <td>{j.map((a) => hora(a.entrada)).join(" · ") || "—"}</td>
                    <td>{j.map((a) => hora(a.salida)).join(" · ") || "—"}</td>
                    <td>
                      {j.length ? j.map((a) => <Etiqueta key={a.id} tono={ESTADO_ASISTENCIA[a.estado][1]}>{ESTADO_ASISTENCIA[a.estado][0]}{a.minutosTarde ? ` (${a.minutosTarde} min)` : ""}{a.manual ? " · manual" : ""}</Etiqueta>)
                        : p.ausencia ? <Etiqueta tono="azul">{NOMBRE_TIPO_SOLICITUD[p.ausencia]}</Etiqueta> : p.laborable ? <Etiqueta tono="rojo">Ausente</Etiqueta> : <Etiqueta tono="gris">No labora</Etiqueta>}
                    </td>
                    <td>{ub ? <a className="enlace texto-sm" href={`https://www.google.com/maps?q=${ub.lat},${ub.lng}`} target="_blank" rel="noreferrer"><LuMapPin size={13} /> Ver mapa</a> : <span className="texto-xs texto-muted">Sin GPS</span>}</td>
                    <td>
                      <span className="fila" style={{ gap: 6, justifyContent: "flex-end" }}>
                        {j.filter((a) => a.conFoto).map((a) => <button key={`f${a.id}`} className="boton boton--chico" onClick={() => void verFoto(a)}>Foto</button>)}
                        {admin && j.filter((a) => a.entrada).map((a) => <button key={a.id} className="boton boton--chico" onClick={() => setEditando({ persona: p, jornada: a })}>Editar</button>)}
                        {admin && <button className="boton boton--chico" onClick={() => setEditando({ persona: p, jornada: null })}><LuPlus size={13} /> Agregar</button>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <p className="texto-xs texto-muted" style={{ margin: 0 }}>Desde el minuto {d.toleranciaMinutos + 1} después de su hora de entrada cuenta como tarde. Los minutos tarde se cuentan desde la hora de entrada.</p>
      <Modal abierto={!!editando} alCerrar={() => setEditando(null)} etiqueta="Corregir jornada" ancho={460}>
        {editando && <CorregirJornadaModal persona={editando.persona} fecha={fecha} jornada={editando.jornada} alTerminar={(c) => { setEditando(null); if (c) recargar(); }} />}
      </Modal>
    </div>
  );
}
function CorregirJornadaModal(props: { persona: { usuarioId: string; nombre: string }; fecha: string; jornada: S<"Asistencia"> | null; alTerminar: (c: boolean) => void }) {
  const avisar = useAviso();
  const [entrada, setEntrada] = useState(props.jornada?.entrada ? hora(props.jornada.entrada) : "09:00");
  const [salida, setSalida] = useState(props.jornada?.salida ? hora(props.jornada.salida) : "");
  const [motivo, setMotivo] = useState("");
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const cuerpo = { entrada, salida: salida || null, motivo };
      if (props.jornada) await api(`/rrhh/asistencia/${props.jornada.id}`, { metodo: "PATCH", cuerpo });
      else await api("/rrhh/asistencia/manual", { metodo: "POST", cuerpo: { ...cuerpo, usuarioId: props.persona.usuarioId, fecha: props.fecha } });
      avisar({ titulo: `Guardaste la jornada de ${props.persona.nombre}` });
      props.alTerminar(true);
    } catch (x) { avisar({ titulo: "No pudimos guardarla", texto: mensaje(x), error: true }); }
  };
  return (
    <form className="pila" style={{ gap: 12 }} onSubmit={guardar}>
      <h2 className="seccion-titulo">{props.jornada ? "Editar" : "Agregar"} jornada · {props.persona.nombre} · {fCorta(props.fecha)}</h2>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
        <div className="campo"><label htmlFor="rj-e">Ingreso</label><div className="entrada"><input id="rj-e" type="time" value={entrada} onChange={(e) => setEntrada(e.target.value)} required /></div></div>
        <div className="campo"><label htmlFor="rj-s">Salida</label><div className="entrada"><input id="rj-s" type="time" value={salida} onChange={(e) => setSalida(e.target.value)} /></div></div>
      </div>
      <div className="campo"><label htmlFor="rj-m">Motivo (queda registrado)</label><div className="entrada"><input id="rj-m" value={motivo} maxLength={500} onChange={(e) => setMotivo(e.target.value)} required /></div></div>
      <div className="fila" style={{ gap: 8 }}><button className="boton boton--primario" disabled={!motivo.trim()}>Guardar</button><button type="button" className="boton" onClick={() => props.alTerminar(false)}>Cancelar</button></div>
    </form>
  );
}
export function PantallaReportes() {
  return (
    <Estructura espacio="equipo" migas="Reportes">
      <Cabecera titulo="Reporte diario de asistencia" bajada="Tardanzas, puntualidad y faltas por día." />
      <ReporteDiario />
    </Estructura>
  );
}

// ───────────────────────────── Mi perfil y mi horario (Ajustes de perfil de InooWork), en Mi cuenta

export function MiPerfilRrhh() {
  const avisar = useAviso();
  const { datos, recargar } = useConsulta<S<"FichaRrhh">>("/me/ficha");
  const [f, setF] = useState<S<"FichaRrhh"> | null>(null);
  const [nuevo, setNuevo] = useState<{ dia: S<"FichaRrhh">["horario"][number]["dia"]; inicio: string; fin: string; tipo: "presencial" | "virtual" }>({ dia: "Lunes", inicio: "09:00", fin: "18:00", tipo: "presencial" });
  useEffect(() => { if (datos) setF(datos); }, [datos]);
  if (!f) return null;
  const guardar = async (cambio: Partial<S<"FichaRrhh">>, aviso: string) => {
    try {
      const r = await api<S<"FichaRrhh">>("/me/ficha", { metodo: "PUT", cuerpo: { ...f, ...cambio } });
      setF(r);
      avisar({ titulo: aviso });
    } catch (x) { avisar({ titulo: "No pudimos guardarlo", texto: mensaje(x), error: true }); recargar(); }
  };
  const campo = (k: "telefono" | "contactoEmergencia" | "nacimiento" | "genero" | "infoMedica", etiqueta: string, tipo = "text") => (
    <div className="campo">
      <label htmlFor={`mp-${k}`}>{etiqueta}</label>
      <div className="entrada"><input id={`mp-${k}`} type={tipo} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value || null })} /></div>
    </div>
  );
  return (
    <>
      <section className="tarjeta" style={{ padding: "16px 18px" }} aria-label="Información personal">
        <h2 className="seccion-titulo">Información personal</h2>
        <form className="pila" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); void guardar({}, "Guardaste tus datos"); }}>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            {campo("telefono", "Teléfono de contacto", "tel")}
            {campo("contactoEmergencia", "Contacto de emergencia")}
            {campo("nacimiento", "Fecha de nacimiento", "date")}
            {campo("genero", "Género (opcional)")}
          </div>
          {campo("infoMedica", "Observaciones médicas (alergias, tipo de sangre…)")}
          <button className="boton boton--primario" style={{ justifySelf: "start" }}>Guardar cambios</button>
        </form>
      </section>
      <section className="tarjeta" style={{ padding: "16px 18px" }} aria-label="Mi horario semanal">
        <h2 className="seccion-titulo">Mi horario semanal</h2>
        <p className="texto-xs texto-muted" style={{ marginTop: 0 }}>Lo ven tus supervisores y Administración. De aquí sale tu hora de entrada.</p>
        <div className="fila" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <div className="entrada" style={{ flex: "1 1 120px" }}><select aria-label="Día" value={nuevo.dia} onChange={(e) => setNuevo({ ...nuevo, dia: e.target.value as typeof nuevo.dia })}>{DIAS_SEMANA.map((d) => <option key={d}>{d}</option>)}</select></div>
          <div className="entrada" style={{ flex: "1 1 100px" }}><input aria-label="Inicio" type="time" value={nuevo.inicio} onChange={(e) => setNuevo({ ...nuevo, inicio: e.target.value })} /></div>
          <div className="entrada" style={{ flex: "1 1 100px" }}><input aria-label="Fin" type="time" value={nuevo.fin} onChange={(e) => setNuevo({ ...nuevo, fin: e.target.value })} /></div>
          <div className="entrada" style={{ flex: "1 1 110px" }}><select aria-label="Tipo" value={nuevo.tipo} onChange={(e) => setNuevo({ ...nuevo, tipo: e.target.value as "presencial" | "virtual" })}><option value="presencial">Presencial</option><option value="virtual">Virtual</option></select></div>
          <button type="button" className="boton boton--chico" onClick={() => void guardar({ horario: [...f.horario, nuevo] }, "Agregaste el bloque")}><LuPlus size={13} /> Agregar</button>
        </div>
        <ul className="pila" style={{ gap: 6, listStyle: "none", padding: 0, margin: "10px 0 0" }}>
          {f.horario.map((b, i) => (
            <li key={i} className="fila entre tarjeta" style={{ padding: "8px 12px", gap: 8 }}>
              <span className="texto-sm"><strong>{b.tipo === "virtual" ? "Virtual" : "Presencial"}</strong> · {b.dia} · {b.inicio} – {b.fin}</span>
              <button type="button" className="boton-icono" aria-label={`Quitar el bloque del ${b.dia}`} onClick={() => void guardar({ horario: f.horario.filter((_, j) => j !== i) }, "Quitaste el bloque")}><LuX size={14} /></button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// ───────────────────────────── estado Activa / Receso / Ausente

const PRESENCIA: Record<S<"Presencia">, [string, "verde" | "ambar" | "gris"]> = { ACTIVA: ["Activa", "verde"], RECESO: ["Receso", "ambar"], AUSENTE: ["Ausente", "gris"] };
export function EtiquetaPresencia({ p }: { p: S<"Presencia"> }) {
  return <Etiqueta tono={PRESENCIA[p][1]}>{PRESENCIA[p][0]}</Etiqueta>;
}
