"use client";
/**
 * Pipeline de proyectos (reunión 15 oct): cada tarjeta es un proyecto (servicio contratado), no una
 * tarea ni un requerimiento. Las columnas muestran en qué situación está cada uno; al entrar se ven
 * sus etapas y sus tareas. Monday sirve solo de referencia visual: el tablero vive aquí.
 * Desde el 6 nov también trae los tableros de InooWork, con el nombre de su cliente: InooWork sigue siendo su fuente.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LuArchive, LuStar, LuClipboardList, LuFolderTree, LuListTodo, LuLock, LuPlus, LuSearch, LuSquareKanban, LuTag, LuColumns3, LuChartGantt, LuPanelLeftClose, LuPanelLeftOpen } from "react-icons/lu";
import { api, Enlace, fMesAnio, ProblemaApi, useConsulta, useNavegacion, type S } from "../base";
import { COLORES_GRUPO, columnaDeTablero } from "../dominio/tableros";
import { clienteExistente, esClienteInterno } from "../dominio/clientes-tablero";
import { Barra, Cabecera, Cargando, ErrorCarga, Estructura, ICONO_SERVICIO, Modal, useAviso, usePortal, confirmar } from "../componentes";
import { NuevoServicio } from "./proyecto-equipo";
import { ArbolProyectos, BarraFiltros, construirArbol, destinoDe, estaEn, ModalNombre, pasaFiltros, RAIZ, SIN_FILTROS, ubicar, useVistaProyectos, VistaCarpetas, VistaLineaProyectos, type Carpeta, type Filtros, type Lugar } from "./carpetas-proyectos";

export type TipoNuevo = "CATALOGO" | "TABLERO";
const INOO_INTERNO = "Inoo (interno)";

type Pipeline = { columnas: { clave: S<"ColumnaProyecto">; titulo: string }[]; datos: S<"ProyectoPipeline">[] };

const AYUDA_COLUMNA: Record<S<"ColumnaProyecto">, string> = {
  POR_INICIAR: "Todavía no arranca ninguna etapa.",
  EN_CURSO: "Avanza según lo previsto.",
  ESPERA_CLIENTE: "El cliente nos debe algo para seguir.",
  CON_RETRASO: "La etapa actual pasó su fecha.",
  POR_CERRAR: "Entrega, capacitación y cierre.",
  CULMINADO: "Terminado: a las 2 semanas se archiva solo.",
  SOPORTE_CONTINUO: "Entregado; seguimos con soporte y mejoras.",
  EN_PAUSA: "Pausado: no corre el cronograma.",
};

export function PantallaPipeline() {
  return (
    <Estructura espacio="equipo" migas="Proyectos">
      <PipelineProyectos />
    </Estructura>
  );
}

const iniciales = (nombre: string) => nombre.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** 25 nov (fusión): un solo «Nuevo proyecto» (el tablero), que se comparte con el cliente si hace falta. */
export function TituloNuevoProyecto() {
  return <h2 className="fila" style={{ fontSize: "var(--t-xl)", fontWeight: 600, gap: 8 }}><LuSquareKanban size={20} /> Nuevo proyecto</h2>;
}

function PipelineProyectos() {
  const { ir: irA } = useNavegacion();
  const { sesion } = usePortal();
  const [mios, setMios] = useState(false);
  // 3 dic (Ernesto): la «carpeta» de favoritos: solo los proyectos marcados con la estrella (cada persona los suyos).
  const [favoritos, setFavoritos] = useState(false);
  const [texto, setTexto] = useState("");
  const params = new URLSearchParams();
  if (mios && sesion) params.set("responsableId", sesion.usuario.id);
  if (texto.trim()) params.set("q", texto.trim());
  const { datos: d, error, recargar } = useConsulta<Pipeline>(`/panel/proyectos${params.toString() ? `?${params}` : ""}`);
  // Si InooWork no responde, los proyectos de clientes se siguen viendo y solo faltan los tableros.
  const r = useConsulta<{ datos: S<"TableroResumen">[]; equipo: { id: string; nombre: string; area: string | null; empleadoId: string }[] }>("/tableros");
  // 8 nov (reunión del 6): al crear se elige entre un proyecto predeterminado (del catálogo) o personalizado (tablero).
  const [creando, setCreando] = useState<TipoNuevo | null>(null);
  // 13 nov: los proyectos archivados (los viejos de Monday, los culminados) se ven aparte y se pueden desarchivar.
  const [archivados, setArchivados] = useState(false);
  const cl = useConsulta<{ datos: S<"ClienteResumen">[] }>(creando ? "/clientes?limite=100" : null);
  const delPortal = (cl.datos?.datos ?? []).filter((c) => c.estado !== "BAJA").map((c) => ({ id: c.id, nombre: c.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const clientes = [...new Set([...delPortal.map((c) => c.nombre), ...(r.datos?.datos ?? []).map((t) => t.cliente).filter((c): c is string => !!c)])].sort((a, b) => a.localeCompare(b, "es"));
  const q = texto.trim().toLowerCase();
  const yoId = sesion?.usuario.id;
  // ¿Hay algo en «Todos» que no sea suyo? Con los datos sin filtro por persona.
  const veMas = !mios && (!!(r.datos?.datos ?? []).some((t) => !t.esMio) || !!(d?.datos ?? []).some((p) => p.responsable?.id !== yoId));
  const tablerosTodos = (r.datos?.datos ?? []).filter((t) => (!mios || t.esMio) && (!favoritos || t.favorito) && (!q || `${t.cliente ?? ""} ${t.nombre} ${t.area ?? ""} ${t.lider?.nombre ?? ""} ${t.etiquetas.join(" ")}`.toLowerCase().includes(q)));
  // 16 nov (tanda 4, Ernesto): Proyectos (tableros) y Servicios (lo que el cliente compró) separados en la misma sección,
  // con el mismo filtro de Empresa → Marca a la izquierda y etiquetas libres para los tableros.
  const [pestana, setPestana] = useState<"PROYECTOS" | "SERVICIOS">("PROYECTOS");
  // 17 nov (Ernesto): carpetas Empresa → Marca → Carpeta → Subcarpeta, dos vistas (carpetas o por estado) y filtros.
  const [lugar, setLugar] = useState<Lugar>(RAIZ);
  const [vista, setVista] = useVistaProyectos();
  const [arbolMovil, setArbolMovil] = useState(false);
  // 18 nov: el árbol se oculta (sobre todo para la vista por estado, que necesita el ancho); se recuerda.
  const [arbolOculto, setArbolOculto] = useState(false);
  useEffect(() => {
    try { setArbolOculto(localStorage.getItem("inoo.proyectos.arbolOculto") === "1"); } catch { /* sin almacenamiento */ }
  }, []);
  const alternarArbol = () => setArbolOculto((x) => {
    try { localStorage.setItem("inoo.proyectos.arbolOculto", x ? "0" : "1"); } catch { /* sin almacenamiento */ }
    return !x;
  });
  const botonArbol = (
    <button type="button" className="boton boton--chico arbol-alternar" aria-pressed={!arbolOculto} onClick={alternarArbol}
      title={arbolOculto ? "Mostrar empresas y carpetas" : "Ocultar empresas y carpetas"}>
      {arbolOculto ? <LuPanelLeftOpen size={14} /> : <LuPanelLeftClose size={14} />} {arbolOculto ? "Mostrar carpetas" : "Ocultar carpetas"}
    </button>
  );
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const [nombrando, setNombrando] = useState<{ tipo: "NUEVA"; en: Lugar } | { tipo: "RENOMBRAR"; carpeta: Carpeta } | null>(null);
  const [destino, setDestino] = useState<{ cliente: string; marcaId: string | null; carpetaId: string | null } | null>(null);
  const avisar = useAviso();
  const marcas = useConsulta<{ datos: S<"MarcaCliente">[] }>("/marcas");
  const cq = useConsulta<{ datos: Carpeta[] }>("/carpetas");
  const carpetas = cq.datos?.datos ?? [];
  const listaMarcas = marcas.datos?.datos ?? [];
  const lugarServ: Lugar = { ...lugar, carpeta: null };
  const tableros = tablerosTodos.filter((t) => estaEn(ubicar(t, carpetas), lugar) && pasaFiltros(t, filtros) && (!etiqueta || t.etiquetas.includes(etiqueta)));
  // 25 nov (fusión): un servicio con tablero ya está dentro de su proyecto; aquí quedan solo los sueltos, para vincularlos.
  const vinculados = new Set((r.datos?.datos ?? []).map((t) => t.servicioId).filter(Boolean));
  const sueltos = (d?.datos ?? []).filter((p) => !vinculados.has(p.servicioContratadoId));
  const servicios = sueltos.filter((p) => estaEn(ubicar({ cliente: p.clienteNombre, marcaId: p.marcaId ?? null }, []), lugarServ));
  const etiquetas = [...new Set(tablerosTodos.filter((t) => estaEn(ubicar(t, carpetas), lugar)).flatMap((t) => t.etiquetas))].sort((a, b) => a.localeCompare(b, "es"));
  const arbol = pestana === "PROYECTOS"
    ? construirArbol(tablerosTodos.filter((t) => pasaFiltros(t, filtros)), listaMarcas, carpetas, true)
    : construirArbol(sueltos.map((p) => ({ cliente: p.clienteNombre, marcaId: p.marcaId ?? null })), listaMarcas, carpetas, false);
  const enCarpetas = pestana === "PROYECTOS" && vista === "CARPETAS";
  const empresa = arbol.find((e) => e.clave === lugar.empresa);
  const esAdmin = sesion?.usuario.nivelAcceso === "ADMIN";

  /** Arrastrar un proyecto a una carpeta, marca o empresa del árbol: solo dentro de su misma empresa. */
  const mover = async (tableroId: string, l: Lugar) => {
    const t = tablerosTodos.find((x) => x.id === tableroId);
    const dest = destinoDe(l);
    if (!t || !dest) return;
    if (ubicar(t, carpetas).empresa !== dest.empresa) {
      avisar({ titulo: "Solo dentro de la misma empresa", texto: "Para cambiarle el cliente, hazlo dentro del proyecto." });
      return;
    }
    try {
      await api(`/tableros/${t.id}`, { metodo: "PATCH", cuerpo: dest.cambio });
      avisar({ titulo: "Proyecto movido" });
      void r.recargar();
    } catch (x) {
      avisar({ titulo: "No se pudo mover", texto: x instanceof ProblemaApi ? x.errores[0]?.mensaje ?? x.titulo : undefined });
    }
  };
  const guardarNombre = async (nombre: string): Promise<string | null> => {
    if (!nombrando) return null;
    try {
      if (nombrando.tipo === "RENOMBRAR") await api(`/carpetas/${nombrando.carpeta.id}`, { metodo: "PATCH", cuerpo: { nombre } });
      else {
        const en = nombrando.en;
        const c = carpetas.find((x) => x.id === en.carpeta);
        const marcaId = en.marca && en.marca !== "__sin" ? en.marca : null;
        const nombreEmpresa = arbol.find((e) => e.clave === en.empresa)?.nombre ?? "";
        const nueva = await api<Carpeta>("/carpetas", { metodo: "POST", cuerpo: { empresa: nombreEmpresa, marcaId, ...(c ? { padreId: c.id } : {}), nombre } });
        setLugar({ ...en, carpeta: nueva.id });
      }
      setNombrando(null);
      void cq.recargar();
      return null;
    } catch (x) {
      return x instanceof ProblemaApi ? x.errores[0]?.mensaje ?? x.titulo : "No se pudo guardar";
    }
  };
  const borrarCarpeta = async (c: Carpeta) => {
    if (!(await confirmar(`¿Borrar la carpeta «${c.nombre}»? Sus proyectos y subcarpetas suben un nivel; no se borra ningún proyecto.`))) return;
    try {
      await api(`/carpetas/${c.id}`, { metodo: "DELETE" });
      setLugar({ ...lugar, carpeta: c.padreId });
      void cq.recargar();
      void r.recargar();
    } catch (x) {
      avisar({ titulo: "No se pudo borrar", texto: x instanceof ProblemaApi ? x.titulo : undefined });
    }
  };
  return (
    <>
      <Cabecera titulo="Proyectos" bajada="Cada proyecto es su tablero de trabajo; lo que ve el cliente está en su pestaña «Para el cliente»." />
      <div className="fila" style={{ gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        {/* Solo si ves más proyectos de los que llevas (ADMIN, leads, por cuenta): si no, los dos dan lo mismo (6 nov). */}
        {(veMas || mios) && <div className="chips" role="group" aria-label="Qué proyectos ver">
          <button type="button" className="chip" aria-pressed={!mios} onClick={() => setMios(false)}>
            Todos
          </button>
          <button type="button" className="chip" aria-pressed={mios} onClick={() => setMios(true)}>
            Mis proyectos
          </button>
        </div>}
        <button type="button" className="chip" aria-pressed={favoritos} onClick={() => setFavoritos(!favoritos)} title="Los proyectos que marcaste con la estrella">
          <LuStar size={14} fill={favoritos ? "currentColor" : "none"} /> Favoritos ({(r.datos?.datos ?? []).filter((t) => t.favorito).length})
        </button>
        <div className="entrada" style={{ flex: "1 1 220px", maxWidth: 320 }}>
          <input id="buscar-proyecto" aria-label="Buscar proyecto" placeholder="Buscar cliente o servicio" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <span className="icono-campo" aria-hidden>
            <LuSearch size={16} />
          </span>
        </div>
        <button type="button" className="chip" aria-pressed={archivados} onClick={() => setArchivados(!archivados)}>
          <LuArchive size={14} /> Archivados
        </button>
        <button type="button" className="boton boton--primario" style={{ marginLeft: "auto" }} onClick={() => setCreando(r.error ? "CATALOGO" : "TABLERO")}>
          <LuPlus size={16} /> Nuevo proyecto
        </button>
      </div>
      {creando === "CATALOGO" && (
        <NuevoServicio abierto clientes={delPortal} cabecera={<TituloNuevoProyecto />}
          alCerrar={() => setCreando(null)} alCrear={(s) => { void recargar(); if (s.servicioContratadoId) irA(`/equipo/proyectos/${s.servicioContratadoId}`); }} />
      )}
      {creando === "TABLERO" && r.datos && <NuevoTablero equipo={r.datos.equipo} clientes={clientes} destino={destino} cabecera={<TituloNuevoProyecto />} alCerrar={() => { setCreando(null); setDestino(null); }} />}
      {r.error && <p className="texto-xs texto-muted" style={{ marginBottom: 12 }}>InooWork no respondió: por ahora no se ven sus tableros.</p>}
      {!archivados && (sueltos.length > 0 || pestana === "SERVICIOS") && (
        <div className="segmentado" role="tablist" aria-label="Qué ver" style={{ marginBottom: 14 }}>
          <button role="tab" aria-selected={pestana === "PROYECTOS"} className={pestana === "PROYECTOS" ? "activo" : undefined} onClick={() => setPestana("PROYECTOS")}>Proyectos ({tablerosTodos.length})</button>
          <button role="tab" aria-selected={pestana === "SERVICIOS"} className={pestana === "SERVICIOS" ? "activo" : undefined} onClick={() => setPestana("SERVICIOS")} title="Servicios contratados que todavía no están dentro de un proyecto">Servicios sin proyecto ({sueltos.length})</button>
        </div>
      )}
      {archivados ? <Archivados texto={q} /> : error ? (
        <ErrorCarga error={error} reintentar={recargar} />
      ) : !d ? (
        <Cargando />
      ) : (
        <div className={`proyectos-dos-columnas${arbolOculto ? " proyectos-dos-columnas--sin-arbol" : ""}`}>
        <div className={`arbol-columna${arbolMovil ? " arbol-columna--abierta" : ""}`}>
          <button type="button" className="boton boton--chico arbol-boton-movil" aria-expanded={arbolMovil} onClick={() => setArbolMovil((x) => !x)}><LuFolderTree size={14} /> {arbolMovil ? "Ocultar el árbol" : "Ver el árbol de carpetas"}</button>
          <ArbolProyectos arbol={arbol} lugar={lugar} ir={(l) => { setLugar(l); setArbolMovil(false); }} etiqueta="Empresas, marcas y carpetas"
            alSoltar={pestana === "PROYECTOS" ? (id, l) => void mover(id, l) : undefined}
            tableros={pestana === "PROYECTOS" ? tablerosTodos.filter((t) => pasaFiltros(t, filtros) && (!etiqueta || t.etiquetas.includes(etiqueta))) : undefined} carpetas={carpetas}
            acciones={pestana === "PROYECTOS" ? {
              nuevoProyecto: (l) => { const e = arbol.find((x) => x.clave === l.empresa); if (e) { setDestino({ cliente: e.nombre, marcaId: l.marca && l.marca !== "__sin" ? l.marca : null, carpetaId: l.carpeta }); setCreando("TABLERO"); } },
              renombrar: (c) => setNombrando({ tipo: "RENOMBRAR", carpeta: c }),
              borrar: esAdmin ? (c) => void borrarCarpeta(c) : null,
            } : undefined} />
        </div>
        <div style={{ minWidth: 0 }}>
        {pestana === "SERVICIOS" && <div className="fila" style={{ marginBottom: 12 }}>{botonArbol}</div>}
        {pestana === "PROYECTOS" && <BarraFiltros tableros={tablerosTodos} equipo={r.datos?.equipo ?? []} f={filtros} cambiar={setFiltros} izquierda={
          <>{botonArbol}<div className="segmentado" role="tablist" aria-label="Cómo ver los proyectos">
            <button role="tab" aria-selected={vista === "CARPETAS"} className={vista === "CARPETAS" ? "activo" : undefined} onClick={() => setVista("CARPETAS")}><LuFolderTree size={14} /> Carpetas</button>
            <button role="tab" aria-selected={vista === "ESTADO"} className={vista === "ESTADO" ? "activo" : undefined} onClick={() => setVista("ESTADO")}><LuColumns3 size={14} /> Por estado</button>
            <button role="tab" aria-selected={vista === "LINEA"} className={vista === "LINEA" ? "activo" : undefined} onClick={() => setVista("LINEA")}><LuChartGantt size={14} /> Línea de tiempo</button>
          </div></>
        } />}
        {pestana === "PROYECTOS" && etiquetas.length > 0 && (
          <div className="chips" role="group" aria-label="Filtrar por etiqueta" style={{ marginBottom: 12 }}>
            <LuTag size={14} aria-hidden style={{ alignSelf: "center", color: "var(--c-muted)" }} />
            {etiquetas.map((x) => <button key={x} type="button" className="chip" aria-pressed={etiqueta === x} onClick={() => setEtiqueta(etiqueta === x ? null : x)}>{x}</button>)}
          </div>
        )}
        {pestana === "PROYECTOS" && vista === "LINEA" ? (
          <VistaLineaProyectos tableros={tableros} hoy={new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10)} />
        ) : enCarpetas ? (
          <VistaCarpetas arbol={arbol} lugar={lugar} ir={setLugar} tableros={tableros} carpetas={carpetas} marcas={listaMarcas} />
        ) : (
        <div className="pipeline" role="list" aria-label={pestana === "PROYECTOS" ? "Proyectos" : "Servicios"}>
          {d.columnas.map((c) => {
            const xs = pestana === "SERVICIOS" ? servicios.filter((p) => p.columna === c.clave) : [];
            const ts = pestana === "PROYECTOS" ? tableros.filter((t) => columnaDeTablero(t.estado, t.items) === c.clave) : [];
            return (
              <section key={c.clave} className="pipeline-columna" data-columna={c.clave} data-vacia={!xs.length && !ts.length || undefined} role="listitem" aria-label={`${c.titulo}: ${xs.length + ts.length}`}>
                <header className="pipeline-cab">
                  <span className="negrita">{c.titulo}</span>
                  <span className="pipeline-contador">{xs.length + ts.length}</span>
                </header>
                <p className="texto-xs texto-muted" style={{ margin: "0 2px 10px" }}>{AYUDA_COLUMNA[c.clave]}</p>
                <div style={{ display: "grid", gap: 10 }}>
                  {xs.map((p) => (
                    <TarjetaProyecto key={p.servicioContratadoId} p={p} />
                  ))}
                  {ts.map((t) => (
                    <TarjetaTablero key={t.id} t={t} marca={(marcas.datos?.datos ?? []).find((m) => m.id === t.marcaId)?.nombre} />
                  ))}
                  {!xs.length && !ts.length && <p className="texto-xs texto-muted pipeline-vacio">{pestana === "PROYECTOS" ? "Sin proyectos" : "Sin servicios"}</p>}
                </div>
              </section>
            );
          })}
        </div>
        )}
        </div>
        </div>
      )}
      {nombrando && (
        <ModalNombre titulo={nombrando.tipo === "NUEVA" ? (nombrando.en.carpeta ? "Nueva subcarpeta" : "Nueva carpeta") : "Renombrar carpeta"} etiqueta="Nombre de la carpeta"
          inicial={nombrando.tipo === "RENOMBRAR" ? nombrando.carpeta.nombre : ""} alGuardar={guardarNombre} alCerrar={() => setNombrando(null)} />
      )}
    </>
  );
}

/** Crea el proyecto en InooWork con su plantilla y abre el tablero (6 nov). */
/** Servicios que se pueden anotar en un proyecto personalizado (quedan como etiqueta del tablero). */
const SERVICIOS_TABLERO = ["Desarrollo web", "Branding", "Social Media", "CRM", "SEO", "Marketing", "Audiovisual"] as const;

export function NuevoTablero({ equipo, clientes, cabecera, alCerrar, destino, clienteFijo, clienteId }: { equipo: { id: string; nombre: string; area: string | null }[]; clientes: string[]; cabecera: ReactNode; alCerrar: () => void; destino?: { cliente: string; marcaId: string | null; carpetaId: string | null } | null; clienteFijo?: string; clienteId?: string }) {
  const { ir } = useNavegacion();
  const avisar = useAviso();
  const yo = usePortal().sesion?.usuario.id;
  const [nombre, setNombre] = useState("");
  // 17 nov: «Proyecto aquí» desde una carpeta llega con su empresa (y marca o carpeta) puestas.
  const [cliente, setCliente] = useState(clienteFijo ?? destino?.cliente ?? "");
  // 20 nov (Alonso): un proyecto personalizado puede ser de un servicio (Web, Branding…) sin cargar su plantilla.
  const [servicio, setServicio] = useState("");
  const [otro, setOtro] = useState(false);
  // Inoo como cliente interno (27 oct): si InooWork ya lo tiene como «Inoo», se usa ese nombre.
  const base = clientes.some((c) => /^inoo\b/i.test(c)) ? clientes : [INOO_INTERNO, ...clientes];
  const opciones = destino?.cliente && !base.includes(destino.cliente) ? [destino.cliente, ...base] : base;
  const [descripcion, setDescripcion] = useState("");
  const [color, setColor] = useState<string>(COLORES_GRUPO[0]);
  const [miembros, setMiembros] = useState<string[]>([]);
  // 25 nov (fusión): recurrente = un solo tablero con un grupo por mes; compartir = se crea también su parte del cliente.
  const [recurrente, setRecurrente] = useState(false);
  // 25 nov: arrancar desde una plantilla (predeterminada o del equipo).
  const plantillas = useConsulta<{ datos: S<"PlantillaTablero">[] }>("/plantillas-tablero");
  const [plantilla, setPlantilla] = useState("");
  const elegida = (plantillas.datos?.datos ?? []).find((x) => x.id === plantilla);
  const [compartir, setCompartir] = useState(false);
  const esInterno = !cliente.trim() || esClienteInterno(cliente) || cliente === INOO_INTERNO;
  // 14 dic: al compartir, el servicio del catálogo se elige aquí mismo (antes era un segundo paso en el tablero).
  // «Lo elijo después» deja el paso de siempre, con todas las opciones (responsable, alcance, tamaño…).
  const conCliente = compartir && !esInterno;
  const catalogo = useConsulta<{ datos: S<"ServicioCatalogo">[] }>(conCliente ? "/servicios" : null);
  const fichas = useConsulta<{ datos: S<"ClienteResumen">[] }>(conCliente && !clienteId ? "/clientes?limite=100" : null);
  const fichaId = clienteId ?? (fichas.datos ? clienteExistente(cliente, fichas.datos.datos)?.id : undefined);
  const [servicioCat, setServicioCat] = useState("");
  const [varianteCat, setVarianteCat] = useState("");
  const [sinPedidos, setSinPedidos] = useState(false);
  const cat = catalogo.datos?.datos.find((c) => c.codigo === servicioCat);
  const [err, setErr] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const companeros = equipo.filter((p) => p.id !== yo);
  // 30 nov («no se puede crear»): lo que falta se avisa arriba y el formulario sube hasta ese campo (antes el aviso
  // quedaba fuera de la vista y parecía que el botón no hacía nada).
  const marcarErrores = (xs: Record<string, string>) => {
    setErr(xs);
    const primero = ["nombre", "cliente"].find((c) => xs[c]) ?? Object.keys(xs)[0];
    avisar({ titulo: "Falta un dato para crear el proyecto", texto: xs[primero] });
    const el = document.getElementById(primero === "cliente" || primero === "nombre" || primero === "variante" ? `tab-${primero}` : "");
    if (el) { el.scrollIntoView({ block: "center" }); el.focus(); }
  };
  const crear = async (e: FormEvent) => {
    e.preventDefault();
    setErr({});
    const faltan: Record<string, string> = {};
    if (!nombre.trim()) faltan.nombre = "Ponle un nombre al proyecto";
    if (!cliente.trim()) faltan.cliente = otro ? "Escribe el nombre del cliente" : "Elige el cliente (si todavía no está en el portal, elige «Otro…» y escribe su nombre)";
    const compartirYa = conCliente && !!fichaId && !!cat;
    if (compartirYa && cat.variantes.length && !varianteCat) faltan.variante = `Elige el tipo de ${cat.nombre}`;
    if (Object.keys(faltan).length) return marcarErrores(faltan);
    setEnviando(true);
    try {
      const t = await api<S<"TableroInooWork">>("/tableros", { metodo: "POST", cuerpo: { nombre, cliente, ...(descripcion.trim() ? { descripcion } : {}), color, miembros, ...(plantilla ? { plantillaId: plantilla } : {}) } });
      if (servicio) await api(`/tableros/${t.id}`, { metodo: "PATCH", cuerpo: { etiquetas: [servicio] } }).catch(() => undefined);
      if (destino && (destino.carpetaId || destino.marcaId)) {
        await api(`/tableros/${t.id}`, { metodo: "PATCH", cuerpo: destino.carpetaId ? { carpetaId: destino.carpetaId } : { marcaId: destino.marcaId } }).catch(() => undefined);
      }
      if (recurrente && !plantilla && t.grupos[0]) {
        await api(`/tableros/${t.id}/grupos/${t.grupos[0].id}`, { metodo: "PATCH", cuerpo: { nombre: fMesAnio(new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 7)) } }).catch(() => undefined);
      }
      if (compartirYa) {
        // Mismo camino que «Compartir con el cliente»: se crea el servicio del cliente y se vincula al tablero.
        // Si algo falla, el proyecto ya existe: se abre ese paso con el formulario completo para terminarlo.
        let s: S<"ServicioCliente"> | null = null;
        try {
          s = await api<S<"ServicioCliente">>(`/clientes/${fichaId}/servicios`, {
            metodo: "POST",
            cuerpo: {
              servicioCodigo: cat.codigo, variante: varianteCat || null, fechaInicio: new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10),
              detalle: cat.modalidad === "PROYECTO" ? { tamano: "MEDIANO" } : {}, inooworkProyectoId: t.id, ...(sinPedidos ? { sinPedidos: true } : {}),
            },
          });
          if (s.servicioContratadoId) await api(`/tableros/${t.id}`, { metodo: "PATCH", cuerpo: { servicioId: s.servicioContratadoId } });
          avisar({ titulo: "Proyecto creado y compartido", texto: `${cliente} ya lo ve en su portal como ${cat.nombre}.` });
          ir(`/equipo/proyectos/tableros/${t.id}?parte=cliente`);
        } catch (x) {
          if (s) {
            avisar({ titulo: "Se creó el servicio, pero no se pudo vincular", texto: "Vincúlalo en «Datos del proyecto → Servicio del cliente». No lo crees de nuevo." });
            ir(`/equipo/proyectos/tableros/${t.id}`);
            return;
          }
          const motivo = x instanceof ProblemaApi ? (x.errores[0]?.mensaje ?? x.detalle ?? x.titulo) : undefined;
          avisar({ titulo: "Proyecto creado, pero falta compartirlo", texto: motivo ? `${motivo}. Termínalo en «Compartir con el cliente».` : "Termínalo en «Compartir con el cliente»." });
          ir(`/equipo/proyectos/tableros/${t.id}?parte=cliente&compartir=1`);
        }
        return;
      }
      avisar({ titulo: "Proyecto creado", texto: conCliente ? "Ahora elige qué servicio ve el cliente." : "Ya está en Proyectos." });
      ir(conCliente ? `/equipo/proyectos/tableros/${t.id}?parte=cliente&compartir=1` : `/equipo/proyectos/tableros/${t.id}`);
    } catch (x) {
      if (x instanceof ProblemaApi && x.errores.length) marcarErrores(Object.fromEntries(x.errores.map((y) => [y.campo, y.mensaje])));
      else avisar({ titulo: "No pudimos crear el proyecto", texto: x instanceof ProblemaApi ? x.detalle ?? x.titulo : undefined });
    } finally {
      setEnviando(false);
    }
  };
  const borrarPlantilla = async (x: S<"PlantillaTablero">) => {
    if (!(await confirmar(`¿Borrar la plantilla «${x.nombre}»? Los proyectos que ya se crearon con ella no cambian.`))) return;
    try {
      await api(`/plantillas-tablero/${x.id}`, { metodo: "DELETE" });
      setPlantilla("");
      void plantillas.recargar();
    } catch (e) {
      avisar({ titulo: "No se pudo borrar", texto: e instanceof ProblemaApi ? e.titulo : undefined });
    }
  };
  const error = (c: string) => err[c] && <p className="texto-sm negrita" role="alert" style={{ color: "var(--c-alerta)" }}>{err[c]}</p>;
  return (
    <Modal abierto alCerrar={alCerrar} etiqueta="Nuevo proyecto" ancho={520}>
      <form className="pila" style={{ gap: 14 }} onSubmit={(e) => void crear(e)}>
        {cabecera}
        <div className="campo">
          <label htmlFor="tab-nombre">Nombre del proyecto</label>
          <div className="entrada"><input id="tab-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} placeholder="Ej.: Web institucional 2027" autoFocus /></div>
          {error("nombre")}
        </div>
        {clienteFijo ? (
          <p className="texto-sm">Cliente: <strong>{clienteFijo}</strong></p>
        ) : (
        <div className="campo">
          <label htmlFor="tab-cliente">Cliente</label>
          <select id="tab-cliente" className="input" value={otro ? "__otro" : cliente} onChange={(e) => {
            const v = e.target.value;
            setOtro(v === "__otro");
            setCliente(v === "__otro" ? "" : v);
          }}>
            <option value="">Elige el cliente</option>
            {opciones.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__otro">Otro (todavía no está en el portal)…</option>
          </select>
          {otro && <div className="entrada" style={{ marginTop: 6 }}><input aria-label="Nombre del cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} maxLength={120} placeholder="Nombre del cliente" autoFocus /></div>}
          {error("cliente")}
        </div>
        )}
        {clienteFijo && error("cliente")}
        <div className="campo">
          <label htmlFor="tab-plantilla">Plantilla</label>
          <select id="tab-plantilla" className="input" value={plantilla} onChange={(e) => setPlantilla(e.target.value)}>
            <option value="">En blanco</option>
            <optgroup label="Predeterminadas">
              {(plantillas.datos?.datos ?? []).filter((x) => x.predeterminada).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </optgroup>
            {(plantillas.datos?.datos ?? []).some((x) => !x.predeterminada) && (
              <optgroup label="Del equipo">
                {(plantillas.datos?.datos ?? []).filter((x) => !x.predeterminada).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </optgroup>
            )}
          </select>
          <p className="texto-xs texto-muted">
            {elegida
              ? `${elegida.descripcion ?? ""} ${elegida.grupos} grupos · ${elegida.columnas} columnas propias · ${elegida.items} ítems de ejemplo${elegida.creadoPor ? ` · de ${elegida.creadoPor}` : ""}.`
              : "Un grupo «To-Do» y las columnas de siempre. Cualquier tablero se guarda como plantilla desde su menú «⋯»."}
            {elegida?.puedeBorrar && <> <button type="button" className="enlace texto-xs" onClick={() => void borrarPlantilla(elegida)}>Borrar esta plantilla</button></>}
          </p>
        </div>
        <fieldset className="campo" style={{ border: 0, padding: 0 }}>
          <legend>Tipo</legend>
          <div className="chips" role="radiogroup" aria-label="Tipo de proyecto">
            <button type="button" role="radio" className="chip" aria-checked={!recurrente} aria-pressed={!recurrente} onClick={() => setRecurrente(false)}>Puntual</button>
            <button type="button" role="radio" className="chip" aria-checked={recurrente} aria-pressed={recurrente} onClick={() => setRecurrente(true)}>Recurrente</button>
          </div>
          <p className="texto-xs texto-muted">{recurrente ? "Un solo tablero con un grupo por mes; empieza con el de este mes." : "Tiene inicio y fin (una web, un branding, una implementación)."}</p>
        </fieldset>
        {!esInterno && (
          <label className="fila texto-sm" style={{ gap: 8, alignItems: "flex-start" }}>
            <input type="checkbox" checked={compartir} onChange={(e) => setCompartir(e.target.checked)} style={{ marginTop: 3 }} />
            <span><strong>El cliente lo sigue en su portal.</strong> Ve las etapas, los entregables y lo que le pedimos. Si no, el cliente no ve nada del proyecto.</span>
          </label>
        )}
        {conCliente && fichas.datos && !fichaId && (
          <p className="texto-xs texto-muted">«{cliente}» no tiene ficha de cliente en el portal: el proyecto se crea igual y lo compartes cuando tenga ficha (Clientes).</p>
        )}
        {conCliente && fichaId && (
          <div className="pila" style={{ gap: 10, paddingLeft: 24 }}>
            <div className="campo">
              <label htmlFor="tab-servicio-cliente">Servicio que ve el cliente</label>
              <select id="tab-servicio-cliente" className="input" value={servicioCat} onChange={(e) => { setServicioCat(e.target.value); setVarianteCat(""); }}>
                <option value="">Lo elijo después (con más opciones)</option>
                {catalogo.datos?.datos.map((c) => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
              </select>
              <p className="texto-xs texto-muted">{cat ? "Empieza hoy, con el responsable de la cuenta y tamaño mediano; se ajusta en su parte «Para el cliente»." : "Después de crearlo se abre el paso para elegirlo con responsable, alcance y tamaño."}</p>
            </div>
            {!!cat?.variantes.length && (
              <div className="campo">
                <label htmlFor="tab-variante">Tipo de {cat.nombre}</label>
                <select id="tab-variante" className="input" value={varianteCat} onChange={(e) => setVarianteCat(e.target.value)}>
                  <option value="">Elige el tipo</option>
                  {cat.variantes.map((v) => <option key={v.codigo} value={v.codigo}>{v.nombre}</option>)}
                </select>
                {error("variante")}
              </div>
            )}
            {cat && (
              <label className="fila texto-sm" style={{ gap: 8, alignItems: "flex-start" }}>
                <input type="checkbox" checked={sinPedidos} onChange={(e) => setSinPedidos(e.target.checked)} style={{ marginTop: 3 }} />
                <span>No pedirle nada al cliente ahora <span className="texto-muted">(ya está en marcha: sin formularios ni aviso)</span></span>
              </label>
            )}
          </div>
        )}
        <div className="campo">
          <label htmlFor="tab-servicio">Tipo de trabajo <span className="texto-muted">(opcional, queda como etiqueta)</span></label>
          <select id="tab-servicio" className="input" value={servicio} onChange={(e) => setServicio(e.target.value)}>
            <option value="">Sin etiqueta</option>
            {SERVICIOS_TABLERO.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <p className="texto-xs texto-muted">Solo para ordenar y filtrar en Proyectos.</p>
        </div>
        <div className="campo">
          <label htmlFor="tab-descripcion">Descripción <span className="texto-muted">(opcional)</span></label>
          <textarea id="tab-descripcion" className="input" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={2000} />
          {error("descripcion")}
        </div>
        <fieldset className="campo" style={{ border: 0, padding: 0 }}>
          <legend>Color</legend>
          <div className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
            {COLORES_GRUPO.map((c) => (
              <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
                style={{ width: 26, height: 26, borderRadius: "50%", background: c, border: color === c ? "3px solid var(--c-texto)" : "2px solid transparent", cursor: "pointer" }} />
            ))}
          </div>
        </fieldset>
        <fieldset className="campo" style={{ border: 0, padding: 0 }}>
          <legend>Miembros</legend>
          {companeros.length ? (
            <div className="invitados">
              {companeros.map((p) => (
                <label key={p.id} className={`chip-persona${miembros.includes(p.id) ? " activo" : ""}`}>
                  <input type="checkbox" checked={miembros.includes(p.id)} onChange={() => setMiembros((xs) => (xs.includes(p.id) ? xs.filter((i) => i !== p.id) : [...xs, p.id]))} />
                  {p.nombre}
                </label>
              ))}
            </div>
          ) : (
            <p className="texto-xs texto-muted">Nadie más del equipo tiene ficha en InooWork todavía.</p>
          )}
          {error("miembros")}
        </fieldset>
        <div className="fila" style={{ gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="boton" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="boton boton--primario" disabled={enviando}>{enviando ? "Creando…" : "Crear proyecto"}</button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * «Nuevo proyecto» desde la ficha de un cliente (20 nov, Alonso): lo mismo que en Proyectos, predeterminado (servicio
 * del catálogo con su plantilla) o personalizado (tablero libre), ya vinculado al cliente.
 */
export function NuevoProyectoDeCliente({ clienteId, clienteNombre, abierto, alCerrar, alCrear }: { clienteId: string; clienteNombre: string; abierto: boolean; alCerrar: () => void; alCrear: () => void }) {
  const r = useConsulta<{ datos: S<"TableroResumen">[]; equipo: { id: string; nombre: string; area: string | null; empleadoId: string }[] }>(abierto ? "/tableros" : null);
  if (!abierto) return null;
  // 25 nov (fusión): el proyecto es el tablero. Solo si InooWork no responde se crea el servicio del catálogo directo.
  if (r.error) return <NuevoServicio clienteId={clienteId} abierto cabecera={<TituloNuevoProyecto />} alCerrar={alCerrar} alCrear={() => alCrear()} />;
  if (!r.datos) return null;
  return <NuevoTablero equipo={r.datos.equipo} clientes={[]} clienteFijo={clienteNombre} clienteId={clienteId} cabecera={<TituloNuevoProyecto />} alCerrar={alCerrar} />;
}

function TarjetaTablero({ t, marca }: { t: S<"TableroResumen">; marca?: string }) {
  const pct = t.items.total ? Math.round((t.items.completados / t.items.total) * 100) : 0;
  return (
    <Enlace a={`/equipo/proyectos/tableros/${t.id}`} className="pipeline-tarjeta">
      <span className="fila entre" style={{ gap: 8 }}>
        <span className="texto-xs texto-muted" style={t.cliente ? undefined : { color: "var(--c-alerta)" }}>{t.cliente ?? "Sin cliente"}{marca ? ` · ${marca}` : ""}</span>
        <span style={{ color: "var(--c-primario)", display: "inline-flex" }} title="Tablero de InooWork" aria-label="Tablero de InooWork" role="img">
          <LuSquareKanban size={16} />
        </span>
      </span>
      <span className="negrita" style={{ fontSize: "var(--t-sm)", lineHeight: 1.35 }}>{t.favorito && <LuStar size={12} fill="currentColor" aria-label="Favorito" style={{ marginRight: 4, verticalAlign: "-1px", color: "var(--c-primario)" }} />}{t.privado && <LuLock size={12} aria-label="Privado" style={{ marginRight: 4, verticalAlign: "-1px" }} />}{t.nombre}{t.nuevo && <span className="etiqueta-nuevo">Nuevo</span>}</span>
      <span className="texto-xs texto-muted">{t.items.completados} de {t.items.total} completados{t.area ? ` · ${t.area}` : ""}</span>
      {t.etiquetas.length > 0 && <span className="fila" style={{ gap: 4, flexWrap: "wrap" }}>{t.etiquetas.map((x) => <span key={x} className="etiqueta-libre">{x}</span>)}</span>}
      <span className="fila" style={{ gap: 8 }}>
        <span style={{ flex: 1 }}>
          <Barra pct={pct} tono={t.items.vencidos ? "ambar" : undefined} />
        </span>
        <span className="texto-xs negrita">{pct} %</span>
      </span>
      <span className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
          {t.items.vencidos > 0 && <span className="pipeline-dato pipeline-dato--rojo"><LuListTodo size={12} /> {t.items.vencidos} vencido{t.items.vencidos === 1 ? "" : "s"}</span>}
        </span>
        {t.lider && (
          <span className="avatar" style={{ width: 26, height: 26, fontSize: "var(--t-xs)" }} title={`Líder: ${t.lider.nombre}`}>
            {iniciales(t.lider.nombre)}
          </span>
        )}
      </span>
    </Enlace>
  );
}

function TarjetaProyecto({ p }: { p: S<"ProyectoPipeline"> }) {
  const etapa = p.avance.etapaActual;
  return (
    <Enlace a={`/equipo/proyectos/${p.servicioContratadoId}`} className="pipeline-tarjeta">
      <span className="fila entre" style={{ gap: 8 }}>
        <span className="texto-xs texto-muted">{p.clienteNombre}</span>
        <span style={{ color: "var(--c-primario)", display: "inline-flex" }} aria-hidden>
          {ICONO_SERVICIO[p.codigo]}
        </span>
      </span>
      <span className="negrita" style={{ fontSize: "var(--t-sm)", lineHeight: 1.35 }}>{p.titulo}</span>
      <span className="texto-xs texto-muted">{etapa ? `Etapa ${etapa.orden} de ${p.avance.totalEtapas} · ${etapa.nombre}` : "Todas las etapas completas"}</span>
      <span className="fila" style={{ gap: 8 }}>
        <span style={{ flex: 1 }}>
          <Barra pct={p.avance.porcentaje} tono={etapa?.atrasada ? "ambar" : undefined} />
        </span>
        <span className="texto-xs negrita">{p.avance.porcentaje} %</span>
      </span>
      <span className="fila entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="fila" style={{ gap: 6, flexWrap: "wrap" }}>
          {p.tareas.abiertas > 0 && (
            <span className={`pipeline-dato${p.tareas.vencidas ? " pipeline-dato--rojo" : ""}`} title="Tareas abiertas del equipo">
              <LuListTodo size={12} /> {p.tareas.vencidas ? `${p.tareas.vencidas} vencida${p.tareas.vencidas === 1 ? "" : "s"}` : `${p.tareas.abiertas} tarea${p.tareas.abiertas === 1 ? "" : "s"}`}
            </span>
          )}
          {p.requerimientosPendientes > 0 && (
            <span className={`pipeline-dato${p.requerimientosAtrasados ? " pipeline-dato--ambar" : ""}`} title="Requerimientos pendientes del cliente">
              <LuClipboardList size={12} /> {p.requerimientosAtrasados ? `${p.requerimientosAtrasados} atrasado${p.requerimientosAtrasados === 1 ? "" : "s"}` : `${p.requerimientosPendientes} pendiente${p.requerimientosPendientes === 1 ? "" : "s"}`}
            </span>
          )}
        </span>
        {p.responsable && (
          <span className="avatar" style={{ width: 26, height: 26, fontSize: "var(--t-xs)" }} title={`Lleva la cuenta: ${p.responsable.nombre}`}>
            {iniciales(p.responsable.nombre)}
          </span>
        )}
      </span>
    </Enlace>
  );
}

/** Los tableros archivados (13 nov): guardados, fuera del pipeline. Se abren en solo lectura y se desarchivan desde ahí. */
function Archivados({ texto }: { texto: string }) {
  const r = useConsulta<{ datos: S<"TableroResumen">[] }>("/tableros?archivados=1");
  if (r.error) return <ErrorCarga error={r.error} reintentar={r.recargar} />;
  if (!r.datos) return <Cargando />;
  const xs = r.datos.datos.filter((t) => !texto || `${t.cliente ?? ""} ${t.nombre} ${t.area ?? ""}`.toLowerCase().includes(texto));
  return (
    <section aria-label="Proyectos archivados">
      <p className="texto-sm texto-muted" style={{ marginBottom: 12 }}>
        {r.datos.datos.length} proyectos archivados o cancelados. Siguen guardados con todo su contenido; ábrelos para verlos o desarchivarlos.
      </p>
      {!xs.length ? <p className="texto-sm texto-muted">{r.datos.datos.length ? "Ninguno coincide con la búsqueda." : "No hay proyectos archivados."}</p> : (
        <div className="pila" style={{ gap: 6 }}>
          {xs.map((t) => (
            <Enlace key={t.id} a={`/equipo/proyectos/tableros/${t.id}`} className="fila-suave mi-trabajo-fila">
              <span style={{ minWidth: 0, display: "grid", gap: 2 }}>
                <span className="negrita texto-sm" style={{ overflowWrap: "anywhere" }}>{t.nombre}</span>
                <span className="texto-xs texto-muted">{[t.cliente ?? "Sin cliente", t.area, `${t.items.total} ítems`].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="texto-xs texto-muted">{t.estado === "Cancelado" && !t.archivadoEn ? "Cancelado" : t.archivadoEn ? `Archivado el ${new Date(t.archivadoEn).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" })}` : "Archivado"}</span>
            </Enlace>
          ))}
        </div>
      )}
    </section>
  );
}
