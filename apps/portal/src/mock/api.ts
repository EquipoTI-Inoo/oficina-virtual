/**
 * API simulada del contrato /api/v1 (docs/arquitectura/openapi.yaml) para el entorno de pruebas.
 *
 * - Funciona con Request/Response estándar: la usan el route handler de Next.js, el servidor
 *   de pruebas (scripts/servidor-mock.ts) y la vista previa estática (navegador).
 * - Guarda el estado en memoria. POST /__pruebas/reiniciar lo vuelve a los datos de Figma.
 * - Aplica las reglas del contrato que el frontend necesita probar: visibilidad por cliente (404),
 *   estado EN_PRODUCCION para clientes, `acciones[]`, 409 VERSION_DESACTUALIZADA,
 *   comentario obligatorio al pedir cambios, Idempotency-Key, cupo de ideas, derechos de uso.
 * - No reemplaza al backend: no hay base de datos, Cognito, S3 ni n8n.
 */
import { OPCIONES_ESTADO_ETAPA, validarColumnaEtapa, validarValorEtapa } from "../dominio/columnas-etapa";
import { moduloDeAviso, MODULOS_NOVEDAD, TITULO_CLIENTE_ASIGNADO, TITULO_CLIENTE_NUEVO, TITULO_PROYECTO_NUEVO, type ModuloNovedad } from "../dominio/novedades";
import { PROYECTOS_DEMO } from "./inoowork-demo";
import { validarAccesoBoveda, validarBovedaGuardada } from "../dominio/boveda-cripto";
import { slugDe as slugSkill, textoMisHerramientas, validarSkillPropia, validarTokenConector, type ArchivoTexto, type AuthConector } from "../dominio/herramientas-persona";
import { contextoDeEvento, EVENTOS_JARVIS, TOPE_DIARIO_AUTOMATIZACION, mensajeDeEjecucion, proximaEjecucion, textoHerramientas, textoHorario, validarAutomatizacion, validarBiblioteca, validarConector, validarRutina, validarSkill, type ArchivoSkill, type EstadoConector, type Frecuencia, type Horario } from "../dominio/jarvis-avanzado";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { components } from "../api/tipos-api";
import * as D from "./datos";
import { diasAtrasoRevision } from "../dominio/revision";
import { plantillaAplica } from "../dominio/ia";
import { estadoEntregableCliente, ordenarEntregables, validarEdicionEntregable, validarEntregable, validarVersionEntregable } from "../dominio/entregables";
import { calcularKpis, type CausaAtraso, validarAtraso, validarEdicionEtapa, validarEtapaNueva, avanceEntre } from "../dominio/kpis";
import { datosDelBriefWeb, nuevoToken, referenciasDelBrief } from "../dominio/taller-web";
import { CAMPOS_INGRESO } from "../dominio/briefs";
import {
  dentroDelLimite, ErrorTaller, type EstadoTaller, ipDe, type OperacionTaller, operarTaller, type RepoTaller, respuestaPublica, type TipoArchivo, tokenDeUrl, urlArchivo,
} from "../servidor/taller-web";
import { bolsaDe, calcularConsumo, COMPLEJIDADES, type Complejidad, DURACION_REUNION_MIN, esPorConsumo, periodoLima } from "../dominio/consumo";
import { archivoReporte, hojasReporte } from "../dominio/reporte";
import { libroXlsx, TIPO_XLSX } from "../dominio/xlsx";
import { AREAS, NOMBRE_AREA, consumoArea, diaYMesLima, esArea, MODELOS_JARVIS, PREFIJO_LLAVE, esSesionConfiguracion, sesionConfiguracion, sistemaDelBot, TOPES_INICIALES, validarBot, espaciosJarvis, nombreEspacio, areaDelEspacio, type EspacioJarvis, validarTopes, type Area, type TopesArea } from "../dominio/ia-equipo";
import { pasarelaIa, type AlmacenPasarela, type ConsumoJarvis } from "../servidor/pasarela-ia";
import { leerPaseInooWork } from "../servidor/sesion-inoowork";
import { areaDeClaveHermes, contenidoDelMensaje, hablarConBot, hermesDelArea, ErrorImagenChat, leerImagenes, validarChat } from "../servidor/jarvis-chat";
import { columnaProyecto, COLUMNAS_PROYECTO, culminadoArchivado, ordenarTareas, type PendienteReunion, tareaVencida, validarCierreReunion, validarTarea } from "../dominio/proyectos";
import { alertaPago, diasAtrasoPago, ROLES_FINANZAS, UMBRAL_ALERTA_PAGO_DIAS, validarEstadoPago } from "../dominio/pagos";
import { correrFecha, diasAtraso, diasParaVencer, fechaLimite, pendienteParaCliente, PLANTILLAS_REQUERIMIENTO, plantillaRequerimiento, prepararIngreso, prepararPreguntas, soloVisibles,
  ENLACE_FORMULARIO, urlFormularioPublico, validarNombreEnlace, validarRespuestas, validarEdicionRequerimiento, requerimientosAlContratar } from "../dominio/requerimientos";
import { aniversarioHoy, diasNoLaborables } from "../dominio/calendario";
import { DIAS_ENLACE_ACCESO, errorClaveNueva, rutaCrearClave } from "../dominio/claves";
import { altaProhibida, lideraArea, areasQueLidera, calcularAlcance, cambiosDeAcceso, limitarCambiosDeInooWork, nivelDe, permisosDe, puedeAsignar, puedeSupervisar, revisarCambioAcceso, veCuenta, veProyecto, type Alcance, ALCANCE_TOTAL, type EstadoAcceso, type Permiso } from "../dominio/accesos";
import { aliasDeCorreo, cambiosDesdeEmpleado, correosRepetidos, errorReportaA, textoAreasLideradas, correoValido, inicialesDe, nuevoIdEmpleado, ROL_DEL_AREA, ROL_SIN_AREA, validarNuevaPersona, validarPersonaEquipo, areaDeDepartamento, departamentoDe, type CambioPersona } from "../dominio/personas-equipo";
import { validarTranscripcion } from "../dominio/transcripciones";
import { claveRecordatorio, enVentana, ventanaRecordatorio } from "../dominio/recordatorios";
import { listoParaCerrar, validarCierre, type PendientesCierre } from "../dominio/cierre";
import { proponerAlta, proponerResumen } from "../servidor/transcripciones";
import { crearTableros, pendientesComoEventos, reiniciarTablerosSimulados, tareaComoPendiente, type Yo } from "../servidor/tableros";
import { idInvitado } from "../dominio/compartir-tablero";
import { firmarVideo, leerVideo } from "../servidor/firma-video";
import { MODOS_NAVEGADOR, PROHIBIDO, SIEMPRE_PIDE_PERMISO, validarAccionNavegador, type Regla } from "../dominio/jarvis-navegador";
import { carpetaVigente, claveEmpresa, nombreCarpeta, validarCarpetaNueva } from "../dominio/carpetas";
import { crearImportadorMonday, type FilaHistorial, type RepoMonday } from "../servidor/monday";
import { crearArchivosTablero, type RepoArchivosTablero } from "../servidor/archivos-tablero";
import { crearActualizaciones, type FilaActualizacion, type RepoActualizaciones } from "../servidor/actualizaciones-tablero";
import * as DP from "../servidor/dos-pasos";
import { itemsDesdeTexto, resumirTablero } from "../servidor/ia-tableros";
import { resumenParaCliente, TOPE_RESUMENES_MES } from "../servidor/resumen-cliente";
import { agruparTablerosPorCliente, claveCliente, clienteExistente, esClienteInterno } from "../dominio/clientes-tablero";
import { PLANTILLAS_TABLERO, validarEstructura, type EstructuraTablero } from "../dominio/tableros";
import { validarCarpetaVinculada } from "../dominio/carpeta-drive";
import { etapasConTrabajo, grupoDeEtapaActual } from "../dominio/etapas-tablero";
import { aprobar, revisarAutorizacion, type PedidoAutorizacion } from "../servidor/oauth-mcp";
import { claveValida, comoAgenda, dominioDe, dominiosDeEmpresa, dominioUtil, infoEvento, leToca, validarCambioEvento, type Contexto, type EventoGoogle } from "../dominio/calendario-equipo";
import { leerSolicitud, motivoMarca, TITULO_SOLICITUD_NUEVA, TITULO_SOLICITUD_RESUELTA, type EstadoSolicitud, type RolSolicitud, type TipoSolicitud } from "../dominio/solicitudes-acceso";
import { carpetaDeDrive } from "../dominio/carpeta-drive";
import { FORMATOS_PERMITIDOS, MIME_ARCHIVO } from "../dominio/archivos-permitidos";
import { buscar, textoBusqueda, type Candidato } from "../dominio/busqueda";
import { tablerosDelPanel } from "../dominio/tableros";
import { descripcionPrueba } from "../dominio/pruebas";
import { esPropuestaJarvis, MAX_PENDIENTES_JARVIS, resumenAccionJarvis, rutaDeAccionJarvis, validarAccionJarvis, type DatosAccion, type EstadoAccionJarvis, type TipoAccionJarvis } from "../dominio/acciones-jarvis";
import { diasEntre, enLima, type EventoEntrada, horasAlGuardar, ordenarAgenda, sumarMinutos, validarEvento, validarRango } from "../dominio/agenda";
import { accionPorRevisar, enlacePorRevisar, ordenarPorRevisar } from "../dominio/por-revisar";
import { calcularAvance, calcularMetricas, contratacionesDesdeIngreso, enlaceCosmiqDe, errorAlMoverEtapa, etapaAtrasada, etapasDelProyectoNuevo, plantillaPara, PLANTILLAS, reunionesOptimas, servicioDeCatalogo, sumarDiasHabiles, tituloServicio, tocaEtapasDelMes, validarContratacion, validarDetalle, validarEtapasPersonalizadas, validarPeriodoEtapas } from "../dominio/servicios";
import { decisionInactividad, DIAS_AVISO_STANDBY, DIAS_STANDBY, diasInactivo, fechaStandby, ROLES_GESTION, standbyAutomatico } from "../dominio/equipo";
import * as R from "../dominio/rrhh";

type S<K extends keyof components["schemas"]> = components["schemas"][K];
type Json = Record<string, unknown> | unknown[];

export class ErrorApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    public titulo: string,
    public detalle?: string,
    public errores?: { campo: string; mensaje: string }[],
  ) {
    super(titulo);
  }
}

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const ETIQUETA_TIPO: Record<string, string> = {
  BLOG: "Artículo de blog",
  CARRUSEL: "Carrusel",
  ESTATICO: "Pieza estática",
  GUION: "Guion de reel",
  COPY: "Pieza",
};

interface Estado {
  /** 25 nov (fusión): servicio → su tablero de Proyectos (la columna inoowork_proyecto_id del backend real). */
  tableroDeServicio: Record<string, string>;
  piezas: D.PiezaDemo[];
  comentarios: (typeof D.COMENTARIOS_INICIALES)[number][];
  ideas: { id: string; titulo: string; palabraClave: string; angulo: string; estado: "PROPUESTA" | "ELEGIDA" | "DESCARTADA" }[];
  tickets: ((typeof D.TICKETS_INICIALES)[number] & {
    mensajes?: { autor: string; texto: string; creadoEn: string }[];
    urgencia?: S<"UrgenciaTicket"> | null;
    urgenciaJustificacion?: string | null;
    areaAsignada?: string | null;
    asignadoNombre?: string | null;
    inooworkRef?: string | null;
  })[];
  brief: {
    periodo: string;
    estado: "BORRADOR" | "ENVIADO" | "CONFIRMADO";
    objetivoComunicacion: string | null;
    consideraciones: string | null;
    archivos: { id: string; nombre: string; mime: string; bytes: number; tipo: string; estado?: string }[];
    enviadoEn?: string | null;
    confirmadoEn?: string | null;
    confirmadoPorId?: string | null;
  };
  referencias: { id: string; tipo: string; titulo: string; url: string | null; notas: string | null; paleta: string[]; briefPeriodo: string | null }[];
  requerimientos: D.RequerimientoDemo[];
  /** 25 nov: carpetas de Drive vinculadas a un cliente (por servicio) o a un proyecto. */
  carpetasVinculadas: { id: string; clienteId: string; tableroId: string | null; servicio: string | null; nombre: string; url: string; creadoPor: string; creadoEn: string }[];
  /** 28 dic: conexiones de IA compartidas (una conexión puede actuar como varias personas inscritas). */
  conexionesIa: { id: string; app: string; creadaPor: string; creadaEn: string; miembros: { usuarioId: string; estado: "PENDIENTE" | "APROBADO" }[] }[];
  /** 25 nov: plantillas de tableros que guardó el equipo. */
  plantillasTablero: { id: string; nombre: string; descripcion: string | null; estructura: EstructuraTablero; creadoPor: string }[];
  /** 25 nov: comentarios sobre una respuesta puntual de un formulario. */
  comentariosRespuesta: { id: string; requerimientoId: string; campo: string; texto: string; creadoEn: string; autorId: string }[];
  notificacionesLeidas: Set<string>;
  idempotencia: Map<string, { status: number; cuerpo: unknown }>;
  secuencia: number;
  // Datos maestros mutables (alta de cliente, invitaciones, servicios contratados).
  clientes: D.ClienteDemo[];
  usuarios: D.UsuarioDemo[];
  miembros: { clienteId: string; usuarioId: string; rol: D.RolCliente; invitacionPendiente?: boolean }[];
  servicios: D.ServicioContratadoDemo[];
  etapas: D.EtapaDemo[];
  avisos: D.AvisoDemo[];
  reuniones: D.ReunionDemo[];
  comentariosProyecto: D.ComentarioProyectoDemo[];
  tareas: D.TareaDemo[];
  entregables: D.EntregableDemo[];
  comentariosTarea: D.ComentarioTareaDemo[];
  topesIa: Record<Area, TopesArea>;
  llavesJarvis: { usuarioId: string; prefijo: string; hash: string; creadoEn: string; ultimoUso: string | null }[];
  /** Conversaciones del chat de Jarvis y su dueño: la pasarela cobra a esa persona (2 nov). */
  sesionesJarvis: Record<string, { usuarioId: string; area: Area; botId?: string; titulo?: string | null; archivada?: boolean; creadoEn?: string; ultimoUso?: string; espacio?: string | null;
    mensajes?: { rol: "PERSONA" | "BOT"; texto: string; adjuntos: string[]; creadoEn: string; autor?: string | null }[] }>;
  /** Recordatorios ya enviados (fase 18): no se repiten. */
  recordatoriosEnviados: string[];
  /** Lo que Jarvis propone y su dueño aprueba en el chat (6 nov). */
  accionesJarvis: { id: string; sesionId: string; usuarioId: string; tipo: TipoAccionJarvis; datos: DatosAccion; resumen: string; estado: EstadoAccionJarvis; error: string | null; enlace: string | null; creadoEn: string; decididoEn: string | null }[];
  /** Historial de accesos (5 nov): lo más nuevo al final. */
  cambiosAcceso: { id: string; usuarioId: string; hechoPorId: string | null; campo: string; antes: string; despues: string; creadoEn: string }[];
  /** Enlaces para crear la contraseña: token → usuario. */
  enlacesClave: Record<string, string>;
  consumoJarvis: ConsumoJarvis[];
  /** Mi cuenta: cuándo se cerraron todas las sesiones de cada persona. */
  sesionesCerradas: Map<string, string>;
  /** 16 nov: 2FA de cada persona (el secreto en claro: es la API simulada). */
  dosPasos: Map<string, { secreto: string; desde: string | null; respaldo: string[] }>;
  botsJarvis: D.BotJarvisDemo[];
  /** Jarvis avanzado (9 nov). */
  skillsJarvis: { id: string; espacio: string; nombre: string; descripcion: string; instrucciones: string; archivos: ArchivoSkill[]; creadoPorId: string; actualizadoEn: string }[];
  botSkill: { botId: string; skillId: string }[];
  usosSkill: { skillId: string; botId: string; sesionId: string; usuarioId: string; origen: "CHAT" | "RUTINA" | "AUTOMATIZACION"; creadoEn: string }[];
  conectoresJarvis: { id: string; nombre: string; descripcion: string; url: string | null; espacios: string[]; estado: EstadoConector }[];
  botConector: { botId: string; conectorId: string }[];
  rutinasJarvis: { id: string; botId: string; nombre: string; pedido: string; frecuencia: Frecuencia; hora: string; diaSemana: number | null; diaMes: number | null; activa: boolean; proximaEn: string; creadoPorId: string }[];
  automatizacionesJarvis: { id: string; botId: string; nombre: string; evento: string; pedido: string; activa: boolean; creadoPorId: string; clienteId?: string | null; topeDiario?: number }[];
  ejecucionesJarvis: { id: string; botId: string; rutinaId: string | null; automatizacionId: string | null; usuarioId: string; pedido: string; contexto: Record<string, unknown>; esAuto: boolean;
    estado: "PENDIENTE" | "EN_CURSO" | "HECHA" | "FALLIDA"; sesionId: string | null; error: string | null; creadoEn: string; terminadoEn: string | null }[];
  /** Conexiones personales (9 nov): «usuario:proveedor» → cuenta; y los «state» de OAuth pendientes. */
  conexiones: Record<string, { cuenta: string; creadoEn: string; ultimoUso: string | null }>;
  /** 13 nov: catálogo de skills y conectores, y lo que activó cada persona. */
  skillsCatalogo: SkillCatalogoMock[];
  skillsPersona: { usuarioId: string; skillId: string; activadaEn: string; ultimoUso: string | null }[];
  conectoresCatalogo: ConectorCatalogoMock[];
  conectoresPersona: Record<string, { conToken: boolean; conectadoEn: string; ultimoUso: string | null }>;
  estadosConexion: Record<string, { usuarioId: string; ruta: string }>;
  /** Bóveda personal (9 nov): lo que se guardaría (opaco: la contraseña llega cifrada desde el navegador). */
  bovedas: Record<string, { sal: string; iteraciones: number; llaveEnvuelta: string }>;
  /** Importación de Monday (9 nov): tableros ya importados y el historial de cada ítem. */
  importacionesMonday: { tableroId: string; nombre: string; proyectoId: string; en: string }[];
  historialMonday: (FilaHistorial & { proyectoId: string })[];
  /** Columna «Archivos» de los tableros (11 nov). */
  archivosTablero: { id: string; archivoId: string; proyectoId: string; nombre: string; mime: string; contenido: Uint8Array; driveId?: string }[];
  /** 18 nov: el «Drive» de la demo para los videos de los tableros (por su marca de subida). */
  videosDrive: Record<string, { nombre: string; mime: string; contenido: Uint8Array | null }>;
  comentariosArchivo: { id: string; proyectoId: string; archivoId: string; version: number; autor: string; texto: string; en: string; ancla: { x: number; y: number; t: number | null } | null; autorId?: string | null; editadoEn?: string | null }[];
  /** Actualizaciones de los ítems de los tableros (12 nov) y los avisos de la campana que generan. */
  actualizacionesTablero: (FilaActualizacion & { proyectoId: string; itemId: string })[];
  /** 16 nov (tanda 4): las marcas de cada cliente. */
  marcas: { id: string; clienteId: string; nombre: string; activa: boolean }[];
  /** 17 nov: carpetas de Proyectos (empresa → marca → carpeta → subcarpeta). */
  carpetas: { id: string; empresaClave: string; empresa: string; marcaId: string | null; padreId: string | null; nombre: string; creadoEn: string; borrada?: boolean }[];
  /** 16 nov: el «Resumen del avance» por cliente (activo) y los usos (para el tope del mes). */
  resumenAvance: { activos: Set<string>; usos: { clienteId: string; mes: string }[] };
  avisosEquipo: { id: string; usuarioId: string; titulo: string; cuerpo: string; enlace: string; creadoEn: string }[];
  /** RRHH (fusión, 5 dic): solicitudes, asistencia y horario de cada persona. */
  solicitudesRrhh: { id: string; usuarioId: string; tipo: R.TipoSolicitud; fecha: string; fechaFin: string | null; motivo: string; horas: number; horasAusencia: number;
    estado: R.EstadoSolicitud; aprobadores: string[]; revisadoPor: string | null; revisadoEn: string | null; motivoRechazo: string | null; adjuntoNombre: string | null; adjuntoUrl: string | null; creadoEn: string }[];
  asistencias: { id: string; usuarioId: string; fecha: string; entrada: string | null; salida: string | null; horas: number; estado: R.EstadoAsistencia; justificada: boolean;
    justificacionTipo: string | null; solicitudId: string | null; manual: boolean; conFoto: boolean; motivoManual?: string | null }[];
  fichasRrhh: Record<string, R.FichaRrhh>;
  /** Fotos de perfil del equipo (7 dic): base64, tipo y versión. */
  fotosEquipo: Record<string, { base64: string; tipo: string; version: string }>;
  logosClientes: Record<string, { base64: string; tipo: string; version: string }>;
  videosBienvenida: { id: string; titulo: string; descripcion: string; url: string; areas: string[]; activo: boolean; creadoEn: string }[];
  comunicados: { id: string; titulo: string; mensaje: string; areas: string[]; hasta: string | null; activo: boolean; creadoEn: string; autor: string | null }[];
  encuestas: { id: string; pregunta: string; tipo: "OPCIONES" | "TEXTO"; opciones: string[]; fechaLimite: string | null; activa: boolean; creadoEn: string; respuestas: Record<string, string> }[];
  accesosBoveda: { id: string; usuarioId: string; clienteId: string | null; nombre: string; usuario: string | null; url: string | null; secretoCifrado: string; actualizadoEn: string }[];
  usoBoveda: { id: string; usuarioId: string; accesoId: string | null; accesoNombre: string | null; accion: string; origen: "PORTAL" | "JARVIS"; sesionJarvisId: string | null; creadoEn: string }[];
  bibliotecaJarvis: { id: string; espacio: string; botId: string; botNombre: string; sesionId: string | null; titulo: string; contenido: string; creadoPorId: string; creadoEn: string }[];
  eventosAgenda: D.EventoAgendaDemo[];
  /** 26 nov: lo que el portal guarda de los eventos del calendario del equipo (responsable, cliente y menciones). */
  eventosEquipo: Record<string, { responsableId: string | null; clienteId: string | null; sinResponsable: boolean; sinCliente: boolean; mencionIds: string[] }>;
  /** 26 nov: dominios que el equipo enseñó al asignar clientes a mano. */
  dominiosCliente: Record<string, string>;
  /** Accesos del equipo (2 nov): cuentas asignadas y miembros de proyecto. */
  accesosCuenta: { usuarioId: string; clienteId: string; asignadoPorId: string | null }[];
  /** 24 nov: marcas asignadas a quien trabaja por proyecto, y pedidos de acceso. */
  accesosMarca: { usuarioId: string; clienteId: string; asignadoPorId: string | null }[];
  solicitudesAcceso: { id: string; usuarioId: string; tipo: TipoSolicitud; clienteId: string | null; tableroId: string | null; tableroNombre: string | null; rol: RolSolicitud; nota: string | null; estado: EstadoSolicitud; motivo: string | null; resueltaPorId: string | null; resueltaEn: string | null; creadoEn: string }[];
  miembrosProyecto: { usuarioId: string; servicioContratadoId: string; asignadoPorId: string | null }[];
  /** 20 nov: columnas libres de las etapas, por proyecto. */
  columnasEtapa: { id: string; servicioContratadoId: string; nombre: string; tipo: S<"ColumnaEtapa">["tipo"]; opciones: string[] }[];
  /** 20 nov: de qué cliente es cada archivo subido (para validar los adjuntos de las etapas). */
  archivosCliente: { id: string; clienteId: string }[];
  /** Conexión simulada con Google Calendar por persona (2 nov). */
  googleCalendar: Record<string, { correo: string; conectadoEn: string }>;
  solicitudesResponsable: {
    id: string; clienteId: string; solicitadoPorId: string; nombre: string; email: string; telefono: string; cargo: string | null; motivo: string | null;
    quitarAccesoAnterior: boolean; estado: "PENDIENTE" | "APROBADA" | "RECHAZADA"; notaEquipo: string | null; decididoEn: string | null; creadoEn: string;
  }[];
  fichas: Record<string, typeof D.FICHA_CASA_OLIVA & { wordpressUrl?: string | null; pilares?: string[] }>;
  calendarios: Record<string, { estado: S<"EstadoCalendario">; version: number; resumen: string | null; aprobadoPorId: string | null; aprobadoEn: string | null }>;
  eventosPieza: { piezaId: string; deEstado: D.Estado | null; aEstado: D.Estado; version: number | null; usuarioId: string | null; canal: S<"CanalDecision">; comentario: string | null; creadoEn: string }[];
  biblioteca: { id: string; clienteId: string; nombre: string; mime: string; bytes: number; categoria: string | null; etiquetas: string[]; estado: "PENDIENTE_SUBIDA" | "SUBIDO" | "DISPONIBLE" | "ELIMINADO"; creadoEn: string }[];
  correos: S<"CorreoEnviado">[];
  ejecuciones: (S<"Ejecucion"> & { n8nExecutionId: string; consumos: { modelo: string; tokensEntrada: number; tokensSalida: number; imagenes: number; costoUsd: number }[] })[];
  /** Gasto de IA registrado por /integraciones/ejecuciones, sumado al gasto base de cada cliente. */
  gastoExtra: Record<string, number>;
  /** Hitos recibidos de InooWork por servicio contratado (reemplazan los de ejemplo). */
  hitosInooWork: Record<string, S<"Hito">[]>;
  sincronizadoEn: Record<string, string>;
  outbox: S<"EventoSaliente">[];
  /** Taller web por servicio contratado (fase 19). */
  talleres: Record<string, EstadoTaller>;
  /** Capturas, pantallas, informes y demos del taller, servidos por token en /publico/{token}. */
  archivosGenerados: ArchivoGeneradoDemo[];
}

interface ArchivoGeneradoDemo {
  id: string; token: string; servicioContratadoId: string; clienteId: string; tipo: TipoArchivo; mime: string; nombre: string; bytes: Uint8Array;
  venceEn: string | null; vistas: number; revocadoEn: string | null; simulada: boolean; creadoEn: string;
}

/** Historial de estados que corresponde a los datos de prueba (envíos y decisiones de cada versión). */
function eventosIniciales(): Estado["eventosPieza"] {
  const r: Estado["eventosPieza"] = [];
  for (const p of D.piezasIniciales()) {
    for (const v of p.versiones) {
      if (v.enviadaEn) r.push({ piezaId: p.id, deEstado: "EN_REVISION_INTERNA", aEstado: "LISTO_REVISION", version: v.numero, usuarioId: v.enviadaPorId, canal: "PANEL", comentario: null, creadoEn: v.enviadaEn });
      if (v.decision) r.push({ piezaId: p.id, deEstado: "LISTO_REVISION", aEstado: v.decision.estado, version: v.numero, usuarioId: v.decision.usuarioId, canal: "PORTAL", comentario: v.decision.comentario, creadoEn: v.decision.fecha });
    }
    if (p.estado === "PUBLICADO") r.push({ piezaId: p.id, deEstado: "APROBADO_CLIENTE", aEstado: "PUBLICADO", version: p.versionActual, usuarioId: null, canal: "SISTEMA", comentario: null, creadoEn: `${p.fecha}T14:00:00Z` });
  }
  return r.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
}

/** Proyecto de InooWork enlazado a cada servicio contratado de prueba. */
const PROYECTO_INOOWORK: Record<string, string> = {
  [D.uid(4, 1)]: "iw-casa-oliva-soporte-web",
  [D.uid(4, 2)]: "iw-casa-oliva-social-media",
  [D.uid(4, 3)]: "iw-casa-oliva-crm",
};

function estadoInicial(): Estado {
  return {
    tableroDeServicio: { ...PROYECTO_INOOWORK },
    piezas: D.piezasIniciales(),
    comentarios: structuredClone(D.COMENTARIOS_INICIALES),
    ideas: structuredClone(D.IDEAS_INICIALES),
    tickets: structuredClone(D.TICKETS_INICIALES),
    brief: structuredClone(D.BRIEF_INICIAL),
    referencias: structuredClone(D.REFERENCIAS_INICIALES),
    requerimientos: structuredClone(D.REQUERIMIENTOS_INICIALES),
    comentariosRespuesta: [],
    plantillasTablero: [],
    carpetasVinculadas: [],
    conexionesIa: [],
    notificacionesLeidas: new Set(),
    idempotencia: new Map(),
    secuencia: 1,
    clientes: structuredClone(D.CLIENTES),
    usuarios: structuredClone(D.USUARIOS),
    miembros: structuredClone(D.MIEMBROS),
    servicios: structuredClone(D.SERVICIOS_CONTRATADOS),
    etapas: D.etapasIniciales(),
    avisos: structuredClone(D.AVISOS_INICIALES),
    reuniones: structuredClone(D.REUNIONES_INICIALES),
    comentariosProyecto: structuredClone(D.COMENTARIOS_PROYECTO_INICIALES),
    tareas: structuredClone(D.TAREAS_INICIALES),
    entregables: structuredClone(D.ENTREGABLES_INICIALES),
    comentariosTarea: structuredClone(D.COMENTARIOS_TAREA_INICIALES),
    topesIa: Object.fromEntries(AREAS.map((a) => [a, { ...TOPES_INICIALES }])) as Record<Area, TopesArea>,
    llavesJarvis: llavesGuardadas(),
    sesionesJarvis: {},
    recordatoriosEnviados: [],
    accionesJarvis: [],
    cambiosAcceso: [],
    enlacesClave: {},
    consumoJarvis: [],
    sesionesCerradas: new Map(),
    dosPasos: new Map(),
    botsJarvis: structuredClone(D.BOTS_JARVIS_INICIALES),
    skillsJarvis: [], botSkill: [], usosSkill: [], conectoresJarvis: [], botConector: [], rutinasJarvis: [], automatizacionesJarvis: [], ejecucionesJarvis: [], bibliotecaJarvis: [], conexiones: {}, skillsCatalogo: skillsCatalogoIniciales(), skillsPersona: [], conectoresCatalogo: conectoresCatalogoIniciales(), conectoresPersona: {}, estadosConexion: {}, bovedas: {}, accesosBoveda: [], usoBoveda: [], importacionesMonday: [], historialMonday: [], archivosTablero: [], videosDrive: {}, comentariosArchivo: [], actualizacionesTablero: [], avisosEquipo: [], solicitudesRrhh: [], asistencias: [], fichasRrhh: {}, fotosEquipo: {}, logosClientes: {}, videosBienvenida: [], comunicados: [], encuestas: [], resumenAvance: { activos: new Set(), usos: [] }, marcas: [{ id: "00000000-0000-4000-8058-000000000001", clienteId: D.uid(2, 1), nombre: "Casa Oliva Spa", activa: true }], carpetas: [],
    eventosAgenda: structuredClone(D.EVENTOS_AGENDA_INICIALES),
    eventosEquipo: {},
    dominiosCliente: {},
    accesosCuenta: [],
    accesosMarca: [],
    solicitudesAcceso: [],
    miembrosProyecto: structuredClone(D.MIEMBROS_PROYECTO_INICIALES),
    columnasEtapa: [],
    archivosCliente: [],
    googleCalendar: {},
    solicitudesResponsable: [],
    fichas: { [D.uid(2, 1)]: structuredClone(D.FICHA_CASA_OLIVA) },
    calendarios: {
      [`${D.uid(2, 1)}:2026-10`]: { estado: "APROBADO_PLAN", version: 1, resumen: null, aprobadoPorId: D.uid(1, 3), aprobadoEn: "2026-09-28T15:00:00Z" },
    },
    eventosPieza: eventosIniciales(),
    biblioteca: structuredClone(D.BIBLIOTECA_INICIAL),
    correos: structuredClone(D.CORREOS_INICIALES),
    ejecuciones: structuredClone(D.EJECUCIONES_INICIALES),
    gastoExtra: {},
    hitosInooWork: {},
    sincronizadoEn: {},
    outbox: [],
    talleres: {},
    archivosGenerados: [],
  };
}

// El estado vive en globalThis: `next dev` vuelve a evaluar este módulo al compilar rutas nuevas y,
// con un `let` de módulo, cada recompilación devolvía los datos de Figma a mitad de una prueba.
const G = globalThis as { __inooMockEstado?: Estado };
G.__inooMockEstado ??= estadoInicial();
const E = new Proxy({} as Estado, {
  get: (_o, k) => Reflect.get(G.__inooMockEstado!, k),
  set: (_o, k, v) => Reflect.set(G.__inooMockEstado!, k, v),
});

export function reiniciarMock() {
  Object.assign(NAV, { codigos: {}, vinculos: [], acciones: [], reglas: [] });
  G.__inooMockEstado = estadoInicial();
  reiniciarTablerosSimulados();
}

// ───────────────────────────────────────────── utilidades

/** Quién hizo una acción del cliente: si fue alguien del equipo desde «Ver como cliente», queda firmado así. */
const firmaCliente = (id: string | null): S<"PersonaMini"> | null => {
  const p = persona(id);
  return p && E.usuarios.find((u) => u.id === id)?.tipo === "EQUIPO" ? { ...p, nombre: `${p.nombre} (Inoo), en nombre del cliente` } : p;
};
const persona = (id: string | null): S<"PersonaMini"> | null => {
  const u = E.usuarios.find((x) => x.id === id);
  return u ? { id: u.id, nombre: u.nombre, cargo: u.cargo, email: u.email } : null;
};

function nuevoId(grupo: number) {
  return D.uid(grupo, 900 + E.secuencia++);
}

export function fechaCorta(iso: string) {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

interface Ctx {
  usuario: D.UsuarioDemo;
  esEquipo: boolean;
  /** Llamada de n8n con X-Api-Key (rutas /integraciones/*). */
  esServicio?: boolean;
  /** Pide Jarvis desde esta conversación (6 nov): lee como su dueño y solo puede proponer acciones. */
  jarvis?: { sesionId: string; area: Area };
  /**
   * «Ver como cliente» (2 nov): alguien del equipo usa el portal de ese cliente con X-En-Nombre-De. La API lo
   * trata como el cliente (ADMIN_CLIENTE) y lo que haga queda firmado con su nombre «en nombre del cliente».
   */
  enNombreDe?: string;
  /** 18 nov: la extensión de Chrome vinculada (X-Navegador-Inoo): solo Jarvis y las rutas del navegador. */
  navegador?: string;
}

/** 18 nov: Jarvis usa Chrome, en la demo: códigos, Chrome vinculados, acciones en cola y reglas de sitios. */
const NAV: {
  codigos: Record<string, { usuarioId: string; vence: number }>;
  vinculos: { id: string; usuarioId: string; llave: string; nombre: string; modo: string; creadoEn: string; ultimoUso: number | null; revocado: boolean }[];
  acciones: { id: string; usuarioId: string; sesionId: string | null; tipo: string; datos: Record<string, unknown>; estado: string; resultado: unknown; creadoEn: string; resueltaEn: string | null }[];
  reglas: Regla[];
} = { codigos: {}, vinculos: [], acciones: [], reglas: [] };

/** Variables de entorno sin romper la vista previa estática (que corre en el navegador). */
const env = (k: string): string | undefined => (typeof process !== "undefined" ? process.env?.[k] : undefined);

/** API key de n8n en el entorno de pruebas (en producción: hash en la tabla api_key, con scopes). */
const API_KEY_N8N = () => env("MOCK_API_KEY") ?? "demo-n8n";
const SECRETO_INOOWORK = () => env("MOCK_INOOWORK_SECRETO") ?? "demo-secreto";

const USUARIO_SERVICIO: D.UsuarioDemo = {
  id: D.uid(1, 99), nombre: "n8n · Oficina virtual", email: "n8n@inoo.pe", cargo: null, iniciales: "N8", tipo: "SERVICIO", rolEquipo: null, area: null, claveDemo: "",
};

function autenticar(req: Request): Ctx {
  const apiKey = req.headers.get("x-api-key");
  if (apiKey !== null) {
    if (apiKey !== API_KEY_N8N()) throw new ErrorApi(401, "NO_AUTENTICADO", "API key inválida");
    return { usuario: USUARIO_SERVICIO, esEquipo: true, esServicio: true };
  }
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const llaveNav = req.headers.get("x-navegador-inoo");
  if (llaveNav) {
    const v = NAV.vinculos.find((x) => x.llave === llaveNav && !x.revocado);
    const usuario = v ? E.usuarios.find((u) => u.id === v.usuarioId && u.activo !== false) : undefined;
    if (!v || !usuario) throw new ErrorApi(401, "NAVEGADOR_DESVINCULADO", "Este Chrome ya no está vinculado", "Vuelve a vincularlo con un código nuevo desde Jarvis → Conectores.");
    v.ultimoUso = Date.now();
    return { usuario, esEquipo: true, navegador: v.id };
  }
  const conversacion = req.headers.get("x-jarvis-conversacion");
  if (conversacion !== null) {
    // Jarvis (2 nov): el Hermes del área lee el portal como la persona dueña de la conversación. Solo lectura.
    const area = areaDeClaveHermes(token);
    if (!area) throw new ErrorApi(401, "NO_AUTENTICADO", "Clave de Jarvis inválida");
    if (req.method !== "GET" && !esPropuestaJarvis(req)) throw new ErrorApi(403, "SOLO_LECTURA", "Jarvis solo puede leer el portal", "Para hacer algo, usa proponer_accion: tu dueño lo aprueba en el chat.");
    const s = E.sesionesJarvis[conversacion];
    const usuario = s && s.area === area ? E.usuarios.find((u) => u.id === s.usuarioId && u.tipo === "EQUIPO" && u.activo !== false) : undefined;
    if (!usuario) throw new ErrorApi(401, "NO_AUTENTICADO", "Esa conversación no existe en tu área", "Pasa en «conversacion» el código que viene en tus instrucciones.");
    return { usuario, esEquipo: true, jarvis: { sesionId: conversacion, area } };
  }
  const id = token.startsWith("demo.") ? token.slice(5) : null;
  const usuario = E.usuarios.find((u) => u.id === id && u.activo !== false);
  if (!usuario) throw new ErrorApi(401, "NO_AUTENTICADO", "Inicia sesión para continuar");
  // El primer ingreso cierra las invitaciones pendientes (igual que el backend real, migración 0015).
  if (usuario.tipo === "CLIENTE") {
    for (const m of E.miembros) if (m.usuarioId === usuario.id) m.invitacionPendiente = false;
  }
  const enNombreDe = req.headers.get("x-en-nombre-de");
  if (enNombreDe && usuario.tipo === "EQUIPO") {
    // Solo las cuentas que la persona ve completas o donde tiene proyectos.
    if (!veCliente({ usuario, esEquipo: true }, enNombreDe)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
    const soloLectura = req.headers.get("x-solo-lectura") === "1" || req.headers.get("x-solo-lectura") === "true";
    if (soloLectura && !["GET", "HEAD"].includes(req.method)) {
      throw new ErrorApi(403, "SOLO_LECTURA", "Modo soporte en solo lectura", "Desactiva solo lectura o pide permiso para modificar datos del cliente.");
    }
    return { usuario, esEquipo: false, enNombreDe };
  }
  return { usuario, esEquipo: usuario.tipo === "EQUIPO" };
}

function rolEn(ctx: Ctx, clienteId: string) {
  if (ctx.enNombreDe) return ctx.enNombreDe === clienteId ? ("ADMIN_CLIENTE" as const) : null;
  return E.miembros.find((m) => m.clienteId === clienteId && m.usuarioId === ctx.usuario.id && !m.invitacionPendiente)?.rol ?? null;
}

/** Permiso suelto del equipo (5 nov). Las llaves de integración pasan: sus límites son los scopes. */
function exigirPermiso(ctx: Ctx, permiso: Permiso) {
  if (ctx.esServicio) return;
  if (!ctx.esEquipo || !permisosDe(ctx.usuario).includes(permiso)) throw new ErrorApi(403, "SIN_PERMISO", "No tienes permiso para esta acción");
}
function exigirSuperUsuario(ctx: Ctx) {
  if (ctx.esServicio || !ctx.esEquipo || !ctx.usuario.esSuperUsuario) throw new ErrorApi(403, "SIN_PERMISO", "Solo un super usuario puede ver esto");
}

/**
 * x-roles del contrato. Roles de equipo (ACCOUNT_MANAGER, ADMIN; EQUIPO = cualquiera del equipo)
 * y roles dentro del cliente (ADMIN_CLIENTE, APROBADOR, LECTOR; CLIENTE = cualquiera).
 */
function exigirRol(ctx: Ctx, clienteId: string | null, roles: string[]) {
  if (ctx.esServicio) return;
  if (ctx.esEquipo) {
    // Los roles ADMIN y FINANZAS solo valen con nivel ADMIN: si un super usuario le baja el nivel a alguien, el rol no lo reabre.
    const rolVale = !!ctx.usuario.rolEquipo && (!["ADMIN", "FINANZAS"].includes(ctx.usuario.rolEquipo) || nivelDe(ctx.usuario) === "ADMIN");
    if (roles.includes("EQUIPO") || (rolVale && roles.includes(ctx.usuario.rolEquipo!))) return;
    // 2 nov: toda el área de Administración (Finanzas incluida) tiene privilegios de ADMIN.
    if (roles.includes("ADMIN") && nivelDe(ctx.usuario) === "ADMIN") return;
    // CRM y Comercial (nivel por cuenta) gestionan cuentas: crean clientes, contratan proyectos e invitan usuarios.
    if (roles.includes("ACCOUNT_MANAGER") && nivelDe(ctx.usuario) === "CUENTA") return;
    // 6 nov: los leads de área también crean clientes y contratan proyectos (solo donde se pide LEAD).
    if (roles.includes("LEAD") && (ctx.usuario.esLead || !!ctx.usuario.areasLideradas?.length)) return;
    throw new ErrorApi(403, "SIN_PERMISO", "Tu rol en el equipo no permite esta acción");
  }
  const rol = clienteId ? rolEn(ctx, clienteId) : null;
  if (rol && (roles.includes("CLIENTE") || roles.includes(rol))) return;
  throw new ErrorApi(403, "SIN_PERMISO", "Tu rol no permite esta acción");
}

function soloServicio(ctx: Ctx) {
  if (!ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Ruta solo para integraciones (X-Api-Key)");
}

const gastoDe = (c: D.ClienteDemo) => Math.round((c.gastoIaUsd + (E.gastoExtra[c.id] ?? 0)) * 100) / 100;

// ───────────────────────────────────────────── outbox de eventos (hacia n8n)

/**
 * Igual que outbox_evento en la base: cada cambio deja un evento. Se pueden ver en
 * GET /api/v1/__pruebas/eventos y, si MOCK_N8N_WEBHOOK_URL está definida, se envían a n8n
 * firmados con HMAC-SHA256 (X-Inoo-Firma) como lo hará el despachador real.
 */
function emitir(tipo: S<"EventoSaliente">["tipo"], clienteId: string | null, datos: Record<string, unknown>) {
  const evento = { id: E.outbox.length + 1, tipo, ocurridoEn: new Date().toISOString(), clienteId, datos } as S<"EventoSaliente">;
  E.outbox.push(evento);
  automatizarEvento(tipo, clienteId, datos);
  const destino = env("MOCK_N8N_WEBHOOK_URL");
  if (destino) void despachar(destino, evento);
}

async function hmacHex(secreto: string, cuerpo: string) {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(cuerpo));
  return [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function despachar(destino: string, evento: S<"EventoSaliente">) {
  const cuerpo = JSON.stringify(evento);
  const ts = String(Math.floor(Date.now() / 1000));
  try {
    const firma = await hmacHex(env("MOCK_N8N_SECRETO") ?? "demo-secreto", `${ts}.${cuerpo}`);
    await fetch(destino, { method: "POST", headers: { "content-type": "application/json", "x-inoo-firma": `sha256=${firma}`, "x-inoo-timestamp": ts }, body: cuerpo });
  } catch (e) {
    console.warn(`[mock] no se pudo entregar el evento ${evento.id} a n8n:`, e);
  }
}

/** Simula el correo que n8n enviaría con SES (queda en «Correos automáticos»). */
function registrarCorreo(para: string, asunto: string, evento: string) {
  const ahora = new Date().toISOString();
  E.correos.unshift({ id: nuevoId(17), para, asunto, evento, estado: "ENVIADO", enviadoEn: ahora, creadoEn: ahora });
}

function registrarEventoPieza(p: D.PiezaDemo, de: D.Estado, a: D.Estado, ctx: Ctx, comentario: string | null = null) {
  const canal: S<"CanalDecision"> = ctx.esServicio ? "SISTEMA" : ctx.esEquipo ? "PANEL" : "PORTAL";
  E.eventosPieza.push({ piezaId: p.id, deEstado: de, aEstado: a, version: ctx.esEquipo ? p.versionActual : p.versionCliente, usuarioId: ctx.esServicio ? null : ctx.usuario.id, canal, comentario, creadoEn: new Date().toISOString() });
  emitir("pieza.estado_cambiado", p.clienteId, { piezaId: p.id, deEstado: de, estado: a, version: p.versionActual, usuarioId: ctx.esServicio ? null : ctx.usuario.id, canal, comentario });
}

/** 404 tanto si no existe como si es de otro cliente (contrato: Visibilidad). */
/**
 * Accesos del equipo (2 nov): `completo` exige ver toda la cuenta (ficha, pagos, usuarios, soporte…); sin él
 * basta con trabajar en uno de sus proyectos (marca, briefs, requerimientos, piezas y entregables).
 */
function accesoCliente(ctx: Ctx, clienteId: string, completo = false) {
  const cliente = E.clientes.find((c) => c.id === clienteId);
  if (!cliente || (!ctx.esEquipo && !rolEn(ctx, clienteId)) || (ctx.esEquipo && !veCliente(ctx, clienteId, completo))) {
    throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  }
  return cliente;
}

const amDe = (c: D.ClienteDemo) => (c.accountManagerId === undefined ? E.usuarios[2].id : c.accountManagerId);
/** Proyectos de una persona: asignada, responsable o con tareas. */
const proyectosDePersona = (id: string) => [
  ...E.miembrosProyecto.filter((m) => m.usuarioId === id).map((m) => m.servicioContratadoId),
  ...E.servicios.filter((x) => x.responsableId === id).map((x) => x.id),
  ...E.tareas.filter((t) => t.responsableId === id).map((t) => t.servicioContratadoId),
];
function alcanceDe(u: D.UsuarioDemo): Alcance {
  return calcularAlcance(u, {
    cuentas: () => [...E.accesosCuenta.filter((a) => a.usuarioId === u.id).map((a) => a.clienteId), ...E.clientes.filter((c) => amDe(c) === u.id).map((c) => c.id)],
    proyectos: () => proyectosDePersona(u.id),
    proyectosDeCuenta: (clienteId) => E.servicios.filter((x) => x.clienteId === clienteId).map((x) => x.id),
    todasLasCuentas: () => E.clientes.map((c) => c.id),
    todosLosProyectos: () => E.servicios.map((x) => x.id),
  });
}
/** Las llamadas de n8n (llave de servicio) ven todo. */
const alcance = (ctx: Ctx) => (ctx.esServicio ? ALCANCE_TOTAL : alcanceDe(ctx.usuario));
function veCliente(ctx: Ctx, clienteId: string, completo = false) {
  const a = alcance(ctx);
  return veCuenta(a, clienteId) || (!completo && (E.accesosMarca.some((m) => m.usuarioId === ctx.usuario.id && m.clienteId === clienteId) || E.servicios.some((x) => x.clienteId === clienteId && a.proyectos.has(x.id))));
}
/** ¿Ve este proyecto? (404 si no: no se distingue de uno que no existe). */
function accesoProyecto(ctx: Ctx, servicioContratadoId: string) {
  if (ctx.esEquipo && !veProyecto(alcance(ctx), servicioContratadoId)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
}
/** Filtro para listas dentro de un cliente: con la cuenta completa, todo; si no, sus proyectos. */
const deMisProyectos = (ctx: Ctx) => {
  if (!ctx.esEquipo) return () => true;
  const a = alcance(ctx);
  return (servicioContratadoId: string | null | undefined, clienteId?: string) => a.todo || (!!clienteId && a.cuentas.has(clienteId)) || (!!servicioContratadoId && a.proyectos.has(servicioContratadoId));
};
const esNivelAdmin = (ctx: Ctx) => ctx.esEquipo && !ctx.esServicio && nivelDe(ctx.usuario) === "ADMIN";

function soloEquipo(ctx: Ctx) {
  if (!ctx.esEquipo) throw new ErrorApi(403, "SIN_PERMISO", "Esta sección es solo para el equipo de agencia");
}
/** 17 nov: las rutas de los tableros que también usa un invitado de afuera (ver, comentar, ítems). 26 nov: y un cliente invitado. */
const deAfuera = (ctx: Ctx) => !ctx.esEquipo && (ctx.usuario.tipo === "INVITADO" || ctx.usuario.tipo === "CLIENTE") && !ctx.enNombreDe;
function equipoOInvitado(ctx: Ctx) {
  if (!ctx.esEquipo && !deAfuera(ctx)) throw new ErrorApi(403, "SIN_PERMISO", "Esta sección es solo para el equipo de agencia");
}

function estadoVisible(ctx: Ctx, estado: D.Estado): S<"EstadoPieza"> {
  if (!ctx.esEquipo && (estado === "BORRADOR" || estado === "EN_REVISION_INTERNA")) return "EN_PRODUCCION";
  return estado;
}

/** Los blogs los revisa y aprueba el equipo (reunión 12 oct): el cliente no los ve como entregables. */
const esBlog = (p: { tipo: string }) => p.tipo === "BLOG";
const paraCliente = (p: { tipo: string }) => !esBlog(p);

function accionesPara(ctx: Ctx, p: D.PiezaDemo): S<"AccionPieza">[] {
  if (ctx.esEquipo) {
    const a: S<"AccionPieza">[] = ["COMENTAR", "DESCARGAR", "SUBIR_VERSION"];
    if (p.estado === "BORRADOR") a.push("ENVIAR_REVISION_INTERNA");
    if (p.estado === "EN_REVISION_INTERNA") a.push(esBlog(p) ? "APROBAR" : "LIBERAR_A_CLIENTE");
    if (p.estado === "LISTO_REVISION") a.push("APROBAR", "SOLICITAR_CAMBIOS", "RETIRAR");
    if (p.estado === "APROBADO_CLIENTE") a.push("MARCAR_PUBLICADO");
    return a;
  }
  const rol = rolEn(ctx, p.clienteId);
  const a: S<"AccionPieza">[] = [];
  if (p.versionCliente) a.push("COMENTAR", "DESCARGAR");
  if (p.estado === "LISTO_REVISION" && (rol === "ADMIN_CLIENTE" || rol === "APROBADOR")) a.unshift("APROBAR", "SOLICITAR_CAMBIOS");
  return a;
}

function iso(fecha: string) {
  return `${fecha}T15:00:00Z`;
}

function resumenPieza(ctx: Ctx, p: D.PiezaDemo, conCliente = false): S<"PiezaResumen"> & Record<string, unknown> {
  const v = p.versiones[p.versiones.length - 1] as D.VersionDemo | undefined;
  // Si el cliente no la revisa a tiempo, aparece «Atrasado» (reunión 15 oct).
  const enviada = p.estado === "LISTO_REVISION" ? p.versiones.find((x) => x.numero === p.versionCliente)?.enviadaEn : null;
  const atrasoRevision = enviada ? diasAtrasoRevision(enviada, D.HOY, noHabiles()) : 0;
  const r: S<"PiezaResumen"> & Record<string, unknown> = {
    id: p.id,
    clienteId: p.clienteId,
    tipo: p.tipo as S<"TipoPieza">,
    titulo: p.titulo,
    resumen: p.resumen,
    canal: p.canal,
    periodo: new Date(Date.parse(p.fecha) - 5 * 3_600_000).toISOString().slice(0, 7),
    fechaProgramada: iso(p.fecha),
    estado: estadoVisible(ctx, p.estado),
    numeroVersion: ctx.esEquipo ? p.versionActual : p.versionCliente,
    miniaturaUrl: p.diseno.foto ? "/muestras/serum.jpg" : null,
    servicioContratadoId: p.servicioId,
    ideaSeleccionada: !!p.ideaSeleccionada,
    atrasada: atrasoRevision > 0,
    diasAtrasoRevision: atrasoRevision,
    actualizadoEn: v?.creadoEn ?? iso(p.fecha),
    // Extensión del entorno de pruebas: datos para dibujar la miniatura como en Figma.
    formato: p.formato,
    diseno: p.diseno,
  };
  if (conCliente) r.clienteNombre = E.clientes.find((c) => c.id === p.clienteId)?.nombre;
  if (ctx.esEquipo) {
    r.origen = !v || v.autorTipo === "AGENTE" ? { tipo: "AGENTE", nombre: v?.agente ?? "Jefe de Marketing" } : { tipo: "PERSONA", nombre: "Diego Castro · Inoo" };
    r.notaEstado = p.notaEstado;
  }
  return r;
}

function versionVista(ctx: Ctx, p: D.PiezaDemo, v: D.VersionDemo): S<"VersionPieza"> {
  const decision = v.decision
    ? { estado: v.decision.estado, usuarioNombre: persona(v.decision.usuarioId)?.nombre ?? "", fecha: v.decision.fecha, comentario: v.decision.comentario }
    : null;
  const base: S<"VersionPieza"> = {
    numero: v.numero,
    actual: v.numero === (ctx.esEquipo ? p.versionActual : p.versionCliente),
    contenido: v.contenido as S<"ContenidoPieza">,
    fuentes: [],
    archivo: { id: D.uid(9, Number(p.id.slice(-3)) * 10 + v.numero), nombre: archivoNombre(p, v.numero), mime: "image/png", bytes: 1_800_000, miniaturaUrl: null },
    enviadaEn: v.enviadaEn,
    enviadaPor: persona(v.enviadaPorId),
    decision,
    creadoEn: v.creadoEn,
  };
  // Quién la hizo (agente o persona) es del equipo: el cliente no debe notar la IA (reunión 15 oct).
  if (ctx.esEquipo) {
    base.autorTipo = v.autorTipo;
    base.agente = v.agente;
    base.autor = persona(v.autorId);
  }
  return base;
}

function archivoNombre(p: D.PiezaDemo, numero: number) {
  const corto = p.titulo.split(/[ ,.]/).filter((w) => w.length > 3)[0] ?? "Pieza";
  const tipo = p.tipo === "CARRUSEL" ? "Carrusel" : p.tipo === "BLOG" ? "Blog" : p.tipo === "GUION" ? "Guion" : "Pieza";
  return `${tipo}_${corto.charAt(0).toUpperCase()}${corto.slice(1).toLowerCase()}_v${numero}`;
}

function piezaCompleta(ctx: Ctx, p: D.PiezaDemo): S<"Pieza"> {
  const visibles = ctx.esEquipo ? p.versiones : p.versiones.filter((v) => v.enviadaEn);
  const vigente = ctx.esEquipo
    ? p.versiones[p.versiones.length - 1]
    : visibles.find((v) => v.numero === p.versionCliente);
  const r = {
    ...resumenPieza(ctx, p),
    clienteId: p.clienteId,
    calendarioId: calendarioVista(ctx, p.clienteId, p.fecha.slice(0, 7)).id,
    versionCliente: p.versionCliente,
    etiquetas: etiquetasDe(p),
    aptaPaidMedia: aptaParaPaid(p),
    publicadoUrl: null,
    publicadoEn: p.estado === "PUBLICADO" ? iso(p.fecha) : null,
    servicioCodigo: E.servicios.find((s) => s.id === p.servicioId)?.codigo ?? null,
    acciones: accionesPara(ctx, p),
  } as S<"Pieza"> & Record<string, unknown>;
  if (vigente) r.version = versionVista(ctx, p, vigente);
  if (ctx.esEquipo) {
    r.versionActual = p.versionActual;
    const resp = persona(p.responsableId === undefined ? E.usuarios[2].id : p.responsableId);
    r.responsable = resp ? { id: resp.id, nombre: resp.nombre } : null;
  }
  return r;
}

function progreso(piezas: D.PiezaDemo[], totales: number): S<"ProgresoPiezas"> {
  const aprobadas = piezas.filter((p) => p.estado === "APROBADO_CLIENTE" || p.estado === "PUBLICADO").length;
  const porRevisar = piezas.filter((p) => p.estado === "LISTO_REVISION").length;
  return {
    totales,
    entregadas: aprobadas + porRevisar,
    aprobadas,
    publicadas: piezas.filter((p) => p.estado === "PUBLICADO").length,
    porRevisar,
    enProduccion: piezas.length - aprobadas - porRevisar,
    porcentaje: totales ? Math.round((aprobadas / totales) * 100) : 0,
  };
}

const piezasDe = (clienteId: string) => E.piezas.filter((p) => p.clienteId === clienteId);
const piezasDelMes = (clienteId: string, periodo = D.PERIODO) => piezasDe(clienteId).filter((p) => p.fecha.startsWith(periodo));
const serviciosDe = (clienteId: string) => E.servicios.filter((s) => s.clienteId === clienteId);
/** Feriados y días no laborables vigentes: no cuentan como días hábiles. */
const noHabiles = () => diasNoLaborables(E.avisos);
const cantidadDe = (s: D.ServicioContratadoDemo) => s.entregables.reduce((t, e) => t + e.cantidadMensual, 0);
const cuotaMensual = (clienteId: string) => serviciosDe(clienteId).reduce((t, s) => t + cantidadDe(s), 0);
const ordenCatalogo = (codigo: string) => D.CATALOGO.findIndex((k) => k.codigo === codigo);
const ordenados = (xs: D.ServicioContratadoDemo[]) => [...xs].sort((a, b) => ordenCatalogo(a.codigo) - ordenCatalogo(b.codigo));

/** Etapas visibles de un servicio: las del proyecto o, si es mensual, las del mes pedido. */
function etapasDe(s: D.ServicioContratadoDemo, periodo = D.PERIODO) {
  const mensual = servicioDeCatalogo(s.codigo)!.modalidad === "MENSUAL";
  return E.etapas.filter((e) => e.servicioContratadoId === s.id && (mensual ? e.periodo === periodo : e.periodo === null)).sort((a, b) => a.orden - b.orden);
}
/** La causa y la justificación del atraso son internas: solo las ve el equipo. */
const etapaVista = (e: D.EtapaDemo, equipo = false): S<"EtapaProyecto"> => ({
  id: e.id, orden: e.orden, nombre: e.nombre, descripcion: null, periodo: e.periodo, avancePct: e.avancePct, estado: e.estado, esperaCliente: e.esperaCliente,
  reunionClave: e.reunionClave ?? null, fechaInicio: e.fechaInicio, fechaEstimada: e.fechaEstimada, fechaFin: e.fechaFin, atrasada: etapaAtrasada(e, D.HOY),
  tipoFecha: e.tipoFecha ?? "RANGO", hora: e.hora ?? null,
  ...(equipo ? { causaAtraso: e.causaAtraso ?? null, justificacionAtraso: e.justificacionAtraso ?? null, diasCorridosCliente: e.diasCorridosCliente ?? 0, valores: e.valores ?? {} } : {}),
});
function avanceDe(s: D.ServicioContratadoDemo, periodo = D.PERIODO) {
  const mensual = servicioDeCatalogo(s.codigo)!.modalidad === "MENSUAL";
  return calcularAvance(etapasDe(s, periodo), D.HOY, mensual ? periodo : null);
}
/** Lo usado de la bolsa del soporte en el mes (fase 15). */
function consumoDe(s: D.ServicioContratadoDemo, periodo = D.PERIODO) {
  const tickets = E.tickets.filter((t) => t.servicioContratadoId === s.id && periodoLima(t.creadoEn) === periodo)
    .map((t) => ({ complejidad: (("complejidad" in t ? t.complejidad : undefined) ?? "BASICO") as Complejidad }));
  const minutos = E.reuniones.filter((r) => r.servicioContratadoId === s.id && r.estado === "REALIZADA" && periodoLima(r.fecha) === periodo).map((r) => r.duracionMin ?? DURACION_REUNION_MIN);
  return calcularConsumo(s.id, periodo, bolsaDe(s.variante, s.detalle), tickets, minutos);
}
const varianteDe = (s: D.ServicioContratadoDemo) => servicioDeCatalogo(s.codigo)!.variantes.find((v) => v.codigo === s.variante) ?? null;
const tituloDe = (s: D.ServicioContratadoDemo) => tituloServicio(servicioDeCatalogo(s.codigo)!.nombre, s.marca ?? E.clientes.find((c) => c.id === s.clienteId)!.nombre);

function servicioVista(s: D.ServicioContratadoDemo, periodo = D.PERIODO): S<"ServicioCliente"> {
  const cat = servicioDeCatalogo(s.codigo)!;
  const cantidad = cantidadDe(s);
  return {
    codigo: s.codigo, nombre: cat.nombre, titulo: tituloDe(s), descripcion: cat.descripcion, modalidad: cat.modalidad, variante: varianteDe(s), detalle: s.detalle,
    servicioContratadoId: s.id, estado: s.estado, alcance: s.alcance ?? null, fechaInicio: s.fechaInicio, fechaFin: s.fechaFin, unidad: cat.unidad, cantidadMensual: cantidad,
    progreso: cantidad ? progreso(piezasDelMes(s.clienteId, periodo).filter((x) => x.servicioId === s.id), cantidad) : null,
    avance: avanceDe(s, periodo),
    ...(esPorConsumo(s.codigo) ? { consumo: consumoDe(s, periodo) } : {}),
    entregables: s.entregables.map((e) => ({ tipoPieza: e.tipoPieza as S<"TipoPieza">, cantidadMensual: e.cantidadMensual })),
    responsable: persona(s.responsableId ?? null),
  };
}
/** Los clientes de prueba sin ficha propia muestran la de Casa Oliva (como en el panel de Figma). */
const fichaDe = (clienteId: string): Ficha => E.fichas[clienteId] ?? D.FICHA_CASA_OLIVA;
type Ficha = typeof D.FICHA_CASA_OLIVA & { wordpressUrl?: string | null; pilares?: string[] };

function ticketVista(t: Estado["tickets"][number]): S<"Ticket"> {
  return {
    id: t.id,
    numero: t.numero,
    codigo: `#${t.numero}`,
    asunto: t.asunto,
    categoria: t.categoria as S<"CategoriaTicket">,
    estado: t.estado as S<"EstadoTicket">,
    resumenEstado: t.resumenEstado,
    urgencia: t.urgencia ?? null,
    areaAsignada: t.areaAsignada ?? null,
    asignadoNombre: t.asignadoNombre ?? (t.estado === "EN_PROCESO" ? "Diego Castro" : null),
    piezaId: null,
    servicioContratadoId: t.servicioContratadoId ?? null,
    servicioTitulo: t.servicioContratadoId ? tituloDe(E.servicios.find((x) => x.id === t.servicioContratadoId)!) : null,
    complejidad: ("complejidad" in t ? t.complejidad : undefined) ?? "BASICO",
    slaPrimeraRespuestaEn: new Date(new Date(t.creadoEn).getTime() + 86_400_000).toISOString(),
    primeraRespuestaEn: null,
    resueltoEn: t.estado === "RESUELTO" ? t.actualizadoEn : null,
    creadoEn: t.creadoEn,
    actualizadoEn: t.actualizadoEn,
  };
}

function notificaciones(ctx?: Ctx): S<"Notificacion">[] {
  // 12 nov: al equipo le llegan los avisos de los tableros (menciones, respuestas, su ítem).
  if (ctx?.esEquipo) {
    return E.avisosEquipo.filter((a) => a.usuarioId === ctx.usuario.id).reverse()
      .map((a) => ({ id: a.id, tipo: "AVISO", titulo: a.titulo, cuerpo: a.cuerpo, enlace: a.enlace, leida: E.notificacionesLeidas.has(a.id), creadoEn: a.creadoEn })) as S<"Notificacion">[];
  }
  return [
    {
      id: D.uid(13, 1),
      tipo: "PIEZAS_LISTAS",
      titulo: "Tienes contenido nuevo",
      cuerpo: "4 piezas listas para revisión. Revisa el contenido de octubre.",
      enlace: "/entregables",
      leida: E.notificacionesLeidas.has(D.uid(13, 1)),
      creadoEn: "2026-10-05T15:30:00Z",
    },
  ] as S<"Notificacion">[];
}

// ───────────────────────────────────────────── rutas

type Manejador = (ctx: Ctx, p: Record<string, string>, q: URLSearchParams, req: Request) => Promise<unknown> | unknown;
const RUTAS: [string, string, Manejador][] = [];
const ruta = (metodo: string, patron: string, fn: Manejador) => RUTAS.push([metodo, patron, fn]);

async function cuerpo<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ErrorApi(400, "VALIDACION", "El cuerpo debe ser JSON válido");
  }
}

// Sesión
ruta("GET", "/me", (ctx) => {
  const sesion: S<"Sesion"> = {
    usuario: {
      id: ctx.usuario.id,
      nombre: ctx.usuario.nombre,
      email: ctx.usuario.email,
      cargo: ctx.usuario.cargo,
      iniciales: ctx.usuario.iniciales,
      tipo: ctx.usuario.tipo,
      ...(ctx.usuario.esCuentaPruebas ? { esCuentaPruebas: true } : {}),
      rolEquipo: ctx.usuario.rolEquipo,
      ...(ctx.esEquipo ? { area: ctx.usuario.area, nivelAcceso: nivelDe(ctx.usuario), esLead: !!ctx.usuario.esLead, esSuperUsuario: !!ctx.usuario.esSuperUsuario, permisos: permisosDe(ctx.usuario) } : {}),
    },
    clientes: ctx.esEquipo
      ? []
      : ctx.enNombreDe
        ? [{ clienteId: ctx.enNombreDe, nombre: E.clientes.find((c) => c.id === ctx.enNombreDe)!.nombre, rol: "ADMIN_CLIENTE" as const }]
        : E.miembros.filter((m) => m.usuarioId === ctx.usuario.id).map((m) => ({
          clienteId: m.clienteId,
          nombre: E.clientes.find((c) => c.id === m.clienteId)!.nombre,
          rol: m.rol,
        })),
    notificacionesSinLeer: notificaciones(ctx).filter((n) => !n.leida).length,
  };
  return sesion;
});
ruta("GET", "/me/notificaciones", (ctx) => ({ datos: notificaciones(ctx), paginacion: { siguienteCursor: null } }));
ruta("POST", "/me/clave", async (ctx, _p, _q, req) => {
  if (ctx.usuario.tipo !== "CLIENTE" || ctx.enNombreDe) throw new ErrorApi(409, "NO_DISPONIBLE", "Esta cuenta cambia su contraseña en InooWork");
  const b = await cuerpo<{ actual?: unknown; nueva?: unknown }>(req);
  if (b.actual !== ctx.usuario.claveDemo) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "actual", mensaje: "Tu contraseña actual no es esa" }]);
  const error = errorClaveNueva(b.nueva);
  if (error) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "nueva", mensaje: error }]);
  if (b.nueva === b.actual) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "nueva", mensaje: "Elige una distinta a la actual" }]);
  ctx.usuario.claveDemo = b.nueva as string;
  return { token: `demo.${ctx.usuario.id}`, expiraEn: new Date(Date.now() + 7 * 86_400_000).toISOString() };
});

ruta("POST", "/me/notificaciones/leer", (ctx) => {
  notificaciones(ctx).forEach((n) => E.notificacionesLeidas.add(n.id));
  return null;
});
// 20 nov: novedades por sección (contadores del menú y alerta de «Mi panel»).
const novedadesDe = (ctx: Ctx, m: ModuloNovedad) => notificaciones(ctx).filter((n) => !n.leida && moduloDeAviso(n.titulo) === m);
ruta("GET", "/me/novedades", (ctx) => {
  soloEquipo(ctx);
  return { panel: novedadesDe(ctx, "PANEL").length, trabajo: novedadesDe(ctx, "TRABAJO").length, clientes: novedadesDe(ctx, "PANEL").slice(0, 10) };
});
ruta("POST", "/me/novedades/vistas", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  const b = await cuerpo<{ modulo?: unknown }>(req);
  if (!MODULOS_NOVEDAD.includes(b.modulo as ModuloNovedad)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "modulo", mensaje: "Usa PANEL o TRABAJO" }]);
  novedadesDe(ctx, b.modulo as ModuloNovedad).forEach((n) => E.notificacionesLeidas.add(n.id));
  return null;
});
/** Aviso de cliente nuevo o asignado (20 nov), a cada persona una vez y nunca a quien lo hace. */
function avisarClienteMock(ctx: Ctx, c: { id: string; nombre: string }, a: [string | null | undefined, string][], nuevo: boolean) {
  const vistos = new Set<string>([ctx.usuario.id]);
  for (const [destino, texto] of a) {
    if (!destino || vistos.has(destino)) continue;
    vistos.add(destino);
    E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: destino, titulo: `${nuevo ? TITULO_CLIENTE_NUEVO : TITULO_CLIENTE_ASIGNADO}: ${c.nombre}`, cuerpo: texto, enlace: `/equipo/clientes/${c.id}`, creadoEn: new Date().toISOString() });
  }
}

// Clientes
ruta("GET", "/clientes", async (ctx) => {
  const deTableros = await tablerosPorClienteMock(ctx);
  const visibles = ctx.esEquipo ? E.clientes.filter((c) => veCliente(ctx, c.id) || deTableros.has(c.id)) : E.clientes.filter((c) => rolEn(ctx, c.id));
  const completo = (id: string) => !ctx.esEquipo || veCliente(ctx, id, true);
  return {
    datos: visibles.map((c) => ({ id: c.id, nombre: c.nombre, slug: c.slug, estado: "ACTIVO" as const, logoUrl: null, ...(ctx.esEquipo ? { acceso: completo(c.id) ? ("COMPLETO" as const) : ("PROYECTOS" as const) } : {}) })),
    paginacion: { siguienteCursor: null },
  };
});
function clienteVista(ctx: Ctx, c: D.ClienteDemo): S<"Cliente"> {
  const f = fichaDe(c.id);
  const r = {
    id: c.id,
    nombre: c.nombre,
    slug: c.slug,
    logoUrl: null,
    marca: f.marca,
    tono: f.tono,
    publico: f.publico,
    // 13 nov: pilares e intereses eran el mismo dato en la simulada; ahora van aparte (como en Postgres).
    pilaresContenido: f.pilares ?? f.publico.intereses,
    canales: f.canales,
    wordpressUrl: f.wordpressUrl ?? null,
    fechaAniversario: c.fechaAniversario ?? null,
    plan: f.plan,
    contactoPrincipal: persona(c.contactoPrincipalId),
    accountManager: persona(c.accountManagerId ?? E.usuarios[2].id),
    conteos: { serviciosActivos: serviciosDe(c.id).filter((s) => s.estado === "ACTIVO").length, aprobacionesPendientes: piezasDe(c.id).filter((x) => x.estado === "LISTO_REVISION" && paraCliente(x)).length },
    estado: c.estado ?? "ACTIVO",
    creadoEn: c.creadoEn ?? "2026-01-02T15:00:00Z",
  } as S<"Cliente"> & Record<string, unknown>;
  if (ctx.esEquipo) {
    const ingreso = c.ingreso ? { respuestas: c.ingreso.respuestas, registradoEn: c.ingreso.registradoEn, registradoPor: persona(c.ingreso.registradoPorId) } : null;
    Object.assign(r, {
      driveUrl: f.driveUrl, driveCarpetaId: f.driveUrl ? `demo-${c.slug}` : null, limiteGastoIaUsd: c.limiteGastoIaUsd, inactividad: inactividadVista(c), ingreso,
      creadoPor: c.creadoPorId ? persona(c.creadoPorId) : null, responsableOperativo: c.responsableOperativoId ? persona(c.responsableOperativoId) : null,
    });
  }
  return r;
}

/** Bloque «Actividad del cliente» de la ficha (solo equipo). */
function inactividadVista(c: D.ClienteDemo): S<"InactividadCliente"> {
  const ultima = c.ultimaActividad ?? D.HOY;
  const dias = diasInactivo(ultima, D.HOY);
  const enStandby = serviciosDe(c.id).filter((s) => s.estado === "STANDBY").length;
  return {
    ultimaActividad: ultima, diasSinActividad: dias, fechaStandby: fechaStandby(ultima), serviciosEnStandby: enStandby,
    estado: enStandby ? "STANDBY" : standbyAutomatico() && (c.avisoInactividadEn || dias >= DIAS_STANDBY - DIAS_AVISO_STANDBY) ? "POR_ENTRAR" : "ACTIVO",
  };
}

/** Cualquier uso del portal por el cliente cuenta como actividad y saca sus servicios del standby. */
function registrarActividad(clienteIds: string[]) {
  for (const c of E.clientes.filter((x) => clienteIds.includes(x.id))) {
    c.ultimaActividad = D.HOY;
    c.avisoInactividadEn = null;
    const ids = serviciosDe(c.id).filter((s) => s.estado === "STANDBY").map((s) => s.id).sort();
    if (!ids.length) continue;
    for (const s of serviciosDe(c.id).filter((x) => ids.includes(x.id))) {
      s.estado = "ACTIVO";
      s.standbyDesde = null;
    }
    emitir("servicio.reactivado", c.id, { servicioIds: ids });
  }
}
// Logos de los clientes (11 dic, Ernesto): las mismas reglas que el backend real. Antes de /clientes/:id.
ruta("GET", "/clientes/logos", (ctx) => {
  soloEquipo(ctx);
  return { datos: Object.entries(E.logosClientes).map(([clienteId, f]) => ({ clienteId, version: f.version })) };
});
ruta("GET", "/clientes/:id/logo", (ctx, p) => {
  soloEquipo(ctx);
  const f = E.logosClientes[p.id];
  if (!f) throw new ErrorApi(404, "NO_ENCONTRADO", "Ese cliente no tiene logo");
  return new Response(Buffer.from(f.base64, "base64"), { headers: { "content-type": f.tipo, "cache-control": "private, max-age=86400" } });
});
function puedeCambiarLogoMock(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "El logo lo cambia quien lleva la cuenta");
  if (!E.clientes.some((c) => c.id === id)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese cliente");
  if (!veCliente(ctx, id, true)) throw new ErrorApi(403, "SIN_PERMISO", "El logo lo cambia quien lleva la cuenta");
}
let versionLogo = Date.now();
ruta("PUT", "/clientes/:id/logo", async (ctx, p, _q, req) => {
  puedeCambiarLogoMock(ctx, p.id);
  const b = await cuerpo(req);
  const m = typeof b.logo === "string" ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.logo) : null;
  if (!m) validar([{ campo: "logo", mensaje: "Elige una imagen JPG, PNG o WebP" }]);
  const largo = Buffer.from(m![2], "base64").length;
  if (!largo || largo > 300_000) validar([{ campo: "logo", mensaje: "El logo pesa demasiado (hasta 300 KB)" }]);
  const version = String(++versionLogo);
  E.logosClientes[p.id] = { base64: m![2], tipo: m![1], version };
  return { clienteId: p.id, version } satisfies S<"LogoCliente">;
});
ruta("DELETE", "/clientes/:id/logo", (ctx, p) => {
  puedeCambiarLogoMock(ctx, p.id);
  delete E.logosClientes[p.id];
  return null;
});
ruta("GET", "/clientes/:id", (ctx, p) => clienteVista(ctx, accesoCliente(ctx, p.id, true)));
ruta("GET", "/clientes/:id/actividad", (ctx, p) => {
  soloEquipo(ctx);
  accesoCliente(ctx, p.id, true);
  return { datos: D.ACTIVIDAD.map((a) => ({ ...a, piezaId: D.uid(5, 5) })), paginacion: { siguienteCursor: null } };
});
const referenciaVista = ({ briefPeriodo: _b, ...r }: Estado["referencias"][number]) => ({ ...r, creadoEn: "2026-10-01T15:00:00Z" }) as S<"Referencia">;

async function nuevaReferencia(req: Request, briefPeriodo: string | null) {
  const b = await cuerpo<{ titulo?: string; url?: string; tipo?: string; notas?: string; paleta?: string[] }>(req);
  const errores: { campo: string; mensaje: string }[] = [];
  if (!b.titulo?.trim()) errores.push({ campo: "titulo", mensaje: "Escribe un nombre o contexto" });
  if (b.url && !/^https?:\/\//.test(b.url)) errores.push({ campo: "url", mensaje: "El enlace debe empezar con https://" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, errores);
  const r = { id: nuevoId(11), tipo: b.tipo ?? "OTRO", titulo: b.titulo!.trim(), url: b.url ?? null, notas: b.notas?.trim() || "Solo como inspiración. No replicar contenido.", paleta: b.paleta ?? [], briefPeriodo };
  E.referencias.unshift(r);
  return { __status: 201, ...referenciaVista(r) };
}

// Permanentes de la marca (logo, manual, paleta): las maneja el equipo desde la ficha.
ruta("GET", "/clientes/:id/referencias", (ctx, p) => {
  accesoCliente(ctx, p.id);
  return { datos: E.referencias.filter((r) => !r.briefPeriodo).map(referenciaVista), paginacion: { siguienteCursor: null } };
});
ruta("POST", "/clientes/:id/referencias", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id);
  exigirRol(ctx, p.id, ["EQUIPO"]);
  return nuevaReferencia(req, null);
});
ruta("DELETE", "/clientes/:id/referencias/:ref", (ctx, p) => {
  accesoCliente(ctx, p.id);
  const r = E.referencias.find((x) => x.id === p.ref);
  if (!r) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa referencia");
  if (r.briefPeriodo) {
    // Las del brief: el cliente las quita mientras el brief sigue en borrador.
    exigirRol(ctx, p.id, ["EQUIPO", "ADMIN_CLIENTE", "APROBADOR"]);
    if (!ctx.esEquipo && E.brief.estado !== "BORRADOR") throw new ErrorApi(409, "BRIEF_ENVIADO", "El brief ya se envió al equipo");
  } else exigirRol(ctx, p.id, ["EQUIPO"]);
  E.referencias = E.referencias.filter((x) => x.id !== p.ref);
  return null;
});

// Inicio («Tu cuenta»)
/** El perfil de marca solo tiene sentido con servicios de marca o contenido (reunión 12 oct). */
const SERVICIOS_DE_MARCA = ["SOCIAL_MEDIA_PRO", "BRANDFORMANCE", "PAID_MEDIA"];

/**
 * Estado de pago (reunión 15 oct): solo «Al día» o «Atrasado» desde una fecha; sin cuotas ni montos.
 * ADMIN y FINANZAS lo ven completo y lo cambian; el resto del equipo ve la situación y la alerta; la
 * persona que administra la cuenta del cliente, solo la situación y los días.
 */
const esFinanzas = (ctx: Ctx) => ctx.esEquipo && !ctx.esServicio && ROLES_FINANZAS.includes(ctx.usuario.rolEquipo ?? "");
const pagoDe = (c: D.ClienteDemo) => c.pago ?? { situacion: "AL_DIA" as const, atrasadoDesde: null, nota: null, actualizadoPorId: null, actualizadoEn: null };

function estadoPagoVista(ctx: Ctx, c: D.ClienteDemo): S<"EstadoPago"> {
  const x = pagoDe(c);
  const diasAtraso = x.situacion === "ATRASADO" ? diasAtrasoPago(x.atrasadoDesde, D.HOY) : 0;
  const base: S<"EstadoPago"> = { situacion: x.situacion, diasAtraso };
  if (!ctx.esEquipo) return base;
  const equipo = { ...base, atrasadoDesde: x.atrasadoDesde, alertaOperaciones: alertaPago(x.situacion, diasAtraso), umbralDias: UMBRAL_ALERTA_PAGO_DIAS };
  return esFinanzas(ctx) ? { ...equipo, nota: x.nota, actualizadoEn: x.actualizadoEn, actualizadoPor: persona(x.actualizadoPorId) } : equipo;
}

/** Aviso de Inicio, sin montos: solo si está atrasado, y solo para quien administra la cuenta y Finanzas. */
function avisoPago(ctx: Ctx, c: D.ClienteDemo): S<"InicioCliente">["avisoPago"] {
  const veePagos = ctx.esEquipo ? esFinanzas(ctx) : rolEn(ctx, c.id) === "ADMIN_CLIENTE";
  const x = pagoDe(c);
  if (!veePagos || x.situacion !== "ATRASADO") return null;
  return { situacion: "ATRASADO", diasAtraso: diasAtrasoPago(x.atrasadoDesde, D.HOY) };
}

ruta("GET", "/clientes/:id/estado-pago", (ctx, p) => {
  const c = accesoCliente(ctx, p.id, true);
  exigirRol(ctx, c.id, ["EQUIPO", "ADMIN_CLIENTE"]);
  return estadoPagoVista(ctx, c);
});

ruta("PUT", "/clientes/:id/estado-pago", async (ctx, p, _q, req) => {
  const c = accesoCliente(ctx, p.id, true);
  exigirPermiso(ctx, "ESTADO_PAGO");
  const b = await cuerpo<{ situacion?: "AL_DIA" | "ATRASADO"; atrasadoDesde?: string; nota?: string | null }>(req);
  const errores = validarEstadoPago(b, D.HOY);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const atrasado = b.situacion === "ATRASADO";
  c.pago = { situacion: b.situacion!, atrasadoDesde: atrasado ? b.atrasadoDesde! : null, nota: b.nota?.trim() || null, actualizadoPorId: ctx.usuario.id, actualizadoEn: new Date().toISOString() };
  const vista = estadoPagoVista(ctx, c);
  emitir("pago.situacion_cambiada", c.id, { situacion: vista.situacion, atrasadoDesde: c.pago.atrasadoDesde, diasAtraso: vista.diasAtraso, alertaOperaciones: vista.alertaOperaciones, usuarioId: ctx.usuario.id });
  return vista;
});

/** Actividad reciente, breve: aprobaciones del cliente, publicaciones y etapas terminadas. */
function actividadReciente(clienteId: string, limite = 4): S<"InicioCliente">["actividad"] {
  const piezas = new Map(piezasDe(clienteId).map((x) => [x.id, x]));
  const xs: NonNullable<S<"InicioCliente">["actividad"]> = [];
  for (const e of E.eventosPieza) {
    const pz = piezas.get(e.piezaId);
    if (!pz) continue;
    if (e.aEstado === "APROBADO_CLIENTE" && e.canal === "PORTAL") xs.push({ fecha: e.creadoEn, texto: `Aprobaste «${pz.titulo}»`, tipo: "APROBACION" });
    if (e.aEstado === "PUBLICADO") xs.push({ fecha: e.creadoEn, texto: `Publicamos «${pz.titulo}»`, tipo: "PUBLICACION" });
  }
  for (const e of E.etapas.filter((x) => x.clienteId === clienteId && x.estado === "COMPLETADO" && x.fechaFin)) {
    const sc = E.servicios.find((x) => x.id === e.servicioContratadoId)!;
    xs.push({ fecha: `${e.fechaFin}T22:00:00Z`, texto: `Terminamos «${e.nombre}» de ${servicioDeCatalogo(sc.codigo)!.nombre}`, tipo: "ETAPA" });
  }
  for (const r of E.requerimientos.filter((x) => x.clienteId === clienteId)) {
    xs.push({ fecha: r.emitidoEn, texto: `Te pedimos «${r.titulo}»`, tipo: "REQUERIMIENTO" });
    if (r.enviadoEn) xs.push({ fecha: r.enviadoEn, texto: `Enviaste «${r.titulo}»`, tipo: "REQUERIMIENTO" });
  }
  return xs.filter((x) => x.fecha <= D.HOY).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, limite);
}

const avisoVista = (a: D.AvisoDemo): S<"Aviso"> => ({ ...a });

/** Lo que el cliente ve hoy: avisos globales y suyos dentro de su ventana, y su aniversario. */
function avisosVisibles(c: D.ClienteDemo): S<"Aviso">[] {
  const hoy = D.HOY.slice(0, 10);
  const xs = E.avisos
    .filter((a) => (!a.clienteId || a.clienteId === c.id) && a.visibleDesde <= hoy && hoy <= a.fechaFin)
    .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
    .map(avisoVista);
  const anios = aniversarioHoy(c.fechaAniversario, hoy);
  if (anios) {
    xs.unshift({ id: `aniversario-${c.id}`, clienteId: c.id, tipo: "ANIVERSARIO", titulo: `¡Hoy cumplimos ${anios === 1 ? "un año" : `${anios} años`} trabajando juntos!`, mensaje: "Gracias por confiar en Inoo.", fechaInicio: hoy, fechaFin: hoy, visibleDesde: hoy });
  }
  return xs;
}

ruta("GET", "/avisos", (ctx, _p, q) => {
  soloEquipo(ctx);
  const cliente = q.get("clienteId");
  const hoy = D.HOY.slice(0, 10);
  return {
    datos: E.avisos.filter((a) => a.fechaFin >= hoy && (!cliente || !a.clienteId || a.clienteId === cliente)).sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio)).map(avisoVista),
  };
});

ruta("POST", "/avisos", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  exigirRol(ctx, null, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<{ tipo?: string; titulo?: string; mensaje?: string; clienteId?: string | null; fechaInicio?: string; fechaFin?: string; visibleDesde?: string }>(req);
  const fecha = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const errores: { campo: string; mensaje: string }[] = [];
  if (!["FERIADO", "NO_LABORABLE", "GENERAL"].includes(b.tipo ?? "")) errores.push({ campo: "tipo", mensaje: "Elige feriado, día no laborable o aviso general" });
  if (!b.titulo || b.titulo.trim().length < 3) errores.push({ campo: "titulo", mensaje: "Escribe un título" });
  if (!fecha(b.fechaInicio)) errores.push({ campo: "fechaInicio", mensaje: "Indica la fecha (AAAA-MM-DD)" });
  if (b.fechaFin !== undefined && (!fecha(b.fechaFin) || b.fechaFin < (b.fechaInicio ?? ""))) errores.push({ campo: "fechaFin", mensaje: "Debe ser igual o posterior al inicio" });
  if (b.clienteId && b.tipo !== "GENERAL") errores.push({ campo: "clienteId", mensaje: "Los feriados y días no laborables son para todos los clientes" });
  if (b.clienteId && !E.clientes.some((c) => c.id === b.clienteId)) errores.push({ campo: "clienteId", mensaje: "Ese cliente no existe" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const fin = b.fechaFin ?? b.fechaInicio!;
  const a: D.AvisoDemo = {
    id: nuevoId(26), clienteId: b.clienteId ?? null, tipo: b.tipo as D.AvisoDemo["tipo"], titulo: b.titulo!.trim(), mensaje: b.mensaje?.trim() || null,
    fechaInicio: b.fechaInicio!, fechaFin: fin, visibleDesde: b.visibleDesde ?? new Date(Date.parse(`${b.fechaInicio}T12:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10),
  };
  E.avisos.push(a);
  return { __status: 201, ...avisoVista(a) };
});

ruta("DELETE", "/avisos/:id", (ctx, p) => {
  soloEquipo(ctx);
  exigirRol(ctx, null, ["ACCOUNT_MANAGER", "ADMIN"]);
  if (!E.avisos.some((a) => a.id === p.id)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese aviso");
  E.avisos = E.avisos.filter((a) => a.id !== p.id);
  return null;
});

ruta("GET", "/clientes/:id/inicio", (ctx, p) => {
  const c = accesoCliente(ctx, p.id);
  const ps = piezasDelMes(c.id);
  const pendientes = ps.filter((x) => x.estado === "LISTO_REVISION" && paraCliente(x)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  // Figma: «Próxima publicación» es la siguiente pieza que espera la revisión del cliente.
  const proxima = pendientes.find((x) => x.fecha >= D.HOY.slice(0, 10));
  const abiertos = E.tickets.filter((t) => !["RESUELTO", "CERRADO"].includes(t.estado));
  const r: S<"InicioCliente"> = {
    periodo: D.PERIODO,
    indicadores: {
      serviciosActivos: serviciosDe(c.id).length,
      porAprobar: pendientes.length + E.entregables.filter((e) => e.clienteId === c.id && e.estado === "LISTO_REVISION").length,
      ticketsAbiertos: abiertos.length, ideasPorElegir: 0,
      requerimientosPendientes: E.requerimientos.filter((r) => r.clienteId === c.id && pendienteParaCliente(r.estado)).length,
    },
    plan: fichaDe(c.id).plan,
    cuenta: {
      nombre: c.nombre,
      contactoPrincipal: persona(c.contactoPrincipalId),
      responsable: persona(c.accountManagerId === undefined ? E.usuarios[2].id : c.accountManagerId),
      driveUrl: fichaDe(c.id).driveUrl ?? null,
      enlaceCosmiq: enlaceCosmiqDe(serviciosDe(c.id)),
    },
    avisoPago: avisoPago(ctx, c),
    marca: serviciosDe(c.id).some((s) => SERVICIOS_DE_MARCA.includes(s.codigo))
      ? (() => {
          const f = fichaDe(c.id);
          return { mensajeCentral: f.marca.mensajeCentral ?? null, campanaActual: f.marca.campanaActual ?? null, descripcion: f.marca.descripcion ?? null, tono: f.tono.etiquetas ?? [], publico: f.publico.descripcion ?? null };
        })()
      : null,
    avisos: avisosVisibles(c),
    actividad: actividadReciente(c.id),
    avanceMes: progreso(ps, cuotaMensual(c.id)),
    pendientes: pendientes.map((x) => resumenPieza(ctx, x)),
    servicios: ordenados(serviciosDe(c.id)).map((s) => {
      const cat = servicioDeCatalogo(s.codigo)!;
      return { codigo: s.codigo, nombre: cat.nombre, titulo: tituloDe(s), servicioContratadoId: s.id, cantidadMensual: cantidadDe(s), unidad: cat.unidad, estado: s.estado, avance: avanceDe(s), responsable: persona(s.responsableId ?? null), siguientePaso: s.siguientePaso || null };
    }),
    proximaPublicacion: proxima ? { id: proxima.id, titulo: proxima.titulo, fechaProgramada: iso(proxima.fecha) } : null,
    ticketsAbiertos: abiertos.map((t) => ({ id: t.id, codigo: `#${t.numero}`, asunto: t.asunto, estado: t.estado as S<"EstadoTicket"> })),
  };
  return r;
});

// Servicios
ruta("GET", "/clientes/:id/servicios", (ctx, p) => {
  const c = accesoCliente(ctx, p.id);
  // Solo lo contratado (reunión 12 oct): lo que no se contrató no aparece.
  const mio = deMisProyectos(ctx);
  const r: S<"ServiciosCliente"> = { periodo: D.PERIODO, plan: fichaDe(c.id).plan, resumenMes: progreso(piezasDelMes(c.id), cuotaMensual(c.id)), servicios: ordenados(serviciosDe(c.id).filter((s) => mio(s.id, c.id))).map((s) => servicioVista(s)) };
  return r;
});
ruta("GET", "/clientes/:id/plan/contrato", (ctx, p) => {
  accesoCliente(ctx, p.id, true);
  return { url: "/muestras/contrato-demo.pdf", metodo: "GET", expiraEn: new Date(Date.now() + 900_000).toISOString() };
});

// Piezas
ruta("GET", "/clientes/:id/piezas", (ctx, p, q) => {
  const c = accesoCliente(ctx, p.id);
  const mio = deMisProyectos(ctx);
  const todas = piezasDe(c.id).filter((x) => (ctx.esEquipo || paraCliente(x)) && mio(x.servicioId, c.id));
  let ps = todas;
  const estados = q.getAll("estado").flatMap((e) => e.split(","));
  if (estados.length) ps = ps.filter((x) => estados.includes(estadoVisible(ctx, x.estado)));
  if (q.get("tipo")) ps = ps.filter((x) => x.tipo === q.get("tipo"));
  if (q.get("canal")) ps = ps.filter((x) => x.canal === q.get("canal"));
  if (q.get("periodo")) ps = ps.filter((x) => x.fecha.startsWith(q.get("periodo")!));
  if (q.get("q")) {
    const t = q.get("q")!.toLowerCase();
    ps = ps.filter((x) => x.titulo.toLowerCase().includes(t));
  }
  ps = [...ps].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const conteos: Record<string, number> = {};
  todas.forEach((x) => {
    const e = estadoVisible(ctx, x.estado);
    conteos[e] = (conteos[e] ?? 0) + 1;
  });
  return { datos: ps.map((x) => resumenPieza(ctx, x)), paginacion: { siguienteCursor: null, total: ps.length }, conteos };
});

function buscarPieza(ctx: Ctx, id: string) {
  const p = E.piezas.find((x) => x.id === id);
  if (!p || (!ctx.esEquipo && !paraCliente(p))) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  accesoCliente(ctx, p.clienteId);
  if (!deMisProyectos(ctx)(p.servicioId, p.clienteId)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  return p;
}

ruta("GET", "/piezas/:id", (ctx, p) => piezaCompleta(ctx, buscarPieza(ctx, p.id)));
ruta("GET", "/piezas/:id/versiones", (ctx, p) => {
  const pieza = buscarPieza(ctx, p.id);
  const vs = (ctx.esEquipo ? pieza.versiones : pieza.versiones.filter((v) => v.enviadaEn)).map((v) => versionVista(ctx, pieza, v));
  return vs.reverse();
});
ruta("GET", "/piezas/:id/comentarios", (ctx, p) => {
  buscarPieza(ctx, p.id);
  const cs = E.comentarios.filter((c) => c.piezaId === p.id && (ctx.esEquipo || !c.interno));
  return {
    datos: cs.map((c) => {
      const u = E.usuarios.find((x) => x.id === c.autorId)!;
      return { id: c.id, version: c.version, autor: { id: u.id, nombre: u.tipo === "EQUIPO" ? `${u.nombre} · Inoo` : u.nombre, tipo: u.tipo }, texto: c.texto, interno: c.interno, creadoEn: c.creadoEn };
    }),
    paginacion: { siguienteCursor: null },
  };
});
ruta("POST", "/piezas/:id/comentarios", async (ctx, p, _q, req) => {
  const pieza = buscarPieza(ctx, p.id);
  const b = await cuerpo<{ texto?: string; interno?: boolean }>(req);
  if (!b.texto?.trim()) throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, [{ campo: "texto", mensaje: "Escribe un comentario" }]);
  const c = { id: nuevoId(6), piezaId: pieza.id, version: pieza.versionCliente ?? 1, autorId: ctx.usuario.id, texto: b.texto.trim(), interno: ctx.esEquipo && !!b.interno, creadoEn: new Date().toISOString() };
  E.comentarios.push(c);
  emitir("comentario.creado", pieza.clienteId, { piezaId: pieza.id, comentarioId: c.id, interno: c.interno, autorTipo: ctx.usuario.tipo });
  return { __status: 201, id: c.id, version: c.version, autor: { id: ctx.usuario.id, nombre: ctx.usuario.nombre, tipo: ctx.usuario.tipo }, texto: c.texto, interno: c.interno, creadoEn: c.creadoEn };
});
ruta("GET", "/piezas/:id/descarga", (ctx, p) => {
  buscarPieza(ctx, p.id);
  return { url: "/muestras/serum.jpg", metodo: "GET", expiraEn: new Date(Date.now() + 900_000).toISOString() };
});

async function decidir(ctx: Ctx, id: string, req: Request, a: "APROBADO_CLIENTE" | "CAMBIOS_SOLICITADOS") {
  const pieza = buscarPieza(ctx, id);
  const b = await cuerpo<{ version?: number; comentario?: string }>(req);
  const rol = rolEn(ctx, pieza.clienteId);
  if (!ctx.esEquipo && rol !== "ADMIN_CLIENTE" && rol !== "APROBADOR") throw new ErrorApi(403, "SIN_PERMISO", "Tu rol no permite aprobar piezas");
  if (typeof b.version !== "number") throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, [{ campo: "version", mensaje: "Indica la versión que revisaste" }]);
  if (b.version !== pieza.versionCliente) {
    throw new ErrorApi(409, "VERSION_DESACTUALIZADA", "La pieza cambió mientras la revisabas", `Estás aprobando la versión ${b.version} pero la vigente es la ${pieza.versionCliente}.`);
  }
  if (pieza.estado !== "LISTO_REVISION") throw new ErrorApi(409, "TRANSICION_INVALIDA", "Esta pieza ya no está esperando tu revisión");
  if (a === "CAMBIOS_SOLICITADOS" && !b.comentario?.trim()) {
    throw new ErrorApi(422, "COMENTARIO_REQUERIDO", "Cuéntanos qué debemos ajustar", undefined, [{ campo: "comentario", mensaje: "Para pedir cambios, indica qué te gustaría modificar." }]);
  }
  pieza.estado = a;
  pieza.notaEstado = a === "APROBADO_CLIENTE" ? "Lista para programar" : "Ajustes antes de volver a revisión";
  const v = pieza.versiones.find((x) => x.numero === pieza.versionCliente)!;
  v.decision = { estado: a, usuarioId: ctx.usuario.id, fecha: new Date().toISOString(), comentario: b.comentario?.trim() || null };
  if (b.comentario?.trim()) E.comentarios.push({ id: nuevoId(6), piezaId: pieza.id, version: v.numero, autorId: ctx.usuario.id, texto: b.comentario.trim(), interno: false, creadoEn: new Date().toISOString() });
  registrarEventoPieza(pieza, "LISTO_REVISION", a, ctx, b.comentario?.trim() || null);
  const evento = a === "APROBADO_CLIENTE" ? "pieza.aprobada" : "pieza.cambios_solicitados";
  const hecho = a === "APROBADO_CLIENTE" ? `aprobó «${pieza.titulo}» (versión ${v.numero})` : `pidió cambios en «${pieza.titulo}»`;
  registrarCorreo(ctx.usuario.email, a === "APROBADO_CLIENTE" ? `Aprobaste «${pieza.titulo}»` : `Recibimos tus cambios para «${pieza.titulo}»`, evento);
  registrarCorreo(E.usuarios[2].email, `${ctx.usuario.nombre} ${hecho}`, evento);
  return piezaCompleta(ctx, pieza);
}
ruta("POST", "/piezas/:id/aprobar", (ctx, p, _q, req) => decidir(ctx, p.id, req, "APROBADO_CLIENTE"));
ruta("POST", "/piezas/:id/solicitar-cambios", (ctx, p, _q, req) => decidir(ctx, p.id, req, "CAMBIOS_SOLICITADOS"));

const NOTA_ESTADO: Record<D.Estado, string> = {
  BORRADOR: "Revisión interna pendiente",
  EN_REVISION_INTERNA: "En revisión del equipo",
  LISTO_REVISION: "Esperando al cliente",
  APROBADO_CLIENTE: "Lista para programar",
  CAMBIOS_SOLICITADOS: "Ajustes antes de volver a revisión",
  PUBLICADO: "Publicada",
};

const TRANSICIONES: Record<string, D.Estado[]> = {
  BORRADOR: ["EN_REVISION_INTERNA"],
  EN_REVISION_INTERNA: ["BORRADOR", "LISTO_REVISION"],
  LISTO_REVISION: ["APROBADO_CLIENTE", "CAMBIOS_SOLICITADOS", "EN_REVISION_INTERNA"],
  CAMBIOS_SOLICITADOS: ["EN_REVISION_INTERNA"],
  APROBADO_CLIENTE: ["EN_REVISION_INTERNA", "PUBLICADO"],
  PUBLICADO: [],
};
ruta("POST", "/piezas/:id/transiciones", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const pieza = buscarPieza(ctx, p.id);
  const b = await cuerpo<{ aEstado?: D.Estado; comentario?: string }>(req);
  const aprobarBlog = esBlog(pieza) && pieza.estado === "EN_REVISION_INTERNA" && b.aEstado === "APROBADO_CLIENTE";
  if (!b.aEstado || (!TRANSICIONES[pieza.estado].includes(b.aEstado) && !aprobarBlog)) {
    throw new ErrorApi(409, "TRANSICION_INVALIDA", `No se puede pasar de ${pieza.estado} a ${b.aEstado}`);
  }
  if (esBlog(pieza) && b.aEstado === "LISTO_REVISION") throw new ErrorApi(409, "BLOG_SIN_CLIENTE", "Los blogs no pasan por la revisión del cliente", "Apruébalo desde la revisión interna.");
  if (aprobarBlog) pieza.versionCliente = pieza.versionActual;
  const de = pieza.estado;
  if (b.aEstado === "LISTO_REVISION") {
    const v = pieza.versiones[pieza.versiones.length - 1];
    v.enviadaEn = new Date().toISOString();
    v.enviadaPorId = ctx.usuario.id;
    pieza.versionCliente = v.numero;
    for (const m of E.miembros.filter((x) => x.clienteId === pieza.clienteId && x.rol !== "LECTOR" && !x.invitacionPendiente)) {
      registrarCorreo(E.usuarios.find((u) => u.id === m.usuarioId)!.email, `«${pieza.titulo}» está lista para tu revisión`, "pieza.lista_revision");
    }
  }
  if (b.aEstado === "APROBADO_CLIENTE" || b.aEstado === "CAMBIOS_SOLICITADOS") {
    // El AM decide en nombre del cliente (APR-01, Fase 1); queda auditado con su usuario.
    const v = pieza.versiones.find((x) => x.numero === pieza.versionCliente);
    if (v) v.decision = { estado: b.aEstado, usuarioId: ctx.usuario.id, fecha: new Date().toISOString(), comentario: b.comentario?.trim() || null };
  }
  pieza.estado = b.aEstado;
  pieza.notaEstado = NOTA_ESTADO[b.aEstado];
  registrarEventoPieza(pieza, de, b.aEstado, ctx, b.comentario?.trim() || null);
  return piezaCompleta(ctx, pieza);
});

// Calendario
ruta("GET", "/clientes/:id/calendario/:periodo", (ctx, p, q) => {
  const c = accesoCliente(ctx, p.id);
  return calendarioVista(ctx, c.id, p.periodo, q.get("servicioContratadoId"));
});

// Plan del mes (kanban del cliente)
const COLUMNAS_TABLERO = [
  { clave: "PLANIFICADO", titulo: "Planificado" },
  { clave: "EN_PRODUCCION", titulo: "En producción" },
  { clave: "POR_REVISAR", titulo: "Por revisar" },
  { clave: "APROBADO", titulo: "Aprobado" },
  { clave: "PUBLICADO", titulo: "Publicado" },
] as const;
type ClaveColumna = (typeof COLUMNAS_TABLERO)[number]["clave"];

/** Misma regla en la base: sin contenido todavía → planificado; con cambios pedidos → en producción, ajustando. */
function columnaDe(estado: D.Estado, versionActual: number): ClaveColumna {
  if (estado === "LISTO_REVISION") return "POR_REVISAR";
  if (estado === "APROBADO_CLIENTE") return "APROBADO";
  if (estado === "PUBLICADO") return "PUBLICADO";
  if (estado === "CAMBIOS_SOLICITADOS") return "EN_PRODUCCION";
  return versionActual === 0 ? "PLANIFICADO" : "EN_PRODUCCION";
}

ruta("GET", "/clientes/:id/tablero", (ctx, p, q) => {
  const c = accesoCliente(ctx, p.id);
  const periodo = q.get("periodo");
  if (!periodo || !/^\d{4}-\d{2}$/.test(periodo)) throw new ErrorApi(422, "VALIDACION", "Indica el mes", undefined, [{ campo: "periodo", mensaje: "Formato AAAA-MM" }]);
  const reg = E.calendarios[`${c.id}:${periodo}`];
  const planAprobado = !reg || reg.estado === "APROBADO_PLAN";
  let ps = planAprobado || ctx.esEquipo ? piezasDe(c.id).filter((x) => x.fecha.startsWith(periodo)) : [];
  if (q.get("servicioContratadoId")) ps = ps.filter((x) => x.servicioId === q.get("servicioContratadoId"));
  ps = [...ps].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const r: S<"Tablero"> = {
    periodo,
    planAprobado,
    porRevisar: ps.filter((x) => x.estado === "LISTO_REVISION").length,
    columnas: COLUMNAS_TABLERO.map((k) => ({
      ...k,
      piezas: ps.filter((x) => columnaDe(x.estado, x.versionActual) === k.clave).map((x) => ({ ...resumenPieza(ctx, x), ajustando: x.estado === "CAMBIOS_SOLICITADOS" })),
    })),
  };
  return r;
});

// Blog
ruta("GET", "/clientes/:id/ideas-blog", (ctx, p) => {
  accesoCliente(ctx, p.id, true);
  // El blog interno es de gestión (16 oct): el equipo operativo no lo ve.
  if (ctx.esEquipo) exigirRol(ctx, p.id, ROLES_GESTION);
  const elegidas = E.ideas.filter((i) => i.estado === "ELEGIDA").length;
  return {
    datos: E.ideas.map((i): S<"IdeaBlog"> => ({ id: i.id, periodo: D.PERIODO, titulo: i.titulo, palabraClave: i.palabraClave, angulo: i.angulo, resumen: null, fuentes: [], estado: i.estado, piezaId: i.estado === "ELEGIDA" ? D.uid(5, 19) : null, decididoEn: null })),
    cupo: { total: 1, elegidas, confirmada: true },
  };
});
ruta("POST", "/clientes/:id/ideas-blog/seleccion", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id, true);
  exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<{ ideaIds?: string[] }>(req);
  const ids = b.ideaIds ?? [];
  if (ids.length !== 1) throw new ErrorApi(422, "CUPO_EXCEDIDO", "Elige 1 idea", "Tu plan incluye 1 idea por desarrollar este mes.");
  if (!E.ideas.some((i) => i.id === ids[0])) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa idea");
  E.ideas.forEach((i) => (i.estado = ids.includes(i.id) ? "ELEGIDA" : "PROPUESTA"));
  const elegida = E.ideas.find((i) => i.estado === "ELEGIDA")!;
  const pz = E.piezas.find((x) => x.id === D.uid(5, 19));
  if (pz) pz.titulo = elegida.titulo;
  emitir("idea_blog.elegida", p.id, { ideaId: elegida.id, piezaId: pz?.id ?? null, usuarioId: ctx.usuario.id });
  return { datos: E.ideas, cupo: { total: 1, elegidas: 1, confirmada: true } };
});

// Brief y archivos
const briefVista = (): S<"Brief"> => ({
  id: D.uid(14, 1),
  periodo: E.brief.periodo,
  estado: E.brief.estado,
  objetivoComunicacion: E.brief.objetivoComunicacion,
  consideraciones: E.brief.consideraciones,
  archivos: E.brief.archivos.map(
    (a) =>
      ({ id: a.id, nombre: a.nombre, mime: a.mime, bytes: a.bytes, estado: a.estado ?? (E.brief.estado === "BORRADOR" ? "SUBIDO" : "DISPONIBLE"), uso: "BRIEF", origen: "CLIENTE", creadoEn: "2026-10-04T15:00:00Z" }) as unknown as S<"Archivo">,
  ),
  referencias: E.referencias.filter((r) => r.briefPeriodo === E.brief.periodo).map(referenciaVista),
  enviadoPor: E.brief.estado === "BORRADOR" ? null : persona(E.usuarios[0].id),
  enviadoEn: E.brief.enviadoEn ?? null,
  confirmadoEn: E.brief.confirmadoEn ?? null,
  actualizadoEn: "2026-10-05T15:00:00Z",
});
ruta("GET", "/clientes/:id/briefs/:periodo", (ctx, p) => {
  accesoCliente(ctx, p.id);
  return briefVista();
});
ruta("PUT", "/clientes/:id/briefs/:periodo", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id);
  exigirRol(ctx, p.id, ["EQUIPO", "ADMIN_CLIENTE", "APROBADOR"]);
  if (E.brief.estado !== "BORRADOR") throw new ErrorApi(409, "BRIEF_ENVIADO", "El brief ya se envió al equipo");
  const b = await cuerpo<{ objetivoComunicacion?: string; consideraciones?: string }>(req);
  E.brief.objetivoComunicacion = b.objetivoComunicacion ?? E.brief.objetivoComunicacion;
  E.brief.consideraciones = b.consideraciones ?? E.brief.consideraciones;
  return briefVista();
});
ruta("POST", "/clientes/:id/archivos", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id);
  const b = await cuerpo<{ nombre?: string; mime?: string; bytes?: number; uso?: string; declaraDerechos?: boolean }>(req);
  if (b.uso !== "ADJUNTO_TICKET") exigirRol(ctx, p.id, ["EQUIPO", "ADMIN_CLIENTE", "APROBADOR"]);
  const limite = b.uso === "ADJUNTO_TICKET" ? 10 : 100;
  if (!b.nombre || !b.mime || typeof b.bytes !== "number") throw new ErrorApi(422, "VALIDACION", "Faltan datos del archivo");
  if (b.bytes > limite * 1024 * 1024) throw new ErrorApi(413, "ARCHIVO_DEMASIADO_GRANDE", `El archivo supera ${limite} MB`);
  if (!MIME_ARCHIVO.test(b.mime)) throw new ErrorApi(415, "TIPO_NO_PERMITIDO", "Formato no admitido");
  const id = nuevoId(10);
  E.archivosCliente.push({ id, clienteId: p.id });
  const tipo = b.mime.startsWith("image") ? "Foto" : b.mime.startsWith("video") ? "Video" : "Documento";
  if (b.uso === "BIBLIOTECA") {
    if (b.declaraDerechos !== true) throw new ErrorApi(422, "DERECHOS_REQUERIDOS", "Declara que tienes los derechos de uso del archivo", undefined, [{ campo: "declaraDerechos", mensaje: "Obligatorio para la biblioteca" }]);
    E.biblioteca.push({ id, clienteId: p.id, nombre: b.nombre, mime: b.mime, bytes: b.bytes, categoria: null, etiquetas: [], estado: "PENDIENTE_SUBIDA", creadoEn: new Date().toISOString() });
  } else if (b.uso === undefined || b.uso === "BRIEF") E.brief.archivos.push({ id, nombre: b.nombre, mime: b.mime, bytes: b.bytes, tipo, estado: "PENDIENTE_SUBIDA" });
  return {
    __status: 201,
    archivo: { id, nombre: b.nombre, mime: b.mime, bytes: b.bytes, estado: "PENDIENTE_SUBIDA", uso: b.uso ?? "BRIEF" },
    // En el entorno local la "URL prefirmada" apunta a este mismo mock; con MinIO apunta al bucket.
    subida: { url: `/api/v1/__pruebas/subidas/${id}`, metodo: "PUT", headers: { "Content-Type": b.mime }, expiraEn: new Date(Date.now() + 900_000).toISOString() },
  };
});
ruta("POST", "/archivos/:id/confirmar", (ctx, p) => {
  const a = E.brief.archivos.find((x) => x.id === p.id);
  if (a) a.estado = "SUBIDO";
  // Los archivos de la biblioteca ya llevan la declaración de derechos al iniciar la subida.
  const b = E.biblioteca.find((x) => x.id === p.id);
  if (b) {
    b.estado = "DISPONIBLE";
    emitir("archivo.subido", b.clienteId, { archivoId: b.id, uso: "BIBLIOTECA", usuarioId: ctx.usuario.id });
  }
  const x = a ?? b;
  return { id: p.id, estado: b ? "DISPONIBLE" : "SUBIDO", nombre: x?.nombre ?? "adjunto", mime: x?.mime ?? "application/octet-stream", bytes: x?.bytes ?? 0 };
});
ruta("DELETE", "/archivos/:id", (ctx, p) => {
  const b = E.biblioteca.find((x) => x.id === p.id);
  if (b) {
    accesoCliente(ctx, b.clienteId);
    exigirRol(ctx, b.clienteId, ["EQUIPO", "ADMIN_CLIENTE"]);
    b.estado = "ELIMINADO";
    return null;
  }
  E.brief.archivos = E.brief.archivos.filter((a) => a.id !== p.id);
  return null;
});
ruta("POST", "/clientes/:id/briefs/:periodo/enviar", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id);
  exigirRol(ctx, p.id, ["ADMIN_CLIENTE", "APROBADOR"]);
  const b = await cuerpo<{ declaraDerechos?: boolean }>(req);
  if (b.declaraDerechos !== true) {
    throw new ErrorApi(422, "DERECHOS_REQUERIDOS", "Obligatorio: marca la casilla para enviar el brief.", undefined, [{ campo: "declaraDerechos", mensaje: "Obligatorio: marca la casilla para enviar el brief." }]);
  }
  if (E.brief.estado !== "BORRADOR") throw new ErrorApi(409, "BRIEF_ENVIADO", "El brief ya se envió al equipo");
  E.brief.estado = "ENVIADO";
  E.brief.enviadoEn = new Date().toISOString();
  E.brief.archivos.forEach((a) => (a.estado = "DISPONIBLE"));
  emitir("brief.enviado", p.id, { periodo: p.periodo, usuarioId: ctx.usuario.id, archivoIds: E.brief.archivos.map((a) => a.id) });
  registrarCorreo(E.usuarios[2].email, `${ctx.usuario.nombre} envió el brief de ${p.periodo}`, "brief.enviado");
  return briefVista();
});

ruta("POST", "/clientes/:id/briefs/:periodo/referencias", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id);
  exigirRol(ctx, p.id, ["EQUIPO", "ADMIN_CLIENTE", "APROBADOR"]);
  if (!ctx.esEquipo && E.brief.periodo === p.periodo && E.brief.estado !== "BORRADOR") throw new ErrorApi(409, "BRIEF_ENVIADO", "El brief ya se envió al equipo");
  return nuevaReferencia(req, p.periodo);
});
// ───────────────────────────────────────────── requerimientos de la agencia al cliente (reunión 12 oct)

function requerimientoVista(r: D.RequerimientoDemo): S<"Requerimiento"> {
  const sc = E.servicios.find((x) => x.id === r.servicioContratadoId)!;
  const pl = plantillaRequerimiento(r.plantillaCodigo);
  const hasta = pendienteParaCliente(r.estado) ? D.HOY : r.enviadoEn ?? D.HOY;
  return {
    id: r.id, servicioContratadoId: r.servicioContratadoId, servicioTitulo: tituloDe(sc), plantillaCodigo: r.plantillaCodigo, titulo: r.titulo,
    descripcion: pl?.descripcion ?? null, mensaje: r.mensaje, estado: r.estado, emitidoEn: r.emitidoEn, fechaLimite: r.fechaLimite,
    diasAtraso: diasAtraso(r.fechaLimite, hasta, noHabiles()), diasParaVencer: diasParaVencer(r.fechaLimite, D.HOY, noHabiles()),
    diasCorridos: r.diasCorridos, campos: r.campos ?? pl?.campos ?? [], respuestas: r.respuestas,
    notaEquipo: r.notaEquipo, enviadoEn: r.enviadoEn, enviadoPor: firmaCliente(r.enviadoPorId), revisadoEn: r.revisadoEn, creadoPor: persona(r.creadoPorId),
    enlace: r.enlaceToken && r.enlaceVenceEn ? { url: urlFormularioPublico(r.enlaceToken), venceEn: r.enlaceVenceEn, vigente: r.enlaceVenceEn > D.HOY } : null,
    enviadoPorEnlace: r.respondidoPorNombre ?? null,
    editadoEn: r.editadoEn ?? null, editadoPor: r.editadoPorNombre ?? null,
  };
}
/** 18 nov: corregir lo ya enviado. El cliente (o el enlace) lo vuelve a «por revisar»; el equipo no cambia el estado. */
function corregirReqMock(r: D.RequerimientoDemo, respuestas: Record<string, unknown>, nombre: string, esEquipo: boolean) {
  const campos = r.campos ?? plantillaRequerimiento(r.plantillaCodigo)?.campos ?? [];
  const errores = validarRespuestas(campos, respuestas, true);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Completa los campos obligatorios", undefined, errores);
  Object.assign(r, { respuestas: soloVisibles(campos, respuestas), editadoEn: new Date().toISOString(), editadoPorNombre: nombre });
  if (!esEquipo) Object.assign(r, { estado: "ENVIADO", revisadoEn: null });
}

function buscarRequerimiento(ctx: Ctx, id: string) {
  const r = E.requerimientos.find((x) => x.id === id);
  if (!r) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese requerimiento");
  accesoCliente(ctx, r.clienteId);
  if (!deMisProyectos(ctx)(r.servicioContratadoId, r.clienteId)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese requerimiento");
  return r;
}

/**
 * Corre el cronograma del servicio por el atraso que aún no se aplicó (días hábiles después de la fecha
 * límite hasta `hasta`). Solo mueve etapas sin completar. Devuelve cuántos días corrió.
 */
function aplicarAtraso(r: D.RequerimientoDemo, hasta: string) {
  const dias = noHabiles();
  const delta = diasAtraso(r.fechaLimite, hasta, dias) - r.diasCorridos;
  if (delta <= 0) return 0;
  for (const e of E.etapas.filter((x) => x.servicioContratadoId === r.servicioContratadoId && x.estado !== "COMPLETADO")) {
    e.fechaInicio = correrFecha(e.fechaInicio, delta, dias);
    e.fechaEstimada = correrFecha(e.fechaEstimada, delta, dias);
    e.diasCorridosCliente = (e.diasCorridosCliente ?? 0) + delta;
    e.causaAtraso ??= "CLIENTE";
  }
  r.diasCorridos += delta;
  return delta;
}

ruta("GET", "/formularios/ingreso-cliente", (ctx) => {
  soloEquipo(ctx);
  return { campos: CAMPOS_INGRESO };
});

ruta("GET", "/plantillas-requerimiento", (ctx) => {
  soloEquipo(ctx);
  return { datos: PLANTILLAS_REQUERIMIENTO.map((p): S<"PlantillaRequerimiento"> => ({ ...p })) };
});

ruta("GET", "/clientes/:id/requerimientos", (ctx, p, q) => {
  const c = accesoCliente(ctx, p.id);
  const sc = q.get("servicioContratadoId");
  const mio = deMisProyectos(ctx);
  const xs = E.requerimientos.filter((r) => r.clienteId === c.id && (!sc || r.servicioContratadoId === sc) && mio(r.servicioContratadoId, c.id)).map(requerimientoVista);
  const abiertos = xs.filter((r) => pendienteParaCliente(r.estado)).sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite));
  const resto = xs.filter((r) => !pendienteParaCliente(r.estado)).sort((a, b) => b.emitidoEn.localeCompare(a.emitidoEn));
  return { datos: [...abiertos, ...resto], pendientes: abiertos.length, atrasados: abiertos.filter((r) => r.diasAtraso > 0).length };
});

ruta("POST", "/clientes/:id/requerimientos", async (ctx, p, _q, req) => {
  const c = accesoCliente(ctx, p.id);
  soloEquipo(ctx);
  const b = await cuerpo<Partial<S<"RequerimientoEntrada">>>(req);
  const pl = b.plantillaCodigo ? plantillaRequerimiento(b.plantillaCodigo) : undefined;
  const sc = E.servicios.find((x) => x.id === b.servicioContratadoId && x.clienteId === c.id);
  const errores: { campo: string; mensaje: string }[] = [];
  if (!pl) errores.push({ campo: "plantillaCodigo", mensaje: "Elige qué le pedimos al cliente" });
  if (!sc) errores.push({ campo: "servicioContratadoId", mensaje: "Elige un servicio contratado de este cliente" });
  if (pl && sc && !plantillaAplica(pl.servicios, sc.codigo)) errores.push({ campo: "plantillaCodigo", mensaje: "Esta plantilla no aplica a ese servicio" });
  if (b.diasHabiles !== undefined && !(Number.isInteger(b.diasHabiles) && b.diasHabiles >= 1 && b.diasHabiles <= 30)) errores.push({ campo: "diasHabiles", mensaje: "Entre 1 y 30 días hábiles" });
  if (b.titulo !== undefined && b.titulo.trim().length < 3) errores.push({ campo: "titulo", mensaje: "Al menos 3 caracteres" });
  // 20 nov: preguntas editadas antes de enviarlo (si no vienen, las de la plantilla).
  const preguntas = (b as { campos?: unknown }).campos === undefined ? null : prepararPreguntas((b as { campos?: unknown }).campos);
  if (preguntas) errores.push(...preguntas.errores);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const nuevo = pedirAlCliente(ctx, sc!, pl!.codigo, b.titulo, b.mensaje, b.diasHabiles);
  if (preguntas) nuevo.campos = preguntas.campos;
  return { __status: 201, ...requerimientoVista(nuevo) };
});

/** Crea un requerimiento para el cliente: a mano, al contratar (los de la plantilla) o desde una reunión. */
function pedirAlCliente(ctx: Ctx, sc: D.ServicioContratadoDemo, codigo: string, titulo?: string | null, mensaje?: string | null, dias?: number): D.RequerimientoDemo {
  const pl = plantillaRequerimiento(codigo)!;
  const emitidoEn = D.HOY;
  const r: D.RequerimientoDemo = {
    id: nuevoId(19), servicioContratadoId: sc.id, clienteId: sc.clienteId, plantillaCodigo: pl.codigo, titulo: titulo?.trim() || pl.nombre, mensaje: mensaje?.trim() || null,
    respuestas: {}, estado: "PENDIENTE", emitidoEn, fechaLimite: fechaLimite(emitidoEn, dias ?? pl.diasHabiles, noHabiles()), diasCorridos: 0, notaEquipo: null,
    enviadoEn: null, enviadoPorId: null, revisadoEn: null, creadoPorId: ctx.usuario.id,
  };
  E.requerimientos.push(r);
  emitir("requerimiento.creado", sc.clienteId, { requerimientoId: r.id, servicioContratadoId: sc.id, fechaLimite: r.fechaLimite, usuarioId: ctx.usuario.id });
  registrarCorreo(E.usuarios[0].email, `Te pedimos: ${r.titulo} (hasta el ${fechaCorta(r.fechaLimite)})`, "requerimiento.creado");
  return r;
}

ruta("GET", "/requerimientos/:id", (ctx, p) => requerimientoVista(buscarRequerimiento(ctx, p.id)));

const comentarioRespuestaMock = (c: Estado["comentariosRespuesta"][number]): S<"ComentarioRespuesta"> => {
  const u = E.usuarios.find((x) => x.id === c.autorId);
  return { id: c.id, campo: c.campo, texto: c.texto, creadoEn: c.creadoEn, autor: { id: c.autorId, nombre: u?.nombre ?? "" }, delEquipo: u?.tipo !== "CLIENTE" };
};
ruta("GET", "/requerimientos/:id/comentarios", (ctx, p) => {
  const r = buscarRequerimiento(ctx, p.id);
  return { datos: E.comentariosRespuesta.filter((c) => c.requerimientoId === r.id).map(comentarioRespuestaMock) };
});
ruta("POST", "/requerimientos/:id/comentarios", async (ctx, p, _q, req) => {
  const r = buscarRequerimiento(ctx, p.id);
  exigirRol(ctx, r.clienteId, ["EQUIPO", "ADMIN_CLIENTE", "APROBADOR"]);
  const b = await cuerpo<{ campo?: unknown; texto?: unknown }>(req);
  const texto = typeof b.texto === "string" ? b.texto.trim() : "";
  const campos = requerimientoVista(r).campos;
  const errores: { campo: string; mensaje: string }[] = [];
  if (typeof b.campo !== "string" || !campos.some((c) => c.clave === b.campo)) errores.push({ campo: "campo", mensaje: "Esa pregunta no está en el formulario" });
  if (texto.length < 2 || texto.length > 2000) errores.push({ campo: "texto", mensaje: "Escribe tu comentario (hasta 2000 caracteres)" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const c = { id: nuevoId(73), requerimientoId: r.id, campo: b.campo as string, texto, creadoEn: new Date().toISOString(), autorId: ctx.usuario.id };
  E.comentariosRespuesta.push(c);
  emitir("requerimiento.comentado", r.clienteId, { requerimientoId: r.id, campo: c.campo, usuarioId: ctx.usuario.id });
  return { __status: 201, ...comentarioRespuestaMock(c) };
});

ruta("PUT", "/requerimientos/:id/respuesta", async (ctx, p, _q, req) => {
  const r = buscarRequerimiento(ctx, p.id);
  const b = await cuerpo<{ respuestas?: Record<string, unknown>; enviar?: boolean; corregir?: boolean }>(req);
  if (b.corregir === true) {
    if (pendienteParaCliente(r.estado)) throw new ErrorApi(409, "REQUERIMIENTO_SIN_ENVIAR", "Todavía no se envió", "Respóndelo y envíalo como siempre.");
    if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Lo corrige una persona");
    if (!ctx.esEquipo) exigirRol(ctx, r.clienteId, ["ADMIN_CLIENTE", "APROBADOR"]);
    corregirReqMock(r, b.respuestas && typeof b.respuestas === "object" && !Array.isArray(b.respuestas) ? b.respuestas : {}, ctx.enNombreDe ? `${ctx.usuario.nombre} (Inoo), en nombre del cliente` : ctx.usuario.nombre, ctx.esEquipo);
    return requerimientoVista(r);
  }
  if (ctx.esEquipo) throw new ErrorApi(403, "SIN_PERMISO", "Solo el cliente responde sus requerimientos");
  exigirRol(ctx, r.clienteId, ["ADMIN_CLIENTE", "APROBADOR"]);
  if (!pendienteParaCliente(r.estado)) throw new ErrorApi(409, "REQUERIMIENTO_ENVIADO", "Ya enviaste este requerimiento", "Para cambiar algo, usa «Editar respuestas».");
  const respuestas = b.respuestas && typeof b.respuestas === "object" && !Array.isArray(b.respuestas) ? b.respuestas : {};
  const campos = r.campos ?? plantillaRequerimiento(r.plantillaCodigo)?.campos ?? [];
  const errores = validarRespuestas(campos, respuestas, b.enviar === true);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", b.enviar ? "Completa los campos obligatorios" : "Revisa los campos marcados", undefined, errores);
  r.respuestas = soloVisibles(campos, respuestas);
  if (b.enviar) {
    r.estado = "ENVIADO";
    r.enviadoEn = D.HOY;
    r.enviadoPorId = ctx.usuario.id;
    const corridos = aplicarAtraso(r, D.HOY);
    emitir("requerimiento.enviado", r.clienteId, { requerimientoId: r.id, diasAtraso: diasAtraso(r.fechaLimite, D.HOY, noHabiles()), diasCorridos: corridos, usuarioId: ctx.usuario.id });
    registrarCorreo(E.usuarios[2].email, `${ctx.usuario.nombre} envió «${r.titulo}»`, "requerimiento.enviado");
  }
  return requerimientoVista(r);
});

// Enlace para responder sin cuenta del portal (26 oct): lo crea el equipo, vence y se puede revocar o reemplazar.
ruta("POST", "/requerimientos/:id/enlace", async (ctx, p, _q, req) => {
  const r = buscarRequerimiento(ctx, p.id);
  soloEquipo(ctx);
  const b = await cuerpo<{ diasVigencia?: number }>(req);
  const dias = b.diasVigencia ?? ENLACE_FORMULARIO.diasDefecto;
  if (!Number.isInteger(dias) || dias < 1 || dias > ENLACE_FORMULARIO.diasMax) {
    throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "diasVigencia", mensaje: `Entre 1 y ${ENLACE_FORMULARIO.diasMax} días` }]);
  }
  r.enlaceToken = nuevoToken();
  r.enlaceVenceEn = new Date(Date.parse(D.HOY) + dias * 86_400_000).toISOString();
  return requerimientoVista(r);
});

ruta("DELETE", "/requerimientos/:id/enlace", (ctx, p) => {
  const r = buscarRequerimiento(ctx, p.id);
  soloEquipo(ctx);
  r.enlaceToken = null;
  r.enlaceVenceEn = null;
  return requerimientoVista(r);
});

/** /publico/formularios/{token}[/respuesta | /archivos | /archivos/{id}/confirmar], sin sesión (ver src/servidor/api.ts). */
async function formularioPublicoMock(req: Request, token: string, resto: string): Promise<Response> {
  const r = E.requerimientos.find((x) => x.enlaceToken === token);
  if (!r) throw new ErrorApi(404, "ENLACE_NO_VALIDO", "Este enlace no funciona", "Puede que lo hayan reemplazado. Pide uno nuevo a tu equipo Inoo.");
  if (r.enlaceVenceEn && r.enlaceVenceEn <= D.HOY) throw new ErrorApi(410, "ENLACE_VENCIDO", "Este enlace venció", "Pide uno nuevo a tu equipo Inoo.");
  const campos = r.campos ?? plantillaRequerimiento(r.plantillaCodigo)?.campos ?? [];
  const sc = E.servicios.find((x) => x.id === r.servicioContratadoId)!;
  const vista = (): S<"FormularioPublico"> => ({
    titulo: r.titulo, descripcion: plantillaRequerimiento(r.plantillaCodigo)?.descripcion ?? null, mensaje: r.mensaje, clienteNombre: E.clientes.find((c) => c.id === r.clienteId)!.nombre,
    servicioTitulo: tituloDe(sc), campos, respuestas: r.respuestas, estado: r.estado, notaEquipo: r.notaEquipo, fechaLimite: r.fechaLimite, venceEn: r.enlaceVenceEn!,
    editadoEn: r.editadoEn ?? null,
  });
  const cabeceras = { "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" };
  if (req.method === "GET" && resto === "") return Response.json(vista(), { headers: cabeceras });
  if (req.method === "PUT" && resto === "/respuesta") {
    const b = await cuerpo<{ respuestas?: Record<string, unknown>; enviar?: boolean; nombre?: string; corregir?: boolean }>(req);
    if (b.corregir === true && !pendienteParaCliente(r.estado)) {
      const errores = validarNombreEnlace(b.nombre);
      if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
      corregirReqMock(r, b.respuestas && typeof b.respuestas === "object" && !Array.isArray(b.respuestas) ? b.respuestas : {}, b.nombre!.trim(), false);
      return Response.json(vista(), { headers: cabeceras });
    }
    if (!pendienteParaCliente(r.estado)) throw new ErrorApi(409, "REQUERIMIENTO_ENVIADO", "Este formulario ya se envió", "Para cambiar algo, usa «Editar respuestas».");
    const respuestas = b.respuestas && typeof b.respuestas === "object" && !Array.isArray(b.respuestas) ? b.respuestas : {};
    const errores = [...validarRespuestas(campos, respuestas, b.enviar === true), ...(b.enviar ? validarNombreEnlace(b.nombre) : [])];
    if (errores.length) throw new ErrorApi(422, "VALIDACION", b.enviar ? "Completa los campos obligatorios" : "Revisa los campos marcados", undefined, errores);
    r.respuestas = soloVisibles(campos, respuestas);
    if (b.enviar) {
      const nombre = b.nombre!.trim();
      Object.assign(r, { estado: "ENVIADO", enviadoEn: D.HOY, enviadoPorId: null, respondidoPorNombre: nombre });
      const corridos = aplicarAtraso(r, D.HOY);
      emitir("requerimiento.enviado", r.clienteId, { requerimientoId: r.id, diasAtraso: diasAtraso(r.fechaLimite, D.HOY, noHabiles()), diasCorridos: corridos, usuarioId: null, nombreSinCuenta: nombre });
      registrarCorreo(E.usuarios[2].email, `${nombre} envió «${r.titulo}»`, "requerimiento.enviado");
    }
    return Response.json(vista(), { headers: cabeceras });
  }
  if (req.method === "POST" && resto === "/archivos") {
    const b = await cuerpo<{ nombre?: string; mime?: string; bytes?: number }>(req);
    if (!b.nombre || !b.mime || typeof b.bytes !== "number") throw new ErrorApi(422, "VALIDACION", "Faltan datos del archivo");
    if (b.bytes > 100 * 1024 * 1024) throw new ErrorApi(413, "ARCHIVO_DEMASIADO_GRANDE", "El archivo supera 100 MB");
    if (!MIME_ARCHIVO.test(b.mime)) {
      throw new ErrorApi(415, "TIPO_NO_PERMITIDO", "Formato no admitido", `Sube ${FORMATOS_PERMITIDOS}.`);
    }
    const id = crypto.randomUUID();
    return Response.json({
      archivo: { id, nombre: b.nombre, estado: "PENDIENTE_SUBIDA" },
      subida: { url: `/api/v1/__pruebas/subidas/${id}`, metodo: "PUT", headers: { "Content-Type": b.mime }, expiraEn: new Date(Date.now() + 900_000).toISOString() },
    }, { status: 201, headers: cabeceras });
  }
  const confirmar = req.method === "POST" ? resto.match(/^\/archivos\/([0-9a-f-]{36})\/confirmar$/) : null;
  if (confirmar) return Response.json({ id: confirmar[1], estado: "SUBIDO" }, { headers: cabeceras });
  throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa ruta");
}

ruta("PATCH", "/requerimientos/:id", async (ctx, p, _q, req) => {
  const r = buscarRequerimiento(ctx, p.id);
  soloEquipo(ctx);
  if (r.estado === "APROBADO") throw new ErrorApi(409, "REQUERIMIENTO_APROBADO", "Ya está aprobado: no se cambia");
  const b = await cuerpo<{ titulo?: string; mensaje?: string | null; fechaLimite?: string; campos?: unknown }>(req);
  const errores = validarEdicionRequerimiento(b, D.HOY);
  const preguntas = b.campos === undefined ? null : prepararPreguntas(b.campos);
  if (preguntas) errores.push(...preguntas.errores);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.titulo !== undefined) r.titulo = b.titulo.trim();
  if (b.mensaje !== undefined) r.mensaje = b.mensaje?.trim() || null;
  if (preguntas) r.campos = preguntas.campos;
  if (b.fechaLimite !== undefined) {
    r.fechaLimite = b.fechaLimite;
    // 24 nov: el enlace que ya se mandó vuelve a servir hasta el final del nuevo plazo (igual que el backend real).
    const hasta = new Date(Date.parse(`${b.fechaLimite}T00:00:00-05:00`) + 86_400_000).toISOString();
    if (r.enlaceToken && r.enlaceVenceEn && r.enlaceVenceEn < hasta) r.enlaceVenceEn = hasta;
  }
  return requerimientoVista(r);
});

ruta("DELETE", "/requerimientos/:id", (ctx, p) => {
  const r = buscarRequerimiento(ctx, p.id);
  soloEquipo(ctx);
  if (r.estado !== "PENDIENTE") throw new ErrorApi(409, "REQUERIMIENTO_RESPONDIDO", "El cliente ya lo envió: ya no se anula (puedes aprobarlo u observarlo)");
  E.requerimientos = E.requerimientos.filter((x) => x.id !== r.id);
  return null;
});

ruta("POST", "/requerimientos/:id/revision", async (ctx, p, _q, req) => {
  const r = buscarRequerimiento(ctx, p.id);
  soloEquipo(ctx);
  const b = await cuerpo<{ decision?: string; nota?: string; nuevaFechaLimite?: string }>(req);
  if (b.decision !== "APROBADO" && b.decision !== "OBSERVADO") throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "decision", mensaje: "Usa APROBADO u OBSERVADO" }]);
  if (r.estado !== "ENVIADO") throw new ErrorApi(409, "REQUERIMIENTO_SIN_ENVIAR", "El cliente todavía no envió este requerimiento");
  if (b.decision === "OBSERVADO" && !b.nota?.trim()) throw new ErrorApi(422, "COMENTARIO_REQUERIDO", "Cuéntale al cliente qué falta", undefined, [{ campo: "nota", mensaje: "Obligatoria al observar" }]);
  if (b.nuevaFechaLimite !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(b.nuevaFechaLimite)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "nuevaFechaLimite", mensaje: "Usa el formato AAAA-MM-DD" }]);
  r.estado = b.decision;
  r.revisadoEn = D.HOY;
  r.notaEquipo = b.decision === "OBSERVADO" ? b.nota!.trim() : null;
  if (b.decision === "OBSERVADO" && b.nuevaFechaLimite) r.fechaLimite = b.nuevaFechaLimite;
  emitir("requerimiento.revisado", r.clienteId, { requerimientoId: r.id, decision: r.estado, nota: r.notaEquipo, usuarioId: ctx.usuario.id });
  registrarCorreo(E.usuarios[0].email, b.decision === "APROBADO" ? `Recibimos «${r.titulo}», ¡gracias!` : `Falta algo en «${r.titulo}»`, "requerimiento.revisado");
  return requerimientoVista(r);
});

const TABLEROS = crearTableros((status, codigo, titulo, errores) => new ErrorApi(status, codigo, titulo, undefined, errores));
/** Quién pide en InooWork: su id de empleado; el nivel ADMIN ve todos los proyectos, como el admin de InooWork. */
const yoTablero = (ctx: Ctx): Yo => deAfuera(ctx)
  ? { empleadoId: idInvitado(ctx.usuario.id), esAdmin: false, usuarioId: ctx.usuario.id, nombre: ctx.usuario.nombre, email: ctx.usuario.email }
  : { empleadoId: ctx.usuario.inooworkEmpleadoId ?? null, esAdmin: esNivelAdmin(ctx), usuarioId: ctx.usuario.id, nombre: ctx.usuario.nombre };

// ───────────────────────────── Proyectos → Tableros de InooWork (2 nov; InooWork es la fuente)

/** 23 nov (Alonso): los clientes de los tableros donde está la persona; con eso ve su marca (igual que el backend real). */
async function tablerosPorClienteMock(ctx: Ctx) {
  if (!ctx.esEquipo || ctx.esServicio) return new Map<string, S<"TableroEmpresa">[]>();
  return agruparTablerosPorCliente(await TABLEROS.conCliente(yoTablero(ctx)), E.clientes);
}

/** Quién puede ser miembro de un proyecto nuevo: el equipo activo con ficha en InooWork. */
const equipoInooWork = () => E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false && !!u.inooworkEmpleadoId);

ruta("GET", "/tableros", async (ctx, _p, q) => {
  equipoOInvitado(ctx);
  const r = await TABLEROS.listar(yoTablero(ctx), { archivados: q.get("archivados") === "1" });
  for (const t of r.datos) if (t.carpetaId) t.carpetaId = carpetaVigente(t.carpetaId, E.carpetas)?.id ?? null;
  return { ...r, equipo: ctx.esEquipo ? equipoInooWork().map((u) => ({ id: u.id, nombre: u.nombre, area: u.area ?? null, empleadoId: u.inooworkEmpleadoId! })) : [] };
});
/** 11 nov: el cliente de un tablero es una ficha del portal; si no existe, se crea con ese nombre. */
function asegurarClienteMock(ctx: Ctx, nombre: unknown): unknown {
  if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 120) return nombre;
  const n = nombre.trim();
  if (esClienteInterno(n)) return "Inoo";
  const ya = clienteExistente(n, E.clientes);
  if (ya) return ya.nombre;
  const slug = slugDe(n);
  if (!slug || E.clientes.some((c) => c.slug === slug)) return n;
  const am = ctx.usuario.rolEquipo === "ACCOUNT_MANAGER" || nivelDe(ctx.usuario) === "CUENTA" ? ctx.usuario.id : null;
  const c = {
    id: nuevoId(2), nombre: n, slug, iniciales: n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), contactoPrincipalId: null, contactoNombre: "Sin contacto",
    fechaAniversario: null, limiteGastoIaUsd: 25, gastoIaUsd: 0, resumenFijo: undefined, estado: "ACTIVO", creadoEn: new Date().toISOString(), accountManagerId: am, ingreso: null,
  } as unknown as D.ClienteDemo;
  E.clientes.push(c);
  E.fichas[c.id] = {
    marca: { descripcion: "", mensajeCentral: "", campanaActual: "" }, tono: { etiquetas: [], descripcion: "", ejemplo: "" }, publico: { descripcion: "", intereses: [], segmentos: null },
    canales: [], driveUrl: "", plan: { id: nuevoId(3), nombre: "Sin plan", fechaInicio: new Date().toISOString().slice(0, 10), fechaFin: "", tieneContrato: false }, wordpressUrl: null,
  } as Ficha;
  emitir("cliente.creado", c.id, { clienteId: c.id, nombre: n, slug, canales: [], accountManagerId: am, contactoId: null, origen: "TABLERO" });
  if (!ctx.esServicio && nivelDe(ctx.usuario) !== "ADMIN" && am !== ctx.usuario.id) E.accesosCuenta.push({ usuarioId: ctx.usuario.id, clienteId: c.id, asignadoPorId: ctx.usuario.id });
  return n;
}

/** 24 nov: a quien suman a un proyecto le llega el aviso en «Mi panel» (igual que el backend real). */
function avisarProyectoNuevoMock(ctx: Ctx, usuarioIds: string[], t: { id?: string; nombre?: string }) {
  if (!t?.id || ctx.esServicio) return;
  for (const destino of new Set(usuarioIds.filter((x) => x !== ctx.usuario.id))) {
    E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: destino, titulo: `${TITULO_PROYECTO_NUEVO}: ${t.nombre ?? "sin nombre"}`, cuerpo: `${ctx.usuario.nombre} te agregó`, enlace: `/equipo/proyectos/tableros/${t.id}`, creadoEn: new Date().toISOString() });
  }
}

ruta("POST", "/tableros", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  const u = ctx.usuario;
  const b = await cuerpo<Record<string, unknown>>(req);
  b.cliente = asegurarClienteMock(ctx, b.cliente);
  // 25 nov: «Nuevo proyecto» desde una plantilla (predeterminada o del equipo).
  const estructura = b.plantillaId !== undefined && b.plantillaId !== null ? estructuraDePlantillaMock(b.plantillaId) : undefined;
  delete b.plantillaId;
  const t = await TABLEROS.crear(yoTablero(ctx), b, {
    estructura,
    lider: u.inooworkEmpleadoId ? { id: u.inooworkEmpleadoId, nombre: u.nombre } : null,
    departamento: departamentoDe({ area: u.area ?? null, rolEquipo: u.rolEquipo ?? null }),
    miembros: async (ids) => equipoInooWork().filter((x) => ids.includes(x.id)).map((x) => ({ id: x.inooworkEmpleadoId!, nombre: x.nombre })),
  });
  avisarProyectoNuevoMock(ctx, Array.isArray(b.miembros) ? (b.miembros as unknown[]).filter((x): x is string => typeof x === "string") : [], t as { id?: string; nombre?: string });
  return t;
});

const plantillaTableroMock = (ctx: Ctx, x: Estado["plantillasTablero"][number]): S<"PlantillaTablero"> => ({
  id: x.id, nombre: x.nombre, descripcion: x.descripcion, predeterminada: false, grupos: x.estructura.grupos.length, columnas: x.estructura.columnas.length, items: x.estructura.items.length,
  creadoPor: E.usuarios.find((u) => u.id === x.creadoPor)?.nombre ?? null, puedeBorrar: x.creadoPor === ctx.usuario.id || esNivelAdmin(ctx),
});
function estructuraDePlantillaMock(id: unknown): EstructuraTablero {
  const fija = PLANTILLAS_TABLERO.find((x) => x.id === id);
  if (fija) return structuredClone(fija.estructura);
  const x = E.plantillasTablero.find((y) => y.id === id);
  if (!x) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "plantillaId", mensaje: "No encontramos esa plantilla" }]);
  return validarEstructura(x.estructura).estructura;
}
// 26 nov: conectar una IA al portal (MCP remoto con OAuth).
ruta("POST", "/oauth/revisar", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  const r = revisarAutorizacion((await cuerpo<PedidoAutorizacion>(req)) ?? {});
  if (!r.ok) throw new ErrorApi(422, "AUTORIZACION_INVALIDA", r.error);
  return { aplicacion: r.aplicacion };
});
ruta("POST", "/oauth/aprobar", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  const b = ((await cuerpo<PedidoAutorizacion & { invitar?: unknown }>(req)) ?? {}) as PedidoAutorizacion & { invitar?: unknown };
  const revision = revisarAutorizacion(b);
  if (!revision.ok) throw new ErrorApi(422, "AUTORIZACION_INVALIDA", revision.error);
  const invitar = Array.isArray(b.invitar) ? [...new Set(b.invitar.filter((x): x is string => typeof x === "string" && x !== ctx.usuario.id))] : [];
  const id = D.uid(9, E.conexionesIa.length + 1);
  E.conexionesIa.push({
    id, app: revision.aplicacion, creadaPor: ctx.usuario.id, creadaEn: new Date().toISOString(),
    miembros: [
      { usuarioId: ctx.usuario.id, estado: "APROBADO" },
      ...E.usuarios.filter((u) => invitar.includes(u.id) && u.tipo === "EQUIPO").map((u) => ({ usuarioId: u.id, estado: "PENDIENTE" as const })),
    ],
  });
  const r = aprobar(b, id);
  if (!r.ok) throw new ErrorApi(422, "AUTORIZACION_INVALIDA", r.error);
  return { redirect: r.redirect };
});
ruta("GET", "/me/companeros", (ctx) => {
  soloEquipo(ctx);
  return { datos: E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.id !== ctx.usuario.id).map((u) => ({ id: u.id, nombre: u.nombre, area: u.area ?? null, cargo: u.cargo ?? null })) };
});
function conexionesIaMock(ctx: Ctx) {
  const nombre = (id: string) => E.usuarios.find((u) => u.id === id)?.nombre ?? "—";
  return E.conexionesIa
    .filter((cx) => cx.creadaPor === ctx.usuario.id || cx.miembros.some((m) => m.usuarioId === ctx.usuario.id))
    .map((cx) => ({
      id: cx.id, app: cx.app, dueno: nombre(cx.creadaPor), soyDueno: cx.creadaPor === ctx.usuario.id, creadaEn: cx.creadaEn,
      miEstado: cx.miembros.find((m) => m.usuarioId === ctx.usuario.id)?.estado ?? null,
      miembros: cx.miembros.map((m) => ({ id: m.usuarioId, nombre: nombre(m.usuarioId), estado: m.estado, esDueno: m.usuarioId === cx.creadaPor })),
    }));
}
ruta("GET", "/me/conexiones-ia", (ctx) => {
  soloEquipo(ctx);
  return { datos: conexionesIaMock(ctx) };
});
ruta("GET", "/me/conexiones-ia/pendientes", (ctx) => {
  soloEquipo(ctx);
  return { datos: conexionesIaMock(ctx).filter((cx) => cx.miEstado === "PENDIENTE") };
});
ruta("POST", "/me/conexiones-ia/:id/aprobar", (ctx, p) => {
  soloEquipo(ctx);
  const m = E.conexionesIa.find((cx) => cx.id === p.id)?.miembros.find((x) => x.usuarioId === ctx.usuario.id && x.estado === "PENDIENTE");
  if (!m) throw new ErrorApi(404, "NO_ENCONTRADO", "No tienes una invitación pendiente en esa conexión");
  m.estado = "APROBADO";
  return { ok: true };
});
ruta("POST", "/me/conexiones-ia/:id/salir", (ctx, p) => {
  soloEquipo(ctx);
  const cx = E.conexionesIa.find((x) => x.id === p.id);
  if (cx?.creadaPor === ctx.usuario.id) throw new ErrorApi(409, "ERES_DUENO", "Eres el dueño: desconéctala por completo en su lugar");
  const antes = cx?.miembros.length ?? 0;
  if (cx) cx.miembros = cx.miembros.filter((m) => m.usuarioId !== ctx.usuario.id);
  if (!cx || cx.miembros.length === antes) throw new ErrorApi(404, "NO_ENCONTRADO", "No estás en esa conexión");
  return { ok: true };
});
ruta("DELETE", "/me/conexiones-ia/:id", (ctx, p) => {
  soloEquipo(ctx);
  const antes = E.conexionesIa.length;
  E.conexionesIa = E.conexionesIa.filter((cx) => !(cx.id === p.id && cx.creadaPor === ctx.usuario.id));
  if (E.conexionesIa.length === antes) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos una conexión tuya con ese id");
  return { ok: true };
});
const carpetaVinculadaMock = (x: Estado["carpetasVinculadas"][number]): S<"CarpetaVinculada"> => ({
  id: x.id, tableroId: x.tableroId, servicio: x.servicio, nombre: x.nombre, url: x.url, creadoPor: E.usuarios.find((u) => u.id === x.creadoPor)?.nombre ?? null, creadoEn: x.creadoEn,
});
ruta("GET", "/clientes/:id/carpetas", (ctx, p) => {
  soloEquipo(ctx);
  accesoCliente(ctx, p.id);
  const xs = E.carpetasVinculadas.filter((x) => x.clienteId === p.id)
    .sort((a, b) => Number(!!a.tableroId) - Number(!!b.tableroId) || (a.servicio ?? "").localeCompare(b.servicio ?? "", "es") || a.nombre.localeCompare(b.nombre, "es"));
  return { datos: xs.map(carpetaVinculadaMock) };
});
// El simulado no tiene Drive: no sugiere nada.
ruta("GET", "/clientes/:id/carpetas/sugeridas", (ctx, p) => {
  soloEquipo(ctx);
  accesoCliente(ctx, p.id);
  return { conectado: false, datos: [] };
});
ruta("POST", "/clientes/:id/carpetas", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  accesoCliente(ctx, p.id);
  const { datos: d, errores } = validarCarpetaVinculada(await cuerpo<Record<string, unknown>>(req));
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (d.tableroId) E.carpetasVinculadas = E.carpetasVinculadas.filter((x) => x.tableroId !== d.tableroId);
  const x = { id: nuevoId(75), clienteId: p.id, tableroId: d.tableroId, servicio: d.servicio, nombre: d.nombre, url: d.url, creadoPor: ctx.usuario.id, creadoEn: new Date().toISOString() };
  E.carpetasVinculadas.push(x);
  return { __status: 201, ...carpetaVinculadaMock(x) };
});
ruta("DELETE", "/clientes/:id/carpetas/:carpeta", (ctx, p) => {
  soloEquipo(ctx);
  accesoCliente(ctx, p.id);
  if (!E.carpetasVinculadas.some((x) => x.id === p.carpeta && x.clienteId === p.id)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa carpeta");
  E.carpetasVinculadas = E.carpetasVinculadas.filter((x) => x.id !== p.carpeta);
  return null;
});

ruta("GET", "/plantillas-tablero", (ctx) => {
  soloEquipo(ctx);
  return { datos: [
    ...PLANTILLAS_TABLERO.map((x) => ({ id: x.id, nombre: x.nombre, descripcion: x.descripcion, predeterminada: true, grupos: x.estructura.grupos.length, columnas: x.estructura.columnas.length, items: x.estructura.items.length, creadoPor: null, puedeBorrar: false })),
    ...[...E.plantillasTablero].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((x) => plantillaTableroMock(ctx, x)),
  ] };
});
ruta("POST", "/plantillas-tablero", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  const b = await cuerpo<{ tableroId?: unknown; nombre?: unknown; descripcion?: unknown; conItems?: unknown }>(req);
  const nombre = typeof b.nombre === "string" ? b.nombre.trim() : "";
  const descripcion = typeof b.descripcion === "string" && b.descripcion.trim() ? b.descripcion.trim() : null;
  const errores: { campo: string; mensaje: string }[] = [];
  if (nombre.length < 2 || nombre.length > 80) errores.push({ campo: "nombre", mensaje: "Ponle un nombre (de 2 a 80 caracteres)" });
  if (descripcion && descripcion.length > 300) errores.push({ campo: "descripcion", mensaje: "La descripción va hasta 300 caracteres" });
  if (typeof b.tableroId !== "string") errores.push({ campo: "tableroId", mensaje: "Elige el tablero" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const x = { id: nuevoId(74), nombre, descripcion, estructura: await TABLEROS.estructura(b.tableroId as string, yoTablero(ctx), b.conItems === true), creadoPor: ctx.usuario.id };
  E.plantillasTablero.push(x);
  return { __status: 201, ...plantillaTableroMock(ctx, x) };
});
ruta("DELETE", "/plantillas-tablero/:id", (ctx, p) => {
  soloEquipo(ctx);
  if (PLANTILLAS_TABLERO.some((x) => x.id === p.id)) throw new ErrorApi(403, "SIN_PERMISO", "Las plantillas predeterminadas no se borran");
  const x = E.plantillasTablero.find((y) => y.id === p.id);
  if (!x) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa plantilla");
  if (!plantillaTableroMock(ctx, x).puedeBorrar) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien la creó o un ADMIN la puede borrar");
  E.plantillasTablero = E.plantillasTablero.filter((y) => y !== x);
  return null;
});
ruta("GET", "/tableros/:id", async (ctx, p) => {
  equipoOInvitado(ctx);
  return TABLEROS.ver(p.id, yoTablero(ctx));
});
// ───────────────────────────── IA en los tableros (16 nov, tanda 5)
ruta("POST", "/tableros/:id/ia/resumen", async (ctx, p) => {
  soloEquipo(ctx);
  const t = await TABLEROS.ver(p.id, yoTablero(ctx));
  return resumirTablero(almacenMock, { usuarioId: ctx.usuario.id, area: ctx.usuario.area }, t, D.HOY);
});
ruta("POST", "/tableros/:id/ia/items", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const t = await TABLEROS.ver(p.id, yoTablero(ctx));
  if (!t.puedeEditar) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien edita el tablero agrega ítems");
  const texto = (await cuerpo<{ texto?: unknown }>(req))?.texto;
  if (typeof texto !== "string" || texto.trim().length < 3 || texto.length > 20000) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "texto", mensaje: "Pega el texto (hasta 20 000 caracteres)" }]);
  return itemsDesdeTexto(almacenMock, { usuarioId: ctx.usuario.id, area: ctx.usuario.area }, texto.trim(), t, D.HOY);
});

// ───────────────────────────── Marcas (16 nov, tanda 4)
const marcaVistaMock = (m: Estado["marcas"][number]): S<"MarcaCliente"> => ({ id: m.id, clienteId: m.clienteId, clienteNombre: E.clientes.find((c) => c.id === m.clienteId)?.nombre ?? "", nombre: m.nombre, activa: m.activa });
const nombreMarcaMock = (x: unknown) => (typeof x === "string" && x.trim().length >= 1 && x.trim().length <= 120 ? x.trim().replace(/\s+/g, " ") : null);
ruta("GET", "/marcas", (ctx) => {
  soloEquipo(ctx);
  return { datos: E.marcas.filter((m) => veCliente(ctx, m.clienteId, true)).map(marcaVistaMock).sort((a, b) => a.clienteNombre.localeCompare(b.clienteNombre, "es") || a.nombre.localeCompare(b.nombre, "es")) };
});
ruta("POST", "/clientes/:id/marcas", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const c = accesoCliente(ctx, p.id, true);
  const nombre = nombreMarcaMock((await cuerpo<{ nombre?: unknown }>(req))?.nombre);
  if (!nombre) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "nombre", mensaje: "Escribe el nombre de la marca (hasta 120 caracteres)" }]);
  if (E.marcas.some((m) => m.clienteId === c.id && m.nombre.toLowerCase() === nombre.toLowerCase())) throw new ErrorApi(409, "YA_EXISTE", "Esa marca ya existe en este cliente");
  const m = { id: crypto.randomUUID(), clienteId: c.id, nombre, activa: true };
  E.marcas.push(m);
  return { __status: 201, ...marcaVistaMock(m) };
});
ruta("PATCH", "/marcas/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const m = E.marcas.find((x) => x.id === p.id);
  if (!m) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa marca");
  accesoCliente(ctx, m.clienteId, true);
  const b = await cuerpo<{ nombre?: unknown; activa?: unknown }>(req);
  const nombre = b.nombre === undefined ? undefined : nombreMarcaMock(b.nombre);
  const errores: { campo: string; mensaje: string }[] = [];
  if (nombre === null) errores.push({ campo: "nombre", mensaje: "Escribe el nombre de la marca (hasta 120 caracteres)" });
  if (b.activa !== undefined && typeof b.activa !== "boolean") errores.push({ campo: "activa", mensaje: "Debe ser true o false" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (nombre && E.marcas.some((x) => x.id !== m.id && x.clienteId === m.clienteId && x.nombre.toLowerCase() === nombre.toLowerCase())) throw new ErrorApi(409, "YA_EXISTE", "Esa marca ya existe en este cliente");
  if (nombre) { m.nombre = nombre; for (const s of E.servicios) if (s.marcaId === m.id) s.marca = nombre; }
  if (typeof b.activa === "boolean") m.activa = b.activa;
  return marcaVistaMock(m);
});
ruta("PATCH", "/tableros/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const b = await cuerpo<{ cliente?: unknown; estado?: unknown; privado?: unknown; marcaId?: unknown; servicioId?: unknown; etiquetas?: unknown; carpetaId?: unknown; nombre?: unknown; descripcion?: unknown; columnasSubitems?: unknown; columnasOcultas?: unknown }>(req);
  if (b.cliente !== undefined) b.cliente = asegurarClienteMock(ctx, b.cliente);
  const yo = yoTablero(ctx);
  let carpeta: { carpetaId?: string | null; marcaId?: string | null } = {};
  if (b.carpetaId !== undefined) {
    if (b.carpetaId === null) carpeta = { carpetaId: null };
    else {
      const c = E.carpetas.find((x) => x.id === b.carpetaId && !x.borrada);
      const cliente = typeof b.cliente === "string" ? b.cliente : (await TABLEROS.ver(p.id, yo)).cliente;
      if (!c || claveEmpresa(cliente) !== c.empresaClave) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "carpetaId", mensaje: "Esa carpeta no es de la empresa del proyecto" }]);
      carpeta = { carpetaId: c.id, marcaId: c.marcaId };
    }
  }
  const vinculos: { marcaId?: string | null; servicioId?: string | null } = {};
  if (b.marcaId !== undefined || b.servicioId !== undefined) {
    const cliente = typeof b.cliente === "string" ? b.cliente : (await TABLEROS.ver(p.id, yo)).cliente;
    const mismo = (clienteId: string) => { const n = E.clientes.find((c) => c.id === clienteId)?.nombre ?? ""; return !!cliente && (claveCliente(n) === claveCliente(cliente) || (esClienteInterno(cliente) && /^inoo\b/i.test(n))); };
    const errores: { campo: string; mensaje: string }[] = [];
    if (b.marcaId !== undefined) {
      const m = E.marcas.find((x) => x.id === b.marcaId);
      if (b.marcaId !== null && !(m && mismo(m.clienteId))) errores.push({ campo: "marcaId", mensaje: "Esa marca no es del cliente del proyecto" });
      vinculos.marcaId = m?.id ?? null;
    }
    if (b.servicioId !== undefined) {
      const s = E.servicios.find((x) => x.id === b.servicioId);
      const suTablero = s ? E.tableroDeServicio[s.id] : undefined;
      if (b.servicioId !== null && !(s && mismo(s.clienteId))) errores.push({ campo: "servicioId", mensaje: "Ese servicio no es del cliente del proyecto" });
      else if (suTablero && suTablero !== p.id) errores.push({ campo: "servicioId", mensaje: "Ese servicio ya está en otro proyecto" });
      vinculos.servicioId = s?.id ?? null;
    }
    if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  }
  const r = await TABLEROS.cambiarProyecto(p.id, yo, { cliente: b.cliente, estado: b.estado, privado: b.privado, etiquetas: b.etiquetas, nombre: b.nombre, descripcion: b.descripcion, columnasSubitems: b.columnasSubitems, columnasOcultas: b.columnasOcultas, ...vinculos, ...carpeta });
  if (vinculos.servicioId !== undefined || b.cliente !== undefined) {
    const nuevo = vinculos.servicioId !== undefined ? vinculos.servicioId : null;
    for (const [sid, tid] of Object.entries(E.tableroDeServicio)) if (tid === p.id && sid !== nuevo) delete E.tableroDeServicio[sid];
    if (nuevo) E.tableroDeServicio[nuevo] = p.id;
    if (nuevo) return (await alinearTableroMock(ctx, nuevo)) ?? r;
  }
  return r;
});

// ───────────────────────────── Carpetas de Proyectos (17 nov)
const carpetaVistaMock = (c: Estado["carpetas"][number]): S<"CarpetaProyecto"> => ({ id: c.id, empresa: c.empresa, empresaClave: c.empresaClave, marcaId: c.marcaId, padreId: c.padreId, nombre: c.nombre, creadoEn: c.creadoEn });
const repetida = (c: { empresaClave: string; marcaId: string | null; padreId: string | null; nombre: string }, sin?: string) =>
  E.carpetas.some((x) => !x.borrada && x.id !== sin && x.empresaClave === c.empresaClave && x.marcaId === c.marcaId && x.padreId === c.padreId && x.nombre.toLowerCase() === c.nombre.toLowerCase());
ruta("GET", "/carpetas", (ctx) => {
  soloEquipo(ctx);
  return { datos: E.carpetas.filter((c) => !c.borrada).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(carpetaVistaMock) };
});
ruta("POST", "/carpetas", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  const b = await cuerpo<{ empresa?: unknown; marcaId?: unknown; padreId?: unknown; nombre?: unknown }>(req);
  const padre = typeof b.padreId === "string" ? E.carpetas.find((x) => x.id === b.padreId && !x.borrada) : undefined;
  const errores = validarCarpetaNueva(b, padre ?? null, b.padreId);
  const empresa = typeof b.empresa === "string" ? b.empresa.trim().replace(/\s*\(interno\)\s*$/i, "") : "";
  let marcaId: string | null = padre ? padre.marcaId : null;
  if (!padre && b.marcaId !== undefined && b.marcaId !== null) {
    const m = E.marcas.find((x) => x.id === b.marcaId);
    if (!m || claveEmpresa(E.clientes.find((c) => c.id === m.clienteId)?.nombre ?? "") !== claveEmpresa(empresa)) errores.push({ campo: "marcaId", mensaje: "Esa marca no es de la empresa" });
    else marcaId = m.id;
  }
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const c = { id: crypto.randomUUID(), empresaClave: claveEmpresa(empresa), empresa, marcaId, padreId: padre?.id ?? null, nombre: nombreCarpeta(b.nombre)!, creadoEn: new Date().toISOString() };
  if (repetida(c)) throw new ErrorApi(409, "YA_EXISTE", "Ya hay una carpeta con ese nombre ahí");
  E.carpetas.push(c);
  return { __status: 201, ...carpetaVistaMock(c) };
});
ruta("PATCH", "/carpetas/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const c = E.carpetas.find((x) => x.id === p.id && !x.borrada);
  if (!c) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa carpeta");
  const nombre = nombreCarpeta((await cuerpo<{ nombre?: unknown }>(req))?.nombre);
  if (!nombre) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "nombre", mensaje: "Escribe el nombre de la carpeta (hasta 80 caracteres)" }]);
  if (repetida({ ...c, nombre }, c.id)) throw new ErrorApi(409, "YA_EXISTE", "Ya hay una carpeta con ese nombre ahí");
  c.nombre = nombre;
  return carpetaVistaMock(c);
});
ruta("DELETE", "/carpetas/:id", (ctx, p) => {
  soloEquipo(ctx);
  if (!esNivelAdmin(ctx)) throw new ErrorApi(403, "SIN_PERMISO", "Borrar carpetas es del nivel Admin");
  const c = E.carpetas.find((x) => x.id === p.id && !x.borrada);
  if (!c) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa carpeta");
  c.borrada = true;
  for (const x of E.carpetas) if (x.padreId === c.id && !x.borrada) x.padreId = c.padreId;
  return null;
});
// ───────────────────────────── fusión completa (26 nov): etapas ↔ grupos del tablero vinculado
const etapasParaTableroMock = (servicioId: string) =>
  E.etapas.filter((e) => e.servicioContratadoId === servicioId && e.periodo === null).sort((a, b) => a.orden - b.orden).map((e) => ({ id: e.id, orden: e.orden, nombre: e.nombre, estado: e.estado as string }));
async function alinearTableroMock(ctx: Ctx, servicioId: string) {
  const t = E.tableroDeServicio[servicioId];
  const etapas = etapasParaTableroMock(servicioId);
  if (!t || !etapas.length) return null;
  try {
    return await TABLEROS.alinearConEtapas(t, yoTablero(ctx), etapas);
  } catch {
    return null;
  }
}
function iniciarEtapasMock(t: { servicioId?: string | null; grupos?: { id: string; etapaId?: string | null }[]; items?: { grupoId: string; estado: string }[] }) {
  if (!t.servicioId || !t.grupos || !t.items) return;
  for (const id of etapasConTrabajo({ grupos: t.grupos, items: t.items })) {
    const e = E.etapas.find((x) => x.id === id && x.servicioContratadoId === t.servicioId);
    if (e && e.estado === "SIN_INICIAR") { e.estado = "EN_PROGRESO"; e.fechaInicio ??= D.HOY.slice(0, 10); }
  }
}
ruta("POST", "/tableros/:id/ordenar-por-etapas", async (ctx, p) => {
  soloEquipo(ctx);
  const sid = Object.entries(E.tableroDeServicio).find(([, t]) => t === p.id)?.[0];
  if (!sid) throw new ErrorApi(409, "SIN_SERVICIO", "Este proyecto no está compartido con el cliente");
  const etapas = etapasParaTableroMock(sid);
  if (!etapas.length) throw new ErrorApi(409, "SIN_ETAPAS", "Su servicio no tiene etapas fijas (los mensuales van con un grupo por mes)");
  return TABLEROS.alinearConEtapas(p.id, yoTablero(ctx), etapas);
});

function avisosAutomatizacionMock<T extends { nombre: string; avisosAutomatizacion?: { empleadoId: string; itemId: string; titulo: string; motivo: string }[] }>(ctx: Ctx, proyectoId: string, t: T) {
  const { avisosAutomatizacion, ...vista } = t;
  for (const a of avisosAutomatizacion ?? []) {
    avisarAsignacion(ctx, proyectoId, a.empleadoId, a.titulo, vista, a.itemId, a.motivo === "ASIGNADO" ? "Una automatización te asignó un ítem" : "Aviso de una automatización del tablero", a.motivo === "AVISO");
  }
  if (ctx.esEquipo) iniciarEtapasMock(vista as Parameters<typeof iniciarEtapasMock>[0]);
  return vista;
}
ruta("POST", "/tableros/:id/items", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  return avisosAutomatizacionMock(ctx, p.id, await TABLEROS.crearItem(p.id, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req)));
});
ruta("POST", "/tableros/:id/automatizaciones", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return { __status: 201, ...(await TABLEROS.crearAutomatizacion(p.id, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req))) };
});
ruta("PATCH", "/tableros/:id/automatizaciones/:auto", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.cambiarAutomatizacion(p.id, p.auto, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("DELETE", "/tableros/:id/automatizaciones/:auto", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.borrarAutomatizacion(p.id, p.auto, yoTablero(ctx));
});
/** 12 nov: a quien le asignan un ítem o subítem de un tablero le llega un aviso (nunca a uno mismo). */
function avisarAsignacion(ctx: Ctx, proyectoId: string, empleadoId: unknown, titulo: string, tablero: { nombre: string }, itemId?: string, encabezado?: string, aunqueSeaYo = false) {
  if (typeof empleadoId !== "string" || !empleadoId) return;
  const u = E.usuarios.find((x) => x.inooworkEmpleadoId === empleadoId && x.tipo === "EQUIPO" && x.activo !== false);
  if (!u || (u.id === ctx.usuario.id && !aunqueSeaYo)) return;
  E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: u.id, titulo: encabezado ?? `${ctx.usuario.nombre} te asignó un ítem`, cuerpo: `${titulo} (${tablero.nombre})`, enlace: `/equipo/proyectos/tableros/${proyectoId}${itemId ? `?item=${encodeURIComponent(itemId)}` : ""}`, creadoEn: new Date().toISOString() });
}
ruta("GET", "/mi-trabajo", async (ctx) => {
  soloEquipo(ctx);
  const r = await TABLEROS.miTrabajo(yoTablero(ctx));
  const tareas = E.tareas.filter((t) => t.responsableId === ctx.usuario.id && t.estado !== "HECHA").map((t) => {
    const s = E.servicios.find((x) => x.id === t.servicioContratadoId)!;
    return tareaComoPendiente({ id: t.id, titulo: t.titulo, estado: t.estado, fecha: t.fechaLimite ?? null, servicioId: s.id, proyecto: tituloDe(s), cliente: E.clientes.find((c) => c.id === s.clienteId)?.nombre ?? null }, D.HOY.slice(0, 10));
  });
  return { ...r, datos: [...r.datos, ...tareas].sort((a, b) => (a.fecha ?? "9999").localeCompare(b.fecha ?? "9999") || a.nombre.localeCompare(b.nombre, "es")) };
});
ruta("POST", "/tableros/:id/items/:item/mover", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  const t = await TABLEROS.moverItem(p.id, p.item, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
  if (ctx.esEquipo) iniciarEtapasMock(t);
  return t;
});
ruta("PATCH", "/tableros/:id/items/:item", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  const b = await cuerpo<Record<string, unknown>>(req);
  const t = avisosAutomatizacionMock(ctx, p.id, await TABLEROS.cambiarItem(p.id, p.item, yoTablero(ctx), b));
  if (b.responsableId) avisarAsignacion(ctx, p.id, b.responsableId, t.items.find((i) => i.id === p.item)?.nombre ?? "Un ítem", t, p.item);
  return t;
});
ruta("DELETE", "/tableros/:id", async (ctx, p) => {
  soloEquipo(ctx);
  const r = await TABLEROS.borrar(p.id, yoTablero(ctx));
  for (const [sid, tid] of Object.entries(E.tableroDeServicio)) if (tid === p.id) delete E.tableroDeServicio[sid];
  return r;
});
/** 3 dic (Ernesto): marcar un proyecto como favorito (es de cada persona). */
ruta("PUT", "/tableros/:id/favorito", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.favorito(p.id, yoTablero(ctx), (await cuerpo<{ favorito?: unknown }>(req))?.favorito);
});
ruta("POST", "/tableros/:id/archivar", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.archivar(p.id, yoTablero(ctx));
});
ruta("POST", "/tableros/:id/desarchivar", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.desarchivar(p.id, yoTablero(ctx));
});
ruta("POST", "/tableros/:id/items-lote", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const b = await cuerpo<{ ids?: unknown; cambio?: { responsableId?: unknown } }>(req);
  const t = avisosAutomatizacionMock(ctx, p.id, await TABLEROS.lote(p.id, yoTablero(ctx), b as Record<string, unknown>));
  if (t && b.cambio?.responsableId && Array.isArray(b.ids)) for (const id of b.ids as string[]) avisarAsignacion(ctx, p.id, b.cambio.responsableId, t.items.find((i) => i.id === id)?.nombre ?? "Un ítem", t, id);
  return t;
});
ruta("DELETE", "/tableros/:id/items/:item", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.borrarItem(p.id, p.item, yoTablero(ctx));
});
ruta("POST", "/tableros/:id/items/:item/subitems", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  return TABLEROS.crearSubitem(p.id, p.item, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("PATCH", "/tableros/:id/items/:item/subitems/:sub", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  const b = await cuerpo<Record<string, unknown>>(req);
  const t = await TABLEROS.cambiarSubitem(p.id, p.item, p.sub, yoTablero(ctx), b);
  const it = t.items.find((i) => i.id === p.item);
  if (b.responsableId) avisarAsignacion(ctx, p.id, b.responsableId, `${it?.subitems.find((s) => s.id === p.sub)?.nombre ?? "Un subítem"} · en ${it?.nombre ?? ""}`, t);
  return t;
});
ruta("DELETE", "/tableros/:id/items/:item/subitems/:sub", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.borrarSubitem(p.id, p.item, p.sub, yoTablero(ctx));
});
/** 26 nov: devolver algo de la papelera del tablero a su lugar. */
ruta("POST", "/tableros/:id/papelera/:entrada/restaurar", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.restaurar(p.id, p.entrada, yoTablero(ctx));
});
ruta("GET", "/tableros/:id/candidatos", async (ctx, p) => {
  soloEquipo(ctx);
  const faltan = await TABLEROS.sinEstar(p.id, yoTablero(ctx), equipoInooWork().map((u) => ({ ...u, empleado: u.inooworkEmpleadoId! })));
  return { datos: faltan.map((u) => ({ id: u.id, nombre: u.nombre, area: u.area ?? null })) };
});
ruta("POST", "/tableros/:id/miembros", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const b = await cuerpo<{ usuarioIds?: unknown; permiso?: unknown }>(req);
  const ids = Array.isArray(b?.usuarioIds) ? b.usuarioIds.filter((x): x is string => typeof x === "string") : [];
  const equipo = equipoInooWork().filter((u) => ids.includes(u.id));
  const antes = new Set(((await TABLEROS.ver(p.id, yoTablero(ctx))) as { personas?: { id: string }[] }).personas?.map((x) => x.id) ?? []);
  const t = await TABLEROS.agregarMiembros(p.id, yoTablero(ctx), equipo.map((u) => ({ id: u.inooworkEmpleadoId!, nombre: u.nombre })), b?.permiso ?? "EDITOR");
  avisarProyectoNuevoMock(ctx, equipo.filter((u) => !antes.has(u.inooworkEmpleadoId!)).map((u) => u.id), t as { id?: string; nombre?: string });
  return t;
});
ruta("PATCH", "/tableros/:id/miembros/:empleado", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.cambiarPermiso(p.id, p.empleado, yoTablero(ctx), (await cuerpo<{ permiso?: unknown }>(req))?.permiso);
});
/** 3 dic: pasar el liderazgo a otra persona del proyecto; a ella le llega un aviso. */
ruta("POST", "/tableros/:id/lider", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const empleadoId = (await cuerpo<{ empleadoId?: unknown }>(req))?.empleadoId;
  const t = (await TABLEROS.transferirLider(p.id, empleadoId, yoTablero(ctx))) as { id?: string; nombre?: string };
  const destino = equipoInooWork().find((u) => u.inooworkEmpleadoId === empleadoId)?.id;
  if (destino && destino !== ctx.usuario.id && !ctx.esServicio) {
    E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: destino, titulo: `Ahora lideras el proyecto: ${t.nombre ?? "sin nombre"}`, cuerpo: `${ctx.usuario.nombre} te pasó el liderazgo`, enlace: `/equipo/proyectos/tableros/${t.id}`, creadoEn: new Date().toISOString() });
  }
  return t;
});
ruta("POST", "/tableros/:id/enlaces", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.crearEnlace(p.id, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("PATCH", "/tableros/:id/enlaces/:audiencia", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.cambiarEnlace(p.id, p.audiencia, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("POST", "/tableros-unirse", async (ctx, _p, _q, req) => {
  equipoOInvitado(ctx);
  return TABLEROS.unirse((await cuerpo<{ token?: unknown }>(req))?.token, yoTablero(ctx));
});
/** 26 nov: invitar por correo a alguien de afuera que ya tiene cuenta (un cliente o un invitado). */
ruta("POST", "/tableros/:id/invitados", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const b = (await cuerpo<{ email?: unknown; permiso?: unknown }>(req)) ?? {};
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!email) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "email", mensaje: "Escribe el correo" }]);
  const u = E.usuarios.find((x) => x.email.toLowerCase() === email && x.activo !== false && (x.tipo === "CLIENTE" || x.tipo === "INVITADO"));
  if (!u) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "email", mensaje: "No hay una cuenta de cliente o invitado con ese correo" }]);
  return TABLEROS.invitar(p.id, yoTablero(ctx), { usuarioId: u.id, nombre: u.nombre, email: u.email }, b.permiso);
});
/** 17 nov: invitados de afuera de un tablero. */
ruta("PATCH", "/tableros/:id/invitados/:usuario", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.cambiarInvitado(p.id, p.usuario, yoTablero(ctx), (await cuerpo<{ permiso?: unknown }>(req))?.permiso);
});
ruta("DELETE", "/tableros/:id/invitados/:usuario", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.quitarInvitado(p.id, p.usuario, yoTablero(ctx));
});
ruta("DELETE", "/tableros/:id/miembros/:empleado", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.quitarMiembro(p.id, p.empleado, yoTablero(ctx));
});
ruta("POST", "/tableros/:id/grupos/:grupo/duplicar", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.duplicarGrupo(p.id, p.grupo, yoTablero(ctx), (await cuerpo<Record<string, unknown>>(req)) ?? {});
});
ruta("POST", "/tableros/:id/grupos/:grupo/mover", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.moverGrupo(p.id, p.grupo, yoTablero(ctx), (await cuerpo<{ antesDe?: unknown }>(req)) ?? {});
});
ruta("POST", "/tableros/:id/grupos", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.crearGrupo(p.id, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("PATCH", "/tableros/:id/grupos/:grupo", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.cambiarGrupo(p.id, p.grupo, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("DELETE", "/tableros/:id/grupos/:grupo", async (ctx, p) => {
  soloEquipo(ctx);
  return TABLEROS.borrarGrupo(p.id, p.grupo, yoTablero(ctx));
});

const ARCHIVOS_TABLERO = crearArchivosTablero((status, codigo, titulo, errores) => new ErrorApi(status, codigo, titulo, undefined, errores), TABLEROS);
/** Quién comenta en la API simulada (el repo es uno solo para todos; la ruta lo fija antes de comentar). */
let autorActual: string | null = null;
const repoArchivosTablero: RepoArchivosTablero = {
  guardar: async (a, contenido) => { E.archivosTablero.push({ id: a.id, archivoId: a.archivoId, proyectoId: a.proyectoId, nombre: a.nombre, mime: a.mime, contenido }); },
  leer: async (proyectoId, id) => E.archivosTablero.find((x) => x.id === id && x.proyectoId === proyectoId && !x.driveId) ?? null,
  guardarDrive: async (a, driveId) => { E.archivosTablero.push({ id: a.id, archivoId: a.archivoId, proyectoId: a.proyectoId, nombre: a.nombre, mime: a.mime, contenido: new Uint8Array(), driveId }); },
  driveDe: async (proyectoId, id) => {
    const f = E.archivosTablero.find((x) => x.id === id && x.proyectoId === proyectoId && x.driveId);
    return f ? { nombre: f.nombre, mime: f.mime, driveId: f.driveId! } : null;
  },
  borrar: async (proyectoId, archivoId) => {
    E.archivosTablero = E.archivosTablero.filter((x) => !(x.archivoId === archivoId && x.proyectoId === proyectoId));
    E.comentariosArchivo = E.comentariosArchivo.filter((x) => !(x.archivoId === archivoId && x.proyectoId === proyectoId));
  },
  comentarios: async (proyectoId, archivoId) => E.comentariosArchivo.filter((x) => x.proyectoId === proyectoId && x.archivoId === archivoId).map(({ id, version, autor, texto, en, ancla, autorId, editadoEn }) => ({ id, version, autor, texto, en, ancla: ancla ?? null, autorId: autorId ?? null, editadoEn: editadoEn ?? null })),
  comentar: async (c) => { E.comentariosArchivo.push({ ...c, id: crypto.randomUUID(), en: new Date().toISOString(), autorId: autorActual }); },
  editarComentario: async (proyectoId, archivoId, id, texto) => {
    const c = E.comentariosArchivo.find((x) => x.proyectoId === proyectoId && x.archivoId === archivoId && x.id === id);
    if (c) Object.assign(c, { texto, editadoEn: new Date().toISOString() });
  },
  borrarComentario: async (proyectoId, archivoId, id) => {
    E.comentariosArchivo = E.comentariosArchivo.filter((x) => !(x.proyectoId === proyectoId && x.archivoId === archivoId && x.id === id));
  },
};
// ───────────────────────────── Columnas de los tableros (11 nov): la biblioteca de tipos de Monday

ruta("POST", "/tableros/:id/columnas", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.crearColumna(p.id, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("PATCH", "/tableros/:id/columnas/:col", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  return TABLEROS.cambiarColumna(p.id, p.col, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("DELETE", "/tableros/:id/columnas/:col", async (ctx, p) => {
  soloEquipo(ctx);
  exigirPermiso(ctx, "BORRAR_COLUMNAS");
  return TABLEROS.borrarColumna(p.id, p.col, yoTablero(ctx));
});
ruta("POST", "/tableros/:id/items/:item/columnas/:col/accion", async (ctx, p) => {
  equipoOInvitado(ctx);
  return TABLEROS.accion(p.id, p.item, p.col, yoTablero(ctx));
});
// ───────────────────────────── Videos de los tableros (18 nov). En la demo, el «Drive» es la memoria del proceso.
type SubidaVideoMock = { p: string; i: string; c: string; a: string | null; n: string; m: string; k: string };
ruta("POST", "/tableros/:id/items/:item/columnas/:col/videos", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  const b = await cuerpo<{ nombre?: unknown; mime?: unknown; bytes?: unknown; archivoId?: unknown }>(req);
  const errores: { campo: string; mensaje: string }[] = [];
  const nombre = typeof b.nombre === "string" ? b.nombre.trim().slice(0, 200) : "";
  if (!nombre) errores.push({ campo: "nombre", mensaje: "Falta el nombre del video" });
  if (typeof b.mime !== "string" || !/^video\/[\w.+-]+$/.test(b.mime)) errores.push({ campo: "mime", mensaje: "Solo videos" });
  if (typeof b.bytes !== "number" || !(b.bytes > 0) || b.bytes > 5 * 1024 ** 3) errores.push({ campo: "bytes", mensaje: "Hasta 5 GB por video" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const t = await TABLEROS.ver(p.id, yoTablero(ctx));
  if (!t.puedeEditar) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien edita el tablero sube videos");
  if (!t.columnas.some((c) => c.id === p.col && c.tipo === "file") || !t.items.some((i) => i.id === p.item)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa celda");
  const marca = crypto.randomUUID().replace(/-/g, "");
  E.videosDrive[marca] = { nombre, mime: b.mime as string, contenido: null };
  const ref = firmarVideo({ p: t.id, i: p.item, c: p.col, a: typeof b.archivoId === "string" ? b.archivoId : null, n: nombre, m: b.mime as string, k: marca } satisfies SubidaVideoMock, 7 * 86_400)!;
  return { url: `/api/v1/__pruebas/subida-video/${marca}`, ref };
});
ruta("POST", "/tableros/:id/items/:item/columnas/:col/videos/listo", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  const s = leerVideo<SubidaVideoMock>((await cuerpo<{ ref?: unknown }>(req))?.ref);
  if (!s || s.p !== p.id || s.i !== p.item || s.c !== p.col) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "ref", mensaje: "Esa subida no es de esta celda o ya venció" }]);
  const v = E.videosDrive[s.k];
  if (!v?.contenido) throw new ErrorApi(409, "SUBIDA_INCOMPLETA", "El video todavía no terminó de subir");
  return ARCHIVOS_TABLERO.registrarDrive(repoArchivosTablero, p.id, p.item, p.col, yoTablero(ctx), { nombre: s.n, mime: s.m, bytes: v.contenido.byteLength, driveId: s.k, archivoId: s.a });
});
ruta("GET", "/tableros/:id/archivos/:archivo/enlace", async (ctx, p) => {
  equipoOInvitado(ctx);
  await TABLEROS.ver(p.id, yoTablero(ctx));
  const v = await repoArchivosTablero.driveDe(p.id, p.archivo);
  if (!v) throw new ErrorApi(404, "NO_ENCONTRADO", "Ese archivo no es un video de Drive");
  return { url: `/api/v1/videos-tablero/${firmarVideo({ d: v.driveId, m: v.mime }, 4 * 3600)}`, expiraEn: new Date(Date.now() + 4 * 3_600_000).toISOString() };
});
/** La subida «directa a Drive» y el reproductor por tramos, en la demo. */
async function videoMock(req: Request, camino: string): Promise<Response | null> {
  const subida = camino.match(/^\/__pruebas\/subida-video\/(\w+)$/);
  if (subida && req.method === "PUT") {
    const v = E.videosDrive[subida[1]];
    if (!v) return new Response(null, { status: 404 });
    v.contenido = new Uint8Array(await req.arrayBuffer());
    return Response.json({ id: subida[1] });
  }
  const ver = camino.match(/^\/videos-tablero\/([\w.-]+)$/);
  if (ver && (req.method === "GET" || req.method === "HEAD")) {
    const t = leerVideo<{ d: string; m: string }>(ver[1]);
    const v = t ? E.videosDrive[t.d] : undefined;
    if (!t || !v?.contenido) throw new ErrorApi(403, "URL_VENCIDA", "Este enlace ya venció");
    const total = v.contenido.byteLength;
    const r = (req.headers.get("range") ?? "").match(/^bytes=(\d+)-(\d*)$/);
    const ini = r ? Number(r[1]) : 0;
    const fin = r && r[2] ? Math.min(Number(r[2]), total - 1) : total - 1;
    const tramo = v.contenido.slice(ini, fin + 1);
    return new Response(req.method === "HEAD" ? null : tramo, { status: r ? 206 : 200, headers: { "content-type": t.m, "accept-ranges": "bytes", "content-length": String(tramo.byteLength), ...(r ? { "content-range": `bytes ${ini}-${fin}/${total}` } : {}) } });
  }
  return null;
}

ruta("POST", "/tableros/:id/items/:item/columnas/:col/archivos", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  return ARCHIVOS_TABLERO.subir(repoArchivosTablero, p.id, p.item, p.col, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("DELETE", "/tableros/:id/items/:item/columnas/:col/archivos/:archivo", async (ctx, p) => {
  soloEquipo(ctx);
  return ARCHIVOS_TABLERO.quitar(repoArchivosTablero, p.id, p.item, p.col, p.archivo, yoTablero(ctx));
});
ruta("GET", "/tableros/:id/archivos/:archivo", async (ctx, p, q) => {
  equipoOInvitado(ctx);
  return ARCHIVOS_TABLERO.bajar(repoArchivosTablero, p.id, p.archivo, yoTablero(ctx), q.get("enLinea") === "1");
});
ruta("POST", "/tableros/:id/items/:item/columnas/:col/archivos/:archivo/versiones", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  return ARCHIVOS_TABLERO.nuevaVersion(repoArchivosTablero, p.id, p.item, p.col, p.archivo, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
/** 24 nov: cuántos comentarios tiene cada archivo del tablero (igual que el backend real). */
ruta("GET", "/tableros/:id/comentarios-archivos", async (ctx, p) => {
  equipoOInvitado(ctx);
  await TABLEROS.ver(p.id, yoTablero(ctx));
  const datos: Record<string, number> = {};
  for (const c of E.comentariosArchivo) if (c.proyectoId === p.id) datos[c.archivoId] = (datos[c.archivoId] ?? 0) + 1;
  return { datos };
});

ruta("GET", "/tableros/:id/archivos/:archivo/comentarios", async (ctx, p) => {
  equipoOInvitado(ctx);
  return ARCHIVOS_TABLERO.comentarios(repoArchivosTablero, p.id, p.archivo, yoTablero(ctx), await repoParaTablero(ctx, p.id));
});
ruta("POST", "/tableros/:id/archivos/:archivo/comentarios", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  autorActual = ctx.usuario.id;
  return ARCHIVOS_TABLERO.comentar(repoArchivosTablero, p.id, p.archivo, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req), await repoParaTablero(ctx, p.id));
});
ruta("PATCH", "/tableros/:id/archivos/:archivo/comentarios/:comentario", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  return ARCHIVOS_TABLERO.editarComentario(repoArchivosTablero, p.id, p.archivo, p.comentario, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req), await repoParaTablero(ctx, p.id));
});
ruta("DELETE", "/tableros/:id/archivos/:archivo/comentarios/:comentario", async (ctx, p) => {
  equipoOInvitado(ctx);
  return ARCHIVOS_TABLERO.borrarComentario(repoArchivosTablero, p.id, p.archivo, p.comentario, yoTablero(ctx), await repoParaTablero(ctx, p.id));
});

const ACTUALIZACIONES = crearActualizaciones((status, codigo, titulo, errores) => new ErrorApi(status, codigo, titulo, undefined, errores), TABLEROS);
const repoActualizaciones = (ctx: Ctx): RepoActualizaciones => ({
  listar: async (proyectoId, itemId) => E.actualizacionesTablero.filter((a) => a.proyectoId === proyectoId && a.itemId === itemId),
  conteo: async (proyectoId) => E.actualizacionesTablero.filter((a) => a.proyectoId === proyectoId).reduce<Record<string, number>>((r, a) => ({ ...r, [a.itemId]: (r[a.itemId] ?? 0) + 1 }), {}),
  crear: async (a) => {
    const id = crypto.randomUUID();
    E.actualizacionesTablero.push({ id, proyectoId: a.proyectoId, itemId: a.itemId, padreId: a.padreId, autorId: ctx.usuario.id, autor: ctx.usuario.nombre, texto: a.texto, menciones: a.menciones, creadoEn: new Date().toISOString(), editadoEn: null });
    return id;
  },
  ultimas: async (proyectoId) => {
    const r: Record<string, { autorId: string | null; autor: string; texto: string; creadoEn: string }> = {};
    for (const a of E.actualizacionesTablero.filter((x) => x.proyectoId === proyectoId)) {
      if (!r[a.itemId] || a.creadoEn >= r[a.itemId].creadoEn) r[a.itemId] = { autorId: a.autorId, autor: a.autor, texto: a.texto, creadoEn: a.creadoEn };
    }
    return r;
  },
  una: async (proyectoId, id) => E.actualizacionesTablero.find((a) => a.proyectoId === proyectoId && a.id === id) ?? null,
  borrar: async (proyectoId, id) => { E.actualizacionesTablero = E.actualizacionesTablero.filter((a) => !(a.proyectoId === proyectoId && (a.id === id || a.padreId === id))); },
  editar: async (proyectoId, id, texto) => { const a = E.actualizacionesTablero.find((x) => x.proyectoId === proyectoId && x.id === id); if (a) Object.assign(a, { texto, editadoEn: new Date().toISOString() }); },
  equipo: async () => E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false).map((u) => ({ id: u.id, nombre: u.nombre, empleadoId: u.inooworkEmpleadoId ?? null })),
  avisar: async (usuarioId, titulo, cuerpo, enlace) => { E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId, titulo, cuerpo, enlace, creadoEn: new Date().toISOString() }); },
});
/** 17 nov: a un invitado de afuera, la lista para @mencionar es solo la gente de ese tablero, no todo el equipo. */
async function repoParaTablero(ctx: Ctx, proyectoId: string): Promise<RepoActualizaciones> {
  const repo = repoActualizaciones(ctx);
  if (!deAfuera(ctx)) return repo;
  const t = await TABLEROS.ver(proyectoId, yoTablero(ctx));
  const ids = new Set(t.personas.map((x) => x.id));
  return { ...repo, equipo: async () => (await repoActualizaciones(ctx).equipo()).filter((x) => !!x.empleadoId && ids.has(x.empleadoId)) };
}
// ───────────────────────────── Actualizaciones de los ítems (12 nov): la conversación de cada ítem, como en Monday

ruta("GET", "/tableros/:id/actualizaciones", async (ctx, p) => {
  equipoOInvitado(ctx);
  return ACTUALIZACIONES.conteo(await repoParaTablero(ctx, p.id), p.id, yoTablero(ctx));
});
ruta("GET", "/tableros/:id/items/:item/actualizaciones", async (ctx, p) => {
  equipoOInvitado(ctx);
  return ACTUALIZACIONES.listar(await repoParaTablero(ctx, p.id), p.id, p.item, yoTablero(ctx));
});
ruta("POST", "/tableros/:id/items/:item/actualizaciones", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  return ACTUALIZACIONES.crear(await repoParaTablero(ctx, p.id), p.id, p.item, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("PATCH", "/tableros/:id/items/:item/actualizaciones/:act", async (ctx, p, _q, req) => {
  equipoOInvitado(ctx);
  return ACTUALIZACIONES.editar(await repoParaTablero(ctx, p.id), p.id, p.item, p.act, yoTablero(ctx), await cuerpo<Record<string, unknown>>(req));
});
ruta("DELETE", "/tableros/:id/items/:item/actualizaciones/:act", async (ctx, p) => {
  equipoOInvitado(ctx);
  return ACTUALIZACIONES.borrar(await repoParaTablero(ctx, p.id), p.id, p.item, p.act, yoTablero(ctx));
});

// ───────────────────────────── Importar de Monday (9 nov): una importación masiva que hace el nivel ADMIN

const MONDAY = crearImportadorMonday((status, codigo, titulo, errores) => new ErrorApi(status, codigo, titulo, undefined, errores), TABLEROS);
const repoMonday = (): RepoMonday => ({
  importaciones: async () => E.importacionesMonday.map((x) => ({ ...x })),
  equipo: async () => E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false).map((u) => ({ id: u.id, nombre: u.nombre, email: u.email ?? null, empleadoId: u.inooworkEmpleadoId ?? null })),
  guardar: async (reg, filas) => {
    E.importacionesMonday = E.importacionesMonday.filter((x) => x.tableroId !== reg.tableroId).concat({ tableroId: reg.tableroId, nombre: reg.nombre, proyectoId: reg.proyectoId, en: new Date().toISOString() });
    E.historialMonday.push(...filas.map((f) => ({ ...f, proyectoId: reg.proyectoId })));
  },
  historial: async (proyectoId, itemId) => E.historialMonday.filter((h) => h.proyectoId === proyectoId && h.itemId === itemId),
  archivo: async (proyectoId, archivoId) => E.historialMonday.filter((h) => h.proyectoId === proyectoId).flatMap((h) => h.archivos).find((a) => a.id === archivoId) ?? null,
  almacen: null,
  clientes: async () => E.clientes.filter((c) => c.estado !== "BAJA").map((c) => ({ id: c.id, nombre: c.nombre })),
  asegurarCliente: async (nombre) => String(asegurarClienteMock(ctxMonday!, nombre)),
});
ruta("POST", "/integraciones/monday/asignar-clientes", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpo<{ aplicar?: unknown }>(req);
  return TABLEROS.clientesDeMonday({
    aplicar: b.aplicar === true,
    asegurar: async (nombre, conFicha) => (conFicha ? String(asegurarClienteMock(ctx, nombre)) : clienteExistente(nombre, E.clientes)?.nombre ?? nombre),
  });
});
ruta("POST", "/integraciones/monday/importar-pendientes", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  ctxMonday = ctx;
  const b = await cuerpo<{ limite?: unknown; archivarAntesDe?: unknown }>(req);
  const conFicha = E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false && u.inooworkEmpleadoId);
  const respaldo = (conFicha.find((u) => nivelDe(u) === "ADMIN") ?? conFicha.find((u) => nivelDe(u) === "CUENTA") ?? conFicha[0])?.id ?? null;
  return MONDAY.importarPendientes(repoMonday(), { empleadoId: null, esAdmin: true, usuarioId: ctx.usuario.id, nombre: "Importación de Monday", departamento: null },
    { limite: typeof b.limite === "number" ? b.limite : 5, liderRespaldo: respaldo, archivarAntesDe: typeof b.archivarAntesDe === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.archivarAntesDe) ? b.archivarAntesDe : null });
});
let ctxMonday: Ctx | null = null;
const soloAdminMonday = (ctx: Ctx) => {
  soloEquipo(ctx);
  ctxMonday = ctx;
  if (!esNivelAdmin(ctx)) throw new ErrorApi(403, "SIN_PERMISO", "La importación de Monday la hace el nivel Admin");
};
ruta("GET", "/monday/tableros", async (ctx) => {
  soloAdminMonday(ctx);
  return MONDAY.listar(repoMonday(), yoTablero(ctx));
});
ruta("GET", "/monday/tableros/:id", async (ctx, p) => {
  soloAdminMonday(ctx);
  return MONDAY.previa(repoMonday(), p.id, yoTablero(ctx));
});
ruta("POST", "/monday/tableros/:id/importar", async (ctx, p, _q, req) => {
  soloAdminMonday(ctx);
  const u = ctx.usuario;
  return MONDAY.importar(repoMonday(), p.id, { ...yoTablero(ctx), usuarioId: u.id, departamento: departamentoDe({ area: u.area ?? null, rolEquipo: u.rolEquipo ?? null }) }, await cuerpo<Record<string, unknown>>(req));
});
ruta("GET", "/tableros/:id/items/:item/historial-monday", async (ctx, p) => {
  soloEquipo(ctx);
  return MONDAY.historial(repoMonday(), p.id, p.item, yoTablero(ctx));
});
ruta("GET", "/tableros/:id/archivos-monday/:archivo", async (ctx, p) => {
  soloEquipo(ctx);
  return MONDAY.descargar(repoMonday(), p.id, p.archivo, yoTablero(ctx));
});

// Búsqueda global del equipo (6 nov): solo lo que cada persona puede ver.
ruta("GET", "/buscar", async (ctx, _p, q) => {
  soloEquipo(ctx);
  const texto = textoBusqueda(q.get("q"));
  if (!texto) return { datos: [] };
  const a = alcance(ctx);
  const mio = deMisProyectos(ctx);
  const nombre = new Map(E.clientes.map((c) => [c.id, c.nombre]));
  const c: Candidato[] = [];
  for (const cl of E.clientes) if (veCuenta(a, cl.id)) c.push({ tipo: "CLIENTE", id: cl.id, titulo: cl.nombre, detalle: null, enlace: `/equipo/clientes/${cl.id}` });
  for (const s of E.servicios) {
    if (!mio(s.id, s.clienteId)) continue;
    const p = proyectoPipeline(s);
    c.push({ tipo: "PROYECTO", id: s.id, titulo: p.titulo, detalle: p.clienteNombre, enlace: `/equipo/proyectos/${s.id}` });
  }
  for (const e of E.entregables) if (mio(e.servicioContratadoId, e.clienteId)) c.push({ tipo: "ENTREGABLE", id: e.id, titulo: e.titulo, detalle: nombre.get(e.clienteId) ?? null, enlace: `/equipo/entregables/${e.id}` });
  for (const r of E.requerimientos) if (mio(r.servicioContratadoId, r.clienteId)) c.push({ tipo: "REQUERIMIENTO", id: r.id, titulo: r.titulo, detalle: nombre.get(r.clienteId) ?? null, enlace: `/equipo/proyectos/${r.servicioContratadoId}` });
  // En la demo los tickets son de la primera cuenta.
  const duenoTickets = E.clientes[0]?.id;
  if (duenoTickets && veCuenta(a, duenoTickets)) for (const t of E.tickets) c.push({ tipo: "TICKET", id: t.id, titulo: `#${t.numero} ${t.asunto}`, detalle: nombre.get(duenoTickets) ?? null, enlace: `/equipo/clientes/${duenoTickets}` });
  try {
    for (const t of (await TABLEROS.listar(yoTablero(ctx))).datos) c.push({ tipo: "TABLERO", id: t.id, titulo: t.nombre, detalle: t.cliente, enlace: `/equipo/proyectos/tableros/${t.id}` });
  } catch {
    /* si InooWork no responde, se busca en lo demás */
  }
  return { datos: buscar(c, texto) };
});

// Tableros culminados (6 nov): el proceso diario les pone fecha y a los 14 días los archiva en InooWork.
ruta("POST", "/integraciones/tableros/archivar", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpoOpcional(req);
  return TABLEROS.archivarCulminados(typeof b.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha) ? b.fecha : D.HOY.slice(0, 10));
});

// Recordatorios (fase 18): n8n, una vez al día. Lo que vence o pasa el próximo día hábil, una sola vez.
ruta("POST", "/integraciones/recordatorios", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpo<{ fecha?: unknown }>(req);
  const hoy = typeof b.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha) ? b.fecha : D.HOY.slice(0, 10);
  const v = ventanaRecordatorio(hoy, noHabiles());
  const enviado = new Set(E.recordatoriosEnviados);
  const nuevo = (clave: string) => !enviado.has(clave) && (E.recordatoriosEnviados.push(clave), enviado.add(clave), true);
  let tareas = 0;
  let requerimientos = 0;
  let reuniones = 0;
  for (const t of E.tareas.filter((x) => x.estado !== "HECHA" && x.responsableId && enVentana(x.fechaLimite, v))) {
    if (!nuevo(claveRecordatorio("tarea.por_vencer", t.id, t.fechaLimite!))) continue;
    const s = E.servicios.find((x) => x.id === t.servicioContratadoId);
    emitir("tarea.por_vencer", s?.clienteId ?? null, { tareaId: t.id, titulo: t.titulo, servicioContratadoId: t.servicioContratadoId, responsableId: t.responsableId, fechaLimite: t.fechaLimite });
    tareas++;
  }
  for (const r of E.requerimientos.filter((x) => pendienteParaCliente(x.estado) && enVentana(x.fechaLimite, v))) {
    if (!nuevo(claveRecordatorio("requerimiento.por_vencer", r.id, r.fechaLimite))) continue;
    emitir("requerimiento.por_vencer", r.clienteId, { requerimientoId: r.id, titulo: r.titulo, servicioContratadoId: r.servicioContratadoId, fechaLimite: r.fechaLimite });
    requerimientos++;
  }
  for (const r of E.reuniones.filter((x) => x.estado === "PROGRAMADA" && enVentana(enLima(x.fecha).fecha, v))) {
    if (!nuevo(claveRecordatorio("reunion.proxima", r.id, enLima(r.fecha).fecha))) continue;
    emitir("reunion.proxima", r.clienteId, { reunionId: r.id, titulo: r.titulo, servicioContratadoId: r.servicioContratadoId, fecha: r.fecha });
    reuniones++;
  }
  return { tareas, requerimientos, reuniones };
});

ruta("POST", "/integraciones/requerimientos/atrasos", (ctx) => {
  soloServicio(ctx);
  let revisados = 0;
  let corridos = 0;
  for (const r of E.requerimientos.filter((x) => pendienteParaCliente(x.estado) && x.fechaLimite < D.HOY.slice(0, 10))) {
    revisados++;
    const delta = aplicarAtraso(r, D.HOY);
    if (!delta) continue;
    corridos++;
    emitir("requerimiento.atrasado", r.clienteId, { requerimientoId: r.id, servicioContratadoId: r.servicioContratadoId, diasAtraso: r.diasCorridos, diasCorridosHoy: delta });
    registrarCorreo(E.usuarios[0].email, `No podemos avanzar sin «${r.titulo}»`, "requerimiento.atrasado");
  }
  return { revisados, corridos };
});

// Standby por inactividad (16 oct): igual que el backend real. `fecha` simula otro día.
// Etapas del mes (pendiente desde la fase 1): n8n la llama el día 1 (o unos días antes, con el mes
// siguiente). Los servicios mensuales vigentes sin etapas en ese mes las reciben de su plantilla.
ruta("POST", "/integraciones/servicios/etapas-del-mes", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpoOpcional(req);
  const periodo = b.periodo === undefined ? D.PERIODO : b.periodo;
  const error = validarPeriodoEtapas(periodo, D.PERIODO);
  if (error) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "periodo", mensaje: error }]);
  const p = periodo as string;
  const toca = E.servicios.filter((s) => tocaEtapasDelMes(s, p));
  const creados: string[] = [];
  for (const s of toca) {
    if (E.etapas.some((e) => e.servicioContratadoId === s.id && e.periodo === p)) continue;
    const etapas = etapasDelProyectoNuevo(plantillaPara(s.codigo, s.variante)!, null, `${p}-01`, noHabiles(), s.detalle);
    if (!etapas.length) continue;
    for (const e of etapas) {
      E.etapas.push({ id: nuevoId(20), servicioContratadoId: s.id, clienteId: s.clienteId, periodo: p, orden: e.orden, nombre: e.nombre, avancePct: e.avancePct, esperaCliente: e.esperaCliente, reunionClave: e.reunionClave, estado: "SIN_INICIAR", fechaInicio: e.fechaInicio, fechaEstimada: e.fechaEstimada, fechaFin: null });
    }
    creados.push(s.id);
    emitir("etapa.actualizada", s.clienteId, { servicioContratadoId: s.id, periodo: p, motivo: "MES_NUEVO", etapas: etapas.length });
  }
  return { periodo: p, revisados: toca.length, creados: creados.length, servicioIds: creados };
});

ruta("POST", "/integraciones/servicios/inactividad", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpo<{ fecha?: unknown }>(req);
  if (b.fecha !== undefined && !(typeof b.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha))) {
    throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "fecha", mensaje: "Usa el formato AAAA-MM-DD" }]);
  }
  const ahora = typeof b.fecha === "string" ? `${b.fecha}T17:00:00Z` : D.HOY;
  if (!standbyAutomatico()) return { revisados: 0, avisados: 0, enStandby: 0 }; // 11 dic: apagado
  let revisados = 0;
  let avisados = 0;
  let enStandby = 0;
  for (const c of E.clientes.filter((x) => (x.estado ?? "ACTIVO") !== "BAJA")) {
    const activos = serviciosDe(c.id).filter((s) => s.estado === "ACTIVO");
    if (!activos.length) continue;
    revisados++;
    const ultima = c.ultimaActividad ?? D.HOY;
    const ids = activos.map((s) => s.id).sort();
    const decision = decisionInactividad(ultima, ahora, !!c.avisoInactividadEn);
    if (decision === "AVISAR") {
      avisados++;
      c.avisoInactividadEn = new Date().toISOString();
      emitir("servicio.standby_proximo", c.id, { servicioIds: ids, fechaStandby: fechaStandby(ultima), diasSinActividad: diasInactivo(ultima, ahora) });
    } else if (decision === "STANDBY") {
      enStandby++;
      for (const s of activos) {
        s.estado = "STANDBY";
        s.standbyDesde = new Date().toISOString();
      }
      emitir("servicio.standby", c.id, { servicioIds: ids, diasSinActividad: diasInactivo(ultima, ahora) });
    }
  }
  return { revisados, avisados, enStandby };
});

// Resultados y avance
ruta("GET", "/clientes/:id/reportes/resultados", (ctx, p) => {
  accesoCliente(ctx, p.id, true);
  const R = D.RESULTADOS;
  const dias = ["2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05", "2026-10-06"];
  const total = R.recorrido[0].valor;
  const r: S<"ReporteResultados"> = {
    periodo: R.periodo,
    comparativa: R.comparativa,
    esMuestra: true,
    notas: ["Solo canales orgánicos; Paid media no está contratado."],
    indicadores: R.indicadores as S<"ReporteResultados">["indicadores"],
    canales: R.canales.map((c) => ({ canal: c.canal, metrica: "VISITAS_SITIO" as const, total: c.total, variacionPct: c.variacionPct, puntos: c.valores.map((valor, i) => ({ fecha: dias[i], valor })) })),
    recorrido: R.recorrido.map((e, i, arr) => ({ ...e, pctEtapaAnterior: i ? Math.round((e.valor / arr[i - 1].valor) * 1000) / 10 : null, fuente: "MANUAL" as const })),
    lectura: R.lectura,
    informeDisponible: total > 0,
  };
  return r;
});
ruta("GET", "/clientes/:id/reportes/informe", (ctx, p) => {
  accesoCliente(ctx, p.id, true);
  return { url: "/muestras/informe-demo.pdf", metodo: "GET", expiraEn: new Date(Date.now() + 900_000).toISOString() };
});
/** Avance de un servicio: etapas de su plantilla (o del mes) e ítems sincronizados de InooWork si los hay. */
function avanceServicio(s: D.ServicioContratadoDemo, equipo = false, periodo = D.PERIODO): S<"AvanceServicio"> {
  const v = servicioVista(s, periodo);
  const a = v.avance;
  return {
    servicioContratadoId: s.id,
    codigo: s.codigo,
    nombre: v.nombre,
    titulo: v.titulo,
    variante: v.variante,
    detalle: s.detalle,
    responsable: v.responsable,
    estado: a.etapasCompletadas === a.totalEtapas && a.totalEtapas > 0 ? "COMPLETADO" : s.estado === "PAUSADO" || s.estado === "STANDBY" ? s.estado : a.etapasCompletadas === 0 && a.etapaActual?.estado === "SIN_INICIAR" ? "SIN_INICIAR" : "EN_CURSO",
    progreso: v.progreso,
    avance: a,
    etapas: etapasDe(s, periodo).map((e) => etapaVista(e, equipo)),
    ...(equipo ? { columnas: E.columnasEtapa.filter((c) => c.servicioContratadoId === s.id).map(({ id, nombre, tipo, opciones }) => ({ id, nombre, tipo, opciones })) } : {}),
    hitos: E.hitosInooWork[s.id] ?? [],
    siguientePaso: s.siguientePaso ? { texto: `Siguiente paso: ${s.siguientePaso}`, responsable: persona(E.usuarios[2].id)! } : null,
    sincronizadoEn: E.sincronizadoEn[s.id] ?? "2026-10-06T14:55:00Z",
  };
}

ruta("GET", "/clientes/:id/avance", (ctx, p) => {
  const c = accesoCliente(ctx, p.id);
  const ps = piezasDelMes(c.id);
  const r: S<"AvanceCliente"> = {
    periodo: D.PERIODO,
    resumenMes: progreso(ps, cuotaMensual(c.id)),
    piezasPorRevisar: ps.filter((x) => x.estado === "LISTO_REVISION" && paraCliente(x)).map((x) => ({ id: x.id, titulo: x.titulo, fechaProgramada: iso(x.fecha) })),
    servicios: ordenados(serviciosDe(c.id).filter((s) => deMisProyectos(ctx)(s.id, c.id))).map((s) => avanceServicio(s, ctx.esEquipo)),
  };
  return r;
});

// Soporte
ruta("GET", "/clientes/:id/tickets", (ctx, p, q) => {
  accesoCliente(ctx, p.id, true);
  const abierto = (t: { estado: string }) => !["RESUELTO", "CERRADO"].includes(t.estado);
  let ts = [...E.tickets].sort((a, b) => b.numero - a.numero);
  if (q.get("servicioContratadoId")) ts = ts.filter((t) => t.servicioContratadoId === q.get("servicioContratadoId"));
  if (q.get("grupo") === "ABIERTOS") ts = ts.filter(abierto);
  if (q.get("grupo") === "RESUELTOS") ts = ts.filter((t) => !abierto(t));
  if (q.get("q")) {
    const t = q.get("q")!.toLowerCase().replace("#", "");
    ts = ts.filter((x) => x.asunto.toLowerCase().includes(t) || String(x.numero).includes(t));
  }
  return {
    datos: ts.map(ticketVista),
    paginacion: { siguienteCursor: null, total: ts.length },
    conteos: { todos: E.tickets.length, abiertos: E.tickets.filter(abierto).length, resueltos: E.tickets.filter((t) => !abierto(t)).length },
  };
});
ruta("POST", "/clientes/:id/tickets", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id, true);
  const b = await cuerpo<{ asunto?: string; categoria?: string; descripcion?: string; servicioContratadoId?: string }>(req);
  const errores: { campo: string; mensaje: string }[] = [];
  // Ticket de un servicio: solo el soporte continuo los recibe, y la categoría sale de su variante.
  const sc = b.servicioContratadoId ? E.servicios.find((x) => x.id === b.servicioContratadoId && x.clienteId === p.id) : undefined;
  if (b.servicioContratadoId && !sc) errores.push({ campo: "servicioContratadoId", mensaje: "Ese servicio no es de este cliente" });
  if (sc && sc.codigo !== "SOPORTE_CONTINUO") throw new ErrorApi(422, "SERVICIO_SIN_SOPORTE", "Este servicio no incluye soporte por tickets", "Para consultas sobre este proyecto, déjanos un comentario en su perfil.");
  if (sc) b.categoria = sc.variante === "CRM" ? "CRM" : "WEB";
  if (!b.asunto || b.asunto.trim().length < 3) errores.push({ campo: "asunto", mensaje: "Escribe un asunto de al menos 3 caracteres" });
  if (!b.categoria || !["MARKETING", "DISENO", "WEB", "CRM", "FACTURACION", "OTRO"].includes(b.categoria)) errores.push({ campo: "categoria", mensaje: "Elige una categoría" });
  if (!b.descripcion?.trim()) errores.push({ campo: "descripcion", mensaje: "Describe tu solicitud" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const numero = Math.max(...E.tickets.map((t) => t.numero)) + 1;
  const ahora = new Date().toISOString();
  const t = { id: D.uid(8, numero), numero, asunto: b.asunto!.trim(), categoria: b.categoria!, estado: "ABIERTO", resumenEstado: "Recibimos tu consulta. Te responderemos pronto.", creadoEn: ahora, actualizadoEn: ahora, descripcion: b.descripcion!.trim(), servicioContratadoId: sc?.id ?? null };
  E.tickets.push(t);
  emitir("ticket.creado", p.id, { ticketId: t.id, numero, categoria: t.categoria, asunto: t.asunto, descripcion: t.descripcion, servicioContratadoId: t.servicioContratadoId, usuarioId: ctx.usuario.id });
  registrarCorreo(ctx.usuario.email, `Recibimos tu ticket #${numero}`, "ticket.creado");
  return { __status: 201, ...ticketVista(t) };
});
ruta("GET", "/tickets/:id", (ctx, p) => {
  const t = E.tickets.find((x) => x.id === p.id);
  if (!t) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  accesoCliente(ctx, E.clientes[0].id);
  return { ...ticketVista(t), descripcion: t.descripcion, mensajes: (t.mensajes ?? []).map((m, i) => ({ id: D.uid(16, i + 1), autorNombre: m.autor, texto: m.texto, creadoEn: m.creadoEn })) };
});
ruta("POST", "/tickets/:id/mensajes", async (ctx, p, _q, req) => {
  const t = E.tickets.find((x) => x.id === p.id);
  if (!t) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  const b = await cuerpo<{ texto?: string }>(req);
  if (!b.texto?.trim()) throw new ErrorApi(422, "VALIDACION", "Escribe un mensaje");
  (t.mensajes ??= []).push({ autor: ctx.usuario.nombre, texto: b.texto.trim(), creadoEn: new Date().toISOString() });
  if (!ctx.esEquipo) emitir("ticket.mensaje_cliente", E.clientes[0].id, { ticketId: t.id, usuarioId: ctx.usuario.id });
  return { __status: 201, ok: true };
});

// Panel interno
function filaPanel(c: D.ClienteDemo): S<"FilaPanelCliente"> {
  const diasPago = pagoDe(c).situacion === "ATRASADO" ? diasAtrasoPago(pagoDe(c).atrasadoDesde, D.HOY) : 0;
  const ps = piezasDe(c.id);
  const atrasadas = c.resumenFijo?.atrasadas ?? 0;
  const porAprobar = c.resumenFijo?.porAprobar ?? ps.filter((x) => x.estado === "LISTO_REVISION" && paraCliente(x)).length;
  const pct = Math.round((gastoDe(c) / c.limiteGastoIaUsd) * 100);
  const alerta = pct >= 80;
  const estadoOperativo = atrasadas > 0 ? "ATENCION" : porAprobar === 0 ? "AL_DIA" : "EN_CURSO";
  return {
    cliente: { id: c.id, nombre: c.nombre, slug: c.slug, estado: "ACTIVO", logoUrl: null },
    contactoPrincipalNombre: c.contactoNombre,
    accountManagerNombre: "Diego Castro",
    proyectosActivos: PROYECTOS_DEMO.filter((p) => !p.archived && !p.deleted && p.clientName?.trim().toLowerCase() === c.nombre.toLowerCase() && p.status !== "Completado" && p.status !== "Cancelado").length,
    serviciosActivos: E.servicios.filter((x) => x.clienteId === c.id && x.estado !== "FINALIZADO").length,
    estadoOperativo,
    atrasadas,
    porAprobar,
    ticketsAbiertos: 0,
    ticketsFueraSla: 0,
    gastoIa: { gastoUsd: gastoDe(c), limiteUsd: c.limiteGastoIaUsd, pctLimite: pct, alerta },
    pagoAtrasadoDias: alertaPago(pagoDe(c).situacion, diasPago) ? diasPago : null,
  };
}
ruta("GET", "/panel/clientes", (ctx, _p, q) => {
  soloEquipo(ctx);
  // 2 nov: cada uno ve sus cuentas; el nivel ADMIN, todas.
  const clientes = E.clientes.filter((c) => veCliente(ctx, c.id, true));
  let filas = clientes.map(filaPanel);
  const gasto = E.clientes.reduce((s, c) => s + gastoDe(c), 0);
  const limite = E.clientes.reduce((s, c) => s + c.limiteGastoIaUsd, 0);
  const conRetraso = E.servicios.filter((s) => s.estado === "ACTIVO" && etapasDe(s).some((e) => etapaAtrasada(e, D.HOY)));
  const resumen: S<"ResumenAgencia"> = {
    clientesActivos: E.clientes.length,
    proyectosConRetraso: conRetraso.length,
    retrasoPorCliente: E.clientes
      .map((c) => ({ clienteNombre: c.nombre, proyectos: conRetraso.filter((s) => s.clienteId === c.id).length }))
      .filter((x) => x.proyectos),
    requerimientosAtrasados: E.requerimientos.filter((r) => pendienteParaCliente(r.estado) && diasAtraso(r.fechaLimite, D.HOY, noHabiles()) > 0).length,
    piezasAtrasadas: filas.reduce((s, f) => s + f.atrasadas, 0),
    atrasadasPorCliente: filas.filter((f) => f.atrasadas).map((f) => ({ clienteNombre: f.cliente.nombre, atrasadas: f.atrasadas })),
    aprobacionesPendientes: filas.reduce((s, f) => s + f.porAprobar, 0),
    gastoIaUsd: gasto,
    limiteIaUsd: limite,
    pctLimite: Math.round((gasto / limite) * 1000) / 10,
    clientesSobreUmbral: filas.filter((f) => f.gastoIa.alerta).map((f) => ({ clienteId: f.cliente.id, clienteNombre: f.cliente.nombre, gastoUsd: f.gastoIa.gastoUsd, limiteUsd: f.gastoIa.limiteUsd, pctLimite: f.gastoIa.pctLimite })),
  };
  if (q.get("q")) {
    const t = q.get("q")!.toLowerCase();
    filas = filas.filter((f) => f.cliente.nombre.toLowerCase().includes(t) || (f.contactoPrincipalNombre ?? "").toLowerCase().includes(t));
  }
  if (q.get("estadoOperativo")) filas = filas.filter((f) => f.estadoOperativo === q.get("estadoOperativo"));
  return { resumen, datos: filas, paginacion: { siguienteCursor: null, total: filas.length } };
});
ruta("GET", "/panel/clientes/exportar", (ctx) => {
  soloEquipo(ctx);
  const filas = E.clientes.map(filaPanel);
  const csv = ["cliente,contacto,estado,atrasadas,por_aprobar,gasto_ia_usd,limite_ia_usd"]
    .concat(filas.map((f) => [f.cliente.nombre, f.contactoPrincipalNombre, f.estadoOperativo, f.atrasadas, f.porAprobar, f.gastoIa.gastoUsd, f.gastoIa.limiteUsd].join(",")))
    .join("\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="panel-octubre-2026.csv"' } });
});
const COLUMNA: Record<D.Estado, S<"ColumnaBandeja">> = {
  BORRADOR: "BORRADOR",
  EN_REVISION_INTERNA: "EN_REVISION",
  LISTO_REVISION: "EN_REVISION",
  APROBADO_CLIENTE: "APROBADO",
  CAMBIOS_SOLICITADOS: "CAMBIOS_SOLICITADOS",
  PUBLICADO: "PUBLICADO",
};
ruta("GET", "/panel/piezas", (ctx, _p, q) => {
  soloEquipo(ctx);
  const mio = deMisProyectos(ctx);
  let ps = E.piezas.filter((x) => mio(x.servicioId, x.clienteId));
  if (q.get("clienteId")) ps = ps.filter((x) => x.clienteId === q.get("clienteId"));
  if (q.get("servicioContratadoId")) ps = ps.filter((x) => x.servicioId === q.get("servicioContratadoId"));
  if (q.get("origen")) ps = ps.filter((x) => (x.versiones[x.versiones.length - 1]?.autorTipo ?? "AGENTE") === q.get("origen"));
  const orden: S<"ColumnaBandeja">[] = ["BORRADOR", "EN_REVISION", "APROBADO", "CAMBIOS_SOLICITADOS", "PUBLICADO"];
  const prog = progreso(ps, ps.length);
  const cliente = E.clientes.find((c) => c.id === q.get("clienteId"));
  const pct = cliente ? Math.round((gastoDe(cliente) / cliente.limiteGastoIaUsd) * 100) : 0;
  const r: S<"BandejaProduccion"> = {
    resumen: { total: ps.length, atrasadas: 0, aprobadas: prog.aprobadas, publicadas: prog.publicadas, porRevisar: prog.porRevisar, enProduccion: prog.enProduccion },
    alertaGastoIa: cliente && pct >= 80 ? { clienteNombre: cliente.nombre, gastoUsd: gastoDe(cliente), limiteUsd: cliente.limiteGastoIaUsd, pctLimite: pct } : null,
    columnas: orden.map((col) => {
      const de = ps.filter((x) => COLUMNA[x.estado] === col).sort((a, b) => a.fecha.localeCompare(b.fecha));
      return { columna: col, total: de.length, piezas: de.map((x) => resumenPieza(ctx, x, true)), siguienteCursor: null };
    }),
  };
  return r;
});
ruta("POST", "/clientes/:id/piezas", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const c = accesoCliente(ctx, p.id);
  const b = await cuerpo<{ tipo?: string; titulo?: string; canal?: string; fechaProgramada?: string; servicioContratadoId?: string }>(req);
  if (!b.tipo || !b.titulo?.trim()) throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, [{ campo: "titulo", mensaje: "Escribe un título" }]);
  const fecha = (b.fechaProgramada ?? D.HOY).slice(0, 10);
  const pieza: D.PiezaDemo = {
    id: nuevoId(5),
    clienteId: c.id,
    servicioId: b.servicioContratadoId ?? E.servicios[1].id,
    tipo: b.tipo,
    titulo: b.titulo.trim(),
    resumen: null,
    canal: b.canal ?? "Instagram",
    formato: ETIQUETA_TIPO[b.tipo] ?? "Pieza",
    fecha,
    estado: "BORRADOR",
    versionActual: 1,
    versionCliente: null,
    notaEstado: "Revisión interna pendiente",
    diseno: { fondo: "crema", titular: b.titulo.trim(), foto: true },
    versiones: [{ numero: 1, autorTipo: "PERSONA", agente: null, autorId: ctx.usuario.id, creadoEn: new Date().toISOString(), enviadaEn: null, enviadaPorId: null, contenido: { tipo: "COPY", copy: "" }, decision: null }],
  };
  E.piezas.push(pieza);
  return { __status: 201, ...piezaCompleta(ctx, pieza) };
});

// ───────────────────────────────────────────── catálogo, alta y edición de clientes

ruta("GET", "/servicios", () => ({
  datos: D.CATALOGO.map((k): S<"ServicioCatalogo"> => ({ codigo: k.codigo, nombre: k.nombre, descripcion: k.descripcion, modalidad: k.modalidad, variantes: k.variantes, unidad: k.unidad })),
}));

function validarClienteEntrada(b: S<"ClienteEntrada">, alta: boolean) {
  const errores: { campo: string; mensaje: string }[] = [];
  if (alta && !b.nombre?.trim()) errores.push({ campo: "nombre", mensaje: "Escribe el nombre del cliente" });
  else if (b.nombre !== undefined && !b.nombre.trim()) errores.push({ campo: "nombre", mensaje: "El nombre no puede quedar vacío" });
  if (b.limiteGastoIaUsd !== undefined && !(b.limiteGastoIaUsd > 0)) errores.push({ campo: "limiteGastoIaUsd", mensaje: "El límite de IA debe ser mayor a 0" });
  if (b.wordpressUrl && !/^https?:\/\//.test(b.wordpressUrl)) errores.push({ campo: "wordpressUrl", mensaje: "El enlace debe empezar con https://" });
  if (b.contactoPrincipalId && !E.usuarios.some((u) => u.id === b.contactoPrincipalId)) errores.push({ campo: "contactoPrincipalId", mensaje: "Ese usuario no existe" });
  if (b.fechaAniversario && !/^\d{4}-\d{2}-\d{2}$/.test(b.fechaAniversario)) errores.push({ campo: "fechaAniversario", mensaje: "Usa el formato AAAA-MM-DD" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
}

const slugDe = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Fase 17: Comercial pega la transcripción de la venta y el portal propone el alta (no guarda nada).
ruta("POST", "/clientes/propuesta-desde-transcripcion", async (ctx, _p, _q, req) => {
  exigirRol(ctx, null, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<{ transcripcion?: unknown }>(req);
  const errores = validarTranscripcion(b.transcripcion);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  return proponerAlta(almacenMock, { usuarioId: ctx.usuario.id, area: ctx.usuario.area }, (b.transcripcion as string).trim());
});

ruta("POST", "/clientes", async (ctx, _p, _q, req) => {
  exigirRol(ctx, null, ["ACCOUNT_MANAGER", "ADMIN", "LEAD"]);
  const b = await cuerpo<S<"ClienteEntrada">>(req);
  validarClienteEntrada(b, true);
  const ingreso = b.ingreso === undefined ? null : prepararIngreso(b.ingreso);
  if (ingreso?.errores.length) throw new ErrorApi(422, "VALIDACION", "Completa el ingreso del cliente", undefined, ingreso.errores);
  // 6 nov: los servicios marcados en el ingreso se contratan aquí mismo, con una persona de Inoo a cargo.
  const desdeIngreso = ingreso ? contratacionesDesdeIngreso(ingreso.respuestas) : { contrataciones: [], sinProyecto: [] };
  const responsableProyectos = typeof b.responsableProyectosId === "string" ? b.responsableProyectosId : null;
  if (desdeIngreso.contrataciones.length && !(responsableProyectos && esDelEquipo(responsableProyectos))) {
    throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "responsableProyectosId", mensaje: "Elige quién de Inoo lleva sus proyectos" }]);
  }
  const slug = slugDe(b.nombre!);
  if (E.clientes.some((c) => c.slug === slug)) throw new ErrorApi(409, "CLIENTE_DUPLICADO", "Ya existe un cliente con ese nombre");
  const carpeta = b.driveUrl ? carpetaDeDrive(b.driveUrl) : null;
  if (carpeta && "error" in carpeta) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "driveUrl", mensaje: carpeta.error }]);
  // Responsable del cliente (reunión 12 oct): al crear el cliente se crea también su acceso al portal.
  const k = b.contacto;
  if (k) {
    const errores = validarSucesor({ nombre: k.nombre, email: k.email, telefono: "000000" });
    if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores.map((e) => ({ ...e, campo: `contacto.${e.campo}` })));
    if (E.usuarios.some((u) => u.email.toLowerCase() === k.email.trim().toLowerCase() && u.tipo === "EQUIPO")) throw new ErrorApi(409, "USUARIO_DE_EQUIPO", "Ese correo pertenece al equipo de Inoo");
  }
  let contacto = k ? E.usuarios.find((u) => u.email.toLowerCase() === k.email.trim().toLowerCase()) : undefined;
  if (k && !contacto) {
    const n = k.nombre.trim();
    contacto = { id: nuevoId(1), nombre: n, email: k.email.trim().toLowerCase(), cargo: k.cargo?.trim() || null, iniciales: n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), tipo: "CLIENTE", rolEquipo: null, area: null, claveDemo: "" };
    E.usuarios.push(contacto);
  }
  const c: D.ClienteDemo = {
    id: nuevoId(2),
    nombre: b.nombre!.trim(),
    slug,
    iniciales: b.nombre!.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(),
    contactoPrincipalId: contacto?.id ?? b.contactoPrincipalId ?? null,
    contactoNombre: contacto?.nombre ?? persona(b.contactoPrincipalId ?? null)?.nombre ?? "Sin contacto",
    fechaAniversario: b.fechaAniversario ?? null,
    limiteGastoIaUsd: b.limiteGastoIaUsd ?? 25,
    gastoIaUsd: 0,
    resumenFijo: undefined,
    estado: b.estado ?? "ACTIVO",
    creadoEn: new Date().toISOString(),
    accountManagerId: b.accountManagerId ?? (ctx.usuario.rolEquipo === "ACCOUNT_MANAGER" || nivelDe(ctx.usuario) === "CUENTA" ? ctx.usuario.id : null),
    ingreso: ingreso && { respuestas: ingreso.respuestas, registradoEn: new Date().toISOString(), registradoPorId: ctx.usuario.id },
    creadoPorId: ctx.esServicio ? null : ctx.usuario.id,
    responsableOperativoId: operativoValido(b.responsableOperativoId ?? responsableProyectos),
  };
  E.clientes.push(c);
  E.fichas[c.id] = {
    marca: { descripcion: b.marca?.descripcion ?? "", mensajeCentral: b.marca?.mensajeCentral ?? "", campanaActual: b.marca?.campanaActual ?? "" },
    tono: { etiquetas: b.tono?.etiquetas ?? [], descripcion: b.tono?.descripcion ?? "", ejemplo: b.tono?.ejemplo ?? "" },
    publico: { descripcion: b.publico?.descripcion ?? "", intereses: b.publico?.intereses ?? [], segmentos: null },
    pilares: b.pilaresContenido ?? [],
    canales: (b.canales ?? []).map((k) => k.charAt(0) + k.slice(1).toLowerCase()),
    // La carpeta la crea n8n al recibir cliente.creado (CU-01); hasta entonces no hay enlace (salvo que ya tuviera una).
    driveUrl: carpeta && !("error" in carpeta) ? carpeta.url : "",
    plan: { id: nuevoId(3), nombre: "Sin plan", fechaInicio: new Date().toISOString().slice(0, 10), fechaFin: "", tieneContrato: false },
    wordpressUrl: b.wordpressUrl ?? null,
  } as Ficha;
  if (contacto) {
    E.miembros.push({ clienteId: c.id, usuarioId: contacto.id, rol: "ADMIN_CLIENTE", invitacionPendiente: true });
    registrarCorreo(contacto.email, `Te damos la bienvenida al portal de ${c.nombre}`, "miembro.invitado");
  }
  if (contacto) emitir("miembro.invitado", c.id, { usuarioId: contacto.id, email: contacto.email, nombre: contacto.nombre, rol: "ADMIN_CLIENTE", invitadoPor: ctx.usuario.id });
  emitir("cliente.creado", c.id, { clienteId: c.id, nombre: c.nombre, slug: c.slug, canales: b.canales ?? [], accountManagerId: c.accountManagerId, contactoId: contacto?.id ?? null, driveCarpetaId: carpeta && !("error" in carpeta) ? carpeta.id : null });
  // Quien lo crea (un lead, por ejemplo) sigue viendo la cuenta aunque no sea su AM.
  if (!ctx.esServicio && nivelDe(ctx.usuario) !== "ADMIN" && c.accountManagerId !== ctx.usuario.id) E.accesosCuenta.push({ usuarioId: ctx.usuario.id, clienteId: c.id, asignadoPorId: ctx.usuario.id });
  // Cada servicio por la misma ruta que «Nuevo servicio»: mismas validaciones, etapas y requerimientos.
  const sinProyecto = [...desdeIngreso.sinProyecto];
  if ((b as { proyectosPersonalizados?: unknown }).proyectosPersonalizados === true) {
    // 20 nov: proyectos personalizados (tableros vacíos, sin la plantilla del servicio).
    const u = ctx.usuario;
    for (const x of desdeIngreso.contrataciones) {
      try {
        const t = await TABLEROS.crear(yoTablero(ctx), { nombre: `${x.desde} · ${c.nombre}`.slice(0, 120), cliente: c.nombre, miembros: responsableProyectos ? [responsableProyectos] : [] }, {
          lider: u.inooworkEmpleadoId ? { id: u.inooworkEmpleadoId, nombre: u.nombre } : null,
          departamento: departamentoDe({ area: u.area ?? null, rolEquipo: u.rolEquipo ?? null }),
          miembros: async (ids) => equipoInooWork().filter((y) => ids.includes(y.id)).map((y) => ({ id: y.inooworkEmpleadoId!, nombre: y.nombre })),
        });
        if (!t) throw new Error("sin tablero");
        await TABLEROS.cambiarProyecto(t.id, yoTablero(ctx), { etiquetas: [x.desde] });
      } catch {
        sinProyecto.push(x.desde);
      }
    }
  } else {
    const contratar = RUTAS.find(([m, patron]) => m === "POST" && patron === "/clientes/:id/servicios")![2];
    for (const x of desdeIngreso.contrataciones) {
      const cuerpoServicio = { servicioCodigo: x.servicioCodigo, variante: x.variante, detalle: x.detalle, fechaInicio: D.HOY.slice(0, 10), responsableId: responsableProyectos };
      await contratar(ctx, { id: c.id }, new URLSearchParams(), new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpoServicio) }));
    }
  }
  if (c.responsableOperativoId) sumarOperativo(ctx, c.id, c.responsableOperativoId);
  avisarClienteMock(ctx, c, [[c.accountManagerId, "Eres su propietario comercial."], [c.responsableOperativoId, "Eres su responsable operativo: llevas su proyecto."]], true);
  return { __status: 201, ...clienteVista(ctx, c), proyectosCreados: desdeIngreso.contrataciones.length - (sinProyecto.length - desdeIngreso.sinProyecto.length), sinProyecto };
});

/** El responsable operativo tiene que ser del equipo; null o vacío lo quita (20 nov). */
function operativoValido(id: unknown): string | null {
  if (id === undefined || id === null || id === "") return null;
  if (typeof id !== "string" || !esDelEquipo(id)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "responsableOperativoId", mensaje: "Elige a alguien del equipo" }]);
  return id;
}
function sumarOperativo(ctx: Ctx, clienteId: string, usuarioId: string) {
  for (const s of E.servicios.filter((x) => x.clienteId === clienteId && (x.estado === "ACTIVO" || (x.estado as string) === "STANDBY"))) {
    if (!E.miembrosProyecto.some((m) => m.usuarioId === usuarioId && m.servicioContratadoId === s.id)) {
      E.miembrosProyecto.push({ usuarioId, servicioContratadoId: s.id, asignadoPorId: ctx.esServicio ? null : ctx.usuario.id });
    }
  }
}

ruta("PATCH", "/clientes/:id", async (ctx, p, _q, req) => {
  const c = accesoCliente(ctx, p.id, true);
  exigirRol(ctx, c.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<S<"ClienteEntrada"> & { driveUrl?: string }>(req);
  validarClienteEntrada(b, false);
  if (b.ingreso !== undefined) {
    const ingreso = prepararIngreso(b.ingreso);
    if (ingreso.errores.length) throw new ErrorApi(422, "VALIDACION", "Completa el ingreso del cliente", undefined, ingreso.errores);
    c.ingreso = { respuestas: ingreso.respuestas, registradoEn: new Date().toISOString(), registradoPorId: ctx.usuario.id };
  }
  const antes = { am: c.accountManagerId ?? null, operativo: c.responsableOperativoId ?? null };
  if (b.responsableOperativoId !== undefined) {
    c.responsableOperativoId = operativoValido(b.responsableOperativoId);
    if (c.responsableOperativoId) sumarOperativo(ctx, c.id, c.responsableOperativoId);
  }
  avisarClienteMock(ctx, c, [
    [b.accountManagerId && b.accountManagerId !== antes.am ? b.accountManagerId : null, "Ahora eres su propietario comercial."],
    [b.responsableOperativoId && b.responsableOperativoId !== antes.operativo ? (b.responsableOperativoId as string) : null, "Ahora eres su responsable operativo: llevas su proyecto."],
  ], false);
  const f = (E.fichas[c.id] ??= structuredClone(fichaDe(c.id)));
  if (b.nombre) c.nombre = b.nombre.trim();
  if (b.limiteGastoIaUsd !== undefined) c.limiteGastoIaUsd = b.limiteGastoIaUsd;
  if (b.estado) c.estado = b.estado;
  if (b.accountManagerId !== undefined) c.accountManagerId = b.accountManagerId;
  if (b.contactoPrincipalId !== undefined) {
    c.contactoPrincipalId = b.contactoPrincipalId;
    c.contactoNombre = persona(b.contactoPrincipalId)?.nombre ?? c.contactoNombre;
  }
  if (b.marca) Object.assign(f.marca, b.marca);
  if (b.tono) Object.assign(f.tono, b.tono);
  if (b.publico) Object.assign(f.publico, b.publico);
  if (b.pilaresContenido) f.pilares = b.pilaresContenido;
  if (b.canales) f.canales = b.canales.map((k) => k.charAt(0) + k.slice(1).toLowerCase());
  if (b.wordpressUrl !== undefined) f.wordpressUrl = b.wordpressUrl;
  if (b.fechaAniversario !== undefined) c.fechaAniversario = b.fechaAniversario;
  // driveUrl lo escribe n8n solo si no hay carpeta; el equipo puede poner a mano una que ya existía (11 nov).
  if (ctx.esServicio) {
    if (b.driveUrl && !f.driveUrl) f.driveUrl = b.driveUrl;
  } else if (b.driveUrl !== undefined) {
    if (b.driveUrl === null || b.driveUrl === "") f.driveUrl = "";
    else {
      const carpeta = carpetaDeDrive(b.driveUrl);
      if ("error" in carpeta) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "driveUrl", mensaje: carpeta.error }]);
      f.driveUrl = carpeta.url;
    }
  }
  return clienteVista(ctx, c);
});

// ───────────────────────────────────────────── usuarios del cliente (POR-01)

function miembroVista(m: Estado["miembros"][number]): S<"Miembro"> {
  const u = E.usuarios.find((x) => x.id === m.usuarioId)!;
  return { usuarioId: u.id, nombre: u.nombre, email: u.email, rol: m.rol, invitacionPendiente: !!m.invitacionPendiente };
}

function buscarMiembro(clienteId: string, usuarioId: string) {
  const m = E.miembros.find((x) => x.clienteId === clienteId && x.usuarioId === usuarioId);
  if (!m) throw new ErrorApi(404, "NO_ENCONTRADO", "Ese usuario no tiene acceso a esta cuenta");
  return m;
}

/** No dejar a un cliente sin nadie que pueda administrar sus usuarios. */
function protegerUltimoAdmin(clienteId: string, usuarioId: string) {
  const admins = E.miembros.filter((x) => x.clienteId === clienteId && x.rol === "ADMIN_CLIENTE" && !x.invitacionPendiente);
  if (admins.length === 1 && admins[0].usuarioId === usuarioId) {
    throw new ErrorApi(409, "ULTIMO_ADMINISTRADOR", "La cuenta necesita al menos una persona administradora");
  }
}


/** Datos del sucesor: nombre, correo y teléfono obligatorios. */
function validarSucesor(b: { nombre?: unknown; email?: unknown; telefono?: unknown }) {
  const errores: { campo: string; mensaje: string }[] = [];
  if (typeof b.nombre !== "string" || b.nombre.trim().length < 3) errores.push({ campo: "nombre", mensaje: "Escribe el nombre completo" });
  if (typeof b.email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email.trim())) errores.push({ campo: "email", mensaje: "Escribe un correo válido" });
  if (typeof b.telefono !== "string" || b.telefono.replace(/\D/g, "").length < 6) errores.push({ campo: "telefono", mensaje: "Escribe un teléfono de contacto" });
  return errores;
}

// ───────────────────────────────────────────── cambio de responsable (reunión 12 oct)

const solicitudVista = (x: Estado["solicitudesResponsable"][number]): S<"SolicitudResponsable"> => ({
  id: x.id, nombre: x.nombre, email: x.email, telefono: x.telefono, cargo: x.cargo, motivo: x.motivo, quitarAccesoAnterior: x.quitarAccesoAnterior,
  estado: x.estado, notaEquipo: x.notaEquipo, solicitadoPor: persona(x.solicitadoPorId)!, decididoEn: x.decididoEn, creadoEn: x.creadoEn,
});

ruta("GET", "/clientes/:id/cambio-responsable", (ctx, p) => {
  const c = accesoCliente(ctx, p.id, true);
  exigirRol(ctx, c.id, ["EQUIPO", "ADMIN_CLIENTE"]);
  return {
    responsable: persona(c.contactoPrincipalId),
    solicitudes: E.solicitudesResponsable.filter((x) => x.clienteId === c.id).sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)).map(solicitudVista),
  };
});

ruta("POST", "/clientes/:id/cambio-responsable", async (ctx, p, _q, req) => {
  const c = accesoCliente(ctx, p.id, true);
  if (ctx.esEquipo) throw new ErrorApi(403, "SIN_PERMISO", "Lo pide quien administra la cuenta del cliente");
  exigirRol(ctx, c.id, ["ADMIN_CLIENTE"]);
  const b = await cuerpo<{ nombre?: string; email?: string; telefono?: string; cargo?: string; motivo?: string; quitarAccesoAnterior?: boolean }>(req);
  const errores = validarSucesor(b);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (E.solicitudesResponsable.some((x) => x.clienteId === c.id && x.estado === "PENDIENTE")) throw new ErrorApi(409, "SOLICITUD_PENDIENTE", "Ya hay un cambio de responsable en revisión", "Tu equipo Inoo te contactará pronto.");
  const x: Estado["solicitudesResponsable"][number] = {
    id: nuevoId(25), clienteId: c.id, solicitadoPorId: ctx.usuario.id, nombre: b.nombre!.trim(), email: b.email!.trim().toLowerCase(), telefono: b.telefono!.trim(),
    cargo: b.cargo?.trim() || null, motivo: b.motivo?.trim() || null, quitarAccesoAnterior: b.quitarAccesoAnterior !== false, estado: "PENDIENTE", notaEquipo: null, decididoEn: null, creadoEn: new Date().toISOString(),
  };
  E.solicitudesResponsable.push(x);
  emitir("responsable.cambio_solicitado", c.id, { solicitudId: x.id, nombre: x.nombre, email: x.email, usuarioId: ctx.usuario.id });
  registrarCorreo(E.usuarios[2].email, `${c.nombre} pidió cambiar su responsable a ${x.nombre}`, "responsable.cambio_solicitado");
  return { __status: 201, ...solicitudVista(x) };
});

ruta("POST", "/solicitudes-responsable/:id/decision", async (ctx, p, _q, req) => {
  const x = E.solicitudesResponsable.find((y) => y.id === p.id);
  if (!x) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa solicitud");
  const c = accesoCliente(ctx, x.clienteId);
  exigirRol(ctx, c.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<{ decision?: string; nota?: string }>(req);
  if (b.decision !== "APROBADA" && b.decision !== "RECHAZADA") throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "decision", mensaje: "Usa APROBADA o RECHAZADA" }]);
  if (x.estado !== "PENDIENTE") throw new ErrorApi(409, "SOLICITUD_DECIDIDA", "Esa solicitud ya se decidió");
  if (b.decision === "RECHAZADA" && !b.nota?.trim()) throw new ErrorApi(422, "COMENTARIO_REQUERIDO", "Explícale al cliente por qué", undefined, [{ campo: "nota", mensaje: "Obligatoria al rechazar" }]);
  if (b.decision === "APROBADA") {
    let u = E.usuarios.find((y) => y.email.toLowerCase() === x.email);
    if (u?.tipo === "EQUIPO") throw new ErrorApi(409, "USUARIO_DE_EQUIPO", "Ese correo pertenece al equipo de Inoo");
    if (!u) {
      // En producción se crea en el pool de clientes de Cognito, que envía la invitación.
      u = { id: nuevoId(1), nombre: x.nombre, email: x.email, cargo: x.cargo, iniciales: x.nombre.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), tipo: "CLIENTE", rolEquipo: null, area: null, claveDemo: "" };
      E.usuarios.push(u);
    }
    const m = E.miembros.find((y) => y.clienteId === c.id && y.usuarioId === u!.id);
    if (m) m.rol = "ADMIN_CLIENTE";
    else {
      E.miembros.push({ clienteId: c.id, usuarioId: u.id, rol: "ADMIN_CLIENTE", invitacionPendiente: true });
      emitir("miembro.invitado", c.id, { usuarioId: u.id, email: u.email, nombre: u.nombre, rol: "ADMIN_CLIENTE", invitadoPor: ctx.usuario.id });
    }
    c.contactoPrincipalId = u.id;
    c.contactoNombre = u.nombre;
    if (x.quitarAccesoAnterior && x.solicitadoPorId !== u.id) E.miembros = E.miembros.filter((y) => !(y.clienteId === c.id && y.usuarioId === x.solicitadoPorId));
    emitir("responsable.cambiado", c.id, { solicitudId: x.id, nuevoUsuarioId: u.id, anteriorUsuarioId: x.solicitadoPorId, quitoAcceso: x.quitarAccesoAnterior, usuarioId: ctx.usuario.id });
    registrarCorreo(x.email, `Te damos la bienvenida al portal de ${c.nombre}`, "miembro.invitado");
  }
  x.estado = b.decision;
  x.notaEquipo = b.decision === "RECHAZADA" ? b.nota!.trim() : null;
  x.decididoEn = new Date().toISOString();
  return solicitudVista(x);
});

ruta("GET", "/clientes/:id/miembros", (ctx, p) => {
  accesoCliente(ctx, p.id, true);
  exigirRol(ctx, p.id, ["EQUIPO", "ADMIN_CLIENTE"]);
  return { datos: E.miembros.filter((m) => m.clienteId === p.id).map(miembroVista) };
});
/** true solo si quien llama es un ADMIN_CLIENTE de esa cuenta, no el equipo ni «ver como cliente». */
function invitaComoAdminCliente(ctx: Ctx, clienteId: string) {
  return !ctx.esServicio && !ctx.esEquipo && !ctx.enNombreDe && ctx.usuario.tipo === "CLIENTE" && rolEn(ctx, clienteId) === "ADMIN_CLIENTE";
}

/** Un administrador de la cuenta no jala cuentas del equipo, invitados de tablero ni gente de otra empresa. */
function impedirCuentaAjena(usuarioId: string, clienteId: string) {
  const u = E.usuarios.find((x) => x.id === usuarioId);
  if (u?.activo === false) throw new ErrorApi(409, "USUARIO_INACTIVO", "Esa cuenta está desactivada", "Escríbele a tu equipo Inoo.");
  if (u?.tipo !== "CLIENTE") throw new ErrorApi(409, "CORREO_NO_DISPONIBLE", "Ese correo ya se usa en el portal", "Pídele a tu equipo Inoo que lo vincule.");
  if (E.miembros.some((m) => m.usuarioId === usuarioId && m.clienteId !== clienteId)) {
    throw new ErrorApi(409, "CORREO_DE_OTRA_CUENTA", "Esa persona ya pertenece a otra cuenta", "Pídele a tu equipo Inoo que la sume a la tuya.");
  }
}

ruta("POST", "/clientes/:id/miembros", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id, true);
  const comoCliente = invitaComoAdminCliente(ctx, p.id);
  if (!comoCliente) exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<{ email?: string; nombre?: string; rol?: D.RolCliente }>(req);
  const errores: { campo: string; mensaje: string }[] = [];
  const email = (b.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errores.push({ campo: "email", mensaje: "Escribe un correo válido" });
  if (!b.nombre?.trim()) errores.push({ campo: "nombre", mensaje: "Escribe el nombre" });
  if (!b.rol || !["ADMIN_CLIENTE", "APROBADOR", "LECTOR"].includes(b.rol)) errores.push({ campo: "rol", mensaje: "Elige un rol" });
  else if (comoCliente && b.rol === "ADMIN_CLIENTE") errores.push({ campo: "rol", mensaje: "Puedes invitar como aprobador o solo lectura. Otro administrador lo da de alta el equipo de Inoo." });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  let u = E.usuarios.find((x) => x.email.toLowerCase() === email);
  if (u?.tipo === "EQUIPO" || u?.tipo === "SERVICIO") throw new ErrorApi(409, "USUARIO_DE_EQUIPO", "Ese correo pertenece al equipo de Inoo");
  if (u && E.miembros.some((m) => m.clienteId === p.id && m.usuarioId === u!.id)) throw new ErrorApi(409, "YA_ES_MIEMBRO", "Esa persona ya tiene acceso a esta cuenta");
  if (!u) {
    // En producción se crea en el pool de clientes de Cognito, que envía la invitación.
    const nombre = b.nombre!.trim();
    u = { id: nuevoId(1), nombre, email, cargo: null, iniciales: nombre.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(), tipo: "CLIENTE", rolEquipo: null, area: null, claveDemo: "" };
    E.usuarios.push(u);
  }
  if (comoCliente) impedirCuentaAjena(u.id, p.id);
  const m = { clienteId: p.id, usuarioId: u.id, rol: b.rol!, invitacionPendiente: true };
  E.miembros.push(m);
  registrarCorreo(email, `${ctx.usuario.nombre} te invitó al portal de ${E.clientes.find((c) => c.id === p.id)!.nombre}`, "miembro.invitado");
  emitir("miembro.invitado", p.id, { usuarioId: u.id, email, nombre: u.nombre, rol: m.rol, invitadoPor: ctx.usuario.id });
  return { __status: 201, ...miembroVista(m) };
});
ruta("PATCH", "/clientes/:id/miembros/:usuario", async (ctx, p, _q, req) => {
  accesoCliente(ctx, p.id, true);
  exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<{ rol?: D.RolCliente }>(req);
  if (!b.rol || !["ADMIN_CLIENTE", "APROBADOR", "LECTOR"].includes(b.rol)) throw new ErrorApi(422, "VALIDACION", "Elige un rol", undefined, [{ campo: "rol", mensaje: "Elige un rol" }]);
  const m = buscarMiembro(p.id, p.usuario);
  if (b.rol !== "ADMIN_CLIENTE") protegerUltimoAdmin(p.id, p.usuario);
  m.rol = b.rol;
  return miembroVista(m);
});
ruta("DELETE", "/clientes/:id/miembros/:usuario", (ctx, p) => {
  accesoCliente(ctx, p.id, true);
  exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  buscarMiembro(p.id, p.usuario);
  protegerUltimoAdmin(p.id, p.usuario);
  E.miembros = E.miembros.filter((x) => !(x.clienteId === p.id && x.usuarioId === p.usuario));
  emitir("miembro.retirado", p.id, { usuarioId: p.usuario, retiradoPor: ctx.usuario.id });
  return null;
});

// ───────────────────────────────────────────── briefs (equipo)

ruta("GET", "/clientes/:id/briefs", (ctx, p) => {
  soloEquipo(ctx);
  accesoCliente(ctx, p.id);
  return { datos: p.id === E.clientes[0].id ? [briefVista()] : [] };
});
ruta("POST", "/clientes/:id/briefs/:periodo/confirmar", (ctx, p) => {
  accesoCliente(ctx, p.id);
  exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  if (E.brief.estado === "BORRADOR") throw new ErrorApi(409, "BRIEF_SIN_ENVIAR", "El cliente todavía no envió el brief");
  if (E.brief.estado === "CONFIRMADO") throw new ErrorApi(409, "BRIEF_CONFIRMADO", "El brief ya está confirmado");
  E.brief.estado = "CONFIRMADO";
  E.brief.confirmadoEn = new Date().toISOString();
  E.brief.confirmadoPorId = ctx.usuario.id;
  // n8n escucha brief.confirmado y arranca al Jefe de Marketing (CU-02).
  emitir("brief.confirmado", p.id, { periodo: p.periodo, briefId: D.uid(14, 1), usuarioId: ctx.usuario.id });
  return briefVista();
});

// ───────────────────────────────────────────── servicios contratados (admin) y avance por servicio

ruta("POST", "/clientes/:id/servicios", async (ctx, p, _q, req) => {
  const c = accesoCliente(ctx, p.id, true);
  exigirRol(ctx, c.id, ["ACCOUNT_MANAGER", "ADMIN", "LEAD"]);
  const b = await cuerpo<S<"ServicioContratadoEntrada">>(req);
  const { cat, errores } = validarContratacion(b);
  const personalizadas = b.etapas !== undefined ? validarEtapasPersonalizadas(b.etapas) : null;
  if (personalizadas) errores.push(...personalizadas.errores);
  if (b.responsableId != null && !esDelEquipo(b.responsableId)) errores.push({ campo: "responsableId", mensaje: "Elige a alguien del equipo" });
  // 6 nov: ningún proyecto sin una persona de Inoo a cargo.
  if (!(b.responsableId ?? amDe(c))) errores.push({ campo: "responsableId", mensaje: "Elige quién de Inoo lleva este proyecto" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const variante = b.variante ?? null;
  const marcaDe = (m: string | null | undefined) => (m ?? "").trim().toLowerCase();
  if (serviciosDe(c.id).some((s) => s.codigo === cat!.codigo && s.variante === variante && marcaDe(s.marca) === marcaDe(b.marca) && (s.estado === "ACTIVO" || s.estado === "STANDBY"))) {
    throw new ErrorApi(409, "SERVICIO_YA_CONTRATADO", `${cat!.nombre} ya está contratado${b.marca?.trim() ? ` para ${b.marca.trim()}` : ""}: si es para otra marca, escríbela en «Marca»`);
  }
  const sc: D.ServicioContratadoDemo = {
    id: nuevoId(4), clienteId: c.id, codigo: cat!.codigo, variante, detalle: (b.detalle ?? {}) as Record<string, unknown>, marca: b.marca?.trim() || null,
    entregables: (b.entregables ?? []).map((e) => ({ tipoPieza: e.tipoPieza, cantidadMensual: e.cantidadMensual })), siguientePaso: "",
    fechaInicio: b.fechaInicio, fechaFin: b.fechaFin ?? null, estado: "ACTIVO", responsableId: b.responsableId ?? c.accountManagerId ?? E.usuarios[2].id, alcance: b.alcance?.trim() || null,
  };
  E.servicios.push(sc);
  // Etapas desde la plantilla: el proyecto entero, o el mes en curso si el servicio es mensual.
  const periodo = cat!.modalidad === "MENSUAL" ? (b.fechaInicio.slice(0, 7) > D.PERIODO ? b.fechaInicio.slice(0, 7) : D.PERIODO) : null;
  const inicio = periodo && periodo !== b.fechaInicio.slice(0, 7) ? `${periodo}-01` : b.fechaInicio;
  const plantilla = plantillaPara(cat!.codigo, variante)!;
  for (const e of etapasDelProyectoNuevo(plantilla, personalizadas?.etapas ?? null, inicio, noHabiles(), sc.detalle)) {
    E.etapas.push({ id: nuevoId(20), servicioContratadoId: sc.id, clienteId: c.id, periodo, orden: e.orden, nombre: e.nombre, avancePct: e.avancePct, esperaCliente: e.esperaCliente, reunionClave: e.reunionClave, estado: "SIN_INICIAR", fechaInicio: e.fechaInicio, fechaEstimada: e.fechaEstimada, fechaFin: null });
  }
  // Reunión 15 oct: todo lo que necesitamos del cliente se pide al inicio.
  const sinPedidos = (b as { sinPedidos?: unknown }).sinPedidos === true;
  for (const codigo of sinPedidos ? [] : requerimientosAlContratar(plantilla.requerimientos)) {
    const pl = plantillaRequerimiento(codigo);
    if (pl && plantillaAplica(pl.servicios, sc.codigo)) pedirAlCliente(ctx, sc, codigo);
  }
  if (b.inooworkProyectoId) { PROYECTO_INOOWORK[sc.id] = b.inooworkProyectoId; E.tableroDeServicio[sc.id] = b.inooworkProyectoId; }
  if (!sinPedidos) emitir("servicio.contratado", c.id, { servicioContratadoId: sc.id, codigo: sc.codigo, variante, responsableId: sc.responsableId, usuarioId: ctx.usuario.id });
  return { __status: 201, ...servicioVista(sc) };
});

ruta("GET", "/plantillas", (ctx, _p, q) => {
  soloEquipo(ctx);
  const servicio = q.get("servicio");
  return {
    datos: PLANTILLAS.map((pl, i) => ({ pl, i }))
      .filter(({ pl }) => !servicio || pl.servicio === servicio)
      .map(({ pl, i }): S<"PlantillaProyecto"> => ({
        id: D.uid(21, i + 1), servicioCodigo: pl.servicio, variante: pl.variante, nombre: pl.nombre, metricas: pl.metricas,
        etapas: pl.etapas.map(([nombre, avancePct, diasHabiles, esperaCliente, reunionClave], j) => ({ orden: j + 1, nombre, descripcion: null, avancePct, diasHabiles, esperaCliente, reunionClave })),
        requerimientos: pl.requerimientos, reunionesOptimas: reunionesOptimas(pl),
      })),
  };
});

ruta("POST", "/servicios-contratados/:id/etapas/:etapa/mover", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = E.servicios.find((x) => x.id === p.id);
  const e = E.etapas.find((x) => x.id === p.etapa && x.servicioContratadoId === p.id);
  if (!s || !e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa etapa");
  accesoProyecto(ctx, s.id);
  const b = await cuerpo<{ antesDe?: unknown }>(req);
  const hermanas = E.etapas.filter((x) => x.servicioContratadoId === s.id && x.periodo === e.periodo).sort((a, z) => a.orden - z.orden);
  if (b.antesDe !== null && !(typeof b.antesDe === "string" && b.antesDe !== e.id && hermanas.some((x) => x.id === b.antesDe))) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "antesDe", mensaje: "Esa etapa no está en el proyecto" }]);
  const resto = hermanas.filter((x) => x.id !== e.id);
  const i = b.antesDe ? resto.findIndex((x) => x.id === b.antesDe) : -1;
  const orden = i < 0 ? [...resto, e] : [...resto.slice(0, i), e, ...resto.slice(i)];
  orden.forEach((x, n) => { x.orden = n + 1; });
  emitir("etapa.actualizada", s.clienteId, { servicioContratadoId: s.id, etapaId: e.id, usuarioId: ctx.usuario.id });
  await alinearTableroMock(ctx, s.id);
  return avanceServicio(s, true);
});

ruta("PATCH", "/servicios-contratados/:id/etapas/:etapa", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = E.servicios.find((x) => x.id === p.id);
  const e = E.etapas.find((x) => x.id === p.etapa && x.servicioContratadoId === p.id);
  if (!s || !e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa etapa");
  const b = await cuerpo<{ estado?: S<"EstadoHito">; fechaInicio?: string | null; fechaEstimada?: string | null; fechaFin?: string | null; causaAtraso?: CausaAtraso | null; justificacionAtraso?: string | null; nombre?: string; esperaCliente?: boolean; tipoFecha?: "RANGO" | "HITO" | "REUNION"; hora?: string | null; valores?: unknown }>(req);
  const errores: { campo: string; mensaje: string }[] = [...validarAtraso(b), ...validarEdicionEtapa(b)];
  if (b.estado !== undefined && !["SIN_INICIAR", "EN_PROGRESO", "EN_REVISION", "COMPLETADO", "BLOQUEADO"].includes(b.estado)) errores.push({ campo: "estado", mensaje: "Estado de etapa inválido" });
  // 20 nov: hito y reunión son de un día; la hora solo en reuniones.
  const tipo = b.tipoFecha ?? e.tipoFecha ?? "RANGO";
  if (tipo !== "RANGO" && b.fechaEstimada) b.fechaInicio = b.fechaEstimada;
  else if (tipo !== "RANGO" && b.tipoFecha && e.fechaEstimada) b.fechaInicio = e.fechaEstimada;
  const ini = b.fechaInicio !== undefined ? b.fechaInicio : e.fechaInicio;
  const finPrevisto = b.fechaEstimada !== undefined ? b.fechaEstimada : e.fechaEstimada;
  if (tipo === "RANGO" && ini && finPrevisto && ini > finPrevisto) errores.push({ campo: "fechaInicio", mensaje: "El inicio va antes del fin" });
  // 20 nov: valores de las columnas libres.
  const valores: Record<string, unknown> = { ...(e.valores ?? {}) };
  if (b.valores !== undefined) {
    if (!b.valores || typeof b.valores !== "object" || Array.isArray(b.valores)) errores.push({ campo: "valores", mensaje: "Valores no válidos" });
    else for (const [k, v] of Object.entries(b.valores as Record<string, unknown>)) {
      const col = E.columnasEtapa.find((c) => c.id === k && c.servicioContratadoId === s.id);
      if (!col) { errores.push({ campo: `valores.${k}`, mensaje: "Esa columna no es de este proyecto" }); continue; }
      const r = validarValorEtapa(col, v);
      if ("error" in r) { errores.push({ campo: `valores.${k}`, mensaje: `${col.nombre}: ${r.error}` }); continue; }
      if (r.valor === null) { delete valores[k]; continue; }
      if (col.tipo === "ARCHIVOS" && !(r.valor as { archivoId: string }[]).every((a) => E.archivosCliente.some((x) => x.id === a.archivoId && x.clienteId === s.clienteId))) {
        errores.push({ campo: `valores.${k}`, mensaje: `${col.nombre}: algún archivo no es de este cliente` });
        continue;
      }
      valores[k] = col.tipo === "APROBACION" ? { aprobado: r.valor, por: ctx.usuario.nombre, en: new Date().toISOString() } : r.valor;
    }
  }
  for (const k of ["fechaInicio", "fechaEstimada", "fechaFin"] as const) {
    if (b[k] != null && !/^\d{4}-\d{2}-\d{2}$/.test(b[k]!)) errores.push({ campo: k, mensaje: "Usa el formato AAAA-MM-DD" });
  }
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.estado) {
    const hermanas = E.etapas.filter((x) => x.servicioContratadoId === s.id && x.periodo === e.periodo);
    const codigo = errorAlMoverEtapa(hermanas, e.orden, b.estado);
    if (codigo) throw new ErrorApi(409, codigo, "Primero completa la etapa anterior");
    e.estado = b.estado;
    e.fechaFin = b.estado === "COMPLETADO" ? b.fechaFin ?? D.HOY.slice(0, 10) : null;
  } else if (b.fechaFin !== undefined) e.fechaFin = b.fechaFin;
  if (b.fechaInicio !== undefined) e.fechaInicio = b.fechaInicio;
  if (b.fechaEstimada !== undefined) e.fechaEstimada = b.fechaEstimada;
  if (b.causaAtraso !== undefined) e.causaAtraso = b.causaAtraso;
  if (b.justificacionAtraso !== undefined) e.justificacionAtraso = b.justificacionAtraso?.trim() || null;
  if (typeof b.nombre === "string") e.nombre = b.nombre.trim();
  if (typeof b.esperaCliente === "boolean") e.esperaCliente = b.esperaCliente;
  e.tipoFecha = tipo;
  e.valores = valores;
  if (tipo !== "REUNION") e.hora = null;
  else if (b.hora !== undefined) e.hora = b.hora;
  emitir("etapa.actualizada", s.clienteId, { servicioContratadoId: s.id, etapaId: e.id, estado: e.estado, usuarioId: ctx.usuario.id });
  if (typeof b.nombre === "string") await alinearTableroMock(ctx, s.id);
  return avanceServicio(s, true);
});

// 20 nov: columnas libres de las etapas (solo equipo).
const servicioDe = (id: string) => { const s = E.servicios.find((x) => x.id === id); if (!s) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas"); return s; };
ruta("POST", "/servicios-contratados/:id/columnas", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = servicioDe(p.id);
  const b = await cuerpo<{ nombre?: unknown; tipo?: unknown; opciones?: unknown }>(req);
  if (b.tipo === "ESTADO" && b.opciones === undefined) b.opciones = OPCIONES_ESTADO_ETAPA;
  const errores = validarColumnaEtapa(b, true);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  E.columnasEtapa.push({ id: crypto.randomUUID(), servicioContratadoId: s.id, nombre: (b.nombre as string).trim(), tipo: b.tipo as S<"ColumnaEtapa">["tipo"], opciones: b.tipo === "ESTADO" ? (b.opciones as string[]) : [] });
  return { __status: 201, ...avanceServicio(s, true) };
});
ruta("PATCH", "/servicios-contratados/:id/columnas/:col", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = servicioDe(p.id);
  const col = E.columnasEtapa.find((c) => c.id === p.col && c.servicioContratadoId === s.id);
  if (!col) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa columna");
  const b = await cuerpo<{ nombre?: unknown; opciones?: unknown }>(req);
  const errores = validarColumnaEtapa(b, false);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (typeof b.nombre === "string") col.nombre = b.nombre.trim();
  if (col.tipo === "ESTADO" && Array.isArray(b.opciones)) col.opciones = b.opciones as string[];
  return avanceServicio(s, true);
});
ruta("DELETE", "/servicios-contratados/:id/columnas/:col", (ctx, p) => {
  soloEquipo(ctx);
  exigirPermiso(ctx, "BORRAR_COLUMNAS");
  const s = servicioDe(p.id);
  if (!E.columnasEtapa.some((c) => c.id === p.col && c.servicioContratadoId === s.id)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa columna");
  E.columnasEtapa = E.columnasEtapa.filter((c) => c.id !== p.col);
  for (const e of E.etapas.filter((x) => x.servicioContratadoId === s.id && x.valores)) delete e.valores![p.col];
  return avanceServicio(s, true);
});

ruta("POST", "/servicios-contratados/:id/etapas", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = E.servicios.find((x) => x.id === p.id);
  if (!s) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  const b = await cuerpo<{ nombre?: string; fechaEstimada?: string | null; esperaCliente?: boolean; despuesDe?: string | null }>(req);
  const errores = validarEtapaNueva(b);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const todas = E.etapas.filter((x) => x.servicioContratadoId === s.id).sort((a, c) => (a.periodo ?? "").localeCompare(c.periodo ?? "") || a.orden - c.orden);
  const ref = b.despuesDe ? todas.find((x) => x.id === b.despuesDe) : todas.filter((x) => x.periodo === (todas.at(-1)?.periodo ?? null)).at(-1);
  if (b.despuesDe && !ref) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "despuesDe", mensaje: "Esa etapa no es de este proyecto" }]);
  const periodo = ref?.periodo ?? null;
  const orden = (ref?.orden ?? 0) + 1;
  const siguiente = todas.find((x) => x.periodo === periodo && x.orden === orden);
  for (const x of todas) if (x.periodo === periodo && x.orden >= orden) x.orden += 1;
  E.etapas.push({ id: nuevoId(20), servicioContratadoId: s.id, clienteId: s.clienteId, periodo, orden, nombre: b.nombre!.trim(), avancePct: avanceEntre(ref?.avancePct ?? 1, siguiente?.avancePct ?? null),
    esperaCliente: !!b.esperaCliente, reunionClave: null, estado: "SIN_INICIAR", fechaInicio: null, fechaEstimada: b.fechaEstimada ?? null, fechaFin: null });
  await alinearTableroMock(ctx, s.id);
  return { __status: 201, ...avanceServicio(s, true) };
});
ruta("DELETE", "/servicios-contratados/:id/etapas/:etapa", async (ctx, p) => {
  soloEquipo(ctx);
  const s = E.servicios.find((x) => x.id === p.id);
  const e = E.etapas.find((x) => x.id === p.etapa && x.servicioContratadoId === p.id);
  if (!s || !e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa etapa");
  if (e.estado !== "SIN_INICIAR") throw new ErrorApi(409, "ETAPA_INICIADA", "Esa etapa ya empezó: no se quita (puedes renombrarla o completarla)");
  const hermanas = E.etapas.filter((x) => x.servicioContratadoId === s.id && x.periodo === e.periodo);
  if (hermanas.length <= 1) throw new ErrorApi(409, "ULTIMA_ETAPA", "El proyecto necesita al menos una etapa");
  E.etapas = E.etapas.filter((x) => x !== e);
  for (const x of hermanas) if (x !== e && x.orden > e.orden) x.orden -= 1;
  for (const t of E.tareas) if (t.etapaId === e.id) t.etapaId = null;
  for (const x of E.entregables) if (x.etapaId === e.id) x.etapaId = null;
  await alinearTableroMock(ctx, s.id);
  return avanceServicio(s, true);
});

/** Servicio contratado visible para quien llama (404 si no existe o es de otro cliente). */
function buscarServicio(ctx: Ctx, id: string) {
  const s = E.servicios.find((x) => x.id === id);
  if (!s) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  accesoCliente(ctx, s.clienteId);
  accesoProyecto(ctx, s.id);
  return s;
}

const reunionVista = (r: D.ReunionDemo): S<"Reunion"> => ({ id: r.id, titulo: r.titulo, fecha: r.fecha, estado: r.estado, conAcuerdos: r.conAcuerdos, resumen: r.resumen, duracionMin: r.duracionMin ?? DURACION_REUNION_MIN });

// Perfil del proyecto (reunión 12 oct): métricas de su plantilla, etapas, reuniones y lo que espera revisión.
ruta("GET", "/servicios-contratados/:id", (ctx, p, q) => perfilVista(ctx, buscarServicio(ctx, p.id), q.get("periodo") ?? D.PERIODO));

// ───────────────────────────── «Resumen del avance» para el cliente (16 nov, tanda 5): lo activa el equipo, tope al mes
const usosResumenMock = (clienteId: string) => E.resumenAvance.usos.filter((u) => u.clienteId === clienteId && u.mes === D.PERIODO).length;
ruta("GET", "/clientes/:id/resumen-avance", (ctx, p) => {
  soloEquipo(ctx);
  const c = accesoCliente(ctx, p.id, true);
  return { activo: E.resumenAvance.activos.has(c.id), usadosMes: usosResumenMock(c.id), tope: TOPE_RESUMENES_MES };
});
ruta("PUT", "/clientes/:id/resumen-avance", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const c = accesoCliente(ctx, p.id, true);
  exigirRol(ctx, c.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  const activo = (await cuerpo<{ activo?: unknown }>(req))?.activo;
  if (typeof activo !== "boolean") throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "activo", mensaje: "Debe ser true o false" }]);
  if (activo) E.resumenAvance.activos.add(c.id); else E.resumenAvance.activos.delete(c.id);
  return { activo, usadosMes: usosResumenMock(c.id), tope: TOPE_RESUMENES_MES };
});
ruta("GET", "/servicios-contratados/:id/resumen-avance", (ctx, p) => {
  const s = buscarServicio(ctx, p.id);
  const activo = E.resumenAvance.activos.has(s.clienteId);
  return { disponible: activo, restantes: activo ? Math.max(0, TOPE_RESUMENES_MES - usosResumenMock(s.clienteId)) : 0 };
});
ruta("POST", "/servicios-contratados/:id/resumen-avance", async (ctx, p) => {
  const s = buscarServicio(ctx, p.id);
  if (!E.resumenAvance.activos.has(s.clienteId)) throw new ErrorApi(409, "NO_DISPONIBLE", "El resumen del avance no está activo para esta cuenta");
  const usados = usosResumenMock(s.clienteId);
  if (usados >= TOPE_RESUMENES_MES) throw new ErrorApi(429, "TOPE_DEL_MES", "Ya usaste los resúmenes de este mes");
  const v = perfilVista(ctx, s, D.PERIODO);
  const reqs = E.requerimientos.filter((r) => r.servicioContratadoId === s.id && (r.estado === "PENDIENTE" || r.estado === "OBSERVADO")).slice(0, 8).map((r) => r.titulo);
  const resp = E.usuarios.find((u) => u.id === s.responsableId);
  const texto = await resumenParaCliente(almacenMock, { usuarioId: s.responsableId ?? ctx.usuario.id, area: resp?.area ?? null }, {
    titulo: v.titulo, porcentaje: v.avance.porcentaje, etapas: v.etapas.map((e) => ({ nombre: e.nombre, estado: e.estado, fechaEstimada: e.fechaEstimada ?? null, atrasada: e.atrasada })),
    siguientePaso: v.siguientePaso?.texto ?? null, porRevisar: v.porRevisar.map((x) => x.titulo).slice(0, 8), requerimientos: reqs,
  });
  E.resumenAvance.usos.push({ clienteId: s.clienteId, mes: D.PERIODO });
  return { texto, restantes: Math.max(0, TOPE_RESUMENES_MES - usados - 1) };
});

// ───────────────────────────────────────────── entregables genéricos del proyecto (reunión 15 oct)

/** El cliente solo ve los entregables que ya se le enviaron. */
function entregablesVisibles(ctx: Ctx, filtro: (e: D.EntregableDemo) => boolean) {
  return E.entregables.filter((e) => filtro(e) && (ctx.esEquipo || e.versionCliente !== null));
}

function entregableVista(ctx: Ctx, e: D.EntregableDemo): S<"Entregable"> {
  const numero = ctx.esEquipo ? e.versionActual : e.versionCliente!;
  const v = e.versiones.find((x) => x.numero === numero);
  const enviada = e.versiones.filter((x) => x.enviadaEn).at(-1)?.enviadaEn ?? null;
  const atraso = e.estado === "LISTO_REVISION" && enviada ? diasAtrasoRevision(enviada, D.HOY, noHabiles()) : 0;
  const sc = E.servicios.find((x) => x.id === e.servicioContratadoId)!;
  return {
    id: e.id, servicioContratadoId: e.servicioContratadoId, servicioTitulo: tituloDe(sc), etapaId: e.etapaId,
    etapaNombre: E.etapas.find((x) => x.id === e.etapaId)?.nombre ?? null, titulo: e.titulo, descripcion: e.descripcion, formato: e.formato,
    estado: ctx.esEquipo ? e.estado : estadoEntregableCliente(e.estado), version: numero, url: v?.url ?? null, nombreArchivo: v?.nombreArchivo ?? null,
    rebotes: e.rebotes, atrasado: atraso > 0, diasAtrasoRevision: atraso, enviadoEn: enviada, aprobadoEn: e.aprobadoEn, creadoEn: e.creadoEn,
  };
}

function entregableDetalle(ctx: Ctx, e: D.EntregableDemo): S<"EntregableDetalle"> {
  return {
    ...entregableVista(ctx, e),
    versiones: e.versiones.filter((v) => ctx.esEquipo || v.enviadaEn).map((v) => ({
      numero: v.numero, url: v.url, nombreArchivo: v.nombreArchivo, nota: v.nota, enviadaEn: v.enviadaEn, enviadaPor: persona(v.enviadaPorId), creadoEn: v.creadoEn,
    })),
    decisiones: e.decisiones.map((d) => ({ version: d.version, decision: d.decision, comentario: d.comentario, usuario: firmaCliente(d.usuarioId)!, fecha: d.fecha })),
  };
}

function buscarEntregable(ctx: Ctx, id: string) {
  const e = E.entregables.find((x) => x.id === id);
  if (!e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese entregable");
  accesoCliente(ctx, e.clienteId);
  accesoProyecto(ctx, e.servicioContratadoId);
  if (!ctx.esEquipo && e.versionCliente === null) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese entregable");
  return e;
}

ruta("GET", "/servicios-contratados/:id/entregables", (ctx, p) => {
  const s = buscarServicio(ctx, p.id);
  return { datos: ordenarEntregables(entregablesVisibles(ctx, (e) => e.servicioContratadoId === s.id).map((e) => entregableVista(ctx, e))) };
});

ruta("GET", "/clientes/:id/entregables", (ctx, p, q) => {
  const c = accesoCliente(ctx, p.id);
  const estado = q.get("estado");
  const mio = deMisProyectos(ctx);
  const xs = entregablesVisibles(ctx, (e) => e.clienteId === c.id && mio(e.servicioContratadoId, c.id)).map((e) => entregableVista(ctx, e)).filter((e) => !estado || e.estado === estado);
  return { datos: ordenarEntregables(xs) };
});

ruta("GET", "/entregables/:id", (ctx, p) => entregableDetalle(ctx, buscarEntregable(ctx, p.id)));

ruta("POST", "/servicios-contratados/:id/entregables", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, p.id);
  const b = await cuerpo<{ titulo?: string; descripcion?: string | null; etapaId?: string | null; formato?: D.EntregableDemo["formato"]; url?: string; nombreArchivo?: string | null; nota?: string | null }>(req);
  const errores = validarEntregable(b);
  if (typeof b.etapaId === "string" && !E.etapas.some((x) => x.id === b.etapaId && x.servicioContratadoId === s.id)) errores.push({ campo: "etapaId", mensaje: "Esa etapa no es de este proyecto" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const ahora = new Date().toISOString();
  const e: D.EntregableDemo = {
    id: nuevoId(29), servicioContratadoId: s.id, clienteId: s.clienteId, etapaId: b.etapaId ?? null, titulo: b.titulo!.trim(), descripcion: b.descripcion?.trim() || null,
    formato: b.formato!, estado: "EN_PREPARACION", versionActual: 1, versionCliente: null, rebotes: 0, aprobadoEn: null, creadoPorId: ctx.usuario.id, creadoEn: ahora,
    versiones: [{ numero: 1, url: b.url!, nombreArchivo: b.nombreArchivo?.trim() || null, nota: b.nota?.trim() || null, enviadaEn: null, enviadaPorId: null, creadoEn: ahora }],
    decisiones: [],
  };
  E.entregables.push(e);
  return { __status: 201, ...entregableDetalle(ctx, e) };
});

ruta("POST", "/entregables/:id/versiones", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const e = buscarEntregable(ctx, p.id);
  if (e.estado === "APROBADO") throw new ErrorApi(409, "ENTREGABLE_APROBADO", "Ya está aprobado: no se le suben versiones");
  const b = await cuerpo<{ url?: string; nombreArchivo?: string | null; nota?: string | null }>(req);
  const errores = validarVersionEntregable(b);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  e.versionActual += 1;
  e.versiones.push({ numero: e.versionActual, url: b.url!, nombreArchivo: b.nombreArchivo?.trim() || null, nota: b.nota?.trim() || null, enviadaEn: null, enviadaPorId: null, creadoEn: new Date().toISOString() });
  e.estado = "EN_PREPARACION";
  return { __status: 201, ...entregableDetalle(ctx, e) };
});

ruta("PATCH", "/entregables/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const e = buscarEntregable(ctx, p.id);
  if (e.estado === "APROBADO") throw new ErrorApi(409, "ENTREGABLE_APROBADO", "Ya está aprobado: no se cambia");
  const b = await cuerpo<{ titulo?: string; descripcion?: string | null; etapaId?: string | null }>(req);
  const errores = validarEdicionEntregable(b);
  if (typeof b.etapaId === "string" && !E.etapas.some((x) => x.id === b.etapaId && x.servicioContratadoId === e.servicioContratadoId)) errores.push({ campo: "etapaId", mensaje: "Esa etapa no es de este proyecto" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.titulo !== undefined) e.titulo = b.titulo.trim();
  if (b.descripcion !== undefined) e.descripcion = b.descripcion?.trim() || null;
  if (b.etapaId !== undefined) e.etapaId = b.etapaId;
  return entregableDetalle(ctx, e);
});

ruta("DELETE", "/entregables/:id", (ctx, p) => {
  soloEquipo(ctx);
  const e = buscarEntregable(ctx, p.id);
  if (e.versionCliente !== null) throw new ErrorApi(409, "ENTREGABLE_ENVIADO", "El cliente ya lo vio: no se quita (súbele una nueva versión)");
  E.entregables = E.entregables.filter((x) => x.id !== e.id);
  return null;
});

ruta("POST", "/entregables/:id/enviar", (ctx, p) => {
  soloEquipo(ctx);
  const e = buscarEntregable(ctx, p.id);
  if (e.estado === "APROBADO") throw new ErrorApi(409, "ENTREGABLE_APROBADO", "Ya está aprobado");
  const v = e.versiones.find((x) => x.numero === e.versionActual)!;
  if (v.enviadaEn) throw new ErrorApi(409, "VERSION_YA_ENVIADA", "Esa versión ya se le envió al cliente");
  v.enviadaEn = new Date().toISOString();
  v.enviadaPorId = ctx.usuario.id;
  e.versionCliente = e.versionActual;
  e.estado = "LISTO_REVISION";
  emitir("entregable.listo_revision", e.clienteId, { entregableId: e.id, servicioContratadoId: e.servicioContratadoId, version: v.numero, usuarioId: ctx.usuario.id });
  return entregableDetalle(ctx, e);
});

ruta("POST", "/entregables/:id/decision", async (ctx, p, _q, req) => {
  const e = buscarEntregable(ctx, p.id);
  exigirRol(ctx, e.clienteId, ["ADMIN_CLIENTE", "APROBADOR"]);
  if (ctx.esEquipo) throw new ErrorApi(403, "SIN_PERMISO", "La decisión es del cliente");
  const b = await cuerpo<{ decision?: string; comentario?: string }>(req);
  if (b.decision !== "APROBADO" && b.decision !== "CAMBIOS_SOLICITADOS") throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "decision", mensaje: "Aprueba o pide cambios" }]);
  if (b.decision === "CAMBIOS_SOLICITADOS" && !b.comentario?.trim()) {
    throw new ErrorApi(422, "COMENTARIO_REQUERIDO", "Cuéntanos qué cambiar", undefined, [{ campo: "comentario", mensaje: "Escribe qué te gustaría cambiar" }]);
  }
  if (e.estado !== "LISTO_REVISION") throw new ErrorApi(409, "ENTREGABLE_NO_ESPERA_REVISION", "Este entregable no espera tu revisión");
  const ahora = new Date().toISOString();
  e.decisiones.push({ version: e.versionCliente!, decision: b.decision, comentario: b.comentario?.trim() || null, usuarioId: ctx.usuario.id, fecha: ahora });
  if (b.decision === "APROBADO") {
    e.estado = "APROBADO";
    e.aprobadoEn = ahora;
  } else {
    e.estado = "CAMBIOS_SOLICITADOS";
    e.rebotes += 1;
  }
  emitir("entregable.decidido", e.clienteId, { entregableId: e.id, decision: b.decision, comentario: b.comentario?.trim() || null, version: e.versionCliente, rebotes: e.rebotes, usuarioId: ctx.usuario.id });
  return entregableDetalle(ctx, e);
});

// ───────────────────────────────────────────── taller web (fase 19): solo equipo

/** El repositorio del taller sobre el estado en memoria (las reglas están en servidor/taller-web.ts). */
function repoTaller(ctx: Ctx, s: D.ServicioContratadoDemo): RepoTaller {
  const cliente = E.clientes.find((c) => c.id === s.clienteId)!;
  const archivo = (a: { tipo: TipoArchivo; mime: string; nombre: string; bytes: Uint8Array; venceEn?: string | null }) => {
    const token = nuevoToken();
    const fila: ArchivoGeneradoDemo = {
      id: crypto.randomUUID(), token, servicioContratadoId: s.id, clienteId: s.clienteId, tipo: a.tipo, mime: a.mime, nombre: a.nombre, bytes: a.bytes,
      venceEn: a.venceEn ?? null, vistas: 0, revocadoEn: null, simulada: false, creadoEn: new Date().toISOString(),
    };
    E.archivosGenerados.push(fila);
    return fila;
  };
  const resumen = (x: D.EntregableDemo) => ({ id: x.id, titulo: x.titulo, estado: x.estado, version: x.versionActual, formato: x.formato });
  const demoVista = (a: ArchivoGeneradoDemo) => ({ id: a.id, url: urlArchivo("DEMO", a.token), venceEn: a.venceEn!, vistas: a.vistas, revocada: !!a.revocadoEn, simulada: a.simulada, creadaEn: a.creadoEn });
  return {
    servicio: { id: s.id, clienteId: s.clienteId, codigo: s.codigo, variante: s.variante, titulo: tituloDe(s) },
    async insumos() {
      const brief = E.requerimientos.filter((r) => r.servicioContratadoId === s.id && r.plantillaCodigo === "BRIEF_WEB").at(-1)?.respuestas ?? {};
      const reuniones = E.reuniones.filter((r) => r.servicioContratadoId === s.id && r.estado === "REALIZADA" && r.resumen).sort((a, b) => a.fecha.localeCompare(b.fecha));
      const ficha = E.fichas[s.clienteId];
      const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
      return {
        marca: s.marca ?? cliente.nombre, variante: s.variante, ...datosDelBriefWeb(brief),
        resumenReunion: reuniones.map((r) => `${r.titulo}: ${r.resumen}`).join(" · ") || null, alcance: s.alcance ?? null, cms: txt(s.detalle.cms),
        mensajeCentral: ficha?.marca.mensajeCentral ?? null, tono: ficha?.tono.descripcion ?? null,
        paleta: (ficha?.marca as { paleta?: string[] } | undefined)?.paleta ?? [], tipografias: (ficha?.marca as { tipografias?: string[] } | undefined)?.tipografias ?? [],
      };
    },
    async referenciasBrief() {
      return referenciasDelBrief(E.requerimientos.filter((r) => r.servicioContratadoId === s.id && r.plantillaCodigo === "BRIEF_WEB").at(-1)?.respuestas);
    },
    async leer() {
      return E.talleres[s.id] ? structuredClone(E.talleres[s.id]) : null;
    },
    async guardar(e) {
      E.talleres[s.id] = structuredClone(e);
    },
    // 9 nov: en la demo no hay DeepSeek: el brief desde la transcripción queda con el resumen por reglas.
    iaEquipo: async () => null,
    urlCompleta: (url) => url,
    almacen: {
      async guardar(a) {
        const f = archivo(a);
        return { id: f.id, url: urlArchivo(a.tipo, f.token) };
      },
      async leer(url) {
        const token = tokenDeUrl(url);
        const f = E.archivosGenerados.find((x) => x.token === token && x.servicioContratadoId === s.id);
        return f ? { mime: f.mime, bytes: f.bytes } : null;
      },
    },
    async demos() {
      return E.archivosGenerados.filter((a) => a.servicioContratadoId === s.id && a.tipo === "DEMO").sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)).map(demoVista);
    },
    async guardarDemo(d) {
      const f = archivo({ tipo: "DEMO", mime: "text/html; charset=utf-8", nombre: "demo.html", bytes: new TextEncoder().encode(d.html), venceEn: d.venceEn });
      f.simulada = d.simulada;
      return demoVista(f);
    },
    async revocarDemo(id) {
      const f = E.archivosGenerados.find((a) => a.id === id && a.servicioContratadoId === s.id && a.tipo === "DEMO" && !a.revocadoEn);
      if (f) f.revocadoEn = new Date().toISOString();
      return !!f;
    },
    async entregable(id) {
      const x = E.entregables.find((e) => e.id === id && e.servicioContratadoId === s.id);
      return x ? resumen(x) : null;
    },
    async etapaId(nombre) {
      return E.etapas.find((x) => x.servicioContratadoId === s.id && nombre.test(x.nombre))?.id ?? null;
    },
    async entregableReutilizable(etapaId, formato, titulo) {
      const ok = (x: D.EntregableDemo) => x.servicioContratadoId === s.id && x.etapaId === etapaId && x.estado !== "APROBADO" && titulo.test(x.titulo);
      return (E.entregables.find((x) => ok(x) && x.formato === formato) ?? E.entregables.find(ok))?.id ?? null;
    },
    async crearEntregable(n) {
      const ahora = new Date().toISOString();
      const id = nuevoId(29);
      E.entregables.push({
        id, servicioContratadoId: s.id, clienteId: s.clienteId, etapaId: n.etapaId, titulo: n.titulo, descripcion: n.descripcion, formato: n.formato, estado: "EN_PREPARACION",
        versionActual: 1, versionCliente: null, rebotes: 0, aprobadoEn: null, creadoPorId: ctx.usuario.id, creadoEn: ahora,
        versiones: [{ numero: 1, url: n.url, nombreArchivo: n.nombreArchivo, nota: n.nota, enviadaEn: null, enviadaPorId: null, creadoEn: ahora }], decisiones: [],
      });
      return id;
    },
    async nuevaVersion(id, v) {
      const x = E.entregables.find((e) => e.id === id)!;
      x.versionActual += 1;
      x.versiones.push({ numero: x.versionActual, url: v.url, nombreArchivo: v.nombreArchivo, nota: v.nota, enviadaEn: null, enviadaPorId: null, creadoEn: new Date().toISOString() });
      x.estado = "EN_PREPARACION";
      x.formato = v.formato;
    },
  };
}

/** Cuerpo JSON opcional (los POST del taller pueden ir sin cuerpo). */
async function cuerpoOpcional(req: Request): Promise<Record<string, unknown>> {
  const t = await req.text();
  if (!t.trim()) return {};
  try {
    const j = JSON.parse(t);
    return j && typeof j === "object" && !Array.isArray(j) ? j : {};
  } catch {
    throw new ErrorApi(400, "VALIDACION", "El cuerpo debe ser JSON válido");
  }
}

async function taller(ctx: Ctx, servicioId: string, op: OperacionTaller, req?: Request, demoId?: string) {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, servicioId);
  const b = req ? await cuerpoOpcional(req) : {};
  try {
    return await operarTaller(repoTaller(ctx, s), op, b, demoId);
  } catch (e) {
    if (e instanceof ErrorTaller) throw new ErrorApi(e.status, e.codigo, e.titulo, e.detalle, e.errores);
    throw e;
  }
}

ruta("GET", "/servicios-contratados/:id/taller-web", (ctx, p) => taller(ctx, p.id, "VER"));
ruta("PUT", "/servicios-contratados/:id/taller-web", (ctx, p, _q, req) => taller(ctx, p.id, "EDITAR", req));
ruta("POST", "/servicios-contratados/:id/taller-web/capturas", (ctx, p, _q, req) => taller(ctx, p.id, "CAPTURAS", req));
ruta("POST", "/servicios-contratados/:id/taller-web/analisis", (ctx, p, _q, req) => taller(ctx, p.id, "ANALISIS", req));
ruta("POST", "/servicios-contratados/:id/taller-web/flujograma", (ctx, p, _q, req) => taller(ctx, p.id, "FLUJOGRAMA", req));
ruta("POST", "/servicios-contratados/:id/taller-web/documento", (ctx, p, _q, req) => taller(ctx, p.id, "DOCUMENTO", req));
ruta("POST", "/servicios-contratados/:id/taller-web/bocetos", (ctx, p, _q, req) => taller(ctx, p.id, "BOCETO", req));
ruta("POST", "/servicios-contratados/:id/taller-web/prototipo", (ctx, p, _q, req) => taller(ctx, p.id, "PROTOTIPO", req));
ruta("POST", "/servicios-contratados/:id/taller-web/demos", (ctx, p, _q, req) => taller(ctx, p.id, "DEMO", req));
ruta("DELETE", "/servicios-contratados/:id/taller-web/demos/:demoId", (ctx, p) => taller(ctx, p.id, "REVOCAR_DEMO", undefined, p.demoId));
// 9 nov: los archivos del cliente y el brief desde la transcripción (con DeepSeek).
ruta("POST", "/servicios-contratados/:id/taller-web/materiales", (ctx, p, _q, req) => taller(ctx, p.id, "MATERIAL", req));
ruta("DELETE", "/servicios-contratados/:id/taller-web/materiales/:materialId", (ctx, p) => taller(ctx, p.id, "QUITAR_MATERIAL", undefined, p.materialId));
ruta("POST", "/servicios-contratados/:id/taller-web/brief-desde-transcripcion", (ctx, p, _q, req) => taller(ctx, p.id, "BRIEF_TRANSCRIPCION", req));
ruta("POST", "/servicios-contratados/:id/taller-web/estrategia", (ctx, p, _q, req) => taller(ctx, p.id, "ESTRATEGIA", req));
ruta("POST", "/servicios-contratados/:id/taller-web/restaurar", (ctx, p, _q, req) => taller(ctx, p.id, "RESTAURAR", req));

/**
 * GET /publico/{token} y /demo/{token}: los archivos del taller por su enlace, sin sesión. Las demos
 * cuentan vistas y tienen límite de solicitudes por IP.
 */
export function archivoPublicoMock(token: string, req: Request): Response {
  const a = E.archivosGenerados.find((x) => x.token === token) ?? null;
  if (a?.tipo === "DEMO") {
    if (!dentroDelLimite(token, ipDe(req))) return new Response("Demasiadas solicitudes", { status: 429, headers: { "retry-after": "600", "x-robots-tag": "noindex, nofollow" } });
    const r = respuestaPublica({ ...a, revocado: !!a.revocadoEn });
    if (r.ok) a.vistas += 1;
    return r;
  }
  return respuestaPublica(a ? { ...a, revocado: !!a.revocadoEn } : null);
}

// ───────────────────────────────────────────── proyecto como eje: pipeline y tareas (reunión 15 oct)

const equipoVista = (u: D.UsuarioDemo): S<"PersonaEquipo"> => ({
  id: u.id, nombre: u.nombre, iniciales: u.iniciales, cargo: u.cargo, rolEquipo: u.rolEquipo, area: u.area,
  nivel: nivelDe(u), nivelPersonalizado: u.nivelAcceso ?? null, esLead: !!u.esLead,
});
const esDelEquipo = (id: unknown) => E.usuarios.some((u) => u.id === id && u.tipo === "EQUIPO" && u.activo !== false);

const fichaVista = (u: D.UsuarioDemo): S<"FichaPersona"> => ({
  ...equipoVista(u), correo: u.email, activo: u.activo !== false, reportaAId: u.reportaAId ?? null,
  esSuperUsuario: !!u.esSuperUsuario, permisos: permisosDe(u), permisosPersonalizados: u.permisosPersonalizados ?? {}, areasLideradas: [...(u.areasLideradas ?? [])],
  inoowork: { empleadoId: u.inooworkEmpleadoId ?? null, estado: u.inooworkEstado ?? "SIMULADO", error: u.inooworkError ?? null },
});

const estadoAcceso = (u: D.UsuarioDemo): EstadoAcceso => ({
  rolEquipo: u.rolEquipo, area: u.area, nivelAcceso: u.nivelAcceso ?? null, esSuperUsuario: !!u.esSuperUsuario, activo: u.activo !== false, permisosPersonalizados: u.permisosPersonalizados ?? {},
});
/** Cada cambio de acceso queda en el historial, con quién lo hizo. */
function registrarCambiosAcceso(ctx: Ctx, usuarioId: string, antes: EstadoAcceso, despues: EstadoAcceso) {
  for (const x of cambiosDeAcceso(antes, despues)) {
    E.cambiosAcceso.push({ id: nuevoId(1), usuarioId, hechoPorId: ctx.esServicio ? null : ctx.usuario.id, ...x, creadoEn: new Date().toISOString() });
  }
}

/** En el entorno de pruebas InooWork siempre está simulado: se asigna el id de empleado y listo. */
function enviarAInooWork(u: D.UsuarioDemo) {
  u.inooworkEmpleadoId ??= nuevoIdEmpleado();
  u.inooworkEstado = "SIMULADO";
  u.inooworkError = null;
}

// 13 nov (auditoría): bandeja «Por revisar» del AM.
ruta("GET", "/panel/por-revisar", (ctx) => {
  soloEquipo(ctx);
  const mio = deMisProyectos(ctx);
  const servicio = (id: string) => E.servicios.find((s) => s.id === id)!;
  const cliente = (id: string) => ({ id, nombre: E.clientes.find((c) => c.id === id)?.nombre ?? "" });
  const datos: S<"PorRevisar">[] = [
    ...E.requerimientos.filter((r) => r.estado === "ENVIADO" && mio(r.servicioContratadoId, r.clienteId)).map((r) => ({
      tipo: "REQUERIMIENTO" as const, id: r.id, titulo: r.titulo, estado: r.estado, accion: accionPorRevisar("REQUERIMIENTO", r.estado)!, cliente: cliente(r.clienteId),
      servicioContratadoId: r.servicioContratadoId, proyecto: tituloDe(servicio(r.servicioContratadoId)), fecha: r.enviadoEn ?? r.emitidoEn, rebotes: 0, enlace: enlacePorRevisar("REQUERIMIENTO", r.id),
    })),
    ...E.entregables.filter((e) => e.estado !== "APROBADO" && servicio(e.servicioContratadoId).estado !== "FINALIZADO" && mio(e.servicioContratadoId, e.clienteId)).map((e) => ({
      tipo: "ENTREGABLE" as const, id: e.id, titulo: e.titulo, estado: e.estado, accion: accionPorRevisar("ENTREGABLE", e.estado)!, cliente: cliente(e.clienteId),
      servicioContratadoId: e.servicioContratadoId, proyecto: tituloDe(servicio(e.servicioContratadoId)),
      fecha: e.versiones.at(-1)?.enviadaEn ?? e.decisiones.at(-1)?.fecha ?? e.creadoEn, rebotes: e.rebotes, enlace: enlacePorRevisar("ENTREGABLE", e.id),
    })),
  ];
  return { datos: ordenarPorRevisar(datos) };
});

ruta("GET", "/panel/equipo", (ctx) => {
  soloEquipo(ctx);
  return { datos: E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false).map(equipoVista) };
});

/** Valida el jefe de `personaId` (equipo, activo y sin ciclos); devuelve el error para el campo reportaAId. */
function errorJefeMock(personaId: string, jefeId: string) {
  const jefe = E.usuarios.find((x) => x.id === jefeId && x.tipo === "EQUIPO" && x.activo !== false);
  if (!jefe) return "Elige a una persona activa del equipo";
  return errorReportaA(personaId, jefeId, (id) => E.usuarios.find((x) => x.id === id)?.reportaAId ?? null);
}

ruta("GET", "/panel/organigrama", (ctx) => {
  soloEquipo(ctx);
  const activos = E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false);
  const ids = new Set(activos.map((u) => u.id));
  // Si el jefe está desactivado, la persona sube al primer nivel hasta que le asignen otro.
  return { datos: activos.map((u) => ({ ...equipoVista(u), reportaAId: u.reportaAId && ids.has(u.reportaAId) ? u.reportaAId : null })) };
});

// ───────────────────────────────────────────── empresas (pedido de Ernesto, 6 nov)

/** Los clientes internos («Inoo (interno)»…) se juntan con Inoo. */
const ES_INOO = /^inoo\b/i;
function exigirEmpresas(ctx: Ctx) {
  soloEquipo(ctx);
  if (alcance(ctx).nivel === "PROYECTO") throw new ErrorApi(403, "SIN_PERMISO", "Empresas es para quienes trabajan por cuenta; tus marcas están en «Mis marcas»");
}
const equipoActivo = () => E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre));
const esAdminDemo = (u: D.UsuarioDemo) => nivelDe(u) === "ADMIN";
function clientesDeEmpresas(ctx: Ctx) {
  const visibles = E.clientes.filter((c) => veCliente(ctx, c.id, true)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  return { internos: visibles.filter((c) => ES_INOO.test(c.nombre)), externos: visibles.filter((c) => !ES_INOO.test(c.nombre)) };
}
const vigente = (e: string) => e === "ACTIVO" || e === "STANDBY";

function accesosEmpresa(clientes: D.ClienteDemo[]): S<"AccesoEmpresa">[] {
  const ids = new Set(clientes.map((c) => c.id));
  const equipo = equipoActivo();
  const porId = new Map(equipo.map((u) => [u.id, u]));
  const esAdmin = (id: string) => { const u = porId.get(id); return !!u && esAdminDemo(u); };
  const servicios = E.servicios.filter((s) => ids.has(s.clienteId));
  const enProyectos = new Map<string, Set<string>>();
  const pares = [
    ...E.miembrosProyecto.filter((m) => servicios.some((s) => s.id === m.servicioContratadoId)).map((m) => ({ sc: m.servicioContratadoId, id: m.usuarioId })),
    ...servicios.filter((s) => s.responsableId).map((s) => ({ sc: s.id, id: s.responsableId! })),
  ];
  for (const x of pares) {
    if (!enProyectos.has(x.id)) enProyectos.set(x.id, new Set());
    enProyectos.get(x.id)!.add(tituloDe(servicios.find((s) => s.id === x.sc)!));
  }
  const vistos = new Set<string>();
  const r: S<"AccesoEmpresa">[] = [];
  const poner = (id: string | null | undefined, motivo: S<"AccesoEmpresa">["motivo"]) => {
    const u = id ? porId.get(id) : undefined;
    if (!u || vistos.has(u.id)) return;
    vistos.add(u.id);
    const completo = motivo !== "PROYECTO";
    r.push({ persona: equipoVista(u), acceso: completo ? "COMPLETO" : "PROYECTOS", motivo, proyectos: completo ? [] : [...enProyectos.get(u.id)!].sort() });
  };
  clientes.forEach((c) => { const am = amDe(c); if (am) poner(am, esAdmin(am) ? "ADMIN" : "AM"); });
  E.accesosCuenta.filter((a) => ids.has(a.clienteId)).forEach((a) => poner(a.usuarioId, esAdmin(a.usuarioId) ? "ADMIN" : "ASIGNADO"));
  for (const id of enProyectos.keys()) if (!esAdmin(id)) poner(id, "PROYECTO");
  equipo.filter(esAdminDemo).forEach((u) => poner(u.id, "ADMIN"));
  return r;
}
const proyectosEmpresa = (clientes: D.ClienteDemo[]): S<"ProyectoEmpresa">[] =>
  clientes.flatMap((c) => ordenados(serviciosDe(c.id))).map((s) => ({
    servicioContratadoId: s.id, titulo: tituloDe(s), estado: s.estado, porcentaje: servicioVista(s).avance.porcentaje, responsable: s.responsableId ? persona(s.responsableId) : null,
  }));
function resumenCliente(c: D.ClienteDemo): S<"EmpresaResumen"> {
  return {
    id: c.id, nombre: c.nombre, tipo: "CLIENTE", estado: c.estado ?? "ACTIVO", personas: E.miembros.filter((m) => m.clienteId === c.id).length,
    proyectosActivos: serviciosDe(c.id).filter((s) => vigente(s.estado)).length, tablerosActivos: 0, equipoConAcceso: accesosEmpresa([c]).filter((x) => x.motivo !== "ADMIN").length,
  };
}
function resumenInoo(internos: D.ClienteDemo[]): S<"EmpresaResumen"> {
  const equipo = equipoActivo();
  return {
    id: "inoo", nombre: "Inoo", tipo: "AGENCIA", estado: null, personas: equipo.length,
    proyectosActivos: internos.reduce((t, c) => t + serviciosDe(c.id).filter((s) => vigente(s.estado)).length, 0), tablerosActivos: 0, equipoConAcceso: equipo.filter(esAdminDemo).length,
  };
}

ruta("GET", "/panel/empresas", (ctx) => {
  exigirEmpresas(ctx);
  const { internos, externos } = clientesDeEmpresas(ctx);
  return { datos: [resumenInoo(internos), ...externos.map(resumenCliente)] };
});

ruta("GET", "/panel/empresas/:id", (ctx, p) => {
  exigirEmpresas(ctx);
  if (p.id === "inoo") {
    const { internos } = clientesDeEmpresas(ctx);
    return {
      empresa: resumenInoo(internos),
      gente: equipoActivo().map((u) => ({ id: u.id, nombre: u.nombre, email: u.email, cargo: u.cargo ?? null, rolCliente: null, area: u.area ?? null, nivel: nivelDe(u), esLead: !!u.esLead, invitacionPendiente: false })),
      proyectos: proyectosEmpresa(internos),
      tableros: [],
      accesos: accesosEmpresa(internos),
    } satisfies S<"EmpresaDetalle">;
  }
  const c = accesoCliente(ctx, p.id, true);
  return {
    empresa: resumenCliente(c),
    gente: E.miembros.filter((m) => m.clienteId === c.id).map((m) => {
      const u = E.usuarios.find((x) => x.id === m.usuarioId)!;
      return { id: u.id, nombre: u.nombre, email: u.email, cargo: u.cargo ?? null, rolCliente: m.rol, area: null, nivel: null, esLead: false, invitacionPendiente: !!m.invitacionPendiente };
    }),
    proyectos: proyectosEmpresa([c]),
    tableros: [],
    accesos: accesosEmpresa([c]),
  } satisfies S<"EmpresaDetalle">;
});

ruta("GET", "/panel/personas/:id/cambios-acceso", (ctx, p) => {
  exigirSuperUsuario(ctx);
  const datos = E.cambiosAcceso.filter((x) => x.usuarioId === p.id).reverse().slice(0, 50).map((x) => {
    const quien = E.usuarios.find((u) => u.id === x.hechoPorId);
    return { id: x.id, campo: x.campo, antes: x.antes, despues: x.despues, creadoEn: x.creadoEn, hechoPor: quien ? { id: quien.id, nombre: quien.nombre } : null };
  });
  return { datos };
});

ruta("GET", "/panel/personas", (ctx) => {
  exigirPermiso(ctx, "GESTIONAR_EQUIPO");
  const equipo =E.usuarios.filter((u) => u.tipo === "EQUIPO").sort((a, b) => Number(b.activo !== false) - Number(a.activo !== false) || a.nombre.localeCompare(b.nombre, "es"));
  return { datos: equipo.map(fichaVista), inooworkConectado: false, claveEnPortal: true };
});

ruta("POST", "/panel/personas", async (ctx, _p, _q, req) => {
  exigirPermiso(ctx, "GESTIONAR_EQUIPO");
  const { errores, persona: n } = validarNuevaPersona(await cuerpo<Record<string, unknown>>(req), esArea);
  if (!n) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const prohibido = altaProhibida(!!ctx.usuario.esSuperUsuario, n);
  if (prohibido) throw new ErrorApi(403, "SIN_PERMISO", prohibido);
  if (E.usuarios.some((u) => u.email.toLowerCase() === n.correo)) throw new ErrorApi(409, "CORREO_EN_USO", "Ya hay una cuenta con ese correo");
  const id = nuevoId(1);
  const jefe = n.reportaAId ? errorJefeMock(id, n.reportaAId) : null;
  if (jefe) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "reportaAId", mensaje: jefe }]);
  const u: D.UsuarioDemo = {
    id, nombre: n.nombre, email: n.correo, cargo: n.cargo, iniciales: inicialesDe(n.nombre), tipo: "EQUIPO", rolEquipo: n.rolEquipo, area: n.area,
    nivelAcceso: n.nivel, esLead: n.esLead, activo: true, reportaAId: n.reportaAId, claveDemo: "demo1234",
  };
  E.usuarios.push(u);
  enviarAInooWork(u);
  const creada = estadoAcceso(u);
  registrarCambiosAcceso(ctx, u.id, { ...creada, nivelAcceso: null }, creada);
  emitir("equipo.persona_creada", null, { usuarioId: u.id, email: u.email, nombre: u.nombre, origen: "PORTAL", creadoPor: ctx.usuario.id });
  return { __status: 201, ...fichaVista(u) };
});

// ───────────────────────────── RRHH (fusión InooWork → portal, 5 dic): igual que src/servidor/api.ts

const hoyLimaRrhh = () => new Date(Date.now() - 5 * 3_600_000).toISOString().slice(0, 10);
const aprobadoresRrhh = (ctx: Ctx) => E.usuarios
  .filter((u) => u.tipo === "EQUIPO" && u.activo !== false && (u.esLead || u.esSuperUsuario || (u.areasLideradas?.length ?? 0) > 0 || nivelDe(u) === "ADMIN"))
  .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
  .map((u) => ({ id: u.id, nombre: u.nombre, cargo: u.cargo ?? null }));
const yoRrhh = (ctx: Ctx) => ({ id: ctx.usuario.id, esAdmin: esNivelAdmin(ctx) });
const nombreDeUsuario = (id: string | null) => (id ? E.usuarios.find((u) => u.id === id)?.nombre ?? "" : "");
const solicitudRrhhVista = (s: Estado["solicitudesRrhh"][number], yo: { id: string; esAdmin: boolean }): S<"SolicitudRrhh"> => ({
  id: s.id, usuarioId: s.usuarioId, persona: nombreDeUsuario(s.usuarioId), tipo: s.tipo, fecha: s.fecha, fechaFin: s.fechaFin, motivo: s.motivo, horas: s.horas,
  horasAusencia: s.horasAusencia, estado: s.estado,
  aprobadores: s.aprobadores.map((id) => ({ id, nombre: nombreDeUsuario(id) })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  revisadoPor: s.revisadoPor ? { id: s.revisadoPor, nombre: nombreDeUsuario(s.revisadoPor) } : null, revisadoEn: s.revisadoEn, motivoRechazo: s.motivoRechazo,
  adjunto: s.adjuntoUrl ? { nombre: s.adjuntoNombre ?? "adjunto", ruta: `/rrhh/solicitudes/${s.id}/adjunto` } : null, creadoEn: s.creadoEn,
  puedeDecidir: s.estado === "PENDIENTE" && R.puedeDecidir(s, yo),
});
const asistenciaVistaMock = (a: Estado["asistencias"][number]): S<"Asistencia"> => ({
  id: a.id, fecha: a.fecha, entrada: a.entrada, salida: a.salida, horas: a.horas, estado: a.estado, justificada: a.justificada, justificacionTipo: a.justificacionTipo, manual: a.manual, conFoto: a.conFoto,
});
const sinNombreDeOtro = (ctx: Ctx) => {
  if (ctx.esServicio || ctx.enNombreDe) throw new ErrorApi(403, "SIN_PERMISO", "Cada persona hace lo suyo en RRHH");
};
const hhmmRrhh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

ruta("GET", "/rrhh/aprobadores", (ctx) => {
  soloEquipo(ctx);
  return { datos: aprobadoresRrhh(ctx) };
});
ruta("GET", "/rrhh/solicitudes/mias", (ctx) => {
  soloEquipo(ctx);
  const yo = yoRrhh(ctx);
  const mias = E.solicitudesRrhh.filter((s) => s.usuarioId === yo.id).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn.localeCompare(a.creadoEn));
  return { datos: mias.map((s) => solicitudRrhhVista(s, yo)), saldo: R.saldoHoras(mias) } satisfies S<"MisSolicitudesRrhh">;
});
ruta("POST", "/rrhh/solicitudes", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  sinNombreDeOtro(ctx);
  const { errores, solicitud: n } = R.validarSolicitud(await cuerpo<R.SolicitudNueva>(req));
  if (!n) validar(errores);
  const validos = new Set(aprobadoresRrhh(ctx).map((a) => a.id));
  if (!n!.aprobadores.every((a) => validos.has(a))) validar([{ campo: "aprobadores", mensaje: "Elige a alguien de la lista" }]);
  const s = { id: crypto.randomUUID(), usuarioId: ctx.usuario.id, ...n!, estado: "PENDIENTE" as const, revisadoPor: null, revisadoEn: null, motivoRechazo: null, creadoEn: new Date().toISOString() };
  E.solicitudesRrhh.push(s);
  for (const a of n!.aprobadores) {
    if (a !== ctx.usuario.id) E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: a, titulo: `${ctx.usuario.nombre} te pidió aprobar una solicitud`, cuerpo: `${R.NOMBRE_TIPO_SOLICITUD[n!.tipo]} · ${n!.fecha}`, enlace: "/equipo/por-revisar", creadoEn: s.creadoEn });
  }
  return { __status: 201, ...solicitudRrhhVista(s, yoRrhh(ctx)) };
});
ruta("GET", "/rrhh/solicitudes/por-aprobar", (ctx) => {
  soloEquipo(ctx);
  const yo = yoRrhh(ctx);
  const xs = E.solicitudesRrhh.filter((s) => yo.esAdmin || s.aprobadores.includes(yo.id))
    .sort((a, b) => Number(b.estado === "PENDIENTE") - Number(a.estado === "PENDIENTE") || b.creadoEn.localeCompare(a.creadoEn));
  return { datos: xs.map((s) => solicitudRrhhVista(s, yo)), todas: yo.esAdmin } satisfies S<"PorAprobarRrhh">;
});
ruta("GET", "/rrhh/solicitudes/:id/adjunto", (ctx, p) => {
  soloEquipo(ctx);
  const yo = yoRrhh(ctx);
  const s = E.solicitudesRrhh.find((x) => x.id === p.id);
  if (!s?.adjuntoUrl || !(s.usuarioId === yo.id || R.puedeDecidir(s, yo))) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese adjunto");
  return { nombre: s.adjuntoNombre, url: s.adjuntoUrl };
});
ruta("POST", "/rrhh/solicitudes/:id/decision", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  sinNombreDeOtro(ctx);
  const c = await cuerpo<{ aprobar?: unknown; motivo?: unknown }>(req);
  if (typeof c.aprobar !== "boolean") validar([{ campo: "aprobar", mensaje: "Di si apruebas o rechazas" }]);
  const motivo = typeof c.motivo === "string" ? c.motivo.trim().slice(0, 1000) : "";
  if (c.aprobar === false && !motivo) validar([{ campo: "motivo", mensaje: "Cuenta por qué la rechazas" }]);
  const yo = yoRrhh(ctx);
  const s = E.solicitudesRrhh.find((x) => x.id === p.id);
  if (!s || !(s.usuarioId === yo.id || R.puedeDecidir(s, yo))) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa solicitud");
  if (!R.puedeDecidir(s, yo)) throw new ErrorApi(403, "SIN_PERMISO", "Esta solicitud la aprueba otra persona");
  if (s.estado !== "PENDIENTE") throw new ErrorApi(409, "YA_DECIDIDA", "Esta solicitud ya se decidió");
  Object.assign(s, { estado: c.aprobar ? "APROBADA" : "RECHAZADA", revisadoPor: yo.id, revisadoEn: new Date().toISOString(), motivoRechazo: c.aprobar ? null : motivo });
  if (c.aprobar) {
    const jornadas = E.asistencias.filter((a) => a.usuarioId === s.usuarioId && a.fecha === s.fecha);
    if (s.tipo === "TARDANZA") {
      for (const j of jornadas) {
        if (j.entrada && R.estadoDeEntrada(j.entrada, E.fichasRrhh[s.usuarioId]?.horario ?? [], Math.round(s.horasAusencia * 60)) === "A_TIEMPO") Object.assign(j, { estado: "A_TIEMPO", justificada: true, justificacionTipo: "TARDANZA", solicitudId: s.id });
      }
    } else if (R.JUSTIFICAN_DIA.includes(s.tipo)) {
      if (jornadas.length) for (const j of jornadas) Object.assign(j, { estado: j.estado === "TARDE" ? "A_TIEMPO" : j.estado, justificada: true, justificacionTipo: s.tipo, solicitudId: s.id });
      else if (s.tipo !== "CANJE") E.asistencias.push({ id: crypto.randomUUID(), usuarioId: s.usuarioId, fecha: s.fecha, entrada: null, salida: null, horas: 8, estado: "JUSTIFICADO", justificada: true, justificacionTipo: s.tipo, solicitudId: s.id, manual: false, conFoto: false });
    }
  }
  if (s.usuarioId !== yo.id) {
    E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: s.usuarioId, titulo: c.aprobar ? "Aprobaron tu solicitud" : "Rechazaron tu solicitud",
      cuerpo: `${R.NOMBRE_TIPO_SOLICITUD[s.tipo]} · ${s.fecha}${c.aprobar ? "" : `: ${motivo}`}`, enlace: "/equipo/asistencia?ver=solicitudes", creadoEn: new Date().toISOString() });
  }
  return solicitudRrhhVista(s, yo);
});
ruta("GET", "/rrhh/asistencia/mia", (ctx) => {
  soloEquipo(ctx);
  const hoy = hoyLimaRrhh();
  const h = R.horarioDelDia(E.fichasRrhh[ctx.usuario.id]?.horario, R.enLima(new Date()).dia);
  const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
  const mias = E.asistencias.filter((a) => a.usuarioId === ctx.usuario.id && a.fecha >= desde)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.entrada ?? "").localeCompare(a.entrada ?? ""));
  const abierta = mias.find((a) => a.entrada && !a.salida && a.fecha === hoy);
  return { hoy, abierta: abierta ? asistenciaVistaMock(abierta) : null, toleranciaMinutos: R.TOLERANCIA_MINUTOS,
    horario: { inicio: hhmmRrhh(h.inicio), fin: hhmmRrhh(h.fin), conHorario: h.conHorario }, datos: mias.map(asistenciaVistaMock) } satisfies S<"MiAsistencia">;
});
ruta("POST", "/rrhh/asistencia/entrada", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  sinNombreDeOtro(ctx);
  const c = await cuerpo<{ foto?: unknown }>(req);
  const foto = typeof c.foto === "string" ? /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(c.foto) : null;
  if (!foto) validar([{ campo: "foto", mensaje: "Toma una foto para marcar tu entrada" }]);
  if (foto![2].length * 0.75 > 400_000) validar([{ campo: "foto", mensaje: "La foto pesa demasiado" }]);
  const ahora = new Date();
  const hoy = hoyLimaRrhh();
  // 11 dic: solo cuenta la jornada abierta de hoy (quien no marcó salida otro día puede entrar igual).
  if (E.asistencias.some((a) => a.usuarioId === ctx.usuario.id && a.fecha === hoy && a.entrada && !a.salida)) throw new ErrorApi(409, "JORNADA_ABIERTA", "Ya marcaste tu entrada", "Marca la salida antes de volver a entrar.");
  const autorizados = E.solicitudesRrhh.filter((s) => s.usuarioId === ctx.usuario.id && s.tipo === "TARDANZA" && s.estado === "APROBADA" && s.fecha === hoy).reduce((t, s) => t + s.horasAusencia * 60, 0);
  const estado = R.estadoDeEntrada(ahora, E.fichasRrhh[ctx.usuario.id]?.horario, Math.round(autorizados));
  const a = { id: crypto.randomUUID(), usuarioId: ctx.usuario.id, fecha: hoy, entrada: ahora.toISOString(), salida: null, horas: 0, estado, justificada: autorizados > 0 && estado === "A_TIEMPO",
    justificacionTipo: autorizados > 0 && estado === "A_TIEMPO" ? "TARDANZA" : null, solicitudId: null, manual: false, conFoto: true };
  E.asistencias.push(a);
  return { __status: 201, ...asistenciaVistaMock(a) };
});
ruta("POST", "/rrhh/asistencia/salida", (ctx) => {
  soloEquipo(ctx);
  sinNombreDeOtro(ctx);
  const hoy = hoyLimaRrhh();
  const a = E.asistencias.find((x) => x.usuarioId === ctx.usuario.id && x.fecha === hoy && x.entrada && !x.salida);
  if (!a) throw new ErrorApi(409, "SIN_JORNADA", "No tienes una entrada marcada");
  const ahora = new Date();
  Object.assign(a, { salida: ahora.toISOString(), horas: R.horasEntre(a.entrada!, ahora) });
  return { asistencia: asistenciaVistaMock(a), horasExtraSugeridas: R.salidaConExtra(ahora, E.fichasRrhh[ctx.usuario.id]?.horario) } satisfies S<"SalidaMarcada">;
});
ruta("GET", "/rrhh/asistencia/:id/foto", (ctx, p) => {
  soloEquipo(ctx);
  const a = E.asistencias.find((x) => x.id === p.id);
  if (!a?.conFoto || !(a.usuarioId === ctx.usuario.id || esNivelAdmin(ctx))) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa foto");
  return { simulada: true };
});
ruta("GET", "/rrhh/asistencia/equipo", (ctx, _p, q) => {
  soloEquipo(ctx);
  const fecha = q.get("fecha") && /^\d{4}-\d{2}-\d{2}$/.test(q.get("fecha")!) ? q.get("fecha")! : hoyLimaRrhh();
  const admin = esNivelAdmin(ctx);
  // Un lead ve su área y las que lidera (como en «Mi área»).
  const areas = [...new Set([...(ctx.usuario.areasLideradas ?? []), ...(ctx.usuario.esLead && ctx.usuario.area ? [ctx.usuario.area] : [])])];
  if (!admin && !areas.length) throw new ErrorApi(403, "SIN_PERMISO", "La asistencia del equipo la ve Administración o el lead de cada área");
  const personas = E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false && (admin || (!!u.area && areas.includes(u.area))))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return {
    fecha, toleranciaMinutos: R.TOLERANCIA_MINUTOS,
    personas: personas.map((u) => ({
      usuarioId: u.id, nombre: u.nombre, area: u.area ?? null, laborable: R.diaLaborable(fecha, E.fichasRrhh[u.id]?.horario, feriadosMock(fecha.slice(0, 7))),
      jornadas: E.asistencias.filter((a) => a.usuarioId === u.id && a.fecha === fecha).map(asistenciaVistaMock),
      ausencia: E.solicitudesRrhh.find((s) => s.usuarioId === u.id && s.estado === "APROBADA" && ["VACACIONES", "MEDICA", "REMOTO", "PERMISO"].includes(s.tipo) && s.fecha <= fecha && (s.fechaFin ?? s.fecha) >= fecha)?.tipo ?? null,
    })),
  } satisfies S<"AsistenciaEquipo">;
});

// RRHH, parte 2 (fusión, 5 dic): ficha y horario, corrección manual, reporte del mes y videos de bienvenida.
const fichaMock = (u: { id: string; nombre: string }): S<"FichaRrhh"> => {
  const f = E.fichasRrhh[u.id];
  return { usuarioId: u.id, nombre: u.nombre, ...Object.fromEntries(R.CAMPOS_FICHA.map((k) => [k, f?.[k] ?? null])), horario: (f?.horario ?? []) as S<"FichaRrhh">["horario"] } as S<"FichaRrhh">;
};
const personaEquipoMock = (id: string) => {
  const u = E.usuarios.find((x) => x.id === id && x.tipo === "EQUIPO");
  if (!u) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  return u;
};
const soloAdminRrhh = (ctx: Ctx, mensaje: string) => {
  if (!esNivelAdmin(ctx)) throw new ErrorApi(403, "SIN_PERMISO", mensaje);
};
ruta("GET", "/rrhh/fichas/:id", (ctx, p) => {
  soloEquipo(ctx);
  if (p.id !== ctx.usuario.id && !esNivelAdmin(ctx)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  return fichaMock(personaEquipoMock(p.id));
});
ruta("PUT", "/rrhh/fichas/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "La ficha de RRHH la cambia Administración");
  const u = personaEquipoMock(p.id);
  const { errores, ficha } = R.validarFicha(await cuerpo(req));
  if (!ficha) validar(errores);
  E.fichasRrhh[u.id] = ficha!;
  return fichaMock(u);
});
ruta("POST", "/rrhh/asistencia/manual", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "La asistencia la corrige Administración");
  const { errores, marca: m } = R.validarAsistenciaManual(await cuerpo(req), true);
  if (!m) validar(errores);
  if (!E.usuarios.some((x) => x.id === m!.usuarioId && x.tipo === "EQUIPO")) validar([{ campo: "usuarioId", mensaje: "Elige a alguien del equipo" }]);
  if (!m!.salida && E.asistencias.some((x) => x.usuarioId === m!.usuarioId && x.fecha === m!.fecha && x.entrada && !x.salida)) throw new ErrorApi(409, "JORNADA_ABIERTA", "Esa persona ya tiene una jornada abierta", "Ponle hora de salida, o corrige la que está abierta.");
  const a = { id: crypto.randomUUID(), usuarioId: m!.usuarioId!, fecha: m!.fecha, entrada: m!.entrada, salida: m!.salida, horas: m!.horas,
    estado: R.estadoDeEntrada(m!.entrada, E.fichasRrhh[m!.usuarioId!]?.horario), justificada: false, justificacionTipo: null, solicitudId: null, manual: true, conFoto: false, motivoManual: m!.motivo };
  E.asistencias.push(a);
  return { __status: 201, ...asistenciaVistaMock(a) };
});
ruta("PATCH", "/rrhh/asistencia/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "La asistencia la corrige Administración");
  const a = E.asistencias.find((x) => x.id === p.id);
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa jornada");
  const { errores, marca: m } = R.validarAsistenciaManual({ ...(await cuerpo(req)), fecha: a.fecha }, false);
  if (!m) validar(errores);
  if (!m!.salida && a.salida && E.asistencias.some((x) => x.usuarioId === a.usuarioId && x.id !== a.id && x.fecha === a.fecha && x.entrada && !x.salida)) throw new ErrorApi(409, "JORNADA_ABIERTA", "Esa persona ya tiene una jornada abierta", "Ponle hora de salida a esta.");
  const estado = a.justificada && a.estado !== "TARDE" ? a.estado : R.estadoDeEntrada(m!.entrada, E.fichasRrhh[a.usuarioId]?.horario);
  Object.assign(a, { entrada: m!.entrada, salida: m!.salida, horas: m!.horas, estado, manual: true, motivoManual: m!.motivo });
  return asistenciaVistaMock(a);
});
ruta("GET", "/rrhh/asistencia/reporte", (ctx, _p, q) => {
  soloEquipo(ctx);
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(q.get("mes") ?? "") ? q.get("mes")! : hoyLimaRrhh().slice(0, 7);
  const admin = esNivelAdmin(ctx);
  const areas = [...new Set([...(ctx.usuario.areasLideradas ?? []), ...(ctx.usuario.esLead && ctx.usuario.area ? [ctx.usuario.area] : [])])];
  if (!admin && !areas.length) throw new ErrorApi(403, "SIN_PERMISO", "El reporte lo ve Administración o el lead de cada área");
  const personas = E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false && (admin || (!!u.area && areas.includes(u.area)))).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const ids = new Set(personas.map((u) => u.id));
  const hojas = R.hojasReporteAsistencia(mes, personas.map((u) => ({ id: u.id, nombre: u.nombre, area: u.area ? NOMBRE_AREA[u.area] : null })),
    E.asistencias.filter((a) => ids.has(a.usuarioId) && a.fecha.startsWith(mes)),
    E.solicitudesRrhh.filter((s) => ids.has(s.usuarioId) && s.estado === "APROBADA" && (s.fecha.startsWith(mes) || (s.fechaFin ?? s.fecha).startsWith(mes))));
  return new Response(libroXlsx(hojas), { headers: { "content-type": TIPO_XLSX, "content-disposition": `attachment; filename="asistencia-${mes}.xlsx"` } });
});
ruta("GET", "/rrhh/bienvenida", (ctx) => {
  soloEquipo(ctx);
  const admin = esNivelAdmin(ctx);
  const xs = E.videosBienvenida.filter((v) => admin || (v.activo && (!v.areas.length || v.areas.includes(ctx.usuario.area ?? ""))))
    .sort((a, b) => a.areas.length - b.areas.length || a.creadoEn.localeCompare(b.creadoEn));
  return { datos: xs.map((v) => ({ ...v, areas: [...v.areas] })), puedeEditar: admin } satisfies S<"VideosBienvenida">;
});
ruta("POST", "/rrhh/bienvenida", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "Los videos los publica Administración");
  const { errores, video } = R.validarVideo(await cuerpo(req), AREAS);
  if (!video) validar(errores);
  const v = { id: crypto.randomUUID(), ...video!, activo: true, creadoEn: new Date().toISOString() };
  E.videosBienvenida.push(v);
  return { __status: 201, ...v };
});
ruta("PATCH", "/rrhh/bienvenida/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "Los videos los publica Administración");
  const v = E.videosBienvenida.find((x) => x.id === p.id);
  if (!v) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese video");
  const b = await cuerpo(req);
  const { errores, video } = R.validarVideo({ ...v, ...b }, AREAS);
  if (!video) validar(errores);
  if (b.activo !== undefined && typeof b.activo !== "boolean") validar([{ campo: "activo", mensaje: "Debe ser true o false" }]);
  Object.assign(v, video, typeof b.activo === "boolean" ? { activo: b.activo } : {});
  return { ...v };
});

// RRHH, parte 4 (5 dic): como en InooWork. Igual que src/servidor/api.ts.
const mesDeQ = (q: URLSearchParams) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(q.get("mes") ?? "") ? q.get("mes")! : hoyLimaRrhh().slice(0, 7));
const feriadosMock = (mes: string) => E.avisos.filter((a) => !a.clienteId && a.tipo !== "GENERAL").flatMap((a) => diasEntre(a.fechaInicio, a.fechaFin)).filter((f) => f.startsWith(mes));
function mesMock(id: string, mes: string) {
  const horario = E.fichasRrhh[id]?.horario ?? [];
  const mias = E.solicitudesRrhh.filter((s) => s.usuarioId === id);
  const dias = R.mesDePersona(mes, hoyLimaRrhh(), horario, E.asistencias.filter((a) => a.usuarioId === id && a.fecha.startsWith(mes)),
    mias.filter((s) => s.estado === "APROBADA"), feriadosMock(mes), E.fichasRrhh[id]?.fechaIngreso ?? null);
  const saldo = R.saldoHoras(mias);
  return { horario, dias, saldo, tarjetas: R.tarjetasDelMes(dias, saldo.neto, mias.filter((s) => s.estado === "PENDIENTE").length),
    extraMes: mias.filter((s) => s.tipo === "HORAS_EXTRA" && s.estado === "APROBADA" && s.fecha.startsWith(mes)).reduce((t, s) => t + s.horas, 0) };
}
const gentePorRrhh = () => E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
  .map((u) => ({ id: u.id, nombre: u.nombre, area: u.area ?? null, cargo: u.cargo ?? null, nacimiento: E.fichasRrhh[u.id]?.nacimiento ?? null,
    fecha_ingreso: E.fichasRrhh[u.id]?.fechaIngreso ?? null, contrato_duracion: E.fichasRrhh[u.id]?.contratoDuracion ?? null }));
const horarioRrhhMock = (h: R.BloqueHorario[]) => h as S<"FichaRrhh">["horario"];
const veGenteMock = (ctx: Ctx) => {
  const admin = esNivelAdmin(ctx);
  const areas: string[] = [...new Set([...(ctx.usuario.areasLideradas ?? []), ...(ctx.usuario.esLead && ctx.usuario.area ? [ctx.usuario.area] : [])])];
  if (!admin && !areas.length) throw new ErrorApi(403, "SIN_PERMISO", "Esto lo ve Administración o el lead de cada área");
  return (area: string | null) => admin || (!!area && areas.includes(area));
};
const comunicadosMock = (ctx: Ctx) => E.comunicados.filter((c) => c.activo && (!c.hasta || c.hasta >= hoyLimaRrhh()) && (!c.areas.length || c.areas.includes(ctx.usuario.area ?? "")))
  .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
const encuestaMock = (e: Estado["encuestas"][number], yo: string): S<"Encuesta"> => ({ id: e.id, pregunta: e.pregunta, tipo: e.tipo, opciones: [...e.opciones], fechaLimite: e.fechaLimite, activa: e.activa,
  creadoEn: e.creadoEn, miRespuesta: e.respuestas[yo] ?? null, respuestas: Object.keys(e.respuestas).length });

ruta("GET", "/me/ficha", (ctx) => {
  soloEquipo(ctx);
  return fichaMock(personaEquipoMock(ctx.usuario.id));
});
ruta("PUT", "/me/ficha", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  sinNombreDeOtro(ctx);
  const u = personaEquipoMock(ctx.usuario.id);
  const actual = fichaMock(u);
  const b = await cuerpo(req);
  const mezcla: Record<string, unknown> = { ...actual, horario: b.horario ?? actual.horario };
  for (const k of R.CAMPOS_PERSONALES) if (b[k] !== undefined) mezcla[k] = b[k];
  const { errores, ficha } = R.validarFicha(mezcla);
  if (!ficha) validar(errores);
  E.fichasRrhh[u.id] = ficha!;
  return fichaMock(u);
});
/** Vacaciones aprobadas en curso o que empiezan en los próximos `dias` días (7 dic, Ernesto). */
function vacacionesProximasMock(hoy: string, dias: number): (S<"Vacaciones"> & { area: string | null })[] {
  const tope = new Date(Date.parse(`${hoy}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
  return E.solicitudesRrhh
    .filter((s) => s.tipo === "VACACIONES" && s.estado === "APROBADA" && (s.fechaFin ?? s.fecha) >= hoy && s.fecha <= tope)
    .map((s) => ({ s, u: E.usuarios.find((u) => u.id === s.usuarioId) }))
    .filter(({ u }) => u && u.activo !== false)
    .map(({ s, u }) => ({ usuarioId: s.usuarioId, nombre: u!.nombre, area: u!.area ?? null, desde: s.fecha, hasta: s.fechaFin ?? s.fecha, dias: Math.round((Date.parse(`${s.fecha}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000) }))
    .sort((a, b) => a.desde.localeCompare(b.desde) || a.nombre.localeCompare(b.nombre));
}
ruta("GET", "/rrhh/resumen", (ctx, _p, q) => {
  soloEquipo(ctx);
  const mes = mesDeQ(q);
  const hoy = hoyLimaRrhh();
  const yo = mesMock(ctx.usuario.id, mes);
  const gente = gentePorRrhh();
  const cumple = R.proximosCumpleanos(gente, hoy);
  const mia = gente.find((p) => p.id === ctx.usuario.id);
  const fin = R.finContrato(mia?.fecha_ingreso ?? null, mia?.contrato_duracion ?? null);
  const vacaciones = vacacionesProximasMock(hoy, 30).map(({ area: _a, ...v }) => v);
  const enVacaciones = [...new Set(vacaciones.filter((v) => v.dias <= 0).map((v) => v.nombre))].sort();
  const com = comunicadosMock(ctx);
  return {
    mes, hoy, tarjetas: yo.tarjetas, horario: horarioRrhhMock(yo.horario), dias: yo.dias, cumpleanos: cumple, vacaciones,
    avisos: {
      miCumpleanos: cumple.some((c) => c.usuarioId === ctx.usuario.id && c.dias === 0), cumpleanosHoy: cumple.filter((c) => c.dias === 0 && c.usuarioId !== ctx.usuario.id).map((c) => c.nombre),
      enVacaciones, contrato: fin ? { fin, dias: Math.round((Date.parse(`${fin}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000) } : null,
      comunicado: com[0] ? { ...com[0], areas: [...com[0].areas] } : null,
      encuestasPendientes: E.encuestas.filter((e) => e.activa && (!e.fechaLimite || e.fechaLimite >= hoy) && !e.respuestas[ctx.usuario.id]).length,
    },
  } satisfies S<"ResumenRrhh">;
});
ruta("GET", "/rrhh/panel", (ctx, _p, q) => {
  soloEquipo(ctx);
  const ve = veGenteMock(ctx);
  const mes = mesDeQ(q);
  const hoy = hoyLimaRrhh();
  const gente = gentePorRrhh().filter((p) => ve(p.area));
  const meses = new Map(gente.map((p) => [p.id, mesMock(p.id, mes)]));
  const fechas = [...new Set([...meses.values()].flatMap((m) => m.dias.map((d) => d.fecha)))].filter((f) => f <= hoy).sort();
  return {
    mes, totalColaboradores: gente.length, solicitudesPendientes: E.solicitudesRrhh.filter((s) => s.estado === "PENDIENTE" && meses.has(s.usuarioId)).length,
    horasExtraAprobadasMes: Math.round([...meses.values()].reduce((t, m) => t + m.extraMes, 0) * 100) / 100,
    dias: fechas.map((f) => {
      const est = [...meses.values()].map((m) => m.dias.find((d) => d.fecha === f)?.estado);
      return { fecha: f, puntuales: est.filter((e) => e === "PUNTUAL" || e === "VIRTUAL").length, tardanzas: est.filter((e) => e === "TARDE").length, ausentes: est.filter((e) => e === "FALTA").length };
    }),
    recientes: gente.filter((p) => p.fecha_ingreso).sort((a, b) => b.fecha_ingreso!.localeCompare(a.fecha_ingreso!)).slice(0, 8).map((p) => ({ usuarioId: p.id, nombre: p.nombre, area: p.area, fechaIngreso: p.fecha_ingreso! })),
    contratos: R.contratosPorVencer(gente.map((p) => ({ id: p.id, nombre: p.nombre, fechaIngreso: p.fecha_ingreso, contratoDuracion: p.contrato_duracion })), hoy),
    cumpleanos: R.proximosCumpleanos(gente, hoy),
    vacaciones: vacacionesProximasMock(hoy, 60).filter((v) => ve(v.area)).map(({ area: _a, ...v }) => v),
    personas: gente.map((p) => ({ usuarioId: p.id, nombre: p.nombre, area: p.area, cargo: p.cargo, ...meses.get(p.id)!.tarjetas })),
  } satisfies S<"PanelRrhh">;
});

// Fotos del equipo (7 dic, Ernesto): las mismas reglas que el backend real.
ruta("GET", "/personas/fotos", (ctx) => {
  soloEquipo(ctx);
  return { datos: Object.entries(E.fotosEquipo).map(([usuarioId, f]) => ({ usuarioId, version: f.version })) };
});
ruta("GET", "/personas/:id/foto", (ctx, p) => {
  soloEquipo(ctx);
  const f = E.fotosEquipo[p.id];
  if (!f) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa persona no tiene foto");
  return new Response(Buffer.from(f.base64, "base64"), { headers: { "content-type": f.tipo, "cache-control": "private, max-age=86400" } });
});
function puedeCambiarFotoMock(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "La foto la cambia la persona o Administración");
  if (!E.usuarios.some((u) => u.id === id && u.tipo === "EQUIPO")) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  if (id !== ctx.usuario.id && !esNivelAdmin(ctx)) throw new ErrorApi(403, "SIN_PERMISO", "Solo puedes cambiar tu foto");
}
let versionFoto = Date.now();
ruta("PUT", "/personas/:id/foto", async (ctx, p, _q, req) => {
  puedeCambiarFotoMock(ctx, p.id);
  const b = await cuerpo(req);
  const m = typeof b.foto === "string" ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.foto) : null;
  if (!m) validar([{ campo: "foto", mensaje: "Elige una imagen JPG, PNG o WebP" }]);
  const largo = Buffer.from(m![2], "base64").length;
  if (!largo || largo > 300_000) validar([{ campo: "foto", mensaje: "La foto pesa demasiado (hasta 300 KB)" }]);
  const version = String(++versionFoto);
  E.fotosEquipo[p.id] = { base64: m![2], tipo: m![1], version };
  return { usuarioId: p.id, version } satisfies S<"FotoPersona">;
});
ruta("DELETE", "/personas/:id/foto", (ctx, p) => {
  puedeCambiarFotoMock(ctx, p.id);
  delete E.fotosEquipo[p.id];
  return null;
});
ruta("GET", "/rrhh/personas/:id", (ctx, p, q) => {
  soloEquipo(ctx);
  const u = E.usuarios.find((x) => x.id === p.id && x.tipo === "EQUIPO");
  const ve = p.id === ctx.usuario.id ? () => true : veGenteMock(ctx);
  if (!u || !ve(u.area ?? null)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  const mes = mesDeQ(q);
  const m = mesMock(u.id, mes);
  const yo = yoRrhh(ctx);
  const ficha = fichaMock(u);
  return {
    persona: { usuarioId: u.id, nombre: u.nombre, cargo: u.cargo ?? null, area: u.area ?? null, correo: u.email },
    mes, tarjetas: m.tarjetas, saldo: m.saldo, horario: horarioRrhhMock(m.horario), dias: m.dias,
    solicitudes: E.solicitudesRrhh.filter((s) => s.usuarioId === u.id).sort((a, b) => b.fecha.localeCompare(a.fecha)).map((s) => solicitudRrhhVista(s, yo)),
    ficha, finContrato: R.finContrato(ficha.fechaIngreso, ficha.contratoDuracion), puedeEditar: yo.esAdmin,
  } satisfies S<"PersonaRrhh">;
});
ruta("GET", "/rrhh/comunicaciones", (ctx) => {
  soloEquipo(ctx);
  const admin = esNivelAdmin(ctx);
  const hoy = hoyLimaRrhh();
  return {
    comunicados: (admin ? [...E.comunicados].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)) : comunicadosMock(ctx)).map((c) => ({ ...c, areas: [...c.areas] })),
    encuestas: E.encuestas.filter((e) => admin || (e.activa && (!e.fechaLimite || e.fechaLimite >= hoy))).sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)).map((e) => encuestaMock(e, ctx.usuario.id)),
    puedeEditar: admin,
  } satisfies S<"Comunicaciones">;
});
ruta("POST", "/rrhh/comunicados", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "Los comunicados los publica Administración");
  const { errores, comunicado } = R.validarComunicado(await cuerpo(req), AREAS);
  if (!comunicado) validar(errores);
  const c = { id: crypto.randomUUID(), ...comunicado!, activo: true, creadoEn: new Date().toISOString(), autor: ctx.usuario.nombre };
  E.comunicados.push(c);
  for (const u of E.usuarios.filter((x) => x.tipo === "EQUIPO" && x.activo !== false && x.id !== ctx.usuario.id && (!c.areas.length || c.areas.includes(x.area ?? "")))) {
    E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: u.id, titulo: `Comunicado: ${c.titulo}`, cuerpo: c.mensaje, enlace: "/equipo/mi-panel", creadoEn: c.creadoEn });
  }
  return { __status: 201, ...c, areas: [...c.areas] };
});
ruta("PATCH", "/rrhh/comunicados/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "Los comunicados los publica Administración");
  const activo = (await cuerpo<{ activo?: unknown }>(req)).activo;
  if (typeof activo !== "boolean") validar([{ campo: "activo", mensaje: "Debe ser true o false" }]);
  const c = E.comunicados.find((x) => x.id === p.id);
  if (!c) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese comunicado");
  c.activo = activo as boolean;
  return { ...c, areas: [...c.areas] };
});
ruta("POST", "/rrhh/encuestas", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "Las encuestas las publica Administración");
  const { errores, encuesta } = R.validarEncuesta(await cuerpo(req));
  if (!encuesta) validar(errores);
  const id = crypto.randomUUID();
  E.encuestas.push({ id, ...encuesta!, tipo: encuesta!.tipo as "OPCIONES" | "TEXTO", activa: true, creadoEn: new Date().toISOString(), respuestas: {} });
  return { __status: 201, id };
});
ruta("PATCH", "/rrhh/encuestas/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "Las encuestas las publica Administración");
  const activa = (await cuerpo<{ activa?: unknown }>(req)).activa;
  if (typeof activa !== "boolean") validar([{ campo: "activa", mensaje: "Debe ser true o false" }]);
  const e = E.encuestas.find((x) => x.id === p.id);
  if (!e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa encuesta");
  e.activa = activa as boolean;
  return null;
});
ruta("POST", "/rrhh/encuestas/:id/respuesta", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  sinNombreDeOtro(ctx);
  const e = E.encuestas.find((x) => x.id === p.id);
  if (!e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa encuesta");
  if (!e.activa || (e.fechaLimite && e.fechaLimite < hoyLimaRrhh())) throw new ErrorApi(409, "ENCUESTA_CERRADA", "Esta encuesta ya cerró");
  const r = (await cuerpo<{ respuesta?: unknown }>(req)).respuesta;
  const texto = typeof r === "string" ? r.trim() : "";
  if (!texto || texto.length > 2000 || (e.tipo === "OPCIONES" && !e.opciones.includes(texto))) validar([{ campo: "respuesta", mensaje: e.tipo === "OPCIONES" ? "Elige una opción" : "Escribe tu respuesta" }]);
  e.respuestas[ctx.usuario.id] = texto;
  return null;
});
ruta("GET", "/rrhh/encuestas/:id/resultados", (ctx, p) => {
  soloEquipo(ctx);
  soloAdminRrhh(ctx, "Los resultados los ve Administración");
  const e = E.encuestas.find((x) => x.id === p.id);
  if (!e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa encuesta");
  const rs = Object.entries(e.respuestas);
  return { pregunta: e.pregunta, tipo: e.tipo, total: rs.length, conteo: e.opciones.map((o) => ({ opcion: o, votos: rs.filter(([, v]) => v === o).length })),
    respuestas: rs.map(([u, v]) => ({ nombre: nombreDeUsuario(u), respuesta: v, creadoEn: e.creadoEn })) } satisfies S<"ResultadosEncuesta">;
});

/** Fusión (5 dic): enlace para que alguien del equipo cree su contraseña. ADMIN y super usuarios, solo un super usuario. */
ruta("POST", "/panel/personas/:id/enlace-acceso", (ctx, p) => {
  exigirPermiso(ctx, "GESTIONAR_EQUIPO");
  const u = E.usuarios.find((x) => x.id === p.id && x.tipo === "EQUIPO");
  if (!u) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  if (u.activo === false) throw new ErrorApi(409, "DESACTIVADA", "Esa persona está desactivada");
  if (nivelDe(u) === "ADMIN" && !ctx.usuario.esSuperUsuario) throw new ErrorApi(403, "SIN_PERMISO", "La contraseña de un ADMIN o de un super usuario solo la restablece un super usuario");
  const token = `enlace-${nuevoId(1)}`;
  E.enlacesClave[token] = u.id;
  return { ruta: rutaCrearClave(token), expiraEn: new Date(Date.now() + DIAS_ENLACE_ACCESO * 86_400_000).toISOString() };
});

ruta("POST", "/panel/personas/:id/inoowork", (ctx, p) => {
  exigirPermiso(ctx, "GESTIONAR_EQUIPO");
  const u = E.usuarios.find((x) => x.id === p.id && x.tipo === "EQUIPO");
  if (!u) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  enviarAInooWork(u);
  return fichaVista(u);
});

function proyectoPipeline(s: D.ServicioContratadoDemo): S<"ProyectoPipeline"> {
  const avance = avanceDe(s);
  const etapaActual = etapasDe(s).find((e) => e.orden === avance.etapaActual?.orden);
  const reqs = E.requerimientos.filter((r) => r.servicioContratadoId === s.id && pendienteParaCliente(r.estado));
  const atrasados = reqs.filter((r) => diasAtraso(r.fechaLimite, D.HOY, noHabiles()) > 0).length;
  const tareas = E.tareas.filter((t) => t.servicioContratadoId === s.id && t.estado !== "HECHA");
  const c = E.clientes.find((x) => x.id === s.clienteId)!;
  return {
    servicioContratadoId: s.id, clienteId: s.clienteId, clienteNombre: c.nombre, titulo: tituloDe(s), marcaId: s.marcaId ?? null, codigo: s.codigo as S<"CodigoServicio">, estado: s.estado,
    columna: columnaProyecto({ estado: s.estado, avance, esperaCliente: !!etapaActual?.esperaCliente, requerimientosAtrasados: atrasados }),
    avance, responsable: persona(s.responsableId ?? (c.accountManagerId === undefined ? E.usuarios[2].id : c.accountManagerId)),
    tareas: { abiertas: tareas.length, vencidas: tareas.filter((t) => tareaVencida(t, D.HOY)).length },
    requerimientosPendientes: reqs.length, requerimientosAtrasados: atrasados,
  };
}

ruta("GET", "/panel/proyectos", (ctx, _p, q) => {
  soloEquipo(ctx);
  const quien = q.get("responsableId");
  const texto = q.get("q")?.toLowerCase();
  const mio = deMisProyectos(ctx);
  const datos = E.servicios
    // Los culminados se ven 14 días en «Culminado»; después quedan archivados (solo en su ficha).
    .filter((s) => (s.estado !== "FINALIZADO" || !culminadoArchivado(s.culminadoEn ?? s.fechaFin ?? D.HOY, D.HOY)) && mio(s.id, s.clienteId))
    .map(proyectoPipeline)
    .filter((x) => !quien || x.responsable?.id === quien || E.tareas.some((t) => t.servicioContratadoId === x.servicioContratadoId && t.responsableId === quien && t.estado !== "HECHA"))
    .filter((x) => !texto || x.titulo.toLowerCase().includes(texto) || x.clienteNombre.toLowerCase().includes(texto));
  return { columnas: COLUMNAS_PROYECTO, datos };
});

function tareaVista(t: D.TareaDemo): S<"Tarea"> {
  return {
    id: t.id, servicioContratadoId: t.servicioContratadoId, etapaId: t.etapaId, etapaNombre: E.etapas.find((e) => e.id === t.etapaId)?.nombre ?? null,
    titulo: t.titulo, descripcion: t.descripcion, estado: t.estado, responsable: persona(t.responsableId), fechaLimite: t.fechaLimite, hora: t.hora ?? null,
    vencida: tareaVencida(t, D.HOY), comentarios: E.comentariosTarea.filter((c) => c.tareaId === t.id).length,
    creadoPor: persona(t.creadoPorId), creadoEn: t.creadoEn, completadaEn: t.completadaEn,
  };
}

function buscarTarea(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const t = E.tareas.find((x) => x.id === id);
  if (!t) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa tarea");
  accesoProyecto(ctx, t.servicioContratadoId);
  return t;
}

/** Valida el cuerpo y que el responsable sea del equipo y la etapa, del mismo proyecto. */
function revisarTarea(b: Record<string, unknown>, servicioId: string, parcial: boolean) {
  const errores = validarTarea(b, parcial);
  if (typeof b.responsableId === "string" && !esDelEquipo(b.responsableId)) errores.push({ campo: "responsableId", mensaje: "Elige a alguien del equipo" });
  if (typeof b.etapaId === "string" && !E.etapas.some((e) => e.id === b.etapaId && e.servicioContratadoId === servicioId)) errores.push({ campo: "etapaId", mensaje: "Esa etapa no es de este proyecto" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
}

ruta("GET", "/servicios-contratados/:id/tareas", (ctx, p) => {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, p.id);
  return { datos: ordenarTareas(E.tareas.filter((t) => t.servicioContratadoId === s.id)).map(tareaVista) };
});

ruta("POST", "/servicios-contratados/:id/tareas", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, p.id);
  const b = await cuerpo<{ titulo?: string; descripcion?: string | null; estado?: D.TareaDemo["estado"]; responsableId?: string | null; etapaId?: string | null; fechaLimite?: string | null; hora?: string | null }>(req);
  revisarTarea(b, s.id, false);
  const ahora = new Date().toISOString();
  const estado = b.estado ?? "PENDIENTE";
  const t: D.TareaDemo = {
    id: nuevoId(27), servicioContratadoId: s.id, clienteId: s.clienteId, etapaId: b.etapaId ?? null, titulo: b.titulo!.trim(), descripcion: b.descripcion?.trim() || null,
    estado, responsableId: b.responsableId ?? null, fechaLimite: b.fechaLimite ?? null, hora: b.fechaLimite ? b.hora ?? null : null, completadaEn: estado === "HECHA" ? ahora : null, creadoPorId: ctx.usuario.id, creadoEn: ahora,
  };
  E.tareas.push(t);
  if (t.responsableId) emitir("tarea.asignada", s.clienteId, { tareaId: t.id, servicioContratadoId: s.id, responsableId: t.responsableId, usuarioId: ctx.usuario.id });
  return { __status: 201, ...tareaVista(t) };
});

ruta("PATCH", "/tareas/:id", async (ctx, p, _q, req) => {
  const t = buscarTarea(ctx, p.id);
  const b = await cuerpo<{ titulo?: string; descripcion?: string | null; estado?: D.TareaDemo["estado"]; responsableId?: string | null; etapaId?: string | null; fechaLimite?: string | null; hora?: string | null }>(req);
  revisarTarea(b, t.servicioContratadoId, true);
  if (b.titulo !== undefined) t.titulo = b.titulo.trim();
  if (b.descripcion !== undefined) t.descripcion = b.descripcion?.trim() || null;
  if (b.etapaId !== undefined) t.etapaId = b.etapaId;
  if (b.fechaLimite !== undefined) t.fechaLimite = b.fechaLimite;
  if (b.hora !== undefined) t.hora = b.hora;
  if (!t.fechaLimite) t.hora = null;
  if (b.estado !== undefined && b.estado !== t.estado) {
    t.estado = b.estado;
    t.completadaEn = b.estado === "HECHA" ? new Date().toISOString() : null;
  }
  if (b.responsableId !== undefined && b.responsableId !== t.responsableId) {
    t.responsableId = b.responsableId;
    if (t.responsableId) emitir("tarea.asignada", t.clienteId, { tareaId: t.id, servicioContratadoId: t.servicioContratadoId, responsableId: t.responsableId, usuarioId: ctx.usuario.id });
  }
  return tareaVista(t);
});

ruta("DELETE", "/tareas/:id", (ctx, p) => {
  const t = buscarTarea(ctx, p.id);
  E.tareas = E.tareas.filter((x) => x.id !== t.id);
  E.comentariosTarea = E.comentariosTarea.filter((c) => c.tareaId !== t.id);
  return null;
});

const comentarioTareaVista = (c: D.ComentarioTareaDemo): S<"ComentarioTarea"> => ({
  id: c.id, autor: persona(c.autorId)!, texto: c.texto, menciones: c.menciones.map((id) => persona(id)!).filter(Boolean), creadoEn: c.creadoEn,
});

ruta("GET", "/tareas/:id/comentarios", (ctx, p) => {
  const t = buscarTarea(ctx, p.id);
  return { datos: E.comentariosTarea.filter((c) => c.tareaId === t.id).sort((a, b) => a.creadoEn.localeCompare(b.creadoEn)).map(comentarioTareaVista) };
});

ruta("POST", "/tareas/:id/comentarios", async (ctx, p, _q, req) => {
  const t = buscarTarea(ctx, p.id);
  const b = await cuerpo<{ texto?: unknown; mencionIds?: unknown }>(req);
  const texto = typeof b.texto === "string" ? b.texto.trim() : "";
  const errores: { campo: string; mensaje: string }[] = [];
  if (texto.length < 2 || texto.length > 2000) errores.push({ campo: "texto", mensaje: "Escribe tu comentario (hasta 2000 caracteres)" });
  const menciones = Array.isArray(b.mencionIds) ? [...new Set(b.mencionIds as string[])] : [];
  if (menciones.some((id) => typeof id !== "string" || !esDelEquipo(id))) errores.push({ campo: "mencionIds", mensaje: "Solo puedes mencionar a personas del equipo" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const c: D.ComentarioTareaDemo = { id: nuevoId(28), tareaId: t.id, clienteId: t.clienteId, autorId: ctx.usuario.id, texto, menciones, creadoEn: new Date().toISOString() };
  E.comentariosTarea.push(c);
  for (const id of menciones) emitir("tarea.mencion", t.clienteId, { tareaId: t.id, comentarioId: c.id, mencionadoId: id, usuarioId: ctx.usuario.id });
  return { __status: 201, ...comentarioTareaVista(c) };
});

function perfilVista(ctx: Ctx, s: D.ServicioContratadoDemo, periodo: string): S<"PerfilProyecto"> {
  const cat = servicioDeCatalogo(s.codigo)!;
  const av = avanceServicio(s, ctx.esEquipo, periodo);
  const reuniones = E.reuniones.filter((r) => r.servicioContratadoId === s.id && r.estado !== "CANCELADA");
  const proximas = reuniones.filter((r) => r.estado === "PROGRAMADA").sort((a, b) => a.fecha.localeCompare(b.fecha));
  const pasadas = reuniones.filter((r) => r.estado === "REALIZADA").sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ticketsResueltos = E.tickets.filter((t) => t.servicioContratadoId === s.id && ["RESUELTO", "CERRADO"].includes(t.estado) && t.actualizadoEn.startsWith(periodo)).length;
  const r: S<"PerfilProyecto"> = {
    ...av,
    tableroId: ctx.esEquipo ? E.tableroDeServicio[s.id] ?? null : null,
    clienteId: s.clienteId,
    descripcion: cat.descripcion,
    modalidad: cat.modalidad,
    fechaInicio: s.fechaInicio,
    fechaFin: s.fechaFin,
    responsable: persona(s.responsableId ?? null),
    alcance: s.alcance ?? null,
    metricas: calcularMetricas(plantillaPara(s.codigo, s.variante)?.metricas ?? [], {
      reuniones,
      etapas: E.etapas.filter((e) => e.servicioContratadoId === s.id),
      progreso: av.progreso ?? null,
      ticketsResueltos,
    }),
    reuniones: [...proximas, ...pasadas].slice(0, 6).map(reunionVista),
    porRevisar: piezasDe(s.clienteId).filter((x) => x.servicioId === s.id && x.estado === "LISTO_REVISION" && paraCliente(x)).sort((a, b) => a.fecha.localeCompare(b.fecha)).map((x) => resumenPieza(ctx, x)),
    entregables: ordenarEntregables(entregablesVisibles(ctx, (e) => e.servicioContratadoId === s.id).map((e) => entregableVista(ctx, e))),
  };
  return r;
}


/** Valida una reunión nueva (`parcial` = false) o un cambio. conAcuerdos solo si quedó REALIZADA. */
function validarReunion(b: { titulo?: unknown; fecha?: unknown; estado?: unknown; conAcuerdos?: unknown; resumen?: unknown; duracionMin?: unknown }, parcial: boolean, estadoFinal: string) {
  const errores: { campo: string; mensaje: string }[] = [];
  if (b.duracionMin !== undefined && !(Number.isInteger(b.duracionMin) && (b.duracionMin as number) >= 15 && (b.duracionMin as number) <= 480)) errores.push({ campo: "duracionMin", mensaje: "Entre 15 y 480 minutos" });
  if ((!parcial || b.titulo !== undefined) && (typeof b.titulo !== "string" || b.titulo.trim().length < 3)) errores.push({ campo: "titulo", mensaje: "Escribe el tema de la reunión" });
  if ((!parcial || b.fecha !== undefined) && (typeof b.fecha !== "string" || Number.isNaN(Date.parse(b.fecha)))) errores.push({ campo: "fecha", mensaje: "Indica fecha y hora" });
  if (b.estado !== undefined && !["PROGRAMADA", "REALIZADA", "CANCELADA"].includes(b.estado as string)) errores.push({ campo: "estado", mensaje: "Estado inválido" });
  if (b.conAcuerdos !== undefined && b.conAcuerdos !== null && (typeof b.conAcuerdos !== "boolean" || estadoFinal !== "REALIZADA")) errores.push({ campo: "conAcuerdos", mensaje: "Solo para reuniones realizadas" });
  return errores;
}

ruta("PATCH", "/servicios-contratados/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, p.id);
  const b = await cuerpo<{ siguientePaso?: string | null; estado?: string; marca?: string | null; marcaId?: string | null; detalle?: Record<string, unknown>; fechaFin?: string | null; responsableId?: string | null; alcance?: string | null }>(req);
  // Cambiar el responsable es de gestión (AM y ADMIN).
  if (b.responsableId !== undefined) exigirRol(ctx, s.clienteId, ROLES_GESTION);
  const errores: { campo: string; mensaje: string }[] = [];
  if (b.estado !== undefined && !["ACTIVO", "PAUSADO", "STANDBY", "FINALIZADO"].includes(b.estado)) errores.push({ campo: "estado", mensaje: "Usa ACTIVO, PAUSADO, STANDBY o FINALIZADO" });
  if (b.detalle !== undefined) errores.push(...validarDetalle(b.detalle, s));
  if (b.responsableId != null && !esDelEquipo(b.responsableId)) errores.push({ campo: "responsableId", mensaje: "Elige a alguien del equipo" });
  if (b.fechaFin != null && !/^\d{4}-\d{2}-\d{2}$/.test(b.fechaFin)) errores.push({ campo: "fechaFin", mensaje: "Usa el formato AAAA-MM-DD" });
  const marcaNueva = b.marcaId ? E.marcas.find((m) => m.id === b.marcaId) : null;
  if (b.marcaId && marcaNueva?.clienteId !== s.clienteId) errores.push({ campo: "marcaId", mensaje: "Esa marca no es de este cliente" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.marcaId !== undefined) { s.marcaId = marcaNueva?.id ?? null; s.marca = marcaNueva?.nombre ?? null; }
  if (b.siguientePaso !== undefined) s.siguientePaso = b.siguientePaso?.trim() ?? "";
  if (b.estado !== undefined && b.estado !== s.estado) s.standbyDesde = b.estado === "STANDBY" ? new Date().toISOString() : null;
  if (b.estado !== undefined) s.estado = b.estado as D.ServicioContratadoDemo["estado"];
  if (b.responsableId !== undefined) s.responsableId = b.responsableId;
  if (b.marca !== undefined && b.marcaId === undefined) s.marca = b.marca?.trim() || null;
  if (b.detalle !== undefined) s.detalle = b.detalle;
  if (b.fechaFin !== undefined) s.fechaFin = b.fechaFin;
  if (b.alcance !== undefined) s.alcance = b.alcance?.trim() || null;
  return perfilVista(ctx, s, D.PERIODO);
});

ruta("GET", "/servicios-contratados/:id/reuniones", (ctx, p) => {
  const s = buscarServicio(ctx, p.id);
  return { datos: E.reuniones.filter((r) => r.servicioContratadoId === s.id).sort((a, b) => b.fecha.localeCompare(a.fecha)).map(reunionVista) };
});

// Cierre de proyecto (fase 17): lo que falta y, al cerrar, FINALIZADO con el mensaje para el cliente.
function pendientesCierre(s: D.ServicioContratadoDemo): PendientesCierre {
  return {
    etapas: E.etapas.filter((e) => e.servicioContratadoId === s.id && e.periodo === null && e.estado !== "COMPLETADO").length,
    tareas: E.tareas.filter((t) => t.servicioContratadoId === s.id && t.estado !== "HECHA").length,
    entregables: E.entregables.filter((e) => e.servicioContratadoId === s.id && e.estado !== "APROBADO").length,
    requerimientos: E.requerimientos.filter((r) => r.servicioContratadoId === s.id && pendienteParaCliente(r.estado)).length,
  };
}
const vistaCierre = (s: D.ServicioContratadoDemo): S<"CierreProyecto"> => {
  const pendientes = pendientesCierre(s);
  return { cerrado: s.estado === "FINALIZADO", listo: listoParaCerrar(pendientes), pendientes };
};
ruta("GET", "/servicios-contratados/:id/cierre", (ctx, p) => {
  soloEquipo(ctx);
  return vistaCierre(buscarServicio(ctx, p.id));
});
ruta("POST", "/servicios-contratados/:id/cierre", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, p.id);
  const b = await cuerpo<{ mensaje?: unknown; forzar?: unknown }>(req);
  const errores = validarCierre(b);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (s.estado === "FINALIZADO") throw new ErrorApi(409, "YA_CERRADO", "El proyecto ya está cerrado");
  if (!listoParaCerrar(pendientesCierre(s)) && b.forzar !== true) throw new ErrorApi(409, "CIERRE_CON_PENDIENTES", "Quedan pendientes en el proyecto", "Revísalos o confirma que quieres cerrarlo igual.");
  const mensaje = (b.mensaje as string).trim();
  s.estado = "FINALIZADO";
  s.culminadoEn = D.HOY;
  s.standbyDesde = null;
  s.siguientePaso = mensaje;
  s.fechaFin ??= D.HOY.slice(0, 10);
  emitir("servicio.cerrado", s.clienteId, { servicioContratadoId: s.id, mensaje, cerradoPor: ctx.usuario.id, conPendientes: b.forzar === true });
  return vistaCierre(s);
});

// Fase 18: resumen de la reunión desde la transcripción (no guarda nada; se revisa y se cierra la reunión).
ruta("POST", "/servicios-contratados/:id/reuniones/propuesta", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  buscarServicio(ctx, p.id);
  const b = await cuerpo<{ transcripcion?: unknown }>(req);
  const errores = validarTranscripcion(b.transcripcion);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  return proponerResumen(almacenMock, { usuarioId: ctx.usuario.id, area: ctx.usuario.area }, (b.transcripcion as string).trim());
});

ruta("POST", "/servicios-contratados/:id/reuniones", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, p.id);
  const b = await cuerpo<{ titulo?: string; fecha?: string; estado?: D.ReunionDemo["estado"]; conAcuerdos?: boolean | null; resumen?: string | null; pendientes?: unknown; duracionMin?: number }>(req);
  const estado = b.estado ?? "PROGRAMADA";
  const cierre = validarCierreReunion(b);
  const errores = [...validarReunion(b, false, estado), ...cierre.errores, ...responsablesDePendientes(cierre.pendientes)];
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const r: D.ReunionDemo = {
    id: nuevoId(23), servicioContratadoId: s.id, clienteId: s.clienteId, titulo: b.titulo!.trim(), fecha: new Date(b.fecha!).toISOString(), estado,
    conAcuerdos: estado === "REALIZADA" ? b.conAcuerdos ?? null : null, resumen: b.resumen?.trim() || null, duracionMin: b.duracionMin ?? DURACION_REUNION_MIN,
  };
  E.reuniones.push(r);
  return { __status: 201, ...reunionVista(r), ...(await crearPendientes(ctx, s, r, cierre.pendientes)) };
});

ruta("PATCH", "/reuniones/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const r = E.reuniones.find((x) => x.id === p.id);
  if (!r) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa reunión");
  const b = await cuerpo<{ titulo?: string; fecha?: string; estado?: D.ReunionDemo["estado"]; conAcuerdos?: boolean | null; resumen?: string | null; pendientes?: unknown; duracionMin?: number }>(req);
  const estado = b.estado ?? r.estado;
  const cierre = validarCierreReunion(b, r.resumen);
  const errores = [...validarReunion(b, true, estado), ...cierre.errores, ...responsablesDePendientes(cierre.pendientes)];
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.titulo !== undefined) r.titulo = b.titulo.trim();
  if (b.fecha !== undefined) r.fecha = new Date(b.fecha).toISOString();
  r.estado = estado;
  if (b.conAcuerdos !== undefined) r.conAcuerdos = b.conAcuerdos;
  if (estado !== "REALIZADA") r.conAcuerdos = null;
  if (b.resumen !== undefined) r.resumen = b.resumen?.trim() || null;
  if (b.duracionMin !== undefined) r.duracionMin = b.duracionMin;
  return { ...reunionVista(r), ...(await crearPendientes(ctx, E.servicios.find((x) => x.id === r.servicioContratadoId)!, r, cierre.pendientes)) };
});

const responsablesDePendientes = (xs: PendienteReunion[]) =>
  xs.flatMap((x, i) => (x.responsableId && !esDelEquipo(x.responsableId) ? [{ campo: `pendientes.${i}.responsableId`, mensaje: "Elige a alguien del equipo" }] : []));

/** Lo que quedó pendiente en la reunión: del cliente → requerimiento; de Inoo → tarea. */
async function crearPendientes(ctx: Ctx, s: D.ServicioContratadoDemo, r: D.ReunionDemo, xs: PendienteReunion[]) {
  if (!xs.length) return {};
  let tareas = 0;
  // 26 nov (fusión completa): con tablero, lo de Inoo entra como fila en el grupo de la etapa en curso.
  const tablero = E.tableroDeServicio[s.id];
  const vista = tablero ? await TABLEROS.ver(tablero, yoTablero(ctx)).catch(() => null) : null;
  const grupo = vista ? grupoDeEtapaActual(vista, etapasParaTableroMock(s.id)) ?? vista.grupos[0]?.id ?? null : null;
  for (const x of xs) {
    if (x.de === "CLIENTE") {
      pedirAlCliente(ctx, s, "PENDIENTE_REUNION", x.texto, `Quedó pendiente en la reunión «${r.titulo}».`, x.diasHabiles);
      continue;
    }
    if (vista && grupo) {
      const emp = E.usuarios.find((u) => u.id === x.responsableId)?.inooworkEmpleadoId ?? null;
      const ok = await TABLEROS.crearItem(vista.id, yoTablero(ctx), {
        nombre: x.texto.slice(0, 200), grupoId: grupo, fecha: sumarDiasHabiles(D.HOY.slice(0, 10), x.diasHabiles, noHabiles()),
        notas: `Pendiente de la reunión «${r.titulo}».`, ...(emp && vista.personas.some((y) => y.id === emp) ? { responsableId: emp } : {}),
      }).then(() => true, () => false);
      if (ok) { tareas++; continue; }
    }
    const ahora = new Date().toISOString();
    E.tareas.push({
      id: nuevoId(27), servicioContratadoId: s.id, clienteId: s.clienteId, etapaId: null, titulo: x.texto, descripcion: `Pendiente de la reunión «${r.titulo}».`, estado: "PENDIENTE",
      responsableId: x.responsableId, fechaLimite: sumarDiasHabiles(D.HOY.slice(0, 10), x.diasHabiles, noHabiles()), completadaEn: null, creadoPorId: ctx.usuario.id, creadoEn: ahora,
    });
    tareas++;
  }
  return { pendientesCreados: { requerimientos: xs.length - tareas, tareas } };
}

const comentarioProyectoVista = (ctx: Ctx, c: D.ComentarioProyectoDemo): S<"ComentarioProyecto"> => {
  const autor = E.usuarios.find((u) => u.id === c.autorId)!;
  const r: S<"ComentarioProyecto"> = { id: c.id, texto: c.texto, autor: persona(autor.id)!, deEquipo: autor.tipo === "EQUIPO", creadoEn: c.creadoEn, editadoEn: c.editadoEn ?? null };
  if (ctx.esEquipo) r.interno = c.interno;
  return r;
};

ruta("GET", "/servicios-contratados/:id/comentarios", (ctx, p) => {
  const s = buscarServicio(ctx, p.id);
  return {
    datos: E.comentariosProyecto
      .filter((c) => c.servicioContratadoId === s.id && (ctx.esEquipo || !c.interno))
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
      .map((c) => comentarioProyectoVista(ctx, c)),
  };
});

ruta("POST", "/servicios-contratados/:id/comentarios", async (ctx, p, _q, req) => {
  const s = buscarServicio(ctx, p.id);
  exigirRol(ctx, s.clienteId, ["EQUIPO", "ADMIN_CLIENTE", "APROBADOR"]);
  const b = await cuerpo<{ texto?: string; interno?: boolean }>(req);
  const texto = (b.texto ?? "").trim();
  if (texto.length < 2 || texto.length > 2000) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "texto", mensaje: "Escribe tu comentario (hasta 2000 caracteres)" }]);
  const c: D.ComentarioProyectoDemo = { id: nuevoId(24), servicioContratadoId: s.id, clienteId: s.clienteId, autorId: ctx.usuario.id, texto, interno: ctx.esEquipo && b.interno === true, creadoEn: new Date().toISOString() };
  E.comentariosProyecto.push(c);
  emitir("comentario_proyecto.creado", s.clienteId, { servicioContratadoId: s.id, comentarioId: c.id, interno: c.interno, usuarioId: ctx.usuario.id });
  return { __status: 201, ...comentarioProyectoVista(ctx, c) };
});
function miComentario(ctx: Ctx, servicioId: string, id: string) {
  const s = buscarServicio(ctx, servicioId);
  const c = E.comentariosProyecto.find((x) => x.id === id && x.servicioContratadoId === s.id && (ctx.esEquipo || !x.interno));
  if (!c) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese comentario");
  if (c.autorId !== ctx.usuario.id) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien lo escribió lo puede cambiar");
  return c;
}
ruta("PATCH", "/servicios-contratados/:id/comentarios/:comentario", async (ctx, p, _q, req) => {
  const c = miComentario(ctx, p.id, p.comentario);
  const texto = ((await cuerpo<{ texto?: string }>(req)).texto ?? "").trim();
  if (texto.length < 2 || texto.length > 2000) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "texto", mensaje: "Escribe tu comentario (hasta 2000 caracteres)" }]);
  c.texto = texto;
  c.editadoEn = new Date().toISOString();
  return comentarioProyectoVista(ctx, c);
});
ruta("DELETE", "/servicios-contratados/:id/comentarios/:comentario", (ctx, p) => {
  const c = miComentario(ctx, p.id, p.comentario);
  E.comentariosProyecto = E.comentariosProyecto.filter((x) => x !== c);
  return null;
});

ruta("GET", "/servicios-contratados/:id/avance", (ctx, p) => {
  const s = E.servicios.find((x) => x.id === p.id);
  if (!s) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  accesoCliente(ctx, s.clienteId);
  return avanceServicio(s, ctx.esEquipo);
});

// ───────────────────────────────────────────── Jarvis del equipo: áreas, topes y la pasarela a DeepSeek (30 oct)
// Solo equipo. El consumo se cobra al área de la persona, contra un tope diario y uno mensual por área.

/**
 * En desarrollo, las llaves de Jarvis sobreviven a las recargas y a los reinicios del servidor: el Hermes
 * local ya tiene la suya guardada. Se guardan en .jarvis-llaves.local.json (solo prefijo y hash, nunca la
 * llave; fuera de git). En pruebas y producción, no.
 */
type ConLlaves = typeof globalThis & { __inooLlavesJarvis?: Estado["llavesJarvis"] };
const ARCHIVO_LLAVES = ".jarvis-llaves.local.json";
function llavesGuardadas(): Estado["llavesJarvis"] {
  if (process.env.NODE_ENV !== "development") return [];
  const g = globalThis as ConLlaves;
  if (!g.__inooLlavesJarvis) {
    try {
      g.__inooLlavesJarvis = existsSync(ARCHIVO_LLAVES) ? (JSON.parse(readFileSync(ARCHIVO_LLAVES, "utf8")) as Estado["llavesJarvis"]) : [];
    } catch {
      g.__inooLlavesJarvis = [];
    }
  }
  return g.__inooLlavesJarvis;
}
function guardarLlaves() {
  if (process.env.NODE_ENV !== "development") return;
  (globalThis as ConLlaves).__inooLlavesJarvis = E.llavesJarvis;
  try {
    writeFileSync(ARCHIVO_LLAVES, JSON.stringify(E.llavesJarvis));
  } catch {
    /* sin disco: quedan en memoria */
  }
}

async function sha256Hex(texto: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function gastoArea(area: Area, ahora: Date) {
  const { dia, mes } = diaYMesLima(ahora);
  let gastoDiaUsd = 0;
  let gastoMesUsd = 0;
  for (const c of E.consumoJarvis.filter((x) => x.area === area)) {
    const f = diaYMesLima(new Date(c.creadoEn));
    if (f.mes === mes) gastoMesUsd += c.costoUsd;
    if (f.dia === dia) gastoDiaUsd += c.costoUsd;
  }
  return { gastoDiaUsd, gastoMesUsd };
}
const consumoAreaMock = (area: Area, ahora = new Date()) => {
  const g = gastoArea(area, ahora);
  return consumoArea(area, E.topesIa[area], g.gastoDiaUsd, g.gastoMesUsd);
};

const almacenMock: AlmacenPasarela = {
  async buscarLlave(llave) {
    const k = E.llavesJarvis.find((x) => x.prefijo === llave.slice(0, PREFIJO_LLAVE));
    if (!k || k.hash !== (await sha256Hex(llave))) return null;
    const u = E.usuarios.find((x) => x.id === k.usuarioId && x.tipo === "EQUIPO");
    if (!u) return null;
    k.ultimoUso = new Date().toISOString();
    return { usuarioId: u.id, area: u.area };
  },
  async personaDeSesion(sesionId, area) {
    const x = E.sesionesJarvis[sesionId];
    return x && x.area === area ? x.usuarioId : null;
  },
  async situacion(area, ahora) {
    return { ...gastoArea(area, ahora), topes: E.topesIa[area] };
  },
  async registrar(c) {
    E.consumoJarvis.push(c);
  },
};

ruta("PATCH", "/panel/equipo/:id", async (ctx, p, _q, req) => {
  exigirPermiso(ctx, "GESTIONAR_EQUIPO");
  const u = E.usuarios.find((x) => x.id === p.id && x.tipo === "EQUIPO");
  if (!u) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  const b = await cuerpo<CambioPersona>(req);
  const errores = validarPersonaEquipo(b, esArea);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const estadoAntes = estadoAcceso(u);
  const otrosSupers = E.usuarios.filter((x) => x.esSuperUsuario && x.activo !== false && x.id !== u.id).length;
  const revision = revisarCambioAcceso(!!ctx.usuario.esSuperUsuario, estadoAntes, b, otrosSupers);
  if (revision.prohibido) throw new ErrorApi(403, "SIN_PERMISO", revision.prohibido);
  if (b.areasLideradas !== undefined && (ctx.esServicio || !ctx.usuario.esSuperUsuario)) throw new ErrorApi(403, "SIN_PERMISO", "Las áreas que lidera alguien las cambia un super usuario");
  errores.push(...revision.errores);
  if (b.activo === false && u.id === ctx.usuario.id) errores.push({ campo: "activo", mensaje: "No puedes desactivarte a ti mismo" });
  const jefe = typeof b.reportaAId === "string" ? errorJefeMock(u.id, b.reportaAId) : null;
  if (jefe) errores.push({ campo: "reportaAId", mensaje: jefe });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const correo = typeof b.correo === "string" ? b.correo.trim().toLowerCase() : undefined;
  if (correo && E.usuarios.some((x) => x.id !== u.id && x.email.toLowerCase() === correo)) throw new ErrorApi(409, "CORREO_EN_USO", "Ya hay una cuenta con ese correo");
  const antes = u.activo !== false;
  if (b.area !== undefined) u.area = b.area as D.UsuarioDemo["area"];
  if (b.nivel !== undefined) u.nivelAcceso = b.nivel as D.UsuarioDemo["nivelAcceso"];
  if (typeof b.esLead === "boolean") u.esLead = b.esLead;
  if (typeof b.nombre === "string") {
    u.nombre = b.nombre.trim();
    u.iniciales = inicialesDe(u.nombre);
  }
  if (correo) u.email = correo;
  if (b.cargo !== undefined) u.cargo = typeof b.cargo === "string" && b.cargo.trim() ? b.cargo.trim() : null;
  if (b.rolEquipo !== undefined) u.rolEquipo = b.rolEquipo as D.UsuarioDemo["rolEquipo"];
  if (typeof b.activo === "boolean") u.activo = b.activo;
  if (b.reportaAId !== undefined) u.reportaAId = (b.reportaAId as string | null) ?? null;
  u.esSuperUsuario = revision.despues.esSuperUsuario;
  u.permisosPersonalizados = revision.despues.permisosPersonalizados;
  registrarCambiosAcceso(ctx, u.id, estadoAntes, revision.despues);
  if (b.areasLideradas !== undefined) {
    const nombre = (a: string) => NOMBRE_AREA[a as Area];
    const [x, y] = [textoAreasLideradas(u.areasLideradas ?? [], nombre), textoAreasLideradas(b.areasLideradas as Area[], nombre)];
    if (x !== y) {
      u.areasLideradas = [...(b.areasLideradas as Area[])];
      E.cambiosAcceso.push({ id: nuevoId(1), usuarioId: u.id, hechoPorId: ctx.usuario.id, campo: "Áreas que lidera", antes: x, despues: y, creadoEn: new Date().toISOString() });
    }
  }
  // Lo que InooWork comparte (datos, área, jefe y activo) se le manda; nivel y lead son solo del portal.
  if (["nombre", "correo", "cargo", "area", "rolEquipo", "activo", "reportaAId"].some((k) => b[k as keyof CambioPersona] !== undefined)) enviarAInooWork(u);
  if (antes && u.activo === false) emitir("equipo.persona_desactivada", null, { usuarioId: u.id, email: u.email, origen: "PORTAL" });
  return fichaVista(u);
});

ruta("GET", "/panel/soporte-accesos", (ctx) => {
  exigirPermiso(ctx, "GESTIONAR_EQUIPO");
  return { datos: [] };
});

ruta("GET", "/panel/ia-equipo", (ctx) => {
  exigirPermiso(ctx, "COSTOS_IA");
  const ahora = new Date();
  const { dia, mes } = diaYMesLima(ahora);
  const equipo = E.usuarios.filter((u) => u.tipo === "EQUIPO");
  const areas = AREAS.map((a) => ({
    ...consumoAreaMock(a, ahora),
    personas: equipo.filter((u) => u.area === a).map((u) => ({
      persona: equipoVista(u),
      gastoMesUsd: Math.round(E.consumoJarvis.filter((c) => c.usuarioId === u.id && diaYMesLima(new Date(c.creadoEn)).mes === mes).reduce((t, c) => t + c.costoUsd, 0) * 100) / 100,
      llaveVigente: E.llavesJarvis.some((k) => k.usuarioId === u.id),
    })),
  }));
  return { dia, mes, totalMesUsd: Math.round(areas.reduce((t, a) => t + a.gastoMesUsd, 0) * 100) / 100, areas, sinArea: equipo.filter((u) => !u.area).map(equipoVista) } satisfies S<"ReporteJarvis">;
});

ruta("PUT", "/panel/ia-equipo/areas/:area", async (ctx, p, _q, req) => {
  exigirPermiso(ctx, "COSTOS_IA");
  if (!esArea(p.area)) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa área no existe");
  const b = await cuerpo<{ topeDiarioUsd?: unknown; topeMensualUsd?: unknown }>(req);
  const errores = validarTopes(b);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  E.topesIa[p.area] = { diarioUsd: b.topeDiarioUsd as number, mensualUsd: b.topeMensualUsd as number };
  return consumoAreaMock(p.area) satisfies S<"ConsumoArea">;
});

ruta("GET", "/me/jarvis", (ctx) => {
  soloEquipo(ctx);
  const area = ctx.usuario.area;
  const k = E.llavesJarvis.find((x) => x.usuarioId === ctx.usuario.id);
  return {
    area, consumo: area ? consumoAreaMock(area) : null,
    llave: k ? { prefijo: k.prefijo, creadoEn: k.creadoEn, ultimoUso: k.ultimoUso } : null,
    urlPasarela: "/api/v1/ia-equipo", modelos: [...MODELOS_JARVIS],
  } satisfies S<"MiJarvis">;
});

// «Mi cuenta» del equipo (reunión 6 nov). En la demo no hay InooWork: sin enlace para la contraseña.
ruta("GET", "/me/cuenta", (ctx) => {
  soloEquipo(ctx);
  const u = ctx.usuario;
  const { mes } = diaYMesLima(new Date());
  const mios = E.consumoJarvis.filter((c) => c.usuarioId === u.id && diaYMesLima(new Date(c.creadoEn)).mes === mes);
  return {
    perfil: { nombre: u.nombre, email: u.email, cargo: u.cargo, area: u.area, nivelAcceso: nivelDe(u), esSuperUsuario: !!u.esSuperUsuario, areasLideradas: u.areasLideradas ?? [], fotoUrl: E.fotosEquipo[u.id] ? `/api/v1/personas/${u.id}/foto?v=${E.fotosEquipo[u.id].version}` : null },
    accesos: E.clientes.filter((c) => veCliente(ctx, c.id)).map((c) => ({ clienteId: c.id, nombre: c.nombre, acceso: veCliente(ctx, c.id, true) ? ("COMPLETO" as const) : ("PROYECTOS" as const) })),
    proyectosACargo: E.servicios.filter((s) => s.responsableId === u.id && (s.estado === "ACTIVO" || s.estado === "STANDBY")).length,
    jarvis: { gastoMesUsd: Math.round(mios.reduce((t, c) => t + c.costoUsd, 0) * 100) / 100, mensajesMes: mios.length, area: u.area },
    claveEnPortal: false,
    cambiarClaveUrl: null,
    sesionesCerradasEn: E.sesionesCerradas.get(u.id) ?? null,
  } satisfies S<"MiCuentaEquipo">;
});

ruta("POST", "/me/sesiones/cerrar", (ctx) => {
  if (ctx.enNombreDe || ctx.esServicio) throw new ErrorApi(409, "NO_DISPONIBLE", "Desde aquí no se pueden cerrar las sesiones");
  E.sesionesCerradas.set(ctx.usuario.id, new Date().toISOString().replace(/\.\d{3}Z$/, "Z"));
  return { token: `demo.${ctx.usuario.id}`, expiraEn: new Date(Date.now() + 7 * 86_400_000).toISOString() };
});

// ───────────────────────────── 2FA en Mi cuenta (16 nov), igual que el backend real (sin dispositivos: no hay ingreso con 2FA)
const dosPasosMock = (ctx: Ctx) => {
  if (ctx.enNombreDe || ctx.esServicio) throw new ErrorApi(409, "NO_DISPONIBLE", "El 2FA lo configura cada persona desde su cuenta");
  return E.dosPasos.get(ctx.usuario.id);
};
const codigoMock = (d: { secreto: string; respaldo: string[] }, codigo: unknown) => {
  const x = typeof codigo === "string" ? codigo.trim() : "";
  if (DP.codigoValido(d.secreto, x)) return;
  const h = x ? DP.hashCodigo(x) : "";
  if (h && d.respaldo.includes(h)) { d.respaldo = d.respaldo.filter((y) => y !== h); return; }
  throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "codigo", mensaje: "El código no es correcto" }]);
};
ruta("GET", "/me/2fa", (ctx) => {
  const d = dosPasosMock(ctx);
  return { activo: !!d?.desde, desde: d?.desde ?? null, respaldosRestantes: d?.desde ? d.respaldo.length : 0, dispositivos: [] } satisfies S<"DosPasos">;
});
ruta("POST", "/me/2fa/iniciar", (ctx) => {
  if (dosPasosMock(ctx)?.desde) throw new ErrorApi(409, "YA_ACTIVO", "El 2FA ya está activo");
  const secreto = DP.nuevoSecreto();
  E.dosPasos.set(ctx.usuario.id, { secreto, desde: null, respaldo: [] });
  return { secreto, otpauth: DP.enlaceOtpauth(secreto, ctx.usuario.email) };
});
ruta("POST", "/me/2fa/activar", async (ctx, _p, _q, req) => {
  const d = dosPasosMock(ctx);
  if (d?.desde) throw new ErrorApi(409, "YA_ACTIVO", "El 2FA ya está activo");
  if (!d) throw new ErrorApi(409, "SIN_INICIAR", "Primero escanea el código QR");
  if (!DP.codigoValido(d.secreto, (await cuerpo<{ codigo?: unknown }>(req))?.codigo)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "codigo", mensaje: "El código no es correcto: revisa la hora del celular" }]);
  const { codigos, hashes } = DP.nuevosCodigosRespaldo();
  Object.assign(d, { desde: new Date().toISOString(), respaldo: hashes });
  return { codigos };
});
ruta("POST", "/me/2fa/respaldo", async (ctx, _p, _q, req) => {
  const d = dosPasosMock(ctx);
  if (!d?.desde) throw new ErrorApi(409, "NO_ACTIVO", "El 2FA no está activo");
  codigoMock(d, (await cuerpo<{ codigo?: unknown }>(req))?.codigo);
  const { codigos, hashes } = DP.nuevosCodigosRespaldo();
  d.respaldo = hashes;
  return { codigos };
});
ruta("POST", "/me/2fa/desactivar", async (ctx, _p, _q, req) => {
  const d = dosPasosMock(ctx);
  if (!d?.desde) throw new ErrorApi(409, "NO_ACTIVO", "El 2FA no está activo");
  codigoMock(d, (await cuerpo<{ codigo?: unknown }>(req))?.codigo);
  E.dosPasos.delete(ctx.usuario.id);
  return null;
});
ruta("DELETE", "/me/2fa/dispositivos/:id", (ctx) => {
  dosPasosMock(ctx);
  return null;
});

ruta("POST", "/me/jarvis/llave", async (ctx) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Las llaves de Jarvis son de personas del equipo");
  if (!ctx.usuario.area) throw new ErrorApi(409, "SIN_AREA", "No tienes un área asignada", "Pídele al ADMIN que te asigne una en «Costos de IA».");
  const azar = crypto.getRandomValues(new Uint8Array(20));
  const llave = `jv_${[...azar].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const creadoEn = new Date().toISOString();
  E.llavesJarvis = E.llavesJarvis.filter((k) => k.usuarioId !== ctx.usuario.id);
  E.llavesJarvis.push({ usuarioId: ctx.usuario.id, prefijo: llave.slice(0, PREFIJO_LLAVE), hash: await sha256Hex(llave), creadoEn, ultimoUso: null });
  guardarLlaves();
  return { __status: 201, llave, prefijo: llave.slice(0, PREFIJO_LLAVE), creadoEn };
});

ruta("DELETE", "/me/jarvis/llave", (ctx) => {
  soloEquipo(ctx);
  E.llavesJarvis = E.llavesJarvis.filter((k) => k.usuarioId !== ctx.usuario.id);
  guardarLlaves();
  return null;
});

/** Espacios de Jarvis (8 nov): su área, las que lidera y, si es super usuario, todas y Gerencia. */
const espaciosMock = (ctx: Ctx) => espaciosJarvis({ area: ctx.usuario.area ?? null, esSuperUsuario: !!ctx.usuario.esSuperUsuario, lidera: areasQueLidera(ctx.usuario) });
const espacioDeBot = (b: D.BotJarvisDemo): EspacioJarvis => (b.seccion === "GERENCIA" ? "GERENCIA" : b.area);
/** Desde qué espacio usa el bot: el suyo si lo ve; si no, uno donde se lo prestaron (o el pedido). */
function espacioDeUso(ctx: Ctx, b: D.BotJarvisDemo, pedido?: string | null): EspacioJarvis | null {
  const mios = espaciosMock(ctx);
  const posibles = [espacioDeBot(b), ...(b.prestamos ?? []).map((x) => x.espacio)].filter((e) => mios.includes(e));
  return posibles.find((e) => e === pedido) ?? posibles[0] ?? null;
}
function botVista(ctx: Ctx, b: D.BotJarvisDemo, espacio = espacioDeUso(ctx, b)): S<"BotJarvis"> {
  const propio = espacio === null || espacio === espacioDeBot(b);
  const prestamo = propio ? null : (b.prestamos ?? []).find((x) => x.espacio === espacio);
  return {
    id: b.id, nombre: b.nombre, color: b.color, forma: b.forma, personaje: (b.personaje ?? null) as S<"BotJarvis">["personaje"], instrucciones: b.instrucciones, creadoPor: persona(b.creadoPorId)!,
    creadoEn: b.creadoEn, actualizadoEn: b.actualizadoEn, ultimoUso: b.ultimoUso, puedeEditar: propio && puedeEditarBot(ctx, b),
    prestadoDe: prestamo ? { clave: espacioDeBot(b), nombre: nombreEspacio(espacioDeBot(b)), conChats: prestamo.conChats } : null,
    prestamos: propio ? (b.prestamos ?? []).map((x) => ({ clave: x.espacio, nombre: nombreEspacio(x.espacio), conChats: x.conChats })) : [],
  };
}
/** Un bot de un espacio que la persona ve, propio o prestado (404 si no: no se distingue de uno que no existe). */
function botDeMiArea(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const b = E.botsJarvis.find((x) => x.id === id);
  if (!b || !espacioDeUso(ctx, b)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese bot");
  return b;
}
/** ¿Un chat hablado desde `deChat` (null = el espacio del bot) se ve desde `espacio`? */
function chatVisible(b: D.BotJarvisDemo, espacio: EspacioJarvis, deChat: string | null | undefined) {
  if (espacio === espacioDeBot(b)) return !deChat;
  return deChat === espacio || (!deChat && !!(b.prestamos ?? []).find((x) => x.espacio === espacio)?.conChats);
}
function puedeEditarBot(ctx: Ctx, b: D.BotJarvisDemo) {
  return b.creadoPorId === ctx.usuario.id || esNivelAdmin(ctx) || (b.seccion !== "GERENCIA" && lideraArea(ctx.usuario, b.area));
}
function exigirEditarBot(ctx: Ctx, b: D.BotJarvisDemo) {
  if (!puedeEditarBot(ctx, b)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó el bot o un ADMIN lo puede cambiar");
}

// ───────────────────────────── entorno de pruebas (6 nov). En la demo todos los datos son de prueba.

const usuariosDePrueba = () => E.usuarios.filter((u) => (u.tipo === "EQUIPO" || u.tipo === "CLIENTE") && !u.esCuentaPruebas && u.activo !== false);
ruta("GET", "/pruebas/usuarios", (ctx) => {
  if (!ctx.usuario.esCuentaPruebas) throw new ErrorApi(403, "SIN_PERMISO", "Solo para la cuenta de pruebas");
  return {
    datos: usuariosDePrueba().map((u) => ({
      id: u.id, nombre: u.nombre, tipo: u.tipo as "EQUIPO" | "CLIENTE",
      descripcion: descripcionPrueba({
        tipo: u.tipo, rolEquipo: u.rolEquipo ?? null, area: u.area ?? null, cargo: u.cargo ?? null, esSuperUsuario: !!u.esSuperUsuario,
        clientes: E.miembros.filter((m) => m.usuarioId === u.id).map((m) => ({ nombre: E.clientes.find((c) => c.id === m.clienteId)?.nombre ?? "", rol: m.rol })),
      }),
    })),
  };
});
ruta("POST", "/pruebas/entrar", async (ctx, _p, _q, req) => {
  if (!ctx.usuario.esCuentaPruebas) throw new ErrorApi(403, "SIN_PERMISO", "Solo para la cuenta de pruebas");
  const b = await cuerpo<{ usuarioId?: unknown }>(req);
  const u = usuariosDePrueba().find((x) => x.id === b.usuarioId);
  if (!u) throw new ErrorApi(404, "NO_ENCONTRADO", "Ese usuario de prueba no existe");
  return { token: `demo.${u.id}`, tipo: u.tipo, clienteId: E.miembros.find((m) => m.usuarioId === u.id)?.clienteId ?? null };
});
ruta("POST", "/panel/cuenta-pruebas/enlace", (ctx) => {
  exigirSuperUsuario(ctx);
  return { ruta: `/crear-clave?token=${"0".repeat(64)}`, expiraEn: new Date(Date.now() + 7 * 86_400_000).toISOString(), email: "pruebas@inoo.pe" };
});

// ───────────────────────────── acciones de Jarvis con aprobación (6 nov)

const accionJarvisVista = (a: Estado["accionesJarvis"][number]) => ({
  id: a.id, conversacion: a.sesionId, tipo: a.tipo, resumen: a.resumen, estado: a.estado, error: a.error, enlace: a.enlace, creadoEn: a.creadoEn, decididoEn: a.decididoEn,
});

ruta("POST", "/jarvis/propuestas", async (ctx, _p, _q, req) => {
  const j = ctx.jarvis;
  if (!j) throw new ErrorApi(403, "SOLO_JARVIS", "Esta ruta es para Jarvis", "Las propuestas las hace Jarvis y las aprueba su dueño en el chat.");
  const v = validarAccionJarvis(await cuerpo(req));
  if (v.errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, v.errores);
  const d = v.datos!;
  const pendientes = E.accionesJarvis.filter((a) => a.usuarioId === ctx.usuario.id && a.estado === "PENDIENTE").length;
  if (pendientes >= MAX_PENDIENTES_JARVIS) throw new ErrorApi(409, "DEMASIADAS_PROPUESTAS", `Tu dueño tiene ${pendientes} propuestas sin decidir`, "Pídele que apruebe o rechace las que tiene antes de proponer otra.");
  // Lo que no vería la persona tampoco se le puede proponer (404 igual que si no existiera).
  const sc = d.servicioContratadoId ? E.servicios.find((x) => x.id === d.servicioContratadoId) : null;
  if (d.servicioContratadoId && (!sc || !veProyecto(alcance(ctx), sc.id))) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  const responsable = d.responsableId ? E.usuarios.find((u) => u.id === d.responsableId && u.tipo === "EQUIPO" && u.activo !== false)?.nombre : null;
  if (d.responsableId && !responsable) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "datos.responsableId", mensaje: "Esa persona no está en el equipo" }]);
  const a = {
    id: crypto.randomUUID(), sesionId: j.sesionId, usuarioId: ctx.usuario.id, tipo: v.tipo!, datos: d, resumen: resumenAccionJarvis(v.tipo!, d, { proyecto: sc ? tituloDe(sc) : null, responsable }),
    estado: "PENDIENTE" as const, error: null, enlace: null, creadoEn: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), decididoEn: null,
  };
  E.accionesJarvis.push(a);
  return { __status: 201, ...accionJarvisVista(a), mensaje: `Propuesta lista. Todavía no está hecha: ${ctx.usuario.nombre} la tiene que aprobar en el chat.` };
});

ruta("GET", "/me/jarvis/propuestas", (ctx, _p, q) => {
  soloEquipo(ctx);
  const conv = q.get("conversacion");
  return { datos: E.accionesJarvis.filter((a) => a.usuarioId === ctx.usuario.id && (!conv || a.sesionId === conv)).reverse().slice(0, 50).map(accionJarvisVista) };
});

ruta("POST", "/me/jarvis/propuestas/:id/decision", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.jarvis || ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Solo la persona puede decidir sus propuestas");
  const b = await cuerpo<{ aprobar?: unknown }>(req);
  if (typeof b.aprobar !== "boolean") throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "aprobar", mensaje: "Di si la apruebas (true) o la rechazas (false)" }]);
  const a = E.accionesJarvis.find((x) => x.id === p.id && x.usuarioId === ctx.usuario.id);
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa propuesta");
  if (a.estado !== "PENDIENTE") throw new ErrorApi(409, "YA_DECIDIDA", "Esa propuesta ya se decidió");
  const cerrar = (estado: EstadoAccionJarvis, extra: { error?: string | null; enlace?: string | null } = {}) => {
    Object.assign(a, { estado, error: extra.error ?? null, enlace: extra.enlace ?? null, decididoEn: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") });
    return accionJarvisVista(a);
  };
  if (!b.aprobar) return cerrar("RECHAZADA");
  // La misma ruta que usaría la persona con un clic: mismas validaciones y permisos.
  const accion = rutaDeAccionJarvis(a.tipo, a.datos);
  const destino = RUTAS.map(([m, patron, fn]) => ({ fn, params: m === "POST" ? coincide(patron, accion.camino) : null })).find((x) => x.params);
  if (!destino) return cerrar("FALLIDA", { error: "Esa acción ya no existe en el portal" });
  try {
    const peticion = new Request(`http://localhost/api/v1${accion.camino}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(accion.cuerpo) });
    const r = await destino.fn(ctx, destino.params!, new URLSearchParams(), peticion);
    return cerrar("APROBADA", { enlace: accion.enlace(r) });
  } catch (e) {
    if (!(e instanceof ErrorApi) || e.status >= 500) throw e;
    return cerrar("FALLIDA", { error: [e.titulo, ...(e.errores ?? []).map((x) => x.mensaje)].filter(Boolean).join(": ").slice(0, 500) });
  }
});

ruta("GET", "/jarvis/bots", (ctx, _p, q) => {
  soloEquipo(ctx);
  const espacios = espaciosMock(ctx);
  const pedido = q.get("area") as EspacioJarvis | null;
  const espacio = pedido && espacios.includes(pedido) ? pedido : espacios[0] ?? null;
  const area = espacio ? areaDelEspacio(espacio) : null;
  return {
    area, espacio, espacios: espacios.map((e) => ({ clave: e, nombre: nombreEspacio(e) })),
    consumo: area ? consumoAreaMock(area) : null, conectado: area ? !!hermesDelArea(area) : false,
    bots: espacio ? E.botsJarvis.filter((b) => espacioDeBot(b) === espacio || (b.prestamos ?? []).some((x) => x.espacio === espacio)).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((b) => botVista(ctx, b, espacio)) : [],
  } satisfies S<"BotsDelArea">;
});

ruta("POST", "/jarvis/bots", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Los bots los crean personas del equipo");
  const b = await cuerpo<{ nombre?: unknown; color?: unknown; forma?: unknown; instrucciones?: unknown; espacio?: unknown; personaje?: unknown }>(req);
  const espacios = espaciosMock(ctx);
  const espacio = (typeof b.espacio === "string" ? b.espacio : espacios[0]) as EspacioJarvis | undefined;
  if (!espacio) throw new ErrorApi(409, "SIN_AREA", "No tienes un área asignada", "Pídele al ADMIN que te asigne una en «Equipo».");
  if (!espacios.includes(espacio)) throw new ErrorApi(403, "SIN_PERMISO", "No puedes crear bots en esa área");
  const errores = validarBot(b);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const ahora = new Date().toISOString();
  const bot: D.BotJarvisDemo = {
    id: nuevoId(36), area: areaDelEspacio(espacio), seccion: espacio === "GERENCIA" ? "GERENCIA" : "AREA", personaje: (b.personaje as string | null | undefined) ?? null,
    nombre: (b.nombre as string).trim(), color: b.color as string, forma: b.forma as D.BotJarvisDemo["forma"],
    instrucciones: typeof b.instrucciones === "string" ? b.instrucciones.trim() : "", creadoPorId: ctx.usuario.id, creadoEn: ahora, actualizadoEn: ahora, ultimoUso: null,
  };
  E.botsJarvis.push(bot);
  return { __status: 201, ...botVista(ctx, bot) };
});

ruta("PATCH", "/jarvis/bots/:id", async (ctx, p, _q, req) => {
  const bot = botDeMiArea(ctx, p.id);
  exigirEditarBot(ctx, bot);
  const b = await cuerpo<{ nombre?: unknown; color?: unknown; forma?: unknown; instrucciones?: unknown; personaje?: unknown }>(req);
  const errores = validarBot(b, true);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.personaje !== undefined) bot.personaje = b.personaje as string | null;
  if (typeof b.nombre === "string") bot.nombre = b.nombre.trim();
  if (typeof b.color === "string") bot.color = b.color;
  if (typeof b.forma === "string") bot.forma = b.forma as D.BotJarvisDemo["forma"];
  if (typeof b.instrucciones === "string") bot.instrucciones = b.instrucciones.trim();
  bot.actualizadoEn = new Date().toISOString();
  return botVista(ctx, bot);
});

/** Tanda 3 (8 nov): prestar un bot a otra área (lo usa sin editarlo) o darle una copia, con o sin sus chats. */
ruta("POST", "/jarvis/bots/:id/compartir", async (ctx, p, _q, req) => {
  const bot = botDeMiArea(ctx, p.id);
  if (ctx.esServicio || !botVista(ctx, bot).puedeEditar) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó el bot (o el lead o el ADMIN) lo comparte");
  const b = await cuerpo<{ espacio?: unknown; modo?: unknown; conChats?: unknown }>(req);
  const destinos: EspacioJarvis[] = [...AREAS, ...(ctx.usuario.esSuperUsuario ? ["GERENCIA" as const] : [])];
  const errores: { campo: string; mensaje: string }[] = [];
  if (typeof b.espacio !== "string" || !destinos.includes(b.espacio as EspacioJarvis) || b.espacio === espacioDeBot(bot)) errores.push({ campo: "espacio", mensaje: "Elige otra área" });
  if (b.modo !== "PRESTAR" && b.modo !== "COPIAR") errores.push({ campo: "modo", mensaje: "Elige prestarlo o darle una copia" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const espacio = b.espacio as EspacioJarvis;
  const conChats = b.conChats === true;
  if (b.modo === "PRESTAR") {
    bot.prestamos = [...(bot.prestamos ?? []).filter((x) => x.espacio !== espacio), { espacio, conChats }].sort((x, y) => x.espacio.localeCompare(y.espacio));
    return botVista(ctx, bot);
  }
  const ahora = new Date().toISOString();
  const copia: D.BotJarvisDemo = {
    ...bot, id: nuevoId(36), area: areaDelEspacio(espacio), seccion: espacio === "GERENCIA" ? "GERENCIA" : "AREA", prestamos: [], creadoPorId: ctx.usuario.id, creadoEn: ahora, actualizadoEn: ahora, ultimoUso: null,
  };
  E.botsJarvis.push(copia);
  if (conChats) {
    for (const [id, x] of Object.entries(E.sesionesJarvis)) {
      if (x.botId !== bot.id || x.archivada || x.espacio || esSesionConfiguracion(id)) continue;
      E.sesionesJarvis[crypto.randomUUID()] = { ...x, botId: copia.id, area: copia.area, espacio: null, mensajes: (x.mensajes ?? []).map((m) => ({ ...m })) };
    }
  }
  return { __status: 201, ...botVista(ctx, copia, espacio) };
});
ruta("DELETE", "/jarvis/bots/:id/compartir/:espacio", (ctx, p) => {
  const bot = botDeMiArea(ctx, p.id);
  if (ctx.esServicio || !botVista(ctx, bot).puedeEditar) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó el bot (o el lead o el ADMIN) lo comparte");
  bot.prestamos = (bot.prestamos ?? []).filter((x) => x.espacio !== p.espacio);
  return null;
});

ruta("DELETE", "/jarvis/bots/:id", (ctx, p) => {
  const bot = botDeMiArea(ctx, p.id);
  exigirEditarBot(ctx, bot);
  E.botsJarvis = E.botsJarvis.filter((x) => x.id !== bot.id);
  return null;
});

const imagenNoLeida = (e: unknown): never => {
  if (e instanceof ErrorImagenChat) throw new ErrorApi(502, "IMAGEN_NO_LEIDA", e.message, "Inténtalo de nuevo o pega su texto en el mensaje.");
  throw e;
};

ruta("POST", "/jarvis/bots/:id/delegar", async (ctx, p, _q, req) => {
  const origen = botDeMiArea(ctx, p.id);
  const b = await cuerpo<{ destinoBotId?: unknown; mensaje?: unknown; areaDestino?: unknown }>(req);
  const destinoId = typeof b.destinoBotId === "string" ? b.destinoBotId.trim() : "";
  const mensaje = typeof b.mensaje === "string" ? b.mensaje.trim() : "";
  if (!destinoId || !mensaje || mensaje.length > 4000) {
    throw new ErrorApi(422, "VALIDACION", "Indica un bot destino válido y una consulta (máx. 4000 caracteres).");
  }
  const destino = botDeMiArea(ctx, destinoId);
  const espacioDest = espacioDeUso(ctx, destino, typeof b.areaDestino === "string" ? b.areaDestino : null)!;
  const areaDest = areaDelEspacio(espacioDest);
  return {
    botOrigenId: origen.id,
    botDestinoId: destino.id,
    botDestinoNombre: destino.nombre,
    areaDestino: areaDest,
    respuesta: `[Demo ${destino.nombre}] Respuesta delegada desde ${origen.nombre}: ${mensaje.slice(0, 140)}`,
  };
});

ruta("POST", "/jarvis/bots/:id/chat", async (ctx, p, q, req) => {
  const bot = botDeMiArea(ctx, p.id);
  const b = validarChat(await cuerpo<{ mensaje?: unknown; sesionId?: unknown; archivos?: unknown }>(req));
  if ("campo" in b) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [b]);
  // 8 nov: un bot prestado lo paga y lo atiende el área que lo usa.
  const espacio = espacioDeUso(ctx, bot, q.get("area"))!;
  const prestado = espacio !== espacioDeBot(bot);
  const areaUso = areaDelEspacio(espacio);
  const consumo = consumoAreaMock(areaUso);
  if (consumo.pausado) throw new ErrorApi(429, "TOPE_AREA", `El área ${consumo.nombre} llegó a su tope ${consumo.pausado === "DIARIO" ? "de hoy" : "del mes"}`, "Pídele al ADMIN que lo amplíe en «Costos de IA».");
  const hermes = hermesDelArea(areaUso);
  if (!hermes) throw new ErrorApi(409, "JARVIS_NO_CONECTADO", "El área todavía no tiene su Jarvis conectado", "El equipo de TI tiene que encender el Hermes del área y registrarlo en el portal.");
  // 8 nov: solo la conversación de configuración (cfg-<bot>) cambia el trabajo del bot, y solo para quien puede editarlo.
  const configurar = b.sesionId === sesionConfiguracion(bot.id);
  if (esSesionConfiguracion(b.sesionId) && !configurar) throw new ErrorApi(409, "SESION_AJENA", "Esa configuración es de otro bot");
  if (configurar && (prestado || !puedeEditarBot(ctx, bot))) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó el bot (o el lead o el ADMIN) lo configura", "Para pedirle algo, abre un chat nuevo debajo de su nombre.");
  // 6 nov: la conversación es del área. Se sigue con el mismo bot y queda a nombre de quien escribe ahora (a esa
  // persona le cobra la pasarela y con sus permisos lee Jarvis el portal).
  const previa = E.sesionesJarvis[b.sesionId];
  if (previa?.botId && previa.botId !== bot.id) throw new ErrorApi(409, "SESION_AJENA", "Esa conversación es de otro bot", "Empieza una conversación nueva.");
  if (previa?.botId && !chatVisible(bot, espacio, previa.espacio)) throw new ErrorApi(409, "SESION_AJENA", "Esa conversación es de otra área", "Empieza una conversación nueva.");
  const ahora = new Date().toISOString();
  const conv = (E.sesionesJarvis[b.sesionId] ??= { usuarioId: ctx.usuario.id, area: areaUso, botId: bot.id, creadoEn: ahora, mensajes: [], espacio: prestado ? espacio : null });
  conv.usuarioId = ctx.usuario.id;
  // 6 nov: el chat no se pierde. El mensaje se guarda ya; la respuesta, cuando el bot termina.
  const adjuntos = b.archivos.map((a) => a.nombre).slice(0, 5);
  Object.assign(conv, { botId: conv.botId ?? bot.id, ultimoUso: ahora, archivada: false, titulo: conv.titulo ?? (b.mensaje.trim() || adjuntos[0] || "Conversación").slice(0, 60) });
  (conv.mensajes ??= []).push({ rol: "PERSONA", texto: b.mensaje, adjuntos, creadoEn: ahora, autor: ctx.usuario.nombre });
  const alTerminar = async (texto: string) => conv.mensajes!.push({ rol: "BOT", texto, adjuntos: [], creadoEn: new Date().toISOString(), autor: null });
  bot.ultimoUso = ahora;
  // El bot puede reescribir su trabajo (solo si quien chatea podría editarlo).
  const alActualizarTrabajo = configurar
    ? async (nuevo: string) => {
        const anterior = bot.instrucciones;
        bot.instrucciones = nuevo;
        bot.actualizadoEn = new Date().toISOString();
        return { anterior };
      }
    : undefined;
  // 9 nov: en los chats de trabajo el bot sabe sus skills y sus conectores.
  const herramientas = configurar ? null : herramientasActivas(bot.id);
  if (herramientas) anotarUsoSkills(herramientas.skillIds, bot.id, b.sesionId, ctx.usuario.id, "CHAT");
  return hablarConBot(hermes, { botId: bot.id, sistema: `${sistemaDelBot(bot, areaUso, configurar ? "CONFIGURAR" : "TRABAJAR")}${herramientas?.texto ?? ""}${configurar ? "" : misHerramientasMock(ctx.usuario.id)}`, mensaje: contenidoDelMensaje(b.mensaje, await leerImagenes(b.archivos).catch(imagenNoLeida)), sesionId: b.sesionId, alActualizarTrabajo, alTerminar }, req.signal);
});


// ───────────────────────────── mis herramientas de Jarvis (13 nov): catálogo de skills y conectores por persona

interface SkillCatalogoMock {
  id: string; slug: string; nombre: string; descripcion: string; categoria: string; origen: string | null; licencia: string | null;
  instrucciones: string; archivos: ArchivoTexto[]; tieneScripts: boolean; duenoId: string | null;
}
interface ConectorCatalogoMock {
  id: string; slug: string; nombre: string; descripcion: string; categoria: string; url: string; auth: AuthConector; ayudaToken: string | null; origen: string | null;
}
function skillsCatalogoIniciales(): SkillCatalogoMock[] {
  const s = (slug: string, nombre: string, categoria: string, descripcion: string, instrucciones: string, extra: Partial<SkillCatalogoMock> = {}): SkillCatalogoMock => ({
    id: `skill-${slug}`, slug, nombre, descripcion, categoria, origen: null, licencia: null, instrucciones, archivos: [], tieneScripts: false, duenoId: null, ...extra,
  });
  return [
    s("marca-inoo", "Marca Inoo", "Inoo", "Cómo suena y se ve Inoo: tono directo, paleta y tipografía.", "# Marca Inoo\n\nTono directo y cercano. Poppins, blanco y negro, morado y verde solo como acentos."),
    s("copywriting", "Copywriting", "Marketing", "Escribir o reescribir textos de una página (inicio, landing, precios) y elegir el titular.", "# Copywriting\n\nDiagnostica primero qué te dieron (brief en blanco, voz real o un cambio puntual) y cambia solo lo necesario.",
      { origen: "https://github.com/coreyhaines31/marketingskills", licencia: "MIT", archivos: [{ nombre: "titulares.md", texto: "Fórmulas de titulares: resultado + plazo; problema + promesa." }] }),
    s("call-prep", "Preparar una reunión de ventas", "Ventas", "Antes de una llamada con un cliente o prospecto: contexto, objetivos y preguntas.", "# Preparar una reunión\n\nResume la cuenta, define el objetivo de la llamada y propone 5 preguntas.",
      { origen: "https://github.com/anthropics/knowledge-work-plugins", licencia: "Apache-2.0" }),
    s("frontend-design", "Frontend Design", "Diseño", "Criterio de diseño para interfaces con identidad propia, sin verse de plantilla.", "# Frontend Design\n\nDefine una dirección visual antes de escribir código.",
      { origen: "https://github.com/anthropics/skills", licencia: "Apache-2.0", tieneScripts: false }),
    s("xlsx", "Excel", "Documentos", "Crear, leer y editar planillas de Excel.", "# Excel\n\nUsa fórmulas, no valores fijos.", { origen: "https://github.com/anthropics/skills", licencia: "Apache-2.0", tieneScripts: true }),
  ];
}
function conectoresCatalogoIniciales(): ConectorCatalogoMock[] {
  const c = (slug: string, nombre: string, categoria: string, url: string, auth: AuthConector, descripcion: string, ayudaToken: string | null = null): ConectorCatalogoMock =>
    ({ id: `conector-${slug}`, slug, nombre, descripcion, categoria, url, auth, ayudaToken, origen: null });
  return [
    c("exa", "Exa", "Investigación", "https://mcp.exa.ai/mcp", "NINGUNA", "Busca en internet y lee páginas web completas."),
    c("context7", "Context7", "Desarrollo", "https://mcp.context7.com/mcp", "TOKEN_OPCIONAL", "Documentación al día de librerías y frameworks.", "Funciona sin token, con límites."),
    c("deepwiki", "DeepWiki", "Desarrollo", "https://mcp.deepwiki.com/mcp", "NINGUNA", "Explica cualquier repositorio público de GitHub."),
    c("github", "GitHub", "Desarrollo", "https://api.githubcopilot.com/mcp/", "TOKEN", "Tus repositorios, issues y pull requests.", "En GitHub: Settings → Developer settings → Personal access tokens → Fine-grained."),
    c("apify", "Apify", "Investigación", "https://mcp.apify.com", "TOKEN", "Saca datos de webs y redes con los actores de Apify.", "En apify.com: Settings → API & Integrations."),
  ];
}
const miSkillVistaMock = (ctx: Ctx, s: SkillCatalogoMock): S<"SkillCatalogo"> => ({
  slug: s.slug, nombre: s.nombre, descripcion: s.descripcion, categoria: s.categoria, origen: s.origen, licencia: s.licencia, propia: s.duenoId !== null,
  activa: E.skillsPersona.some((x) => x.usuarioId === ctx.usuario.id && x.skillId === s.id), tieneScripts: s.tieneScripts,
});
function miSkillMock(ctx: Ctx, slug: string) {
  soloEquipo(ctx);
  const s = E.skillsCatalogo.find((x) => x.slug === slug && (x.duenoId === null || x.duenoId === ctx.usuario.id));
  if (!s) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa skill", "Revisa el nombre en Jarvis → Mis herramientas.");
  return s;
}
function miSesionMock(ctx: Ctx) {
  soloEquipo(ctx);
  if (ctx.esServicio || ctx.jarvis || ctx.enNombreDe) throw new ErrorApi(403, "SIN_PERMISO", "Esto lo configura cada persona desde su sesión", "Entra a Jarvis → Mis herramientas.");
}
const llaveConector = (usuarioId: string, conectorId: string) => `${usuarioId}:${conectorId}`;
const miConectorVistaMock = (ctx: Ctx, c: ConectorCatalogoMock): S<"ConectorCatalogo"> => {
  const x = E.conectoresPersona[llaveConector(ctx.usuario.id, c.id)];
  return { ...c, conectado: !!x, conToken: !!x?.conToken, conectadoEn: x?.conectadoEn ?? null, ultimoUso: x?.ultimoUso ?? null };
};
function miConectorMock(ctx: Ctx, slug: string) {
  soloEquipo(ctx);
  const c = E.conectoresCatalogo.find((x) => x.slug === slug);
  if (!c) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese conector", "Mira la lista en Jarvis → Mis herramientas → Conectores.");
  return c;
}
function miConectadoMock(ctx: Ctx, c: ConectorCatalogoMock) {
  const x = E.conectoresPersona[llaveConector(ctx.usuario.id, c.id)];
  if (!x) throw new ErrorApi(409, "SIN_CONEXION", `No tienes ${c.nombre} conectado`, "Conéctalo en Jarvis → Mis herramientas → Conectores.");
  return x;
}

ruta("GET", "/me/jarvis/skills", (ctx, _p, q) => {
  soloEquipo(ctx);
  const t = (q.get("q") ?? "").trim().toLowerCase();
  const cat = (q.get("categoria") ?? "").trim();
  const visibles = E.skillsCatalogo.filter((s) => s.duenoId === null || s.duenoId === ctx.usuario.id);
  const datos = visibles
    .filter((s) => !t || `${s.nombre} ${s.descripcion} ${s.slug}`.toLowerCase().includes(t))
    .filter((s) => !cat || s.categoria === cat)
    .map((s) => miSkillVistaMock(ctx, s))
    .filter((s) => q.get("activas") !== "true" || s.activa)
    .sort((a, b) => Number(a.propia ? 0 : 1) - Number(b.propia ? 0 : 1) || a.categoria.localeCompare(b.categoria) || a.nombre.localeCompare(b.nombre));
  return { datos, categorias: [...new Set(visibles.map((s) => s.categoria))].sort(), activas: E.skillsPersona.filter((x) => x.usuarioId === ctx.usuario.id).length };
});
ruta("POST", "/me/jarvis/skills", async (ctx, _p, _q, req) => {
  miSesionMock(ctx);
  const b = await cuerpo<Record<string, unknown>>(req);
  const e = validarSkillPropia(b);
  if (e.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, e);
  const base = `${slugSkill(String(b.nombre)).slice(0, 66)}-${ctx.usuario.id.replace(/-/g, "").slice(0, 6)}`;
  let slug = base;
  for (let i = 2; E.skillsCatalogo.some((x) => x.slug === slug); i++) slug = `${base.slice(0, 74)}-${i}`;
  const s: SkillCatalogoMock = {
    id: crypto.randomUUID(), slug, nombre: String(b.nombre).trim(), descripcion: typeof b.descripcion === "string" ? b.descripcion.trim() : "", categoria: "Mis skills",
    origen: null, licencia: null, instrucciones: String(b.instrucciones).trim(), archivos: ((b.archivos as ArchivoTexto[] | undefined) ?? []).map((a) => ({ nombre: a.nombre.trim(), texto: a.texto })),
    tieneScripts: false, duenoId: ctx.usuario.id,
  };
  E.skillsCatalogo.push(s);
  E.skillsPersona.push({ usuarioId: ctx.usuario.id, skillId: s.id, activadaEn: new Date().toISOString(), ultimoUso: null });
  return { __status: 201, ...miSkillVistaMock(ctx, s) };
});
ruta("GET", "/me/jarvis/skills/:slug", (ctx, p) => {
  const s = miSkillMock(ctx, p.slug);
  const uso = E.skillsPersona.find((x) => x.usuarioId === ctx.usuario.id && x.skillId === s.id);
  if (uso) uso.ultimoUso = new Date().toISOString();
  return { ...miSkillVistaMock(ctx, s), instrucciones: s.instrucciones, archivos: s.archivos.map((a) => ({ nombre: a.nombre, largo: a.texto.length })) };
});
ruta("GET", "/me/jarvis/skills/:slug/archivos/:nombre", (ctx, p) => {
  const s = miSkillMock(ctx, p.slug);
  const a = s.archivos.find((x) => x.nombre === p.nombre);
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa skill no tiene ese archivo", `Tiene: ${s.archivos.map((x) => x.nombre).join(", ") || "ninguno"}.`);
  return { nombre: a.nombre, texto: a.texto };
});
ruta("PUT", "/me/jarvis/skills/:slug", async (ctx, p, _q, req) => {
  miSesionMock(ctx);
  const s = miSkillMock(ctx, p.slug);
  const b = await cuerpo<{ activa?: unknown }>(req);
  if (typeof b.activa !== "boolean") throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "activa", mensaje: "Indica si la activas (true) o no (false)" }]);
  E.skillsPersona = E.skillsPersona.filter((x) => !(x.usuarioId === ctx.usuario.id && x.skillId === s.id));
  if (b.activa) E.skillsPersona.push({ usuarioId: ctx.usuario.id, skillId: s.id, activadaEn: new Date().toISOString(), ultimoUso: null });
  return miSkillVistaMock(ctx, s);
});
ruta("DELETE", "/me/jarvis/skills/:slug", (ctx, p) => {
  miSesionMock(ctx);
  const s = miSkillMock(ctx, p.slug);
  if (s.duenoId !== ctx.usuario.id) throw new ErrorApi(403, "SIN_PERMISO", "Las skills del catálogo de Inoo no se borran", "Desactívala si no la quieres en tu Jarvis.");
  E.skillsCatalogo = E.skillsCatalogo.filter((x) => x.id !== s.id);
  E.skillsPersona = E.skillsPersona.filter((x) => x.skillId !== s.id);
  return null;
});
ruta("GET", "/me/jarvis/conectores", (ctx) => {
  soloEquipo(ctx);
  return { datos: [...E.conectoresCatalogo].sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nombre.localeCompare(b.nombre)).map((c) => miConectorVistaMock(ctx, c)) };
});
ruta("PUT", "/me/jarvis/conectores/:slug", async (ctx, p, _q, req) => {
  miSesionMock(ctx);
  const c = miConectorMock(ctx, p.slug);
  const b = await cuerpo<{ token?: unknown }>(req);
  const e = validarTokenConector(c.auth, b.token);
  if (e.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, e);
  E.conectoresPersona[llaveConector(ctx.usuario.id, c.id)] = { conToken: typeof b.token === "string" && !!b.token.trim(), conectadoEn: new Date().toISOString(), ultimoUso: null };
  return miConectorVistaMock(ctx, c);
});
ruta("DELETE", "/me/jarvis/conectores/:slug", (ctx, p) => {
  miSesionMock(ctx);
  const c = miConectorMock(ctx, p.slug);
  const k = llaveConector(ctx.usuario.id, c.id);
  if (!E.conectoresPersona[k]) throw new ErrorApi(404, "NO_ENCONTRADO", `No tienes ${c.nombre} conectado`);
  delete E.conectoresPersona[k];
  return null;
});
ruta("GET", "/me/jarvis/conectores/:slug/herramientas", (ctx, p) => {
  const c = miConectorMock(ctx, p.slug);
  miConectadoMock(ctx, c);
  return { datos: [{ nombre: "buscar", descripcion: `(Demo) Busca en ${c.nombre}. En la demo no se llama al servicio real.`, parametros: { type: "object", properties: { consulta: { type: "string" } }, required: ["consulta"] } }] };
});
ruta("POST", "/me/jarvis/conectores/:slug/usar", async (ctx, p, _q, req) => {
  const c = miConectorMock(ctx, p.slug);
  const x = miConectadoMock(ctx, c);
  const b = await cuerpo<{ herramienta?: unknown; argumentos?: unknown }>(req);
  if (typeof b.herramienta !== "string" || !/^[A-Za-z0-9_.\-/]{1,120}$/.test(b.herramienta)) {
    throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "herramienta", mensaje: "Indica el nombre de la herramienta (de conector_herramientas)" }]);
  }
  x.ultimoUso = new Date().toISOString();
  return { texto: `(Demo) Respuesta simulada de ${c.nombre} para «${b.herramienta}».`, esError: false };
});
function misHerramientasMock(usuarioId: string) {
  const skills = E.skillsPersona.filter((x) => x.usuarioId === usuarioId).map((x) => E.skillsCatalogo.find((s) => s.id === x.skillId)).filter((s): s is SkillCatalogoMock => !!s)
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  const conectores = E.conectoresCatalogo.filter((c) => E.conectoresPersona[llaveConector(usuarioId, c.id)]).sort((a, b) => a.nombre.localeCompare(b.nombre));
  return textoMisHerramientas(skills, conectores);
}

// ───────────────────────────── Jarvis avanzado (9 nov): skills, conectores, rutinas, automatizaciones, biblioteca

function espacioPedido(ctx: Ctx, pedido: string | null): EspacioJarvis | null {
  soloEquipo(ctx);
  const xs = espaciosMock(ctx);
  return pedido && xs.includes(pedido as EspacioJarvis) ? (pedido as EspacioJarvis) : xs[0] ?? null;
}
function puedeEditarEnEspacio(ctx: Ctx, espacio: string, creadoPor: string) {
  if (ctx.esServicio) return false;
  return creadoPor === ctx.usuario.id || esNivelAdmin(ctx) || (espacio === "GERENCIA" ? !!ctx.usuario.esSuperUsuario : lideraArea(ctx.usuario, espacio as Area));
}
const validar422 = (e: { campo: string; mensaje: string }[]) => {
  if (e.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, e);
};
const botMini = (id: string) => ({ id, nombre: E.botsJarvis.find((b) => b.id === id)?.nombre ?? "Bot borrado" });
function botPropio(ctx: Ctx, botId: unknown, area?: string | null) {
  if (typeof botId !== "string") throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese bot");
  const bot = botDeMiArea(ctx, botId);
  if (espacioDeUso(ctx, bot, area ?? null) !== espacioDeBot(bot)) throw new ErrorApi(403, "SIN_PERMISO", "Un bot prestado no se programa desde otra área", "Pídele a su área que lo programe, o haz una copia del bot.");
  return bot;
}
const ahoraIso = () => new Date().toISOString();

// ── skills
type SkillMock = Estado["skillsJarvis"][number];
const skillVista = (ctx: Ctx, s: SkillMock): S<"SkillJarvis"> => {
  const usos = E.usosSkill.filter((u) => u.skillId === s.id);
  return {
    id: s.id, espacio: s.espacio, nombre: s.nombre, descripcion: s.descripcion, instrucciones: s.instrucciones, archivos: s.archivos.map((a) => ({ nombre: a.nombre, caracteres: a.texto.length })),
    bots: E.botSkill.filter((x) => x.skillId === s.id).map((x) => botMini(x.botId)).sort((a, b) => a.nombre.localeCompare(b.nombre)),
    usos: usos.length, ultimoUso: usos.reduce<string | null>((m, u) => (!m || u.creadoEn > m ? u.creadoEn : m), null),
    creadoPor: persona(s.creadoPorId)!, puedeEditar: puedeEditarEnEspacio(ctx, s.espacio, s.creadoPorId), actualizadoEn: s.actualizadoEn,
  };
};
function skillMock(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const s = E.skillsJarvis.find((x) => x.id === id);
  if (!s || !espaciosMock(ctx).includes(s.espacio as EspacioJarvis)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa skill");
  return s;
}
const archivosDe = (v: unknown) => (v as ArchivoSkill[]).map((a) => ({ nombre: a.nombre.trim(), texto: a.texto }));

ruta("GET", "/jarvis/skills", (ctx, _p, q) => {
  const espacio = espacioPedido(ctx, q.get("area"));
  return { datos: E.skillsJarvis.filter((s) => s.espacio === espacio).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((s) => skillVista(ctx, s)) };
});
ruta("POST", "/jarvis/skills", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Las skills las crean personas del equipo");
  const b = await cuerpo<Record<string, unknown>>(req);
  const espacio = typeof b.espacio === "string" ? b.espacio : espaciosMock(ctx)[0];
  if (!espacio || !espaciosMock(ctx).includes(espacio as EspacioJarvis)) throw new ErrorApi(403, "SIN_PERMISO", "No puedes crear skills en esa área");
  validar422(validarSkill(b));
  const s: SkillMock = {
    id: nuevoId(40), espacio, nombre: (b.nombre as string).trim(), descripcion: typeof b.descripcion === "string" ? b.descripcion.trim() : "", instrucciones: (b.instrucciones as string).trim(),
    archivos: b.archivos ? archivosDe(b.archivos) : [], creadoPorId: ctx.usuario.id, actualizadoEn: ahoraIso(),
  };
  E.skillsJarvis.push(s);
  return { __status: 201, ...skillVista(ctx, s) };
});
ruta("PATCH", "/jarvis/skills/:id", async (ctx, p, _q, req) => {
  const s = skillMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, s.espacio, s.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó la skill, el lead del área o un ADMIN la cambia");
  const b = await cuerpo<Record<string, unknown>>(req);
  validar422(validarSkill(b, true));
  if (typeof b.nombre === "string") s.nombre = b.nombre.trim();
  if (b.descripcion !== undefined) s.descripcion = typeof b.descripcion === "string" ? b.descripcion.trim() : "";
  if (typeof b.instrucciones === "string") s.instrucciones = b.instrucciones.trim();
  if (b.archivos !== undefined) s.archivos = archivosDe(b.archivos);
  s.actualizadoEn = ahoraIso();
  return skillVista(ctx, s);
});
ruta("DELETE", "/jarvis/skills/:id", (ctx, p) => {
  const s = skillMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, s.espacio, s.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó la skill, el lead del área o un ADMIN la borra");
  E.skillsJarvis = E.skillsJarvis.filter((x) => x !== s);
  E.botSkill = E.botSkill.filter((x) => x.skillId !== s.id);
  E.usosSkill = E.usosSkill.filter((x) => x.skillId !== s.id);
  return null;
});

// ── conectores
type ConectorMock = Estado["conectoresJarvis"][number];
const conectorVista = (ctx: Ctx, c: ConectorMock, espacio: string | null): S<"ConectorJarvis"> => ({
  id: c.id, nombre: c.nombre, descripcion: c.descripcion, url: c.url, espacios: c.espacios, estado: c.estado,
  bots: E.botConector.filter((x) => x.conectorId === c.id).map((x) => E.botsJarvis.find((b) => b.id === x.botId)).filter((b): b is D.BotJarvisDemo => !!b)
    .filter((b) => !espacio || ctx.usuario.esSuperUsuario || espacioDeBot(b) === espacio).map((b) => ({ id: b.id, nombre: b.nombre })),
  puedeEditar: !!ctx.usuario.esSuperUsuario && !ctx.esServicio,
});
const visibleEn = (c: { espacios: string[] }, espacio: string) => c.espacios.length === 0 || c.espacios.includes(espacio);
function superConectores(ctx: Ctx) {
  soloEquipo(ctx);
  if (ctx.esServicio || !ctx.usuario.esSuperUsuario) throw new ErrorApi(403, "SIN_PERMISO", "Los conectores los administra un super usuario");
}
function conectorMock(id: string) {
  const c = E.conectoresJarvis.find((x) => x.id === id);
  if (!c) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese conector");
  return c;
}
const espaciosDeConector = (v: unknown) => [...new Set((v as string[]) ?? [])].sort();

ruta("GET", "/jarvis/conectores", (ctx, _p, q) => {
  const espacio = espacioPedido(ctx, q.get("area"));
  const xs = [...E.conectoresJarvis].sort((a, b) => a.nombre.localeCompare(b.nombre)).filter((c) => ctx.usuario.esSuperUsuario || (espacio && visibleEn(c, espacio)));
  return { datos: xs.map((c) => conectorVista(ctx, c, espacio)), puedeCrear: !!ctx.usuario.esSuperUsuario && !ctx.esServicio };
});
ruta("POST", "/jarvis/conectores", async (ctx, _p, _q, req) => {
  superConectores(ctx);
  const b = await cuerpo<Record<string, unknown>>(req);
  validar422(validarConector(b));
  const c: ConectorMock = {
    id: nuevoId(41), nombre: (b.nombre as string).trim(), descripcion: typeof b.descripcion === "string" ? b.descripcion.trim() : "", url: typeof b.url === "string" ? b.url.trim() : null,
    espacios: espaciosDeConector(b.espacios), estado: (b.estado as EstadoConector) ?? "PENDIENTE",
  };
  E.conectoresJarvis.push(c);
  return { __status: 201, ...conectorVista(ctx, c, null) };
});
ruta("PATCH", "/jarvis/conectores/:id", async (ctx, p, _q, req) => {
  superConectores(ctx);
  const c = conectorMock(p.id);
  const b = await cuerpo<Record<string, unknown>>(req);
  validar422(validarConector(b, true));
  if (typeof b.nombre === "string") c.nombre = b.nombre.trim();
  if (b.descripcion !== undefined) c.descripcion = typeof b.descripcion === "string" ? b.descripcion.trim() : "";
  if (b.url !== undefined) c.url = typeof b.url === "string" ? b.url.trim() : null;
  if (b.estado !== undefined) c.estado = b.estado as EstadoConector;
  if (b.espacios !== undefined) {
    c.espacios = espaciosDeConector(b.espacios);
    if (c.espacios.length) E.botConector = E.botConector.filter((x) => x.conectorId !== c.id || c.espacios.includes(espacioDeBot(E.botsJarvis.find((y) => y.id === x.botId)!)));
  }
  return conectorVista(ctx, c, null);
});
ruta("DELETE", "/jarvis/conectores/:id", (ctx, p) => {
  superConectores(ctx);
  const c = conectorMock(p.id);
  E.conectoresJarvis = E.conectoresJarvis.filter((x) => x !== c);
  E.botConector = E.botConector.filter((x) => x.conectorId !== c.id);
  return null;
});

// ── herramientas de cada bot
const herramientasIds = (botId: string) => ({
  skillIds: E.botSkill.filter((x) => x.botId === botId).map((x) => x.skillId).sort(),
  conectorIds: E.botConector.filter((x) => x.botId === botId).map((x) => x.conectorId).sort(),
});
function herramientasActivas(botId: string) {
  const skills = E.botSkill.filter((x) => x.botId === botId).map((x) => E.skillsJarvis.find((s) => s.id === x.skillId)!).filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const conectores = E.botConector.filter((x) => x.botId === botId).map((x) => E.conectoresJarvis.find((c) => c.id === x.conectorId)!).filter(Boolean);
  return { texto: textoHerramientas(skills, conectores), skillIds: skills.map((s) => s.id) };
}
const anotarUsoSkills = (skillIds: string[], botId: string, sesionId: string, usuarioId: string, origen: "CHAT" | "RUTINA" | "AUTOMATIZACION") =>
  skillIds.forEach((skillId) => E.usosSkill.push({ skillId, botId, sesionId, usuarioId, origen, creadoEn: ahoraIso() }));

ruta("GET", "/jarvis/bots/:id/herramientas", (ctx, p) => {
  const bot = botDeMiArea(ctx, p.id);
  return { ...herramientasIds(bot.id), puedeEditar: espacioDeUso(ctx, bot) === espacioDeBot(bot) && puedeEditarBot(ctx, bot) } satisfies S<"HerramientasBot">;
});
ruta("PUT", "/jarvis/bots/:id/herramientas", async (ctx, p, _q, req) => {
  const bot = botDeMiArea(ctx, p.id);
  if (espacioDeUso(ctx, bot) !== espacioDeBot(bot)) throw new ErrorApi(403, "SIN_PERMISO", "Un bot prestado se configura en su área");
  exigirEditarBot(ctx, bot);
  const b = await cuerpo<{ skillIds?: unknown; conectorIds?: unknown }>(req);
  const espacio = espacioDeBot(bot);
  const lista = (v: unknown) => (Array.isArray(v) && v.every((x) => typeof x === "string") ? [...new Set(v as string[])] : null);
  const skills = b.skillIds !== undefined ? lista(b.skillIds) : undefined;
  const conectores = b.conectorIds !== undefined ? lista(b.conectorIds) : undefined;
  const e: { campo: string; mensaje: string }[] = [];
  if (skills === null) e.push({ campo: "skillIds", mensaje: "Lista de skills inválida" });
  if (conectores === null) e.push({ campo: "conectorIds", mensaje: "Lista de conectores inválida" });
  if (skills && !skills.every((id) => E.skillsJarvis.some((s) => s.id === id && s.espacio === espacio))) e.push({ campo: "skillIds", mensaje: "Solo las skills de su área" });
  if (conectores && !conectores.every((id) => E.conectoresJarvis.some((c) => c.id === id && visibleEn(c, espacio)))) e.push({ campo: "conectorIds", mensaje: "Solo los conectores que tiene su área" });
  validar422(e);
  if (skills) E.botSkill = [...E.botSkill.filter((x) => x.botId !== bot.id), ...skills.map((skillId) => ({ botId: bot.id, skillId }))];
  if (conectores) E.botConector = [...E.botConector.filter((x) => x.botId !== bot.id), ...conectores.map((conectorId) => ({ botId: bot.id, conectorId }))];
  bot.actualizadoEn = ahoraIso();
  return { ...herramientasIds(bot.id), puedeEditar: true } satisfies S<"HerramientasBot">;
});

// ── ejecuciones
type EjecucionMock = Estado["ejecucionesJarvis"][number];
function ejecucionVista(e: EjecucionMock): S<"EjecucionJarvis"> {
  const nombre = (e.rutinaId && E.rutinasJarvis.find((r) => r.id === e.rutinaId)?.nombre) || (e.automatizacionId && E.automatizacionesJarvis.find((a) => a.id === e.automatizacionId)?.nombre)
    || (e.esAuto ? "Automatización borrada" : "Rutina borrada");
  const resumen = e.sesionId ? [...(E.sesionesJarvis[e.sesionId]?.mensajes ?? [])].reverse().find((m) => m.rol === "BOT")?.texto.slice(0, 300) ?? null : null;
  return {
    id: e.id, bot: botMini(e.botId), origen: e.esAuto ? "AUTOMATIZACION" : "RUTINA", nombre, estado: e.estado, sesionId: e.sesionId, error: e.error, resumen,
    creadoEn: e.creadoEn, terminadoEn: e.terminadoEn, pagadoPor: persona(e.usuarioId)!,
  };
}
const ultimaDe = (campo: "rutinaId" | "automatizacionId", id: string) => {
  const e = E.ejecucionesJarvis.filter((x) => x[campo] === id).sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))[0];
  return e ? ejecucionVista(e) : null;
};

// ── rutinas
type RutinaMock = Estado["rutinasJarvis"][number];
const espacioDeBotId = (id: string) => { const b = E.botsJarvis.find((x) => x.id === id); return b ? espacioDeBot(b) : null; };
const horarioMock = (r: RutinaMock): Horario => ({ frecuencia: r.frecuencia, hora: r.hora, diaSemana: r.diaSemana, diaMes: r.diaMes });
const rutinaVista = (ctx: Ctx, r: RutinaMock): S<"RutinaJarvis"> => ({
  id: r.id, bot: botMini(r.botId), nombre: r.nombre, pedido: r.pedido, frecuencia: r.frecuencia, hora: r.hora, diaSemana: r.diaSemana, diaMes: r.diaMes, activa: r.activa,
  horario: textoHorario(horarioMock(r)), proximaEn: r.activa ? r.proximaEn : null, ultima: ultimaDe("rutinaId", r.id),
  creadoPor: persona(r.creadoPorId)!, puedeEditar: puedeEditarEnEspacio(ctx, espacioDeBotId(r.botId) ?? "", r.creadoPorId),
});
function rutinaMock(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const r = E.rutinasJarvis.find((x) => x.id === id);
  const espacio = r && espacioDeBotId(r.botId);
  if (!r || !espacio || !espaciosMock(ctx).includes(espacio)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa rutina");
  return { r, espacio };
}
const horarioEntrada = (b: Record<string, unknown>, previo?: Horario): Horario => {
  const frecuencia = (b.frecuencia ?? previo?.frecuencia) as Frecuencia;
  return {
    frecuencia, hora: (b.hora ?? previo?.hora) as string,
    diaSemana: frecuencia === "SEMANAL" ? ((b.diaSemana ?? previo?.diaSemana) as number) : null,
    diaMes: frecuencia === "MENSUAL" ? ((b.diaMes ?? previo?.diaMes) as number) : null,
  };
};

ruta("GET", "/jarvis/rutinas", (ctx, _p, q) => {
  const espacio = espacioPedido(ctx, q.get("area"));
  return { datos: E.rutinasJarvis.filter((r) => espacioDeBotId(r.botId) === espacio).sort((a, b) => `${botMini(a.botId).nombre}${a.nombre}`.localeCompare(`${botMini(b.botId).nombre}${b.nombre}`)).map((r) => rutinaVista(ctx, r)) };
});
ruta("POST", "/jarvis/rutinas", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Las rutinas las crean personas del equipo");
  const b = await cuerpo<Record<string, unknown>>(req);
  validar422(validarRutina(b));
  const bot = botPropio(ctx, b.botId, typeof b.area === "string" ? b.area : null);
  const h = horarioEntrada(b);
  const r: RutinaMock = {
    id: nuevoId(42), botId: bot.id, nombre: (b.nombre as string).trim(), pedido: (b.pedido as string).trim(), ...h, activa: b.activa !== false,
    proximaEn: proximaEjecucion(h, new Date()).toISOString(), creadoPorId: ctx.usuario.id,
  };
  E.rutinasJarvis.push(r);
  return { __status: 201, ...rutinaVista(ctx, r) };
});
ruta("PATCH", "/jarvis/rutinas/:id", async (ctx, p, _q, req) => {
  const { r, espacio } = rutinaMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, espacio, r.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó la rutina, el lead del área o un ADMIN la cambia");
  const b = await cuerpo<Record<string, unknown>>(req);
  const h = horarioEntrada(b, horarioMock(r));
  validar422(validarRutina({ ...b, frecuencia: h.frecuencia, hora: h.hora, diaSemana: h.diaSemana, diaMes: h.diaMes }, true));
  if (typeof b.nombre === "string") r.nombre = b.nombre.trim();
  if (typeof b.pedido === "string") r.pedido = b.pedido.trim();
  if (typeof b.activa === "boolean") r.activa = b.activa;
  Object.assign(r, h, { proximaEn: proximaEjecucion(h, new Date()).toISOString() });
  return rutinaVista(ctx, r);
});
ruta("DELETE", "/jarvis/rutinas/:id", (ctx, p) => {
  const { r, espacio } = rutinaMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, espacio, r.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó la rutina, el lead del área o un ADMIN la borra");
  E.rutinasJarvis = E.rutinasJarvis.filter((x) => x !== r);
  return null;
});
ruta("POST", "/jarvis/rutinas/:id/ejecutar", (ctx, p) => {
  const { r, espacio } = rutinaMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, espacio, r.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó la rutina, el lead del área o un ADMIN la corre");
  if (E.ejecucionesJarvis.some((x) => x.rutinaId === r.id && (x.estado === "PENDIENTE" || x.estado === "EN_CURSO"))) throw new ErrorApi(409, "YA_EN_COLA", "Esa rutina ya está en cola", "Corre en unos minutos.");
  const e = nuevaEjecucion({ botId: r.botId, rutinaId: r.id, automatizacionId: null, usuarioId: r.creadoPorId, pedido: r.pedido, contexto: {}, esAuto: false });
  return { __status: 201, ...ejecucionVista(e) };
});
function nuevaEjecucion(x: Pick<EjecucionMock, "botId" | "rutinaId" | "automatizacionId" | "usuarioId" | "pedido" | "contexto" | "esAuto">) {
  const e: EjecucionMock = { ...x, id: nuevoId(43), estado: "PENDIENTE", sesionId: null, error: null, creadoEn: ahoraIso(), terminadoEn: null };
  E.ejecucionesJarvis.push(e);
  return e;
}

// ── automatizaciones
type AutomatizacionMock = Estado["automatizacionesJarvis"][number];
const automatizacionVista = (ctx: Ctx, a: AutomatizacionMock): S<"AutomatizacionJarvis"> => ({
  id: a.id, bot: botMini(a.botId), nombre: a.nombre, evento: a.evento, eventoNombre: EVENTOS_JARVIS[a.evento] ?? a.evento, pedido: a.pedido, activa: a.activa,
  ultima: ultimaDe("automatizacionId", a.id), creadoPor: persona(a.creadoPorId)!, puedeEditar: puedeEditarEnEspacio(ctx, espacioDeBotId(a.botId) ?? "", a.creadoPorId),
  cliente: a.clienteId ? { id: a.clienteId, nombre: E.clientes.find((c) => c.id === a.clienteId)?.nombre ?? "" } : null,
  topeDiario: a.topeDiario ?? TOPE_DIARIO_AUTOMATIZACION, ejecucionesHoy: ejecucionesHoyDe(a.id),
});
const ejecucionesHoyDe = (id: string) => {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
  return E.ejecucionesJarvis.filter((x) => x.automatizacionId === id && new Date(x.creadoEn).toLocaleDateString("en-CA", { timeZone: "America/Lima" }) === hoy).length;
};
function clienteDeAutomatizacion(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  if (typeof v !== "string" || !E.clientes.some((c) => c.id === v)) validar422([{ campo: "clienteId", mensaje: "Ese cliente no existe" }]);
  return v as string;
}
function automatizacionMock(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const a = E.automatizacionesJarvis.find((x) => x.id === id);
  const espacio = a && espacioDeBotId(a.botId);
  if (!a || !espacio || !espaciosMock(ctx).includes(espacio)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa automatización");
  return { a, espacio };
}
/** Lo que hace el trigger de la base (0049): cada evento crea las ejecuciones de las automatizaciones que lo esperan. */
function automatizarEvento(tipo: string, clienteId: string | null, datos: Record<string, unknown>) {
  // 13 nov: como el trigger de 0055: solo los eventos de su cliente (si tiene) y hasta su tope del día.
  const xs = E.automatizacionesJarvis.filter((a) => a.activa && a.evento === tipo && E.usuarios.find((u) => u.id === a.creadoPorId)?.activo !== false
    && (!a.clienteId || a.clienteId === clienteId) && ejecucionesHoyDe(a.id) < (a.topeDiario ?? TOPE_DIARIO_AUTOMATIZACION));
  for (const a of xs) nuevaEjecucion({ botId: a.botId, rutinaId: null, automatizacionId: a.id, usuarioId: a.creadoPorId, pedido: a.pedido, contexto: contextoDeEvento(tipo, clienteId, datos), esAuto: true });
}

ruta("GET", "/jarvis/eventos", (ctx) => {
  soloEquipo(ctx);
  return { datos: Object.entries(EVENTOS_JARVIS).map(([clave, nombre]) => ({ clave, nombre })) };
});
ruta("GET", "/jarvis/automatizaciones", (ctx, _p, q) => {
  const espacio = espacioPedido(ctx, q.get("area"));
  return { datos: E.automatizacionesJarvis.filter((a) => espacioDeBotId(a.botId) === espacio).map((a) => automatizacionVista(ctx, a)) };
});
ruta("POST", "/jarvis/automatizaciones", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Las automatizaciones las crean personas del equipo");
  const b = await cuerpo<Record<string, unknown>>(req);
  validar422(validarAutomatizacion(b));
  const bot = botPropio(ctx, b.botId, typeof b.area === "string" ? b.area : null);
  const a: AutomatizacionMock = { id: nuevoId(44), botId: bot.id, nombre: (b.nombre as string).trim(), evento: b.evento as string, pedido: (b.pedido as string).trim(), activa: b.activa !== false, creadoPorId: ctx.usuario.id,
    clienteId: clienteDeAutomatizacion(b.clienteId) ?? null, topeDiario: (b.topeDiario as number | undefined) ?? TOPE_DIARIO_AUTOMATIZACION };
  E.automatizacionesJarvis.push(a);
  return { __status: 201, ...automatizacionVista(ctx, a) };
});
ruta("PATCH", "/jarvis/automatizaciones/:id", async (ctx, p, _q, req) => {
  const { a, espacio } = automatizacionMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, espacio, a.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó la automatización, el lead del área o un ADMIN la cambia");
  const b = await cuerpo<Record<string, unknown>>(req);
  validar422(validarAutomatizacion(b, true));
  if (typeof b.nombre === "string") a.nombre = b.nombre.trim();
  if (typeof b.evento === "string") a.evento = b.evento;
  if (typeof b.pedido === "string") a.pedido = b.pedido.trim();
  if (typeof b.activa === "boolean") a.activa = b.activa;
  if (b.clienteId !== undefined) a.clienteId = clienteDeAutomatizacion(b.clienteId) ?? null;
  if (typeof b.topeDiario === "number") a.topeDiario = b.topeDiario;
  return automatizacionVista(ctx, a);
});
ruta("DELETE", "/jarvis/automatizaciones/:id", (ctx, p) => {
  const { a, espacio } = automatizacionMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, espacio, a.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien creó la automatización, el lead del área o un ADMIN la borra");
  E.automatizacionesJarvis = E.automatizacionesJarvis.filter((x) => x !== a);
  return null;
});

// ── actividad
ruta("GET", "/jarvis/actividad", (ctx, _p, q) => {
  const espacio = espacioPedido(ctx, q.get("area"));
  if (!espacio) return { ejecuciones: [], skills: [] };
  const ejecuciones = E.ejecucionesJarvis.filter((e) => espacioDeBotId(e.botId) === espacio).sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)).slice(0, 50).map(ejecucionVista);
  const skills = E.skillsJarvis.filter((s) => s.espacio === espacio).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((s) => {
    const usos = E.usosSkill.filter((u) => u.skillId === s.id);
    const porBot = new Map<string, number>();
    for (const u of usos) porBot.set(botMini(u.botId).nombre, (porBot.get(botMini(u.botId).nombre) ?? 0) + 1);
    return { skillId: s.id, nombre: s.nombre, usos: usos.length, ultimoUso: usos.reduce<string | null>((m, u) => (!m || u.creadoEn > m ? u.creadoEn : m), null), porBot: [...porBot].map(([nombre, n]) => ({ nombre, usos: n })).sort((a, b) => b.usos - a.usos) };
  });
  return { ejecuciones, skills } satisfies S<"ActividadJarvis">;
});

// ── biblioteca (en la demo no hay Drive)
type ElementoMock = Estado["bibliotecaJarvis"][number];
const elementoVista = (ctx: Ctx, x: ElementoMock): S<"ElementoBiblioteca"> => ({
  id: x.id, espacio: x.espacio, bot: { id: E.botsJarvis.some((b) => b.id === x.botId) ? x.botId : null, nombre: x.botNombre }, titulo: x.titulo, resumen: x.contenido.slice(0, 240), sesionId: x.sesionId,
  creadoPor: persona(x.creadoPorId)!, creadoEn: x.creadoEn, enDrive: false, puedeBorrar: puedeEditarEnEspacio(ctx, x.espacio, x.creadoPorId),
});
function elementoMock(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const x = E.bibliotecaJarvis.find((y) => y.id === id);
  if (!x || !espaciosMock(ctx).includes(x.espacio as EspacioJarvis)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos eso en la biblioteca");
  return x;
}
ruta("GET", "/jarvis/biblioteca", (ctx, _p, q) => {
  const espacio = espacioPedido(ctx, q.get("area"));
  const t = q.get("q")?.trim().toLowerCase();
  return {
    datos: E.bibliotecaJarvis.filter((x) => x.espacio === espacio && (!t || x.titulo.toLowerCase().includes(t) || x.contenido.toLowerCase().includes(t)))
      .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)).map((x) => elementoVista(ctx, x)),
    drive: false,
  };
});
ruta("POST", "/jarvis/biblioteca", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "La biblioteca es de personas del equipo");
  const b = await cuerpo<Record<string, unknown>>(req);
  validar422(validarBiblioteca(b));
  const bot = botDeMiArea(ctx, b.botId as string);
  const x: ElementoMock = {
    id: nuevoId(45), espacio: espacioDeUso(ctx, bot, typeof b.area === "string" ? b.area : null)!, botId: bot.id, botNombre: bot.nombre, sesionId: typeof b.sesionId === "string" ? b.sesionId : null,
    titulo: (b.titulo as string).trim(), contenido: (b.contenido as string).trim(), creadoPorId: ctx.usuario.id, creadoEn: ahoraIso(),
  };
  E.bibliotecaJarvis.push(x);
  return { __status: 201, ...elementoVista(ctx, x) };
});
ruta("GET", "/jarvis/biblioteca/:id", (ctx, p) => {
  const x = elementoMock(ctx, p.id);
  return { ...elementoVista(ctx, x), contenido: x.contenido, descarga: null };
});
ruta("DELETE", "/jarvis/biblioteca/:id", (ctx, p) => {
  const x = elementoMock(ctx, p.id);
  if (!puedeEditarEnEspacio(ctx, x.espacio, x.creadoPorId)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien lo guardó, el lead del área o un ADMIN lo saca");
  E.bibliotecaJarvis = E.bibliotecaJarvis.filter((y) => y !== x);
  return null;
});

// ── proceso de Jarvis. En la demo no hay Hermes: la respuesta es de ejemplo.
ruta("POST", "/integraciones/jarvis/ejecutar", (ctx) => {
  soloServicio(ctx);
  const ahora = new Date();
  let programadas = 0;
  for (const r of E.rutinasJarvis.filter((x) => x.activa && new Date(x.proximaEn) <= ahora)) {
    const creador = E.usuarios.find((u) => u.id === r.creadoPorId);
    if (creador?.activo !== false && !E.ejecucionesJarvis.some((x) => x.rutinaId === r.id && (x.estado === "PENDIENTE" || x.estado === "EN_CURSO"))) {
      nuevaEjecucion({ botId: r.botId, rutinaId: r.id, automatizacionId: null, usuarioId: r.creadoPorId, pedido: r.pedido, contexto: {}, esAuto: false });
      programadas++;
    }
    r.proximaEn = proximaEjecucion(horarioMock(r), ahora).toISOString();
  }
  const tomadas = E.ejecucionesJarvis.filter((e) => e.estado === "PENDIENTE").sort((a, b) => a.creadoEn.localeCompare(b.creadoEn)).slice(0, 5);
  let hechas = 0;
  let fallidas = 0;
  for (const e of tomadas) {
    const bot = E.botsJarvis.find((b) => b.id === e.botId);
    const vista = ejecucionVista(e);
    if (!bot) {
      Object.assign(e, { estado: "FALLIDA", error: "El bot ya no existe", terminadoEn: ahoraIso() });
      fallidas++;
      continue;
    }
    const sesionId = `job-${e.id}`;
    const area = areaDelEspacio(espacioDeBot(bot));
    const h = herramientasActivas(bot.id);
    anotarUsoSkills(h.skillIds, bot.id, sesionId, e.usuarioId, e.esAuto ? "AUTOMATIZACION" : "RUTINA");
    E.sesionesJarvis[sesionId] = {
      usuarioId: e.usuarioId, area, botId: bot.id, titulo: vista.nombre.slice(0, 60), creadoEn: ahoraIso(), ultimoUso: ahoraIso(), espacio: null,
      mensajes: [
        { rol: "PERSONA", texto: mensajeDeEjecucion(e.pedido, e.esAuto ? "AUTOMATIZACION" : "RUTINA", vista.nombre, e.contexto), adjuntos: [], creadoEn: ahoraIso(), autor: persona(e.usuarioId)?.nombre ?? null },
        { rol: "BOT", texto: `Respuesta de ejemplo de ${bot.nombre} para «${vista.nombre}». En la demo los bots no están conectados a Hermes.`, adjuntos: [], creadoEn: ahoraIso(), autor: null },
      ],
    };
    Object.assign(e, { estado: "HECHA", sesionId, terminadoEn: ahoraIso() });
    hechas++;
  }
  return { programadas, hechas, fallidas, pendientes: E.ejecucionesJarvis.filter((e) => e.estado === "PENDIENTE").length };
});

// ───────────────────────────── conexiones personales de Jarvis (9 nov). En la demo, Drive es de ejemplo.

const PROVEEDORES_MOCK = [
  { ruta: "google-drive", nombre: "Google Drive", descripcion: "Tus bots buscan y leen tus archivos de Drive (solo lectura) cuando se lo pides en tus chats." },
  // 18 nov: Calendar, la cuenta de Google que la persona quiera.
  { ruta: "google-calendar", nombre: "Google Calendar", descripcion: "Tus reuniones de Google aparecen en tu calendario del portal, y lo que agendas en el portal se copia a tu Google Calendar." },
];
const VUELVE_A: Record<string, string> = { "google-calendar": "/equipo/calendario" };
const ARCHIVOS_DRIVE_DEMO = [
  { id: "demo-propuesta-casa-oliva", nombre: "Propuesta Casa Oliva 2027", tipo: "application/vnd.google-apps.document", modificado: "2026-11-05T15:00:00Z", enlace: "https://docs.google.com/document/d/demo", texto: "Propuesta de campaña de verano para Casa Oliva: tres ideas de contenido y un calendario de seis semanas." },
  { id: "demo-presupuestos-q4", nombre: "Presupuestos Q4", tipo: "application/vnd.google-apps.spreadsheet", modificado: "2026-11-02T18:30:00Z", enlace: "https://docs.google.com/spreadsheets/d/demo", texto: "Cliente,Servicio,Monto\nCasa Oliva,Social Media Pro,1200\nNativa Café,Paid Media,800" },
];
function personaPropia(ctx: Ctx) {
  soloEquipo(ctx);
  if (ctx.esServicio || ctx.enNombreDe) throw new ErrorApi(403, "SIN_PERMISO", "Cada persona conecta sus cuentas desde su sesión");
}
const proveedorMock = (ruta: string) => {
  const p = PROVEEDORES_MOCK.find((x) => x.ruta === ruta);
  if (!p) throw new ErrorApi(404, "NO_ENCONTRADO", "Ese servicio no se puede conectar");
  return p;
};
const llaveConexion = (usuarioId: string, ruta: string) => `${usuarioId}:${ruta}`;

ruta("GET", "/me/conexiones", (ctx) => {
  soloEquipo(ctx);
  return {
    datos: PROVEEDORES_MOCK.map((p): S<"ConexionPersonal"> => {
      const c = E.conexiones[llaveConexion(ctx.usuario.id, p.ruta)];
      return { ...p, proveedor: p.ruta, disponible: true, conectada: !!c, cuenta: c?.cuenta ?? null, conectadaEn: c?.creadoEn ?? null, ultimoUso: c?.ultimoUso ?? null };
    }),
  };
});
ruta("POST", "/me/conexiones/:proveedor", (ctx, p) => {
  personaPropia(ctx);
  const prov = proveedorMock(p.proveedor);
  const estado = crypto.randomUUID().replace(/-/g, "");
  E.estadosConexion[estado] = { usuarioId: ctx.usuario.id, ruta: prov.ruta };
  return { url: `/api/v1/conexiones/${prov.ruta}/vuelta?code=demo&state=${estado}` };
});
ruta("DELETE", "/me/conexiones/:proveedor", (ctx, p) => {
  personaPropia(ctx);
  const prov = proveedorMock(p.proveedor);
  const k = llaveConexion(ctx.usuario.id, prov.ruta);
  if (!E.conexiones[k]) throw new ErrorApi(404, "NO_ENCONTRADO", `No tienes ${prov.nombre} conectado`);
  delete E.conexiones[k];
  return null;
});
function driveMock(ctx: Ctx) {
  soloEquipo(ctx);
  const c = E.conexiones[llaveConexion(ctx.usuario.id, "google-drive")];
  if (!c) throw new ErrorApi(409, "SIN_CONEXION", "No tienes Google Drive conectado", "Conéctalo en Mi cuenta → Conexiones (arriba a la derecha, en tus iniciales).");
  c.ultimoUso = new Date().toISOString();
}
ruta("GET", "/me/conexiones/google-drive/buscar", (ctx, _p, q) => {
  driveMock(ctx);
  const t = (q.get("q") ?? "").trim().toLowerCase();
  return { datos: ARCHIVOS_DRIVE_DEMO.filter((a) => !t || a.nombre.toLowerCase().includes(t) || a.texto.toLowerCase().includes(t)).map(({ texto: _t, ...a }) => a) };
});
ruta("GET", "/me/conexiones/google-drive/archivos/:id", (ctx, p) => {
  driveMock(ctx);
  const a = ARCHIVOS_DRIVE_DEMO.find((x) => x.id === p.id);
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese archivo en tu Drive");
  return { ...a, modificado: null, truncado: false, aviso: null };
});
function vueltaConexionMock(req: Request, ruta: string): Response {
  const url = new URL(req.url);
  const ir = (ok: boolean, motivo?: string) =>
    Response.redirect(new URL(`${VUELVE_A[ruta] ?? "/equipo/mi-cuenta"}?conexion=${ok ? "ok" : "error"}&proveedor=${encodeURIComponent(ruta)}${motivo ? `&motivo=${encodeURIComponent(motivo)}` : ""}`, url).toString(), 302);
  const estado = url.searchParams.get("state") ?? "";
  const e = E.estadosConexion[estado];
  delete E.estadosConexion[estado];
  if (!e || e.ruta !== ruta || !url.searchParams.get("code")) return ir(false, "El enlace venció: vuelve a intentarlo");
  const u = E.usuarios.find((x) => x.id === e.usuarioId);
  E.conexiones[llaveConexion(e.usuarioId, ruta)] = { cuenta: u?.email ?? "demo@gmail.com", creadoEn: new Date().toISOString(), ultimoUso: null };
  return ir(true);
}

// ───────────────────────────── Jarvis usa Chrome (18 nov). En la demo, todo en memoria.
const accionNavMock = (a: (typeof NAV.acciones)[number]) => ({ id: a.id, tipo: a.tipo, datos: a.datos, estado: a.estado, resultado: a.resultado ?? null, creadoEn: a.creadoEn, resueltaEn: a.resueltaEn });
const vencerNav = (usuarioId: string) => {
  for (const a of NAV.acciones) if (a.usuarioId === usuarioId && ["PENDIENTE", "EN_CURSO"].includes(a.estado) && Date.now() - new Date(a.creadoEn).getTime() > 180_000) Object.assign(a, { estado: "VENCIDA", resueltaEn: new Date().toISOString() });
};
function personaNav(ctx: Ctx) {
  soloEquipo(ctx);
  if (ctx.esServicio || ctx.jarvis || ctx.navegador || ctx.enNombreDe) throw new ErrorApi(403, "SIN_PERMISO", "Esto lo hace cada persona desde su sesión del portal");
}
function extensionNav(ctx: Ctx) {
  if (!ctx.navegador) throw new ErrorApi(403, "SIN_PERMISO", "Solo la extensión de Chrome vinculada");
}
async function vincularNavegadorMock(req: Request) {
  const b = await cuerpo<{ codigo?: unknown; nombre?: unknown }>(req);
  const codigo = typeof b.codigo === "string" ? b.codigo.trim().toUpperCase().replace(/\s+/g, "") : "";
  if (!/^[A-Z0-9]{4}-?[A-Z0-9]{4}$/.test(codigo)) throw new ErrorApi(422, "VALIDACION", "Revisa el código", undefined, [{ campo: "codigo", mensaje: "Son 8 letras y números, como ABCD-2345" }]);
  const normal = codigo.includes("-") ? codigo : `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
  const c = NAV.codigos[normal];
  delete NAV.codigos[normal];
  if (!c || c.vence < Date.now()) throw new ErrorApi(422, "VALIDACION", "Ese código no sirve", undefined, [{ campo: "codigo", mensaje: "Venció o ya se usó: genera uno nuevo en Jarvis → Conectores" }]);
  const llave = `nv_${crypto.randomUUID().replace(/-/g, "")}`;
  NAV.vinculos.push({ id: crypto.randomUUID(), usuarioId: c.usuarioId, llave, nombre: typeof b.nombre === "string" && b.nombre.trim() ? b.nombre.trim().slice(0, 80) : "Chrome", modo: "MANUAL", creadoEn: new Date().toISOString(), ultimoUso: null, revocado: false });
  return { llave, persona: E.usuarios.find((u) => u.id === c.usuarioId)?.nombre ?? "" };
}
ruta("POST", "/me/navegador/codigo", (ctx) => {
  personaNav(ctx);
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const codigo = Array.from({ length: 8 }, () => letras[Math.floor(Math.random() * letras.length)]).join("").replace(/^(.{4})/, "$1-");
  for (const [k, v] of Object.entries(NAV.codigos)) if (v.usuarioId === ctx.usuario.id) delete NAV.codigos[k];
  const vence = Date.now() + 10 * 60_000;
  NAV.codigos[codigo] = { usuarioId: ctx.usuario.id, vence };
  return { codigo, venceEn: new Date(vence).toISOString() };
});
ruta("GET", "/me/navegador", (ctx) => {
  soloEquipo(ctx);
  return {
    vinculos: NAV.vinculos.filter((v) => v.usuarioId === ctx.usuario.id && !v.revocado).map((v) => ({ id: v.id, nombre: v.nombre, modo: v.modo, creadoEn: v.creadoEn, ultimoUso: v.ultimoUso ? new Date(v.ultimoUso).toISOString() : null, conectado: !!v.ultimoUso && Date.now() - v.ultimoUso < 90_000 })),
    reglas: NAV.reglas, siemprePide: SIEMPRE_PIDE_PERMISO, prohibido: PROHIBIDO, puedeEditarReglas: !!ctx.usuario.esSuperUsuario,
  };
});
ruta("DELETE", "/me/navegador/vinculos/:id", (ctx, p) => {
  personaNav(ctx);
  const v = NAV.vinculos.find((x) => x.id === p.id && x.usuarioId === ctx.usuario.id && !x.revocado);
  if (!v) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese Chrome");
  v.revocado = true;
  for (const a of NAV.acciones) if (a.usuarioId === ctx.usuario.id && ["PENDIENTE", "EN_CURSO"].includes(a.estado)) Object.assign(a, { estado: "VENCIDA", resueltaEn: new Date().toISOString() });
  return null;
});
ruta("PUT", "/me/navegador/reglas", async (ctx, _p, _q, req) => {
  personaNav(ctx);
  if (!ctx.usuario.esSuperUsuario) throw new ErrorApi(403, "SIN_PERMISO", "Las reglas de sitios las pone un super usuario");
  const b = await cuerpo<{ dominio?: unknown; regla?: unknown }>(req);
  const dominio = typeof b.dominio === "string" ? b.dominio.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "") : "";
  const errores: { campo: string; mensaje: string }[] = [];
  if (!/^[a-z0-9.-]{3,253}$/.test(dominio) || !dominio.includes(".")) errores.push({ campo: "dominio", mensaje: "Escribe un dominio, como ejemplo.com" });
  if (b.regla !== "PERMITIR" && b.regla !== "BLOQUEAR") errores.push({ campo: "regla", mensaje: "Usa PERMITIR o BLOQUEAR" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  NAV.reglas = [...NAV.reglas.filter((r) => r.dominio !== dominio), { dominio, regla: b.regla as Regla["regla"] }].sort((a, c) => a.dominio.localeCompare(c.dominio));
  return { reglas: NAV.reglas };
});
ruta("DELETE", "/me/navegador/reglas/:dominio", (ctx, p) => {
  personaNav(ctx);
  if (!ctx.usuario.esSuperUsuario) throw new ErrorApi(403, "SIN_PERMISO", "Las reglas de sitios las pone un super usuario");
  NAV.reglas = NAV.reglas.filter((r) => r.dominio !== p.dominio.toLowerCase());
  return { reglas: NAV.reglas };
});
ruta("POST", "/me/navegador/acciones", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio || ctx.navegador) throw new ErrorApi(403, "SIN_PERMISO", "Lo pide Jarvis en un chat de la persona");
  const b = await cuerpo<{ tipo?: unknown; datos?: unknown }>(req);
  const v = validarAccionNavegador(b.tipo, b.datos, NAV.reglas);
  if (v.error) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "datos", mensaje: v.error }]);
  if (v.prohibida) throw new ErrorApi(403, "PROHIBIDO_EN_NAVEGADOR", "Jarvis no puede hacer eso en Chrome", v.prohibida);
  if (!NAV.vinculos.some((x) => x.usuarioId === ctx.usuario.id && !x.revocado && x.ultimoUso && Date.now() - x.ultimoUso < 90_000)) {
    throw new ErrorApi(409, "CHROME_DESCONECTADO", "Chrome no está conectado", "La persona tiene que abrir el panel de Jarvis en Chrome (y vincularlo una vez desde Jarvis → Conectores).");
  }
  vencerNav(ctx.usuario.id);
  const a = { id: crypto.randomUUID(), usuarioId: ctx.usuario.id, sesionId: ctx.jarvis?.sesionId ?? null, tipo: b.tipo as string, datos: (b.datos && typeof b.datos === "object" ? b.datos : {}) as Record<string, unknown>, estado: "PENDIENTE", resultado: null, creadoEn: new Date().toISOString(), resueltaEn: null };
  NAV.acciones.push(a);
  return { __status: 202, ...accionNavMock(a) };
});
ruta("GET", "/me/navegador/acciones/:id", (ctx, p) => {
  soloEquipo(ctx);
  const a = NAV.acciones.find((x) => x.id === p.id && x.usuarioId === ctx.usuario.id);
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa acción");
  return accionNavMock(a);
});
ruta("GET", "/navegador/config", (ctx) => {
  extensionNav(ctx);
  const v = NAV.vinculos.find((x) => x.id === ctx.navegador)!;
  return { persona: ctx.usuario.nombre, nombre: v.nombre, modo: v.modo, reglas: NAV.reglas, siemprePide: SIEMPRE_PIDE_PERMISO, prohibido: PROHIBIDO };
});
ruta("PATCH", "/navegador/config", async (ctx, _p, _q, req) => {
  extensionNav(ctx);
  const b = await cuerpo<{ modo?: unknown }>(req);
  if (!MODOS_NAVEGADOR.includes(b.modo as (typeof MODOS_NAVEGADOR)[number])) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "modo", mensaje: "Usa MANUAL, AUTO o SIN" }]);
  NAV.vinculos.find((x) => x.id === ctx.navegador)!.modo = b.modo as string;
  return { modo: b.modo };
});
ruta("GET", "/navegador/pendiente", (ctx) => {
  extensionNav(ctx);
  vencerNav(ctx.usuario.id);
  const a = NAV.acciones.find((x) => x.usuarioId === ctx.usuario.id && x.estado === "PENDIENTE");
  if (a) a.estado = "EN_CURSO";
  return { accion: a ? accionNavMock(a) : null };
});
ruta("POST", "/navegador/acciones/:id/resultado", async (ctx, p, _q, req) => {
  extensionNav(ctx);
  const b = await cuerpo<{ estado?: unknown; resultado?: unknown }>(req);
  if (!["HECHA", "RECHAZADA", "FALLIDA"].includes(b.estado as string)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "estado", mensaje: "Usa HECHA, RECHAZADA o FALLIDA" }]);
  const a = NAV.acciones.find((x) => x.id === p.id && x.usuarioId === ctx.usuario.id && x.estado === "EN_CURSO");
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa acción ya no está en curso");
  Object.assign(a, { estado: b.estado, resultado: b.resultado ?? null, resueltaEn: new Date().toISOString() });
  return null;
});

// ───────────────────────────── bóveda personal (9 nov). En la demo no hay Jarvis que la lea.

const bovedasAbiertasMock = new Map<string, number>();
function duena(ctx: Ctx) {
  soloEquipo(ctx);
  if (ctx.esServicio || ctx.enNombreDe) throw new ErrorApi(403, "SIN_PERMISO", "La bóveda es de cada persona");
}
function bovedaMock(ctx: Ctx) {
  const b = E.bovedas[ctx.usuario.id];
  if (!b) throw new ErrorApi(404, "SIN_BOVEDA", "Todavía no tienes bóveda", "Créala en Mi bóveda.");
  return b;
}
const bovedaVista = (ctx: Ctx): S<"BovedaPersonal"> => {
  const b = E.bovedas[ctx.usuario.id];
  return {
    configurada: !!b, sal: b?.sal ?? null, iteraciones: b?.iteraciones ?? null, llaveEnvuelta: b?.llaveEnvuelta ?? null,
    accesos: E.accesosBoveda.filter((a) => a.usuarioId === ctx.usuario.id).length, abierta: (bovedasAbiertasMock.get(ctx.usuario.id) ?? 0) > Date.now(),
  };
};
const accesoVista = (a: Estado["accesosBoveda"][number]): S<"AccesoBoveda"> => {
  const c = a.clienteId ? E.clientes.find((x) => x.id === a.clienteId) : undefined;
  return { id: a.id, nombre: a.nombre, usuario: a.usuario, url: a.url, cliente: c ? { id: c.id, nombre: c.nombre } : null, actualizadoEn: a.actualizadoEn };
};
function accesoMock(ctx: Ctx, id: string) {
  const a = E.accesosBoveda.find((x) => x.id === id && x.usuarioId === ctx.usuario.id);
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese acceso en tu bóveda");
  return a;
}
const textoOpcional = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
function clienteDeAcceso(ctx: Ctx, v: unknown) {
  if (v === undefined || v === null) return null;
  if (!veCliente(ctx, v as string)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "clienteId", mensaje: "Elige un cliente con el que trabajes" }]);
  return v as string;
}
const validar = (e: { campo: string; mensaje: string }[]) => {
  if (e.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, e);
};

ruta("GET", "/me/boveda", (ctx) => {
  duena(ctx);
  return bovedaVista(ctx);
});
ruta("POST", "/me/boveda", async (ctx, _p, _q, req) => {
  duena(ctx);
  const b = await cuerpo<Record<string, unknown>>(req);
  validar(validarBovedaGuardada(b));
  if (E.bovedas[ctx.usuario.id]) throw new ErrorApi(409, "YA_EXISTE", "Ya tienes una bóveda", "Si olvidaste tu clave, puedes borrarla y empezar de nuevo.");
  E.bovedas[ctx.usuario.id] = { sal: b.sal as string, iteraciones: b.iteraciones as number, llaveEnvuelta: b.llaveEnvuelta as string };
  return { __status: 201, ...bovedaVista(ctx) };
});
ruta("PUT", "/me/boveda", async (ctx, _p, _q, req) => {
  duena(ctx);
  const b = await cuerpo<Record<string, unknown>>(req);
  validar(validarBovedaGuardada(b));
  bovedaMock(ctx);
  E.bovedas[ctx.usuario.id] = { sal: b.sal as string, iteraciones: b.iteraciones as number, llaveEnvuelta: b.llaveEnvuelta as string };
  return bovedaVista(ctx);
});
ruta("POST", "/me/boveda/borrar", async (ctx, _p, _q, req) => {
  duena(ctx);
  const b = await cuerpo<{ confirmacion?: unknown }>(req);
  if (b.confirmacion !== "BORRAR") validar([{ campo: "confirmacion", mensaje: "Escribe BORRAR para confirmar" }]);
  bovedaMock(ctx);
  delete E.bovedas[ctx.usuario.id];
  E.accesosBoveda = E.accesosBoveda.filter((a) => a.usuarioId !== ctx.usuario.id);
  bovedasAbiertasMock.delete(ctx.usuario.id);
  return null;
});
const registrarUsoBovedaMock = (
  ctx: Ctx,
  d: { accesoId?: string | null; accesoNombre?: string | null; accion: string; origen?: "PORTAL" | "JARVIS"; sesionJarvisId?: string | null },
) => {
  E.usoBoveda.unshift({
    id: nuevoId(47),
    usuarioId: ctx.usuario.id,
    accesoId: d.accesoId ?? null,
    accesoNombre: d.accesoNombre ?? null,
    accion: d.accion,
    origen: d.origen ?? "PORTAL",
    sesionJarvisId: d.sesionJarvisId ?? null,
    creadoEn: new Date().toISOString(),
  });
};

ruta("POST", "/me/boveda/sesion", async (ctx, _p, _q, req) => {
  duena(ctx);
  bovedaMock(ctx);
  const b = await cuerpo<{ llave?: unknown }>(req);
  if (!(typeof b.llave === "string" && /^[A-Za-z0-9_-]{43}$/.test(b.llave))) validar([{ campo: "llave", mensaje: "Llave inválida" }]);
  bovedasAbiertasMock.set(ctx.usuario.id, Date.now() + 30 * 60_000);
  registrarUsoBovedaMock(ctx, { accion: "ABRIR_SESION_JARVIS" });
  return null;
});
ruta("DELETE", "/me/boveda/sesion", (ctx) => {
  duena(ctx);
  if (bovedasAbiertasMock.delete(ctx.usuario.id)) registrarUsoBovedaMock(ctx, { accion: "CERRAR_SESION_JARVIS" });
  return null;
});
ruta("GET", "/me/boveda/historial", (ctx) => {
  duena(ctx);
  return {
    datos: E.usoBoveda
      .filter((x) => x.usuarioId === ctx.usuario.id)
      .slice(0, 50)
      .map(({ usuarioId: _u, ...rest }) => rest),
  };
});
ruta("GET", "/me/boveda/accesos", (ctx, _p, q) => {
  duena(ctx);
  bovedaMock(ctx);
  const texto = (q.get("q") ?? "").trim().toLowerCase();
  const cliente = q.get("clienteId");
  return {
    datos: E.accesosBoveda.filter((a) => a.usuarioId === ctx.usuario.id && (!cliente || a.clienteId === cliente)).map(accesoVista)
      .filter((a) => !texto || [a.nombre, a.usuario ?? "", a.url ?? "", a.cliente?.nombre ?? ""].some((x) => x.toLowerCase().includes(texto)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
  };
});
ruta("POST", "/me/boveda/accesos", async (ctx, _p, _q, req) => {
  duena(ctx);
  bovedaMock(ctx);
  const b = await cuerpo<Record<string, unknown>>(req);
  validar(validarAccesoBoveda(b));
  const a = { id: nuevoId(46), usuarioId: ctx.usuario.id, clienteId: clienteDeAcceso(ctx, b.clienteId), nombre: (b.nombre as string).trim(), usuario: textoOpcional(b.usuario), url: textoOpcional(b.url), secretoCifrado: b.secretoCifrado as string, actualizadoEn: new Date().toISOString() };
  E.accesosBoveda.push(a);
  registrarUsoBovedaMock(ctx, { accesoId: a.id, accesoNombre: a.nombre, accion: "CREAR_ACCESO" });
  return { __status: 201, ...accesoVista(a) };
});
ruta("GET", "/me/boveda/accesos/:id", (ctx, p) => {
  duena(ctx);
  const a = accesoMock(ctx, p.id);
  registrarUsoBovedaMock(ctx, { accesoId: a.id, accesoNombre: a.nombre, accion: "VER_SECRETO" });
  return { ...accesoVista(a), secretoCifrado: a.secretoCifrado };
});
ruta("PATCH", "/me/boveda/accesos/:id", async (ctx, p, _q, req) => {
  duena(ctx);
  const a = accesoMock(ctx, p.id);
  const b = await cuerpo<Record<string, unknown>>(req);
  validar(validarAccesoBoveda(b, true));
  if (typeof b.nombre === "string") a.nombre = b.nombre.trim();
  if (b.usuario !== undefined) a.usuario = textoOpcional(b.usuario);
  if (b.url !== undefined) a.url = textoOpcional(b.url);
  if (b.clienteId !== undefined) a.clienteId = clienteDeAcceso(ctx, b.clienteId);
  if (typeof b.secretoCifrado === "string") a.secretoCifrado = b.secretoCifrado;
  a.actualizadoEn = new Date().toISOString();
  registrarUsoBovedaMock(ctx, { accesoId: a.id, accesoNombre: a.nombre, accion: "EDITAR_ACCESO" });
  return accesoVista(a);
});
ruta("DELETE", "/me/boveda/accesos/:id", (ctx, p) => {
  duena(ctx);
  const a = accesoMock(ctx, p.id);
  E.accesosBoveda = E.accesosBoveda.filter((x) => x !== a);
  registrarUsoBovedaMock(ctx, { accesoId: null, accesoNombre: a.nombre, accion: "BORRAR_ACCESO" });
  return null;
});
ruta("GET", "/me/boveda/accesos/:id/secreto", (ctx) => {
  duena(ctx);
  throw new ErrorApi(403, "SIN_PERMISO", "Tú ves tus contraseñas en tu bóveda, en el portal");
});

// ───────────────────────────── conversaciones guardadas (6 nov)

const conversacionVistaMock = (id: string, x: Estado["sesionesJarvis"][string]) => ({
  id, titulo: x.titulo ?? "Conversación", creadaEn: x.creadoEn ?? new Date().toISOString(), ultimoUso: x.ultimoUso ?? x.creadoEn ?? new Date().toISOString(), mensajes: x.mensajes?.length ?? 0,
  ultimaPersona: persona(x.usuarioId)?.nombre ?? null,
});
/** 6 nov: las conversaciones son del área (como el bot). */
function miConversacion(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const x = E.sesionesJarvis[id];
  if (!x?.botId) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa conversación");
  const bot = botDeMiArea(ctx, x.botId);
  const mios = espaciosMock(ctx);
  if (![espacioDeBot(bot), ...(bot.prestamos ?? []).map((y) => y.espacio)].some((e) => mios.includes(e) && chatVisible(bot, e, x.espacio))) {
    throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa conversación");
  }
  return x;
}
ruta("GET", "/jarvis/bots/:id/conversaciones", (ctx, p, q) => {
  const bot = botDeMiArea(ctx, p.id);
  const espacio = espacioDeUso(ctx, bot, q.get("area"))!;
  const datos = Object.entries(E.sesionesJarvis)
    .filter(([id, x]) => x.botId === bot.id && !x.archivada && !esSesionConfiguracion(id) && (x.mensajes?.length ?? 0) > 0 && chatVisible(bot, espacio, x.espacio))
    .map(([id, x]) => conversacionVistaMock(id, x))
    .sort((a, b) => b.ultimoUso.localeCompare(a.ultimoUso));
  return { datos };
});
ruta("GET", "/jarvis/conversaciones/:sesion", (ctx, p) => {
  const x = miConversacion(ctx, p.sesion);
  return { ...conversacionVistaMock(p.sesion, x), datos: (x.mensajes ?? []).map((m) => ({ ...m, autor: m.autor ?? null })) };
});
ruta("PATCH", "/jarvis/conversaciones/:sesion", async (ctx, p, _q, req) => {
  const x = miConversacion(ctx, p.sesion);
  const b = await cuerpo<{ titulo?: unknown }>(req);
  const titulo = typeof b.titulo === "string" ? b.titulo.trim() : "";
  if (!titulo || titulo.length > 120) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "titulo", mensaje: "Ponle un nombre (hasta 120 caracteres)" }]);
  x.titulo = titulo;
  return conversacionVistaMock(p.sesion, x);
});
ruta("DELETE", "/jarvis/conversaciones/:sesion", (ctx, p) => {
  miConversacion(ctx, p.sesion).archivada = true;
  return null;
});

// ───────────────────────────────────────────── accesos del equipo (2 nov)

function accesoPersonaVista(ctx: Ctx, u: D.UsuarioDemo, origen: "ASIGNADO" | "AM" | "RESPONSABLE"): S<"AccesoPersona"> {
  return { persona: equipoVista(u), origen, puedeQuitar: origen === "ASIGNADO" && !ctx.esServicio && puedeAsignar(ctx.usuario, u) };
}
/** Valida a quién se asigna: del equipo y que quien asigna pueda (nivel ADMIN o lead de su área). */
async function personaAsignable(ctx: Ctx, req: Request, nivel: "CUENTA" | "PROYECTO") {
  soloEquipo(ctx);
  const b = await cuerpo<{ usuarioId?: unknown }>(req);
  const u = E.usuarios.find((x) => x.id === b.usuarioId && x.tipo === "EQUIPO");
  if (!u) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "usuarioId", mensaje: "Elige a alguien del equipo" }]);
  if (ctx.esServicio || !puedeAsignar(ctx.usuario, u)) throw new ErrorApi(403, "SIN_PERMISO", "Solo el ADMIN o el lead del área de esa persona la puede asignar");
  if (nivel === "CUENTA" && nivelDe(u) !== "CUENTA") throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "usuarioId", mensaje: "Las cuentas se asignan a gente de nivel por cuenta (CRM o Comercial); el resto va a los proyectos" }]);
  return u;
}

ruta("GET", "/clientes/:id/accesos", (ctx, p) => {
  soloEquipo(ctx);
  const c = accesoCliente(ctx, p.id, true);
  const am = E.usuarios.find((u) => u.id === amDe(c));
  const datos = [
    ...(am ? [accesoPersonaVista(ctx, am, "AM")] : []),
    ...E.accesosCuenta.filter((a) => a.clienteId === c.id && a.usuarioId !== am?.id).map((a) => accesoPersonaVista(ctx, E.usuarios.find((u) => u.id === a.usuarioId)!, "ASIGNADO")),
  ];
  return { datos, puedeAsignar: !ctx.esServicio && (permisosDe(ctx.usuario).includes("ASIGNAR_ACCESOS") || (!!ctx.usuario.esLead && nivelDe(ctx.usuario) === "CUENTA")) };
});

ruta("POST", "/clientes/:id/accesos", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const c = accesoCliente(ctx, p.id, true);
  const u = await personaAsignable(ctx, req, "CUENTA");
  if (!E.accesosCuenta.some((a) => a.clienteId === c.id && a.usuarioId === u.id)) E.accesosCuenta.push({ usuarioId: u.id, clienteId: c.id, asignadoPorId: ctx.usuario.id });
  return { __status: 201, ...accesoPersonaVista(ctx, u, amDe(c) === u.id ? "AM" : "ASIGNADO") };
});

ruta("DELETE", "/clientes/:id/accesos/:usuario", (ctx, p) => {
  soloEquipo(ctx);
  const c = accesoCliente(ctx, p.id, true);
  const a = E.accesosCuenta.find((x) => x.clienteId === c.id && x.usuarioId === p.usuario);
  if (!a) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa persona no tiene acceso asignado a la cuenta");
  if (ctx.esServicio || !puedeAsignar(ctx.usuario, E.usuarios.find((u) => u.id === a.usuarioId)!)) throw new ErrorApi(403, "SIN_PERMISO", "Solo el ADMIN o el lead del área de esa persona le puede quitar el acceso");
  E.accesosCuenta = E.accesosCuenta.filter((x) => x !== a);
  return null;
});

// ───────────────────────────── pedir acceso (24 nov; igual que el backend real)

type PedidoAccesoDemo = Estado["solicitudesAcceso"][number];
const pedidoAccesoVista = (s: PedidoAccesoDemo): S<"SolicitudAcceso"> => {
  const u = E.usuarios.find((x) => x.id === s.usuarioId);
  return {
    id: s.id, persona: { id: s.usuarioId, nombre: u?.nombre ?? "", area: u?.area ?? null }, tipo: s.tipo, clienteId: s.clienteId, tableroId: s.tableroId,
    nombre: s.clienteId ? E.clientes.find((c) => c.id === s.clienteId)?.nombre ?? "" : s.tableroNombre ?? "",
    rol: s.rol, nota: s.nota, estado: s.estado, motivo: s.motivo, resueltaPor: E.usuarios.find((x) => x.id === s.resueltaPorId)?.nombre ?? null, resueltaEn: s.resueltaEn, creadoEn: s.creadoEn,
  };
};
const SIN_PEDIDO = () => new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese pedido");
const yoTableroDeMock = (u: D.UsuarioDemo): Yo => ({ empleadoId: u.inooworkEmpleadoId ?? null, esAdmin: nivelDe(u) === "ADMIN", usuarioId: u.id, nombre: u.nombre });

async function accesosDePersonaMock(u: D.UsuarioDemo): Promise<S<"AccesosPersona">> {
  const a = alcanceDe(u);
  const yoT = yoTableroDeMock(u);
  let tableros: Awaited<ReturnType<typeof TABLEROS.dePersona>> = [];
  let inooworkResponde = true;
  try {
    tableros = await TABLEROS.dePersona(yoT);
  } catch {
    inooworkResponde = false;
  }
  const deTableros = agruparTablerosPorCliente(tableros.filter((t) => t.cliente).map((t) => ({ ...t, cliente: t.cliente! })), E.clientes);
  const marcas = [...E.clientes].sort((x, y) => x.nombre.localeCompare(y.nombre, "es")).flatMap((c) => {
    const motivo = motivoMarca({
      todo: a.todo, am: amDe(c) === u.id && a.cuentas.has(c.id), cuenta: a.cuentas.has(c.id), marca: E.accesosMarca.some((m) => m.usuarioId === u.id && m.clienteId === c.id),
      proyecto: E.servicios.some((x) => x.clienteId === c.id && a.proyectos.has(x.id)), tablero: deTableros.has(c.id),
    });
    return motivo ? [{ clienteId: c.id, nombre: c.nombre, motivo, puedeQuitar: motivo === "MARCA" || (motivo === "CUENTA" && amDe(c) !== u.id) }] : [];
  });
  return {
    persona: { id: u.id, nombre: u.nombre, area: u.area ?? null, nivel: a.nivel },
    puedePedir: a.nivel !== "ADMIN", sinFichaInooWork: !yoT.empleadoId, inooworkResponde, marcas, tableros,
    solicitudes: E.solicitudesAcceso.filter((s) => s.usuarioId === u.id).sort((x, y) => y.creadoEn.localeCompare(x.creadoEn)).slice(0, 50).map(pedidoAccesoVista),
  };
}
const personaDelEquipo = (id: string) => {
  const u = E.usuarios.find((x) => x.id === id && x.tipo === "EQUIPO");
  if (!u) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  return u;
};

ruta("GET", "/me/accesos", async (ctx) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Es de una persona del equipo");
  return accesosDePersonaMock(ctx.usuario);
});

ruta("GET", "/me/accesos/catalogo", async (ctx) => {
  soloEquipo(ctx);
  let tableros: Awaited<ReturnType<typeof TABLEROS.catalogo>> = [];
  let inooworkResponde = true;
  try {
    tableros = await TABLEROS.catalogo();
  } catch {
    inooworkResponde = false;
  }
  return { marcas: [...E.clientes].sort((x, y) => x.nombre.localeCompare(y.nombre, "es")).map((c) => ({ id: c.id, nombre: c.nombre })), tableros, inooworkResponde };
});

ruta("POST", "/me/solicitudes-acceso", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Es de una persona del equipo");
  const l = leerSolicitud(await req.json().catch(() => ({})));
  if (!l.ok) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, l.errores);
  const { pedidos, rol, nota } = l.valor;
  const mios = await accesosDePersonaMock(ctx.usuario);
  if (!mios.puedePedir) throw new ErrorApi(409, "YA_VE_TODO", "Con tu nivel ya ves todas las marcas y tableros");
  const conTableros = pedidos.some((x) => x.tipo === "TABLERO");
  if (conTableros && mios.sinFichaInooWork) throw new ErrorApi(409, "SIN_FICHA_INOOWORK", "Necesitas tu ficha de InooWork para entrar a los tableros: pídesela a RR. HH.");
  const catalogo = conTableros ? new Map((await TABLEROS.catalogo()).map((t) => [t.id, t])) : new Map<string, never>();
  const errores: { campo: string; mensaje: string }[] = [];
  pedidos.forEach((x, i) => {
    if (x.tipo === "MARCA") {
      const c = E.clientes.find((y) => y.id === x.clienteId);
      if (!c) errores.push({ campo: `pedidos[${i}]`, mensaje: "Esa marca no existe" });
      else if (mios.marcas.some((m) => m.clienteId === c.id)) errores.push({ campo: `pedidos[${i}]`, mensaje: `Ya ves ${c.nombre}` });
    } else if (!catalogo.has(x.tableroId)) errores.push({ campo: `pedidos[${i}]`, mensaje: "Ese tablero no existe o es privado" });
    else if (mios.tableros.some((t) => t.id === x.tableroId)) errores.push({ campo: `pedidos[${i}]`, mensaje: `Ya estás en ${catalogo.get(x.tableroId)!.nombre}` });
  });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const datos = pedidos.map((x) => {
    const ya = E.solicitudesAcceso.find((s) => s.usuarioId === ctx.usuario.id && s.estado === "PENDIENTE" && (x.tipo === "MARCA" ? s.clienteId === x.clienteId : s.tableroId === x.tableroId));
    if (ya) return ya;
    const t = x.tipo === "TABLERO" ? catalogo.get(x.tableroId)! : null;
    const s: PedidoAccesoDemo = {
      id: crypto.randomUUID(), usuarioId: ctx.usuario.id, tipo: x.tipo, clienteId: x.tipo === "MARCA" ? x.clienteId : null, tableroId: t?.id ?? null, tableroNombre: t?.nombre ?? null,
      rol, nota, estado: "PENDIENTE", motivo: null, resueltaPorId: null, resueltaEn: null, creadoEn: new Date().toISOString(),
    };
    E.solicitudesAcceso.push(s);
    return s;
  }).map(pedidoAccesoVista);
  const lista = datos.map((d) => d.nombre).join(", ");
  for (const destino of E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false && u.id !== ctx.usuario.id && puedeAsignar(u, ctx.usuario))) {
    E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId: destino.id, titulo: `${TITULO_SOLICITUD_NUEVA}: ${ctx.usuario.nombre}`, cuerpo: `Pide ${lista}`, enlace: "/equipo/accesos", creadoEn: new Date().toISOString() });
  }
  return { __status: 201, datos };
});

ruta("DELETE", "/me/solicitudes-acceso/:id", (ctx, p) => {
  soloEquipo(ctx);
  const s = E.solicitudesAcceso.find((x) => x.id === p.id && x.usuarioId === ctx.usuario.id && x.estado === "PENDIENTE");
  if (!s) throw SIN_PEDIDO();
  E.solicitudesAcceso = E.solicitudesAcceso.filter((x) => x !== s);
  return null;
});

ruta("GET", "/panel/solicitudes-acceso", (ctx, _p, q) => {
  soloEquipo(ctx);
  if (!ctx.esServicio && !permisosDe(ctx.usuario).includes("ASIGNAR_ACCESOS") && !areasQueLidera(ctx.usuario).length) throw new ErrorApi(403, "SIN_PERMISO", "Los pedidos de acceso los ve quien asigna accesos o un lead");
  const todas = q.get("estado") === "TODAS";
  return {
    datos: E.solicitudesAcceso
      .filter((s) => (todas || s.estado === "PENDIENTE") && (ctx.esServicio || puedeAsignar(ctx.usuario, E.usuarios.find((u) => u.id === s.usuarioId) ?? { area: null, tipo: "EQUIPO" })))
      .sort((x, y) => y.creadoEn.localeCompare(x.creadoEn)).slice(0, 300).map(pedidoAccesoVista),
  };
});

function pedidoParaResolver(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const s = E.solicitudesAcceso.find((x) => x.id === id);
  if (!s) throw SIN_PEDIDO();
  const u = E.usuarios.find((x) => x.id === s.usuarioId)!;
  if (ctx.esServicio || !puedeAsignar(ctx.usuario, u)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien asigna accesos o el lead del área de esa persona lo resuelve");
  if (s.estado !== "PENDIENTE") throw new ErrorApi(409, "YA_RESUELTA", s.estado === "APROBADA" ? "Ese pedido ya se aprobó" : "Ese pedido ya se rechazó");
  return { s, u };
}
function cerrarPedido(ctx: Ctx, s: PedidoAccesoDemo, estado: "APROBADA" | "RECHAZADA", motivo: string | null) {
  Object.assign(s, { estado, motivo, resueltaPorId: ctx.usuario.id, resueltaEn: new Date().toISOString() });
  const v = pedidoAccesoVista(s);
  E.avisosEquipo.push({
    id: crypto.randomUUID(), usuarioId: s.usuarioId, titulo: `${TITULO_SOLICITUD_RESUELTA}: ${estado === "APROBADA" ? "aprobado" : "rechazado"}`,
    cuerpo: estado === "APROBADA" ? `Ya ves ${v.nombre}.` : `No se aprobó ${v.nombre}.${motivo ? ` ${motivo}` : ""}`, enlace: "/equipo/mis-accesos", creadoEn: new Date().toISOString(),
  });
  return v;
}

ruta("POST", "/panel/solicitudes-acceso/:id/aprobar", async (ctx, p) => {
  const { s, u } = pedidoParaResolver(ctx, p.id);
  const nivel = nivelDe(u);
  if (s.tipo === "MARCA") {
    const lista = nivel === "CUENTA" ? E.accesosCuenta : nivel === "PROYECTO" ? E.accesosMarca : null;
    if (lista && !lista.some((x) => x.usuarioId === u.id && x.clienteId === s.clienteId)) lista.push({ usuarioId: u.id, clienteId: s.clienteId!, asignadoPorId: ctx.usuario.id });
    // 24 nov: también entra a los tableros abiertos de esa marca (igual que el backend real).
    const cli = E.clientes.find((c) => c.id === s.clienteId);
    if (nivel !== "ADMIN" && u.inooworkEmpleadoId && cli && !esClienteInterno(cli.nombre)) {
      const ya = new Set((await TABLEROS.dePersona(yoTableroDeMock(u))).map((t) => t.id));
      for (const t of (await TABLEROS.catalogo()).filter((t) => t.cliente && claveCliente(t.cliente) === claveCliente(cli.nombre) && !ya.has(t.id))) {
        await TABLEROS.agregarMiembros(t.id, { empleadoId: null, esAdmin: true, usuarioId: ctx.usuario.id, nombre: ctx.usuario.nombre }, [{ id: u.inooworkEmpleadoId, nombre: u.nombre }], "EDITOR");
      }
    }
  } else {
    if (!u.inooworkEmpleadoId) throw new ErrorApi(409, "SIN_FICHA_INOOWORK", `${u.nombre} no tiene ficha en InooWork: sin ella no entra a los tableros`);
    await TABLEROS.agregarMiembros(s.tableroId!, { empleadoId: null, esAdmin: true, usuarioId: ctx.usuario.id, nombre: ctx.usuario.nombre }, [{ id: u.inooworkEmpleadoId, nombre: u.nombre }], "EDITOR");
  }
  return cerrarPedido(ctx, s, "APROBADA", null);
});

ruta("POST", "/panel/solicitudes-acceso/:id/rechazar", async (ctx, p, _q, req) => {
  const { s } = pedidoParaResolver(ctx, p.id);
  const b = ((await req.json().catch(() => ({}))) ?? {}) as { motivo?: unknown };
  if (b.motivo !== undefined && b.motivo !== null && (typeof b.motivo !== "string" || b.motivo.length > 500)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "motivo", mensaje: "Hasta 500 caracteres" }]);
  return cerrarPedido(ctx, s, "RECHAZADA", typeof b.motivo === "string" ? b.motivo.trim() || null : null);
});

ruta("GET", "/panel/personas/:id/accesos", async (ctx, p) => {
  soloEquipo(ctx);
  const u = personaDelEquipo(p.id);
  if (!ctx.esServicio && u.id !== ctx.usuario.id && !puedeAsignar(ctx.usuario, u)) throw new ErrorApi(403, "SIN_PERMISO", "Lo ve quien asigna accesos o el lead de su área");
  return accesosDePersonaMock(u);
});

ruta("DELETE", "/panel/personas/:id/marcas/:cliente", (ctx, p) => {
  soloEquipo(ctx);
  const u = personaDelEquipo(p.id);
  if (ctx.esServicio || !puedeAsignar(ctx.usuario, u)) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien asigna accesos o el lead de su área");
  const antes = E.accesosMarca.length + E.accesosCuenta.length;
  E.accesosMarca = E.accesosMarca.filter((x) => !(x.usuarioId === u.id && x.clienteId === p.cliente));
  E.accesosCuenta = E.accesosCuenta.filter((x) => !(x.usuarioId === u.id && x.clienteId === p.cliente));
  if (E.accesosMarca.length + E.accesosCuenta.length === antes) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa marca no está asignada a mano a esta persona");
  return null;
});

ruta("GET", "/clientes/:id/marca", async (ctx, p) => {
  soloEquipo(ctx);
  const deTableros = await tablerosPorClienteMock(ctx);
  const c = deTableros.has(p.id) ? E.clientes.find((x) => x.id === p.id)! : accesoCliente(ctx, p.id);
  const f = fichaDe(c.id);
  const mio = deMisProyectos(ctx);
  return {
    clienteId: c.id, nombre: c.nombre, mensajeCentral: f.marca.mensajeCentral ?? null, campanaActual: f.marca.campanaActual ?? null, descripcion: f.marca.descripcion ?? null,
    tono: f.tono.etiquetas ?? [], publico: f.publico.descripcion ?? null,
    proyectos: ordenados(serviciosDe(c.id).filter((x) => mio(x.id, c.id))).map((x) => ({ servicioContratadoId: x.id, titulo: tituloDe(x) })),
    tableros: deTableros.get(c.id) ?? [],
  } satisfies S<"PerfilMarca">;
});

ruta("GET", "/servicios-contratados/:id/miembros", (ctx, p) => {
  soloEquipo(ctx);
  const sc = buscarServicio(ctx, p.id);
  const responsable = E.usuarios.find((u) => u.id === sc.responsableId);
  const datos = [
    ...(responsable ? [accesoPersonaVista(ctx, responsable, "RESPONSABLE")] : []),
    ...E.miembrosProyecto.filter((m) => m.servicioContratadoId === sc.id && m.usuarioId !== responsable?.id).map((m) => accesoPersonaVista(ctx, E.usuarios.find((u) => u.id === m.usuarioId)!, "ASIGNADO")),
  ];
  return { datos, puedeAsignar: !ctx.esServicio && (permisosDe(ctx.usuario).includes("ASIGNAR_ACCESOS") || !!ctx.usuario.esLead) };
});

ruta("POST", "/servicios-contratados/:id/miembros", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const sc = buscarServicio(ctx, p.id);
  const u = await personaAsignable(ctx, req, "PROYECTO");
  if (!E.miembrosProyecto.some((m) => m.servicioContratadoId === sc.id && m.usuarioId === u.id)) E.miembrosProyecto.push({ usuarioId: u.id, servicioContratadoId: sc.id, asignadoPorId: ctx.usuario.id });
  return { __status: 201, ...accesoPersonaVista(ctx, u, sc.responsableId === u.id ? "RESPONSABLE" : "ASIGNADO") };
});

ruta("DELETE", "/servicios-contratados/:id/miembros/:usuario", (ctx, p) => {
  soloEquipo(ctx);
  const sc = buscarServicio(ctx, p.id);
  const m = E.miembrosProyecto.find((x) => x.servicioContratadoId === sc.id && x.usuarioId === p.usuario);
  if (!m) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa persona no está asignada al proyecto");
  if (ctx.esServicio || !puedeAsignar(ctx.usuario, E.usuarios.find((u) => u.id === m.usuarioId)!)) throw new ErrorApi(403, "SIN_PERMISO", "Solo el ADMIN o el lead del área de esa persona la puede quitar");
  E.miembrosProyecto = E.miembrosProyecto.filter((x) => x !== m);
  return null;
});

// ───────────────────────────────────────────── calendario del colaborador (2 nov 2026)

type EventoAgenda = S<"EventoAgenda">;
const base = (x: Pick<EventoAgenda, "id" | "tipo" | "titulo" | "fecha">): EventoAgenda => ({
  horaInicio: null, horaFin: null, detalle: null, enlace: null, hecho: false, vencido: false, origen: "PORTAL", eventoId: null, editable: false, notas: null, invitados: [], ...x,
});

function eventoPropioVista(ctx: Ctx, e: D.EventoAgendaDemo): EventoAgenda {
  return {
    ...base({ id: `evento-${e.id}`, tipo: e.tipo, titulo: e.titulo, fecha: e.fecha }),
    horaInicio: e.horaInicio, horaFin: e.horaFin, hecho: e.hecho, eventoId: e.id, editable: e.creadoPorId === ctx.usuario.id, notas: e.notas,
    invitados: [e.creadoPorId, ...e.invitadosIds].filter((id) => id !== ctx.usuario.id).map((id) => persona(id)!).filter(Boolean),
  };
}

/** 18 nov: Calendar real es una conexión personal (en la demo, una de ejemplo). */
function conexionGoogle(usuarioId: string): S<"ConexionGoogle"> {
  const r = E.conexiones[llaveConexion(usuarioId, "google-calendar")];
  if (r) return { conectado: true, correo: r.cuenta, conectadoEn: r.creadoEn, simulada: false, real: true };
  const c = E.googleCalendar[usuarioId];
  return { conectado: !!c, correo: c?.correo ?? null, conectadoEn: c?.conectadoEn ?? null, simulada: true, real: true };
}

// ───────────────────────────── calendario del equipo (26 nov): sin Google, tres eventos de muestra en el rango
const CALS_DEMO = { WEB: { id: "web@demo", nombre: "WEB", color: "#0b8043" }, PRINCIPAL: { id: "planning@inoo.pe", nombre: "planning@inoo.pe", color: "#7986cb" }, AV: { id: "audiovisual@demo", nombre: "SESIONES AUDIOVISUALES", color: "#f4511e" } };
function eventosEquipoDemo(desde: string, hasta: string): EventoGoogle[] {
  const correo = (n: number) => E.usuarios.find((u) => u.id === D.uid(1, n))?.email.toLowerCase() ?? "";
  const dia = (n: number) => { const d = new Date(`${desde}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); const f = d.toISOString().slice(0, 10); return f <= hasta ? f : desde; };
  const base = { enlace: null, meet: null, creador: "planning@inoo.pe", notas: null };
  return [
    { ...base, clave: "web@demo|ev1", calendario: CALS_DEMO.WEB, titulo: "Web_CasaOliva_Presentación", fecha: desde, horaInicio: "10:00", horaFin: "11:00", invitados: [correo(3), correo(1)] },
    { ...base, clave: "planning@inoo.pe|ev2", calendario: CALS_DEMO.PRINCIPAL, titulo: "Reunión semanal de balance", fecha: dia(1), horaInicio: "16:00", horaFin: "17:00", invitados: [correo(6), correo(3), correo(1)] },
    { ...base, clave: "audiovisual@demo|ev3", calendario: CALS_DEMO.AV, titulo: "Sesión de fotos", fecha: dia(2), horaInicio: null, horaFin: null, invitados: [] },
  ];
}
function contextoCalendarioMock(): Contexto {
  const equipo = E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false).map((u) => ({ id: u.id, nombre: u.nombre, email: u.email }));
  const clientes = E.clientes.map((c) => ({ id: c.id, nombre: c.nombre }));
  const dominios = new Map<string, string>();
  for (const m of E.miembros) {
    const d = dominioDe(E.usuarios.find((u) => u.id === m.usuarioId)?.email ?? "");
    if (dominioUtil(d)) dominios.set(d, m.clienteId);
  }
  for (const [d, id] of Object.entries(E.dominiosCliente)) dominios.set(d, id);
  return { equipo, clientes, dominios };
}
function eventosEquipoMock(desde: string, hasta: string) {
  const cx = contextoCalendarioMock();
  return eventosEquipoDemo(desde, hasta).map((g) => {
    const s = E.eventosEquipo[g.clave];
    const menciones = (s?.mencionIds ?? []).map((id) => cx.equipo.find((p) => p.id === id)).filter(Boolean).map((p) => ({ id: p!.id, nombre: p!.nombre }));
    return { g, i: infoEvento(g, cx, s && { ...s, menciones }) };
  });
}
ruta("GET", "/equipo/calendario", (ctx, _p, q) => {
  soloEquipo(ctx);
  const desde = q.get("desde");
  const hasta = q.get("hasta");
  const errores = validarRango(desde, hasta);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  return { conectado: true, calendarios: Object.values(CALS_DEMO).map((c) => ({ nombre: c.nombre, color: c.color })), eventos: ordenarAgenda(eventosEquipoMock(desde!, hasta!).map((x) => comoAgenda(x.g, x.i) as S<"EventoAgenda">)) };
});
ruta("PATCH", "/equipo/calendario/eventos/:clave", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  if (!claveValida(p.clave)) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese evento");
  const b = (await cuerpo<{ responsableId?: string | null; clienteId?: string | null; mencionIds?: string[]; titulo?: unknown; fecha?: unknown }>(req)) ?? {};
  const esId = (x: unknown) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x);
  const errores = validarCambioEvento(b, esId);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const delEquipo = (id: string) => E.usuarios.some((u) => u.id === id && u.tipo === "EQUIPO");
  if (b.responsableId && !delEquipo(b.responsableId)) errores.push({ campo: "responsableId", mensaje: "Elige a alguien del equipo" });
  if (b.clienteId && !E.clientes.some((c) => c.id === b.clienteId)) errores.push({ campo: "clienteId", mensaje: "Elige un cliente" });
  if (b.mencionIds?.some((id) => !delEquipo(id))) errores.push({ campo: "mencionIds", mensaje: "Solo personas del equipo" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const s = (E.eventosEquipo[p.clave] ??= { responsableId: null, clienteId: null, sinResponsable: false, sinCliente: false, mencionIds: [] });
  const titulo = typeof b.titulo === "string" && b.titulo.trim() ? b.titulo.trim().slice(0, 120) : "un evento";
  const avisar = (usuarioId: string, t: string) => E.avisosEquipo.push({ id: crypto.randomUUID(), usuarioId, titulo: t, cuerpo: titulo, enlace: "/equipo/calendario?equipo=1", creadoEn: new Date().toISOString() });
  if (b.responsableId !== undefined) {
    if (b.responsableId && b.responsableId !== s.responsableId && b.responsableId !== ctx.usuario.id) avisar(b.responsableId, `${ctx.usuario.nombre} te puso a cargo de un evento del calendario`);
    s.responsableId = b.responsableId;
    s.sinResponsable = b.responsableId === null;
  }
  if (b.clienteId !== undefined) {
    s.clienteId = b.clienteId;
    s.sinCliente = b.clienteId === null;
    const ev = eventosEquipoDemo("2026-10-05", "2026-10-11").find((x) => x.clave === p.clave);
    const ds = ev ? dominiosDeEmpresa(ev) : [];
    if (b.clienteId && ds.length === 1) E.dominiosCliente[ds[0]] = b.clienteId;
  }
  if (b.mencionIds) {
    const nuevos = [...new Set(b.mencionIds)];
    for (const id of nuevos) if (!s.mencionIds.includes(id) && id !== ctx.usuario.id) avisar(id, `${ctx.usuario.nombre} te mencionó en el calendario del equipo`);
    s.mencionIds = nuevos;
  }
  return null;
});

ruta("GET", "/me/agenda", async (ctx, _p, q) => {
  soloEquipo(ctx);
  const desde = q.get("desde");
  const hasta = q.get("hasta");
  const errores = validarRango(desde, hasta);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const enRango = (f: string) => f >= desde! && f <= hasta!;
  const otro = q.get("usuarioId") && q.get("usuarioId") !== ctx.usuario.id ? E.usuarios.find((u) => u.id === q.get("usuarioId") && u.tipo === "EQUIPO") : null;
  if (q.get("usuarioId") && q.get("usuarioId") !== ctx.usuario.id && (!otro || !puedeSupervisar(ctx.usuario, otro))) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  const yo = otro?.id ?? ctx.usuario.id;
  const hoy = D.HOY.slice(0, 10);
  // Mis proyectos: donde soy responsable o tengo tareas.
  const mios = new Set(proyectosDePersona(yo));
  const titulo = (scId: string) => tituloDe(E.servicios.find((s) => s.id === scId)!);
  const eventos: EventoAgenda[] = [];
  for (const t of E.tareas) {
    if (t.responsableId !== yo || t.estado === "HECHA" || !t.fechaLimite || !enRango(t.fechaLimite)) continue;
    eventos.push({
      ...base({ id: `tarea-${t.id}`, tipo: "TAREA", titulo: t.titulo, fecha: t.fechaLimite }), detalle: titulo(t.servicioContratadoId), enlace: `/equipo/proyectos/${t.servicioContratadoId}`, vencido: t.fechaLimite < hoy,
      ...(t.hora ? { horaInicio: t.hora, horaFin: sumarMinutos(t.hora, 30) } : {}),
    });
  }
  // 20 nov: las etapas que son reuniones van al calendario con su hora.
  for (const e of E.etapas) {
    if (e.tipoFecha !== "REUNION" || !mios.has(e.servicioContratadoId) || !e.fechaEstimada || !enRango(e.fechaEstimada)) continue;
    eventos.push({
      ...base({ id: `etapa-${e.id}`, tipo: "REUNION", titulo: e.nombre, fecha: e.fechaEstimada }), detalle: titulo(e.servicioContratadoId), enlace: `/equipo/proyectos/${e.servicioContratadoId}`,
      hecho: e.estado === "COMPLETADO", ...(e.hora ? { horaInicio: e.hora, horaFin: sumarMinutos(e.hora, 60) } : {}),
    });
  }
  // 13 nov: los ítems de tableros con fecha.
  const empleadoAgenda = E.usuarios.find((u) => u.id === yo)?.inooworkEmpleadoId;
  if (empleadoAgenda) {
    for (const x of pendientesComoEventos((await TABLEROS.pendientesDeVarios([empleadoAgenda], false, yoTablero(ctx).empleadoId)).get(empleadoAgenda) ?? [], desde!, hasta!, hoy)) {
      eventos.push({ ...base({ id: x.id, tipo: x.tipo, titulo: x.titulo, fecha: x.fecha }), detalle: x.detalle, enlace: x.enlace, vencido: x.vencido });
    }
  }
  for (const r of E.reuniones) {
    const { fecha, hora } = enLima(r.fecha);
    if (!mios.has(r.servicioContratadoId) || r.estado === "CANCELADA" || !enRango(fecha)) continue;
    eventos.push({
      ...base({ id: `reunion-${r.id}`, tipo: "REUNION", titulo: r.titulo, fecha }), horaInicio: hora, horaFin: sumarMinutos(hora, r.duracionMin ?? 60),
      detalle: titulo(r.servicioContratadoId), enlace: `/equipo/proyectos/${r.servicioContratadoId}`, hecho: r.estado === "REALIZADA",
    });
  }
  for (const r of E.requerimientos) {
    if (!mios.has(r.servicioContratadoId) || (r.estado !== "PENDIENTE" && r.estado !== "OBSERVADO") || !enRango(r.fechaLimite)) continue;
    eventos.push({ ...base({ id: `requerimiento-${r.id}`, tipo: "REQUERIMIENTO", titulo: `El cliente entrega: ${r.titulo}`, fecha: r.fechaLimite }), detalle: titulo(r.servicioContratadoId), enlace: `/equipo/proyectos/${r.servicioContratadoId}`, vencido: r.fechaLimite < hoy });
  }
  for (const a of E.avisos) {
    if (a.clienteId || a.tipo === "GENERAL") continue;
    for (const f of diasEntre(a.fechaInicio, a.fechaFin).filter(enRango)) eventos.push(base({ id: `feriado-${a.id}-${f}`, tipo: "FERIADO", titulo: a.titulo, fecha: f }));
  }
  // 5 dic (RRHH): cumpleaños del equipo y vacaciones aprobadas, como en src/servidor/api.ts.
  const equipoActivo = E.usuarios.filter((u) => u.tipo === "EQUIPO" && u.activo !== false);
  for (const f of diasEntre(desde!, hasta!)) {
    for (const u of equipoActivo.filter((x) => E.fichasRrhh[x.id]?.nacimiento?.slice(5) === f.slice(5))) eventos.push(base({ id: `cumpleanos-${u.id}-${f}`, tipo: "CUMPLEANOS", titulo: `Cumpleaños de ${u.nombre}`, fecha: f }));
  }
  for (const s of E.solicitudesRrhh.filter((x) => x.tipo === "VACACIONES" && x.estado === "APROBADA")) {
    for (const f of diasEntre(s.fecha, s.fechaFin ?? s.fecha).filter(enRango)) eventos.push(base({ id: `vacaciones-${s.id}-${f}`, tipo: "VACACIONES", titulo: `${nombreDeUsuario(s.usuarioId)} de vacaciones`, fecha: f }));
  }
  for (const e of E.eventosAgenda) {
    if ((e.creadoPorId === yo || e.invitadosIds.includes(yo)) && enRango(e.fecha) && !(otro && e.tipo === "PENDIENTE")) eventos.push(eventoPropioVista(ctx, e));
  }
  // 18 nov: con Calendar conectado (de ejemplo en la demo), una reunión de Google.
  // 26 nov: del calendario del equipo, lo que le toca (responsable, mencionado o invitado).
  const persona = E.usuarios.find((u) => u.id === yo);
  for (const x of eventosEquipoMock(desde!, hasta!)) if (persona && leToca(x.g, x.i, { id: yo, email: persona.email })) eventos.push(comoAgenda(x.g, x.i) as S<"EventoAgenda">);
  if (!otro && E.conexiones[llaveConexion(ctx.usuario.id, "google-calendar")] && enRango(desde!)) {
    eventos.push({ ...base({ id: "google-demo-1", tipo: "EVENTO", titulo: "Reunión de Google (ejemplo)", fecha: desde! }), horaInicio: "10:00", horaFin: "10:30", origen: "GOOGLE" });
  }
  return { desde: desde!, hasta: hasta!, eventos: ordenarAgenda(eventos), google: conexionGoogle(ctx.usuario.id) } satisfies S<"Agenda">;
});

function miEvento(ctx: Ctx, id: string) {
  soloEquipo(ctx);
  const e = E.eventosAgenda.find((x) => x.id === id && (x.creadoPorId === ctx.usuario.id || x.invitadosIds.includes(ctx.usuario.id)));
  if (!e) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese evento");
  if (e.creadoPorId !== ctx.usuario.id) throw new ErrorApi(403, "SIN_PERMISO", "Solo quien lo creó lo puede cambiar");
  return e;
}
const invitadosValidos = (ids: unknown, yo: string) => {
  const xs = [...new Set((ids as string[] | undefined) ?? [])].filter((id) => id !== yo);
  if (!xs.every(esDelEquipo)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "invitadosIds", mensaje: "Los invitados deben ser del equipo" }]);
  return xs;
};

ruta("POST", "/me/agenda/eventos", async (ctx, _p, _q, req) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "El calendario es de las personas del equipo");
  const b = await cuerpo<EventoEntrada>(req);
  const errores = validarEvento(b);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const tipo = b.tipo as D.EventoAgendaDemo["tipo"];
  const e: D.EventoAgendaDemo = {
    id: nuevoId(37), tipo, titulo: (b.titulo as string).trim(), notas: typeof b.notas === "string" && b.notas.trim() ? b.notas.trim() : null, fecha: b.fecha as string,
    ...horasAlGuardar(tipo, (b.horaInicio as string | null | undefined) ?? null, (b.horaFin as string | null | undefined) ?? null),
    hecho: b.hecho === true, creadoPorId: ctx.usuario.id, invitadosIds: invitadosValidos(b.invitadosIds, ctx.usuario.id), creadoEn: new Date().toISOString(),
  };
  E.eventosAgenda.push(e);
  return { __status: 201, ...eventoPropioVista(ctx, e) };
});

ruta("PATCH", "/me/agenda/eventos/:id", async (ctx, p, _q, req) => {
  const e = miEvento(ctx, p.id);
  const b = await cuerpo<EventoEntrada>(req);
  const errores = validarEvento(b, e);
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const invitados = b.invitadosIds !== undefined ? invitadosValidos(b.invitadosIds, ctx.usuario.id) : e.invitadosIds;
  if (typeof b.titulo === "string") e.titulo = b.titulo.trim();
  if (b.notas !== undefined) e.notas = typeof b.notas === "string" && b.notas.trim() ? b.notas.trim() : null;
  if (typeof b.fecha === "string") e.fecha = b.fecha;
  if (b.horaInicio !== undefined) e.horaInicio = b.horaInicio as string | null;
  if (b.horaFin !== undefined) e.horaFin = b.horaFin as string | null;
  if (e.horaInicio === null) e.horaFin = null;
  if (typeof b.hecho === "boolean") e.hecho = b.hecho;
  e.invitadosIds = invitados;
  return eventoPropioVista(ctx, e);
});

ruta("DELETE", "/me/agenda/eventos/:id", (ctx, p) => {
  const e = miEvento(ctx, p.id);
  E.eventosAgenda = E.eventosAgenda.filter((x) => x.id !== e.id);
  return null;
});

ruta("PUT", "/me/agenda/google", (ctx) => {
  soloEquipo(ctx);
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "El calendario es de las personas del equipo");
  E.googleCalendar[ctx.usuario.id] ??= { correo: ctx.usuario.email, conectadoEn: new Date().toISOString() };
  return conexionGoogle(ctx.usuario.id);
});

ruta("DELETE", "/me/agenda/google", (ctx) => {
  soloEquipo(ctx);
  delete E.googleCalendar[ctx.usuario.id];
  return conexionGoogle(ctx.usuario.id);
});

// ───────────────────────────────────────────── KPIs, reporte y panel del colaborador (reunión 15 oct)

function kpisDe(s: D.ServicioContratadoDemo) {
  return calcularKpis({
    codigo: s.codigo, hoy: D.HOY, feriados: noHabiles(),
    etapas: etapasDe(s).map((e) => ({ ...e, reunionClave: e.reunionClave ?? null })),
    reunionesRealizadas: E.reuniones.filter((r) => r.servicioContratadoId === s.id && r.estado === "REALIZADA").length,
    entregables: E.entregables.filter((e) => e.servicioContratadoId === s.id).map((e) => ({
      rebotes: e.rebotes, etapaNombre: E.etapas.find((x) => x.id === e.etapaId)?.nombre ?? null, versionesEnviadas: e.versiones.filter((v) => v.enviadaEn).length,
    })),
  });
}

ruta("GET", "/servicios-contratados/:id/consumo", (ctx, p, q) => {
  const s = buscarServicio(ctx, p.id);
  if (!esPorConsumo(s.codigo)) throw new ErrorApi(422, "SERVICIO_SIN_BOLSA", "Este servicio no se mide por consumo", "Solo el soporte continuo tiene bolsa mensual.");
  const periodo = q.get("periodo") ?? D.PERIODO;
  if (!/^\d{4}-\d{2}$/.test(periodo)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "periodo", mensaje: "Usa el formato AAAA-MM" }]);
  return consumoDe(s, periodo);
});

ruta("GET", "/servicios-contratados/:id/kpis", (ctx, p) => {
  soloEquipo(ctx);
  return { datos: kpisDe(buscarServicio(ctx, p.id)) };
});

ruta("GET", "/servicios-contratados/:id/reporte", (ctx, p) => {
  soloEquipo(ctx);
  const s = buscarServicio(ctx, p.id);
  const perfil = perfilVista(ctx, s, D.PERIODO);
  const reqs = E.requerimientos.filter((r) => r.servicioContratadoId === s.id).map(requerimientoVista).sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite));
  const hojas = hojasReporte(perfil, E.clientes.find((c) => c.id === s.clienteId)!.nombre, kpisDe(s), reqs, D.HOY.slice(0, 10));
  return new Response(libroXlsx(hojas), { headers: { "content-type": TIPO_XLSX, "content-disposition": `attachment; filename="${archivoReporte(perfil.titulo)}"` } });
});

ruta("GET", "/panel/colaborador", async (ctx, _p, q) => {
  soloEquipo(ctx);
  const quien = q.get("usuarioId") ?? ctx.usuario.id;
  const objetivo = E.usuarios.find((u) => u.id === quien && u.tipo === "EQUIPO");
  if (!objetivo || (!ctx.esServicio && !puedeSupervisar(ctx.usuario, objetivo))) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  const tareas = ordenarTareas(E.tareas.filter((t) => t.responsableId === quien && t.estado !== "HECHA")).map(tareaVista);
  const suyos = E.servicios.filter((s) => s.responsableId === quien);
  const activos = suyos.filter((s) => s.estado !== "FINALIZADO");
  const proyectos = activos.map((s) => ({
    servicioContratadoId: s.id, titulo: tituloDe(s), clienteNombre: E.clientes.find((c) => c.id === s.clienteId)!.nombre,
    avance: avanceDe(s), columna: proyectoPipeline(s).columna, kpis: kpisDe(s),
  }));
  const lideradas = quien !== ctx.usuario.id ? [] : nivelDe(ctx.usuario) === "ADMIN" && ctx.usuario.area ? [...new Set([ctx.usuario.area, ...areasQueLidera(ctx.usuario)])] : areasQueLidera(ctx.usuario);
  const miArea = lideradas.length
    ? E.usuarios.filter((u) => u.tipo === "EQUIPO" && !!u.area && lideradas.includes(u.area) && u.id !== ctx.usuario.id).map((u) => {
        const suyas = E.tareas.filter((t) => t.responsableId === u.id && t.estado !== "HECHA");
        return { persona: equipoVista(u), tareasAbiertas: suyas.length, tareasVencidas: suyas.filter((t) => tareaVencida(t, D.HOY)).length, proyectos: new Set(proyectosDePersona(u.id)).size };
      })
    : null;
  // 6 nov: también los tableros de InooWork donde es líder o miembro.
  let deInooWork: ReturnType<typeof tablerosDelPanel> = { tableros: [], activos: 0 };
  let items: { vencido: boolean }[] = [];
  if (objetivo.inooworkEmpleadoId) {
    try {
      const vistoPor = yoTablero(ctx).empleadoId;
      deInooWork = tablerosDelPanel((await TABLEROS.listar({ empleadoId: objetivo.inooworkEmpleadoId, esAdmin: false }, { vistoPor })).datos);
      items = (await TABLEROS.pendientesDeVarios([objetivo.inooworkEmpleadoId], false, vistoPor)).get(objetivo.inooworkEmpleadoId) ?? [];
    } catch {
      /* InooWork no respondió */
    }
  }
  // 25 nov (fusión): el servicio que ya está dentro de uno de sus tableros no se repite ni se cuenta dos veces.
  const enSusTableros = new Set(deInooWork.tableros.map((t) => t.id));
  const dentro = new Set(activos.filter((s) => enSusTableros.has(E.tableroDeServicio[s.id] ?? "")).map((s) => s.id));
  return {
    persona: persona(quien)!, miArea, tareas, proyectos: proyectos.filter((p) => !dentro.has(p.servicioContratadoId)), tableros: deInooWork.tableros,
    resumen: {
      tareasAbiertas: tareas.length + items.length, tareasVencidas: tareas.filter((t) => t.vencida).length + items.filter((x) => x.vencido).length, proyectosActivos: activos.length - dentro.size + deInooWork.activos,
      proyectosCerrados: suyos.length - activos.length,
      rebotes: E.entregables.filter((e) => activos.some((s) => s.id === e.servicioContratadoId)).reduce((t, e) => t + e.rebotes, 0),
      conRetraso: activos.filter((s) => etapasDe(s).some((e) => etapaAtrasada(e, D.HOY))).length,
    },
  } satisfies S<"PanelColaborador">;
});

// ───────────────────────────────────────────── piezas: metadatos, versiones manuales e historial

ruta("PATCH", "/piezas/:id", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const pieza = buscarPieza(ctx, p.id);
  const b = await cuerpo<{ titulo?: string; fechaProgramada?: string | null; etiquetas?: string[]; aptaPaidMedia?: boolean; responsableId?: string | null }>(req);
  const errores: { campo: string; mensaje: string }[] = [];
  if (b.titulo !== undefined && !b.titulo.trim()) errores.push({ campo: "titulo", mensaje: "El título no puede quedar vacío" });
  if (b.fechaProgramada && Number.isNaN(Date.parse(b.fechaProgramada))) errores.push({ campo: "fechaProgramada", mensaje: "Fecha inválida" });
  if (b.responsableId && !E.usuarios.some((u) => u.id === b.responsableId && u.tipo === "EQUIPO")) errores.push({ campo: "responsableId", mensaje: "El responsable debe ser del equipo" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.titulo) pieza.titulo = b.titulo.trim();
  if (b.fechaProgramada) pieza.fecha = b.fechaProgramada.slice(0, 10);
  if (b.etiquetas) pieza.etiquetas = [...new Set(b.etiquetas.map((e) => e.trim()).filter(Boolean))];
  if (b.aptaPaidMedia !== undefined) pieza.aptaPaidMedia = b.aptaPaidMedia;
  if (b.responsableId !== undefined) pieza.responsableId = b.responsableId;
  return piezaCompleta(ctx, pieza);
});

/**
 * Nueva versión (de una persona del equipo o de un agente). La aprobación no se hereda:
 * la pieza vuelve a BORRADOR o, si se pide, directo a EN_REVISION_INTERNA.
 */
async function nuevaVersion(ctx: Ctx, pieza: D.PiezaDemo, b: Partial<S<"VersionEntrada">>, autor: "AGENTE" | "PERSONA") {
  if (!b.contenido || typeof b.contenido !== "object" || !("tipo" in b.contenido)) {
    throw new ErrorApi(422, "VALIDACION", "Falta el contenido de la versión", undefined, [{ campo: "contenido", mensaje: "Incluye el contenido con su tipo" }]);
  }
  if (typeof b.enviarARevisionInterna !== "boolean") {
    throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, [{ campo: "enviarARevisionInterna", mensaje: "Indica si la versión pasa a revisión interna" }]);
  }
  if (pieza.estado === "LISTO_REVISION") throw new ErrorApi(409, "PIEZA_EN_REVISION_CLIENTE", "El cliente está revisando esta pieza", "Retírala de revisión antes de subir otra versión.");
  if (pieza.estado === "PUBLICADO") throw new ErrorApi(409, "PIEZA_PUBLICADA", "La pieza ya está publicada");
  const de = pieza.estado;
  const numero = pieza.versionActual + 1;
  const v: D.VersionDemo = {
    numero, autorTipo: autor, agente: autor === "AGENTE" ? b.agente ?? "Agente" : null, autorId: autor === "PERSONA" ? ctx.usuario.id : null,
    creadoEn: new Date().toISOString(), enviadaEn: null, enviadaPorId: null, contenido: b.contenido as Record<string, unknown>, decision: null,
  };
  pieza.versiones.push(v);
  pieza.versionActual = numero;
  const a: D.Estado = b.enviarARevisionInterna ? "EN_REVISION_INTERNA" : "BORRADOR";
  pieza.estado = a;
  pieza.notaEstado = NOTA_ESTADO[a];
  if (b.notaCambios?.trim()) E.comentarios.push({ id: nuevoId(6), piezaId: pieza.id, version: numero, autorId: ctx.esServicio ? E.usuarios[2].id : ctx.usuario.id, texto: b.notaCambios.trim(), interno: true, creadoEn: v.creadoEn });
  if (de !== a) registrarEventoPieza(pieza, de, a, ctx, b.notaCambios?.trim() || null);
  return v;
}

ruta("POST", "/piezas/:id/versiones", async (ctx, p, _q, req) => {
  soloEquipo(ctx);
  const pieza = buscarPieza(ctx, p.id);
  const v = await nuevaVersion(ctx, pieza, await cuerpo<Partial<S<"VersionEntrada">>>(req), "PERSONA");
  return { __status: 201, ...versionVista(ctx, pieza, v) };
});

ruta("GET", "/piezas/:id/historial", (ctx, p) => {
  const pieza = buscarPieza(ctx, p.id);
  const VISIBLES_CLIENTE: D.Estado[] = ["LISTO_REVISION", "APROBADO_CLIENTE", "CAMBIOS_SOLICITADOS", "PUBLICADO"];
  const eventos = E.eventosPieza.filter((e) => e.piezaId === pieza.id && (ctx.esEquipo || VISIBLES_CLIENTE.includes(e.aEstado)));
  return {
    datos: eventos.map((e): S<"EventoPieza"> => {
      const u = persona(e.usuarioId);
      return {
        deEstado: e.deEstado ? estadoVisible(ctx, e.deEstado) : null,
        aEstado: estadoVisible(ctx, e.aEstado),
        version: e.version,
        usuario: u ? { id: u.id, nombre: u.nombre } : null,
        canal: e.canal,
        comentario: e.comentario,
        creadoEn: e.creadoEn,
      };
    }),
  };
});

// ───────────────────────────────────────────── calendario: aprobación del plan por el AM (MKT-02)

function calendarioVista(ctx: Ctx, clienteId: string, periodo: string, servicioId?: string | null): S<"Calendario"> {
  const reg = E.calendarios[`${clienteId}:${periodo}`];
  let ps = piezasDe(clienteId).filter((x) => x.fecha.startsWith(periodo));
  if (servicioId) ps = ps.filter((x) => x.servicioId === servicioId);
  // El cliente ve el calendario solo cuando el plan está aprobado (sin registro = mes sin plan, vacío).
  const visible = ctx.esEquipo || !reg || reg.estado === "APROBADO_PLAN";
  const aprobador = persona(reg?.aprobadoPorId ?? null);
  return {
    id: clienteId === E.clientes[0].id && periodo === D.PERIODO ? D.uid(12, 1) : D.uid(12, Number(periodo.replace("-", "")) % 100000),
    periodo,
    estado: reg?.estado ?? "APROBADO_PLAN",
    version: reg?.version ?? 1,
    resumen: reg?.resumen ?? null,
    aprobadoPor: aprobador ? { id: aprobador.id, nombre: aprobador.nombre } : null,
    aprobadoEn: reg?.aprobadoEn ?? null,
    entradas: visible ? ps.sort((a, b) => a.fecha.localeCompare(b.fecha)).map((x) => resumenPieza(ctx, x)) : [],
  };
}

async function decidirCalendario(ctx: Ctx, p: Record<string, string>, req: Request, a: "APROBADO_PLAN" | "CAMBIOS_SOLICITADOS") {
  accesoCliente(ctx, p.id);
  exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  const b = await cuerpo<{ version?: number; comentario?: string; piezaIds?: string[] }>(req);
  const reg = E.calendarios[`${p.id}:${p.periodo}`];
  if (!reg) throw new ErrorApi(404, "NO_ENCONTRADO", "Todavía no hay una propuesta de calendario para ese mes");
  if (typeof b.version !== "number") throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, [{ campo: "version", mensaje: "Indica la versión que revisaste" }]);
  if (b.version !== reg.version) throw new ErrorApi(409, "VERSION_DESACTUALIZADA", "El calendario cambió mientras lo revisabas", `Revisaste la versión ${b.version} pero la vigente es la ${reg.version}.`);
  if (reg.estado !== "PROPUESTO") throw new ErrorApi(409, "TRANSICION_INVALIDA", reg.estado === "APROBADO_PLAN" ? "El plan ya está aprobado" : "El agente está preparando una nueva versión");
  if (a === "CAMBIOS_SOLICITADOS" && !b.comentario?.trim()) {
    throw new ErrorApi(422, "COMENTARIO_REQUERIDO", "Cuéntale al agente qué ajustar", undefined, [{ campo: "comentario", mensaje: "Indica qué cambiar en la propuesta" }]);
  }
  reg.estado = a;
  if (a === "APROBADO_PLAN") {
    reg.aprobadoPorId = ctx.usuario.id;
    reg.aprobadoEn = new Date().toISOString();
    emitir("calendario.aprobado", p.id, { periodo: p.periodo, version: reg.version, usuarioId: ctx.usuario.id, piezaIds: piezasDe(p.id).filter((x) => x.fecha.startsWith(p.periodo)).map((x) => x.id) });
  } else {
    emitir("calendario.cambios_solicitados", p.id, { periodo: p.periodo, version: reg.version, usuarioId: ctx.usuario.id, comentario: b.comentario!.trim(), piezaIds: b.piezaIds ?? [] });
  }
  return calendarioVista(ctx, p.id, p.periodo);
}
ruta("POST", "/clientes/:id/calendario/:periodo/aprobar", (ctx, p, _q, req) => decidirCalendario(ctx, p, req, "APROBADO_PLAN"));
ruta("POST", "/clientes/:id/calendario/:periodo/solicitar-cambios", (ctx, p, _q, req) => decidirCalendario(ctx, p, req, "CAMBIOS_SOLICITADOS"));

// ───────────────────────────────────────────── biblioteca de archivos del cliente

function archivoVista(a: Estado["biblioteca"][number]): S<"Archivo"> {
  return {
    id: a.id, nombre: a.nombre, mime: a.mime, bytes: a.bytes, miniaturaUrl: a.mime.startsWith("image") ? "/muestras/serum.jpg" : null,
    origen: "CLIENTE", categoria: a.categoria, etiquetas: a.etiquetas, uso: "BIBLIOTECA", estado: a.estado, declaraDerechos: true, subidoPor: { id: E.usuarios[0].id, nombre: E.usuarios[0].nombre }, creadoEn: a.creadoEn,
  } as S<"Archivo">;
}

function buscarArchivo(ctx: Ctx, id: string) {
  const a = E.biblioteca.find((x) => x.id === id && x.estado !== "ELIMINADO");
  if (a) {
    accesoCliente(ctx, a.clienteId);
    return { biblioteca: a, brief: null };
  }
  const b = E.brief.archivos.find((x) => x.id === id);
  if (b) {
    accesoCliente(ctx, E.clientes[0].id);
    return { biblioteca: null, brief: b };
  }
  throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos ese archivo");
}

ruta("GET", "/clientes/:id/archivos", (ctx, p, q) => {
  accesoCliente(ctx, p.id);
  let xs = E.biblioteca.filter((a) => a.clienteId === p.id && a.estado === "DISPONIBLE");
  if (q.get("categoria")) xs = xs.filter((a) => a.categoria === q.get("categoria"));
  if (q.get("etiqueta")) xs = xs.filter((a) => a.etiquetas.includes(q.get("etiqueta")!));
  const delBrief = p.id === E.clientes[0].id && E.brief.estado !== "BORRADOR" && !q.get("categoria") && !q.get("etiqueta")
    ? briefVista().archivos
    : [];
  const datos = [...xs.map(archivoVista), ...delBrief];
  return { datos, paginacion: { siguienteCursor: null, total: datos.length } };
});
ruta("PATCH", "/archivos/:id", async (ctx, p, _q, req) => {
  const { biblioteca: a } = buscarArchivo(ctx, p.id);
  if (!a) throw new ErrorApi(409, "ARCHIVO_DE_BRIEF", "Los archivos del brief se editan desde el brief");
  exigirRol(ctx, a.clienteId, ["EQUIPO", "ADMIN_CLIENTE", "APROBADOR"]);
  const b = await cuerpo<{ nombre?: string; categoria?: string; etiquetas?: string[] }>(req);
  if (b.nombre !== undefined && !b.nombre.trim()) throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, [{ campo: "nombre", mensaje: "El nombre no puede quedar vacío" }]);
  if (b.nombre) a.nombre = b.nombre.trim();
  if (b.categoria !== undefined) a.categoria = b.categoria || null;
  if (b.etiquetas) a.etiquetas = [...new Set(b.etiquetas.map((e) => e.trim()).filter(Boolean))];
  return archivoVista(a);
});
ruta("GET", "/archivos/:id/descarga", (ctx, p) => {
  const { biblioteca, brief } = buscarArchivo(ctx, p.id);
  const nombre = biblioteca?.nombre ?? brief!.nombre;
  const url = nombre.endsWith(".pdf") ? "/muestras/contrato-demo.pdf" : "/muestras/serum.jpg";
  return { url, expiraEn: new Date(Date.now() + 900_000).toISOString(), nombreArchivo: nombre } satisfies S<"UrlFirmada">;
});

// ───────────────────────────────────────────── biblioteca de paid media (PMD-01)

/** Por defecto son aptas para pauta las piezas visuales y copies aprobados; el equipo puede cambiarlo. */
const aptaParaPaid = (x: D.PiezaDemo) => x.aptaPaidMedia ?? (x.tipo !== "BLOG" && x.tipo !== "GUION");
const etiquetasDe = (x: D.PiezaDemo) => x.etiquetas ?? [x.canal.toLowerCase(), x.formato.toLowerCase()];

ruta("GET", "/clientes/:id/biblioteca-paid", (ctx, p, q) => {
  accesoCliente(ctx, p.id);
  const tipos = q.getAll("tipo").flatMap((t) => t.split(","));
  const etiquetas = q.getAll("etiquetas").flatMap((t) => t.split(",")).map((t) => t.toLowerCase());
  const origen = q.get("origen");
  const piezas: S<"ItemBiblioteca">[] = piezasDe(p.id)
    .filter((x) => (x.estado === "APROBADO_CLIENTE" || x.estado === "PUBLICADO") && aptaParaPaid(x))
    .map((x) => ({
      origen: "PIEZA", id: x.id, titulo: x.titulo, tipo: x.tipo as S<"TipoPieza">, etiquetas: etiquetasDe(x),
      miniaturaUrl: x.diseno.foto ? "/muestras/serum.jpg" : null,
      aprobadoEn: x.versiones.find((v) => v.numero === x.versionCliente)?.decision?.fecha ?? null,
    }));
  const archivos: S<"ItemBiblioteca">[] = E.biblioteca
    .filter((a) => a.clienteId === p.id && a.estado === "DISPONIBLE")
    .map((a) => ({ origen: "ARCHIVO_CLIENTE", id: a.id, titulo: a.nombre, tipo: null, etiquetas: a.etiquetas, miniaturaUrl: a.mime.startsWith("image") ? "/muestras/serum.jpg" : null, aprobadoEn: null }));
  let datos = [...piezas, ...archivos];
  if (origen) datos = datos.filter((d) => d.origen === origen);
  if (tipos.length) datos = datos.filter((d) => d.tipo && tipos.includes(d.tipo));
  if (etiquetas.length) datos = datos.filter((d) => etiquetas.every((e) => (d.etiquetas ?? []).some((x) => x.toLowerCase() === e)));
  return { datos, paginacion: { siguienteCursor: null, total: datos.length } };
});

// ───────────────────────────────────────────── tickets: cerrar o reabrir

ruta("PATCH", "/tickets/:id", async (ctx, p, _q, req) => {
  const t = E.tickets.find((x) => x.id === p.id);
  if (!t) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos lo que buscas");
  accesoCliente(ctx, E.clientes[0].id);
  const b = await cuerpo<{ estado?: S<"EstadoTicket">; complejidad?: Complejidad; comentario?: string }>(req);
  const estados: S<"EstadoTicket">[] = ["ABIERTO", "EN_PROCESO", "ESPERANDO_CLIENTE", "RESUELTO", "CERRADO"];
  if (b.complejidad !== undefined) {
    if (!ctx.esEquipo) throw new ErrorApi(403, "SIN_PERMISO", "La complejidad la define el equipo");
    if (!COMPLEJIDADES.includes(b.complejidad)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "complejidad", mensaje: "Usa BASICO o COMPLEJO" }]);
    (t as { complejidad?: Complejidad }).complejidad = b.complejidad;
    if (b.estado === undefined) return ticketVista(t);
  }
  if (!b.estado || !estados.includes(b.estado)) throw new ErrorApi(422, "VALIDACION", "Indica el nuevo estado", undefined, [{ campo: "estado", mensaje: "Estado inválido" }]);
  if (!ctx.esEquipo) {
    // El cliente solo cierra, o reabre un ticket resuelto dentro de 7 días.
    const reabrir = b.estado === "ABIERTO" && t.estado === "RESUELTO";
    const cerrar = b.estado === "CERRADO" && t.estado !== "CERRADO";
    if (!reabrir && !cerrar) throw new ErrorApi(409, "TRANSICION_INVALIDA", "Solo puedes cerrar el ticket o reabrirlo si ya estaba resuelto");
    if (reabrir && Date.now() - Date.parse(t.actualizadoEn) > 7 * 86_400_000) throw new ErrorApi(409, "PLAZO_VENCIDO", "Pasaron más de 7 días desde que se resolvió", "Abre un ticket nuevo y menciona este número.");
  }
  const de = t.estado;
  t.estado = b.estado;
  t.actualizadoEn = new Date().toISOString();
  t.resumenEstado = b.estado === "CERRADO" ? "Ticket cerrado." : b.estado === "ABIERTO" ? "Reabriste el ticket. Te responderemos pronto." : t.resumenEstado;
  if (b.comentario?.trim()) (t.mensajes ??= []).push({ autor: ctx.usuario.nombre, texto: b.comentario.trim(), creadoEn: t.actualizadoEn });
  emitir("ticket.estado_cambiado", E.clientes[0].id, { ticketId: t.id, numero: t.numero, deEstado: de, estado: t.estado, usuarioId: ctx.usuario.id, comentario: b.comentario?.trim() || null });
  if (t.estado === "RESUELTO" && de !== "RESUELTO") registrarCorreo(E.usuarios[0].email, `Ticket #${t.numero} resuelto`, "ticket.resuelto");
  return ticketVista(t);
});

// ───────────────────────────────────────────── correos automáticos (INO-04)

const REGLAS_CORREO: S<"ReglaCorreo">[] = [
  { evento: "pieza.lista_revision", descripcion: "Una pieza queda lista para tu revisión", destinatarios: "MIEMBROS_CLIENTE", activa: true },
  { evento: "pieza.aprobada", descripcion: "Confirmación cuando apruebas una pieza", destinatarios: "AMBOS", activa: true },
  { evento: "pieza.cambios_solicitados", descripcion: "Confirmación cuando pides cambios", destinatarios: "AMBOS", activa: true },
  { evento: "brief.enviado", descripcion: "Aviso al equipo cuando envías el brief del mes", destinatarios: "ACCOUNT_MANAGER", activa: true },
  { evento: "ticket.creado", descripcion: "Número de ticket y tiempo de respuesta comprometido", destinatarios: "MIEMBROS_CLIENTE", activa: true },
  { evento: "ticket.resuelto", descripcion: "Aviso cuando el equipo resuelve tu ticket", destinatarios: "MIEMBROS_CLIENTE", activa: true },
  { evento: "miembro.invitado", descripcion: "Invitación al portal para un nuevo usuario", destinatarios: "MIEMBROS_CLIENTE", activa: true },
  { evento: "requerimiento.creado", descripcion: "Lo que necesitamos de ti y hasta cuándo", destinatarios: "MIEMBROS_CLIENTE", activa: true },
  { evento: "requerimiento.atrasado", descripcion: "Recordatorio cuando un pedido se pasa de la fecha límite", destinatarios: "MIEMBROS_CLIENTE", activa: true },
  { evento: "requerimiento.enviado", descripcion: "Aviso al equipo cuando respondes un pedido", destinatarios: "ACCOUNT_MANAGER", activa: true },
];

ruta("GET", "/clientes/:id/correos-automaticos", (ctx, p) => {
  accesoCliente(ctx, p.id, true);
  const correos = new Set(E.miembros.filter((m) => m.clienteId === p.id).map((m) => E.usuarios.find((u) => u.id === m.usuarioId)!.email));
  // El cliente ve sus propios correos; el equipo además los avisos al AM de esta cuenta.
  const recientes = E.correos.filter((c) => correos.has(c.para) || (ctx.esEquipo && c.para === E.usuarios[2].email && p.id === E.clientes[0].id));
  return { reglas: REGLAS_CORREO, recientes: recientes.slice(0, 20) };
});

// La API simulada registra cada correo en el momento de la acción (registrarCorreo), así que a n8n
// no le queda nada por preparar; el backend real sí arma los correos desde el evento.
ruta("POST", "/integraciones/correos/preparar", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpo<{ id?: number; tipo?: string }>(req);
  if (typeof b.id !== "number" || typeof b.tipo !== "string") throw new ErrorApi(422, "VALIDACION", "Revisa los campos", undefined, [{ campo: "tipo", mensaje: "Envía el evento del outbox tal cual" }]);
  return { correos: [] };
});
ruta("POST", "/integraciones/correos/:id/resultado", (ctx, p) => {
  soloServicio(ctx);
  if (!E.correos.some((c) => c.id === p.id)) throw new ErrorApi(404, "NO_ENCONTRADO", "No existe ese correo");
  return null;
});

// ───────────────────────────────────────────── costos de IA y ejecuciones (ADM-01)

ruta("GET", "/panel/costos-ia", (ctx, _p, q) => {
  exigirPermiso(ctx, "COSTOS_IA");
  const periodo = q.get("periodo");
  if (!periodo || !/^\d{4}-\d{2}$/.test(periodo)) throw new ErrorApi(422, "VALIDACION", "Indica el periodo (AAAA-MM)", undefined, [{ campo: "periodo", mensaje: "Formato AAAA-MM" }]);
  const delPeriodo = E.ejecuciones.filter((x) => x.iniciadoEn.slice(0, 7) === periodo);
  const clientes = E.clientes.map((c) => {
    const porModelo = new Map<string, { modelo: string; tokensEntrada: number; tokensSalida: number; imagenes: number; costoUsd: number }>();
    for (const x of delPeriodo.filter((e) => e.clienteId === c.id)) {
      for (const k of x.consumos) {
        const m = porModelo.get(k.modelo) ?? { modelo: k.modelo, tokensEntrada: 0, tokensSalida: 0, imagenes: 0, costoUsd: 0 };
        m.tokensEntrada += k.tokensEntrada;
        m.tokensSalida += k.tokensSalida;
        m.imagenes += k.imagenes;
        m.costoUsd = Math.round((m.costoUsd + k.costoUsd) * 100) / 100;
        porModelo.set(k.modelo, m);
      }
    }
    const desglosado = [...porModelo.values()].reduce((t, m) => t + m.costoUsd, 0);
    const gasto = periodo === D.PERIODO ? gastoDe(c) : Math.round(desglosado * 100) / 100;
    // Clientes de prueba con gasto sin ejecuciones cargadas: la diferencia se muestra sin modelo.
    if (gasto - desglosado > 0.01) porModelo.set("sin-desglose", { modelo: "sin desglose", tokensEntrada: 0, tokensSalida: 0, imagenes: 0, costoUsd: Math.round((gasto - desglosado) * 100) / 100 });
    return { clienteId: c.id, nombre: c.nombre, gastoUsd: gasto, limiteUsd: c.limiteGastoIaUsd, pctLimite: Math.round((gasto / c.limiteGastoIaUsd) * 1000) / 10, porModelo: [...porModelo.values()].sort((a, b) => b.costoUsd - a.costoUsd) };
  });
  const r: S<"ReporteCostos"> = { periodo, totalUsd: Math.round(clientes.reduce((t, c) => t + c.gastoUsd, 0) * 100) / 100, clientes: clientes.sort((a, b) => b.pctLimite - a.pctLimite) };
  return r;
});

ruta("GET", "/panel/ejecuciones", (ctx, _p, q) => {
  exigirPermiso(ctx, "COSTOS_IA");
  let xs = [...E.ejecuciones].sort((a, b) => b.iniciadoEn.localeCompare(a.iniciadoEn));
  if (q.get("clienteId")) xs = xs.filter((x) => x.clienteId === q.get("clienteId"));
  if (q.get("agente")) xs = xs.filter((x) => x.agente === q.get("agente"));
  if (q.get("estado")) xs = xs.filter((x) => x.estado === q.get("estado"));
  const datos = xs.map(({ consumos: _c, n8nExecutionId: _n, ...x }): S<"Ejecucion"> => x);
  return { datos, paginacion: { siguienteCursor: null, total: datos.length } };
});

// ───────────────────────────────────────────── integraciones (n8n, X-Api-Key)

/** Tarifas por millón de tokens e imagen (mismas que tarifa_modelo en el esquema). */
const TARIFAS: Record<string, { entrada: number; salida: number; imagen: number }> = {
  "gemini-3.8-flash": { entrada: 0.75, salida: 3.75, imagen: 0 },
  "gemini-3.5-flash-lite": { entrada: 0.3, salida: 2.5, imagen: 0 },
  "gpt-6.1-sol": { entrada: 2, salida: 10, imagen: 0 },
  "gpt-5.4-mini": { entrada: 0.75, salida: 4.5, imagen: 0 },
  "gpt-image-2": { entrada: 5, salida: 30, imagen: 0.12 },
  "claude-opus-5.5": { entrada: 4, salida: 20, imagen: 0 },
  "claude-sonnet-5.5": { entrada: 2, salida: 10, imagen: 0 },
};

ruta("POST", "/integraciones/ejecuciones", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpo<Partial<S<"EjecucionEntrada">>>(req);
  const c = E.clientes.find((x) => x.id === b.clienteId);
  const errores: { campo: string; mensaje: string }[] = [];
  if (!c) errores.push({ campo: "clienteId", mensaje: "Cliente inexistente" });
  if (!b.agente) errores.push({ campo: "agente", mensaje: "Indica el agente" });
  if (!b.n8nExecutionId) errores.push({ campo: "n8nExecutionId", mensaje: "Indica el id de la ejecución de n8n" });
  if (!b.estado) errores.push({ campo: "estado", mensaje: "Indica el estado" });
  for (const [i, k] of (b.consumos ?? []).entries()) if (!TARIFAS[k.modelo]) errores.push({ campo: `consumos[${i}].modelo`, mensaje: `Sin tarifa para ${k.modelo}` });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  // Idempotente por n8nExecutionId + agente: abrir (EN_CURSO) y cerrar (OK/ERROR) actualizan la misma fila.
  let x = E.ejecuciones.find((e) => e.n8nExecutionId === b.n8nExecutionId && e.agente === b.agente);
  const ahora = new Date().toISOString();
  if (!x) {
    x = { id: nuevoId(18), clienteId: c!.id, clienteNombre: c!.nombre, agente: b.agente!, estado: b.estado!, piezaId: b.piezaId ?? null, costoUsd: 0, error: null, n8nExecutionUrl: null, iniciadoEn: ahora, finalizadoEn: null, n8nExecutionId: b.n8nExecutionId!, consumos: [] };
    E.ejecuciones.push(x);
  }
  x.estado = b.estado!;
  x.error = b.error ?? x.error;
  x.piezaId = b.piezaId ?? x.piezaId;
  if (b.estado !== "EN_CURSO") x.finalizadoEn = ahora;
  let nuevo = 0;
  for (const k of b.consumos ?? []) {
    const t = TARIFAS[k.modelo];
    const costo = Math.round((((k.tokensEntrada ?? 0) * t.entrada + (k.tokensSalida ?? 0) * t.salida) / 1_000_000 + (k.imagenes ?? 0) * t.imagen) * 10000) / 10000;
    x.consumos.push({ modelo: k.modelo, tokensEntrada: k.tokensEntrada ?? 0, tokensSalida: k.tokensSalida ?? 0, imagenes: k.imagenes ?? 0, costoUsd: costo });
    nuevo += costo;
  }
  x.costoUsd = Math.round(((x.costoUsd ?? 0) + nuevo) * 10000) / 10000;
  const antes = gastoDe(c!);
  E.gastoExtra[c!.id] = (E.gastoExtra[c!.id] ?? 0) + nuevo;
  const gasto = gastoDe(c!);
  const pct = Math.round((gasto / c!.limiteGastoIaUsd) * 1000) / 10;
  // Alerta al cruzar el 80 % (PRD) y bloqueo de lo no crítico desde el 100 % (decisión 10).
  if (antes / c!.limiteGastoIaUsd < 0.8 && pct >= 80) emitir("presupuesto.alerta", c!.id, { gastoUsd: gasto, limiteUsd: c!.limiteGastoIaUsd, pctLimite: pct });
  return { ejecucionId: x.id, gastoMesUsd: gasto, limiteUsd: c!.limiteGastoIaUsd, pctLimite: pct, bloquear: pct >= 100 };
});

function servicioPara(clienteId: string, tipo: string, servicioId?: string) {
  if (servicioId) {
    const s = E.servicios.find((x) => x.id === servicioId && x.clienteId === clienteId);
    if (!s) throw new ErrorApi(422, "VALIDACION", "Servicio contratado inexistente", undefined, [{ campo: "servicioContratadoId", mensaje: "No pertenece al cliente" }]);
    return s.id;
  }
  // El servicio que incluye ese tipo de pieza; si ninguno lo incluye, el blog va al soporte web y el resto a Social Media Pro.
  const xs = serviciosDe(clienteId);
  const codigo = tipo === "BLOG" ? "SOPORTE_CONTINUO" : "SOCIAL_MEDIA_PRO";
  return (xs.find((s) => s.entregables.some((e) => e.tipoPieza === tipo)) ?? xs.find((s) => s.codigo === codigo) ?? xs[0])?.id ?? "";
}

ruta("POST", "/integraciones/piezas", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpo<Partial<S<"PiezaEntradaAgente">>>(req);
  const c = E.clientes.find((x) => x.id === b.clienteId);
  const errores: { campo: string; mensaje: string }[] = [];
  if (!c) errores.push({ campo: "clienteId", mensaje: "Cliente inexistente" });
  if (!b.tipo) errores.push({ campo: "tipo", mensaje: "Indica el tipo de pieza" });
  if (!b.titulo?.trim()) errores.push({ campo: "titulo", mensaje: "Indica el título" });
  if (!b.periodo || !/^\d{4}-\d{2}$/.test(b.periodo)) errores.push({ campo: "periodo", mensaje: "Formato AAAA-MM" });
  if (!b.version) errores.push({ campo: "version", mensaje: "Incluye la primera versión" });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  if (b.piezaExistenteId) {
    // Pieza ya creada desde la propuesta de calendario: el agente le agrega su versión.
    const existente = E.piezas.find((x) => x.id === b.piezaExistenteId && x.clienteId === c!.id);
    if (!existente) throw new ErrorApi(404, "NO_ENCONTRADO", "La pieza indicada no existe para ese cliente");
    const v = await nuevaVersion(ctx, existente, b.version!, "AGENTE");
    return { __status: 201, ...piezaCompleta(ctx, existente), version: versionVista(ctx, existente, v) };
  }
  const pieza: D.PiezaDemo = {
    id: nuevoId(5), clienteId: c!.id, servicioId: servicioPara(c!.id, b.tipo!, b.servicioContratadoId), tipo: b.tipo!, titulo: b.titulo!.trim(), resumen: null,
    canal: b.canal ?? (b.tipo === "BLOG" ? "Blog web" : "Instagram"), formato: ETIQUETA_TIPO[b.tipo!] ?? "Pieza",
    fecha: (b.fechaProgramada ?? `${b.periodo}-15`).slice(0, 10), estado: "BORRADOR", versionActual: 0, versionCliente: null, notaEstado: NOTA_ESTADO.BORRADOR,
    diseno: { fondo: "crema", titular: b.titulo!.trim(), foto: b.tipo !== "BLOG" }, versiones: [],
  };
  E.piezas.push(pieza);
  await nuevaVersion(ctx, pieza, b.version!, "AGENTE");
  return { __status: 201, ...piezaCompleta(ctx, pieza) };
});

ruta("POST", "/integraciones/piezas/:id/versiones", async (ctx, p, _q, req) => {
  soloServicio(ctx);
  const pieza = E.piezas.find((x) => x.id === p.id);
  if (!pieza) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa pieza");
  const v = await nuevaVersion(ctx, pieza, await cuerpo<Partial<S<"VersionEntrada">>>(req), "AGENTE");
  return { __status: 201, ...versionVista(ctx, pieza, v) };
});

ruta("POST", "/integraciones/calendarios", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  const b = await cuerpo<Partial<S<"PropuestaCalendario">>>(req);
  const c = E.clientes.find((x) => x.id === b.clienteId);
  const errores: { campo: string; mensaje: string }[] = [];
  if (!c) errores.push({ campo: "clienteId", mensaje: "Cliente inexistente" });
  if (!b.periodo || !/^\d{4}-\d{2}$/.test(b.periodo)) errores.push({ campo: "periodo", mensaje: "Formato AAAA-MM" });
  if (!b.entradas?.length) errores.push({ campo: "entradas", mensaje: "La propuesta no tiene publicaciones" });
  for (const [i, x] of (b.entradas ?? []).entries()) {
    if (!x.titulo?.trim()) errores.push({ campo: `entradas[${i}].titulo`, mensaje: "Falta el título" });
    if (!x.fechaProgramada?.startsWith(b.periodo ?? "-")) errores.push({ campo: `entradas[${i}].fechaProgramada`, mensaje: "La fecha debe caer dentro del periodo" });
  }
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  const clave = `${c!.id}:${b.periodo}`;
  const reg = E.calendarios[clave];
  if (reg?.estado === "APROBADO_PLAN") throw new ErrorApi(409, "PLAN_APROBADO", "El plan de ese mes ya está aprobado");
  if (reg?.estado === "PROPUESTO") throw new ErrorApi(409, "PROPUESTA_PENDIENTE", "Ya hay una propuesta esperando la revisión del AM");
  // Nueva versión: se reemplazan las piezas propuestas que aún no tienen contenido.
  if (reg) E.piezas = E.piezas.filter((x) => !(x.clienteId === c!.id && x.fecha.startsWith(b.periodo!) && x.versionActual === 0));
  E.calendarios[clave] = { estado: "PROPUESTO", version: (reg?.version ?? 0) + 1, resumen: b.resumen ?? null, aprobadoPorId: null, aprobadoEn: null };
  for (const x of b.entradas!) {
    const piezaId = nuevoId(5);
    E.piezas.push({
      id: piezaId, clienteId: c!.id, servicioId: servicioPara(c!.id, x.tipo, x.servicioContratadoId), tipo: x.tipo, titulo: x.titulo.trim(), resumen: x.objetivo ?? null,
      canal: x.canal ?? (x.tipo === "BLOG" ? "Blog web" : "Instagram"), formato: ETIQUETA_TIPO[x.tipo] ?? "Pieza", fecha: x.fechaProgramada.slice(0, 10),
      estado: "BORRADOR", versionActual: 0, versionCliente: null, notaEstado: "Propuesta del Jefe de Marketing", etiquetas: x.pilar ? [x.pilar] : undefined,
      diseno: { fondo: "crema", titular: x.titulo.trim(), foto: x.tipo !== "BLOG" }, versiones: [],
    });
  }
  registrarCorreo(E.usuarios[2].email, `Propuesta de calendario de ${b.periodo} para ${c!.nombre}`, "calendario.propuesto");
  return { __status: 201, ...calendarioVista(ctx, c!.id, b.periodo!) };
});

const ESTADO_HITO: Record<string, S<"EstadoHito">> = {
  "Sin Iniciar": "SIN_INICIAR", "En Progreso": "EN_PROGRESO", "En Revisión": "EN_REVISION", Completado: "COMPLETADO", Bloqueado: "BLOQUEADO",
};

/** Personas que llegan de InooWork: se aplican sin reenviarlas (así no hay bucles). */
function sincronizarEmpleados(b: Partial<S<"SincronizacionInooWork">>) {
  let personasCreadas = 0;
  let personasActualizadas = 0;
  const empleadosSinCorreo: string[] = [];
  const desactivar = (u: D.UsuarioDemo) => {
    if (u.activo === false) return false;
    u.activo = false;
    emitir("equipo.persona_desactivada", null, { usuarioId: u.id, email: u.email, origen: "INOOWORK" });
    return true;
  };
  const repetidos = correosRepetidos(b.empleados ?? []);
  for (const original of b.empleados ?? []) {
    // Un correo compartido no identifica a nadie: se enlaza solo por el id de empleado.
    const compartido = correoValido(original.email) && repetidos.has(original.email.trim().toLowerCase()) ? original.email : null;
    const e = compartido ? { ...original, email: null } : original;
    const correo = correoValido(e.email) ? e.email.trim().toLowerCase() : null;
    const u = E.usuarios.find((x) => x.tipo === "EQUIPO" && x.inooworkEmpleadoId === e.id) ?? (correo ? E.usuarios.find((x) => x.email.toLowerCase() === correo) : undefined);
    if (u && u.tipo !== "EQUIPO") continue; // ese correo es de un cliente: no se toca
    if (u) {
      const otrosSupers = E.usuarios.filter((x) => x.esSuperUsuario && x.activo !== false && x.id !== u.id).length;
      const c = limitarCambiosDeInooWork(cambiosDesdeEmpleado(e, { nombre: u.nombre, correo: u.email, cargo: u.cargo, area: u.area, activo: u.activo !== false }), u, otrosSupers);
      if (c.correo && E.usuarios.some((x) => x.id !== u.id && x.email.toLowerCase() === c.correo)) delete c.correo;
      const enlazada = u.inooworkEmpleadoId !== e.id;
      if (c.nombre) {
        u.nombre = c.nombre;
        u.iniciales = inicialesDe(c.nombre);
      }
      if (c.correo) u.email = c.correo;
      if (c.cargo !== undefined) u.cargo = c.cargo;
      if (c.area) u.area = c.area;
      if (c.activo === false) desactivar(u);
      if (c.activo === true) u.activo = true;
      u.inooworkEmpleadoId = e.id;
      if (e.username) u.inooworkUsuario = e.username;
      u.inooworkEstado = "SINCRONIZADO";
      u.inooworkError = null;
      if (enlazada || Object.keys(c).length) personasActualizadas++;
      continue;
    }
    if (e.status === "inactive") continue;
    const correoNuevo = correo ?? (compartido ? aliasDeCorreo(compartido, e.id) : null);
    if (!correoNuevo) {
      empleadosSinCorreo.push(e.id);
      continue;
    }
    const area = areaDeDepartamento(e.department);
    const n: D.UsuarioDemo = {
      id: nuevoId(1), nombre: e.name.trim(), email: correoNuevo, cargo: e.role?.trim() || null, iniciales: inicialesDe(e.name), tipo: "EQUIPO",
      rolEquipo: e.department?.trim().toLowerCase() === "finanzas" ? "FINANZAS" : area ? ROL_DEL_AREA[area] : ROL_SIN_AREA, area, activo: true,
      inooworkEmpleadoId: e.id, inooworkUsuario: e.username ?? null, inooworkEstado: "SINCRONIZADO", inooworkError: null, claveDemo: "demo1234",
    };
    // Lo que llega solo por la sincronización nunca entra con nivel ADMIN: lo decide un super usuario.
    if (nivelDe(n) === "ADMIN") {
      n.nivelAcceso = "PROYECTO";
      n.rolEquipo = ROL_SIN_AREA;
    }
    E.usuarios.push(n);
    emitir("equipo.persona_creada", null, { usuarioId: n.id, email: n.email, nombre: n.nombre, origen: "INOOWORK" });
    personasCreadas++;
  }
  // Jefes, al final: el supervisor puede haber llegado en el mismo envío. Se ignoran los que harían un ciclo.
  for (const e of b.empleados ?? []) {
    if (e.supervisorUsername === undefined) continue;
    const u = E.usuarios.find((x) => x.tipo === "EQUIPO" && x.inooworkEmpleadoId === e.id);
    if (!u) continue;
    const sup = e.supervisorUsername?.trim().toLowerCase();
    const jefe = sup ? E.usuarios.find((x) => x.tipo === "EQUIPO" && ((x.inooworkUsuario ?? "").toLowerCase() === sup || x.email.toLowerCase() === sup)) : undefined;
    const nuevo = jefe && !errorReportaA(u.id, jefe.id, (id) => E.usuarios.find((x) => x.id === id)?.reportaAId ?? null) ? jefe.id : sup ? u.reportaAId ?? null : null;
    if (nuevo !== (u.reportaAId ?? null)) u.reportaAId = nuevo;
  }
  for (const id of b.empleadosEliminados ?? []) {
    const u = E.usuarios.find((x) => x.tipo === "EQUIPO" && x.inooworkEmpleadoId === id);
    // Nunca se queda el portal sin super usuario por algo que pasó en InooWork.
    if (u?.esSuperUsuario && !E.usuarios.some((x) => x.esSuperUsuario && x.activo !== false && x.id !== u.id)) continue;
    if (u && desactivar(u)) personasActualizadas++;
  }
  return { personasCreadas, personasActualizadas, empleadosSinCorreo };
}

function aplicarSincronizacion(b: Partial<S<"SincronizacionInooWork">>) {
  const personas = sincronizarEmpleados(b);
  let hitosActualizados = 0;
  let ticketsActualizados = 0;
  const ahora = new Date().toISOString();
  for (const pr of b.proyectos ?? []) {
    const servicioId = Object.entries(PROYECTO_INOOWORK).find(([, id]) => id === pr.inooworkProyectoId)?.[0];
    if (!servicioId) continue;
    // Copia saneada: solo título, estado, fechas y responsable; nunca notas internas (decisión 5).
    E.hitosInooWork[servicioId] = pr.items.map((it, i) => ({
      id: D.uid(15, 5000 + i), grupo: it.grupo ?? null, titulo: it.name, estado: ESTADO_HITO[it.status] ?? "SIN_INICIAR",
      fechaInicio: null, fechaFin: it.dueDate ?? null, esperaCliente: it.grupo === "Cliente", nota: null, responsableNombre: it.assigneeName ?? null,
    }));
    E.sincronizadoEn[servicioId] = ahora;
    hitosActualizados += pr.items.length;
  }
  for (const tk of b.tickets ?? []) {
    const t = E.tickets.find((x) => x.id === tk.ticketId);
    if (!t) continue;
    const de = t.estado;
    t.estado = tk.estado;
    if (tk.urgencia) t.urgencia = tk.urgencia;
    if (tk.urgenciaJustificacion) t.urgenciaJustificacion = tk.urgenciaJustificacion;
    if (tk.areaAsignada) t.areaAsignada = tk.areaAsignada;
    if (tk.asignadoNombre) t.asignadoNombre = tk.asignadoNombre;
    if (tk.inooworkRef) t.inooworkRef = tk.inooworkRef;
    if (tk.asignadoNombre) t.resumenEstado = tk.estado === "RESUELTO" ? "Resolvimos tu solicitud." : `${tk.asignadoNombre} está revisando tu solicitud.`;
    for (const m of (tk.mensajes ?? []).filter((x) => !x.interno)) {
      if (!(t.mensajes ?? []).some((x) => x.creadoEn === m.creadoEn && x.texto === m.texto)) (t.mensajes ??= []).push({ autor: m.autorNombre, texto: m.texto, creadoEn: m.creadoEn });
    }
    t.actualizadoEn = ahora;
    if (de !== t.estado) {
      emitir("ticket.estado_cambiado", E.clientes[0].id, { ticketId: t.id, numero: t.numero, deEstado: de, estado: t.estado, usuarioId: null });
      if (t.estado === "RESUELTO") registrarCorreo(E.usuarios[0].email, `Ticket #${t.numero} resuelto`, "ticket.resuelto");
    }
    ticketsActualizados++;
  }
  return { hitosActualizados, ticketsActualizados, ...personas };
}

ruta("POST", "/panel/personas/:id/traspaso", async (ctx, p, _q, req) => {
  exigirPermiso(ctx, "GESTIONAR_EQUIPO");
  const b = await cuerpo<{ aId?: unknown }>(req);
  if (b.aId === p.id || !esDelEquipo(b.aId)) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "aId", mensaje: "Elige a otra persona activa del equipo" }]);
  if (!E.usuarios.some((u) => u.id === p.id && u.tipo === "EQUIPO")) throw new ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona del equipo");
  const a = b.aId as string;
  let cuentas = 0, proyectos = 0, tareas = 0;
  for (const c of E.clientes) if (amDe(c) === p.id) { c.accountManagerId = a; cuentas++; }
  for (const s of E.servicios) if (s.responsableId === p.id && s.estado !== "FINALIZADO") { s.responsableId = a; proyectos++; }
  for (const t of E.tareas) if (t.responsableId === p.id && t.estado !== "HECHA") { t.responsableId = a; tareas++; }
  return { cuentas, proyectos, tareas };
});

ruta("POST", "/panel/personas/importar-inoowork", (ctx) => {
  exigirSuperUsuario(ctx);
  throw new ErrorApi(409, "INOOWORK_NO_CONECTADO", "InooWork todavía no está conectado", "En el entorno de pruebas InooWork siempre está simulado.");
});

ruta("POST", "/clientes/:id/miembros/:usuario/enlace-acceso", (ctx, p) => {
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Solo para personas del equipo");
  soloEquipo(ctx);
  accesoCliente(ctx, p.id, true);
  exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  if (!E.miembros.some((m) => m.clienteId === p.id && m.usuarioId === p.usuario)) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa persona no tiene acceso a esta cuenta");
  const token = `enlace-${nuevoId(1)}`;
  E.enlacesClave[token] = p.usuario;
  return { ruta: rutaCrearClave(token), expiraEn: new Date(Date.now() + DIAS_ENLACE_ACCESO * 86_400_000).toISOString() };
});

/** 24 nov: volver a mandar la bienvenida (en la API simulada solo responde; no hay correos). */
ruta("POST", "/clientes/:id/miembros/:usuario/reenviar-bienvenida", (ctx, p) => {
  if (ctx.esServicio) throw new ErrorApi(403, "SIN_PERMISO", "Solo para personas del equipo");
  soloEquipo(ctx);
  accesoCliente(ctx, p.id, true);
  exigirRol(ctx, p.id, ["ACCOUNT_MANAGER", "ADMIN"]);
  if (!E.miembros.some((m) => m.clienteId === p.id && m.usuarioId === p.usuario)) throw new ErrorApi(404, "NO_ENCONTRADO", "Esa persona no tiene acceso a esta cuenta");
  return { __status: 202, email: E.usuarios.find((u) => u.id === p.usuario)?.email ?? "" };
});

ruta("POST", "/integraciones/inoowork/sincronizacion", async (ctx, _p, _q, req) => {
  soloServicio(ctx);
  return aplicarSincronizacion(await cuerpo<Partial<S<"SincronizacionInooWork">>>(req));
});

/** Webhook de InooWork: sin API key, firmado con HMAC-SHA256 del cuerpo y marca de tiempo (≤ 5 min). */
async function webhookInooWork(req: Request): Promise<Response> {
  const cuerpoTexto = await req.text();
  const firma = req.headers.get("x-inoo-firma") ?? "";
  const ts = Number(req.headers.get("x-inoo-timestamp"));
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) throw new ErrorApi(401, "FIRMA_VENCIDA", "Marca de tiempo ausente o con más de 5 minutos");
  const esperada = `sha256=${await hmacHex(SECRETO_INOOWORK(), `${ts}.${cuerpoTexto}`)}`;
  if (firma.length !== esperada.length || firma !== esperada) throw new ErrorApi(401, "FIRMA_INVALIDA", "Firma HMAC inválida");
  let b: Partial<S<"SincronizacionInooWork">>;
  try {
    b = JSON.parse(cuerpoTexto);
  } catch {
    throw new ErrorApi(400, "VALIDACION", "El cuerpo debe ser JSON válido");
  }
  aplicarSincronizacion(b);
  return new Response(null, { status: 204 });
}

// ───────────────────────────────────────────── despachador

function coincide(patron: string, camino: string) {
  const a = patron.split("/").filter(Boolean);
  const b = camino.split("/").filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

function problema(e: ErrorApi): Response {
  return new Response(
    JSON.stringify({ type: `https://clientes.inoo.pe/errores/${e.codigo.toLowerCase().replace(/_/g, "-")}`, title: e.titulo, status: e.status, codigo: e.codigo, detail: e.detalle, errores: e.errores }),
    { status: e.status, headers: { "content-type": "application/problem+json" } },
  );
}

/** Credenciales del entorno de pruebas (sustituye al Hosted UI de Cognito). */
async function registrarInvitadoMock(req: Request) {
  const b = await cuerpo<Record<string, unknown>>(req);
  const t = (k: string) => (typeof b[k] === "string" ? (b[k] as string).trim() : "");
  const email = t("email").toLowerCase();
  const nombre = t("nombre").replace(/\s+/g, " ");
  const errores: { campo: string; mensaje: string }[] = [];
  if (nombre.length < 2 || nombre.length > 120) errores.push({ campo: "nombre", mensaje: "Escribe tu nombre" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) errores.push({ campo: "email", mensaje: "Escribe un correo válido" });
  const errorClave = errorClaveNueva(b.clave);
  if (errorClave) errores.push({ campo: "clave", mensaje: errorClave });
  if (errores.length) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, errores);
  await TABLEROS.enlaceInvitado(b.token);
  if (E.usuarios.some((u) => u.email.toLowerCase() === email)) throw new ErrorApi(409, "YA_TIENE_CUENTA", "Ese correo ya tiene cuenta en el portal", "Ingresa con tu contraseña y vuelve a abrir el enlace.");
  const u: D.UsuarioDemo = {
    id: crypto.randomUUID(), nombre, email, cargo: null, iniciales: nombre.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(),
    tipo: "INVITADO", rolEquipo: null, area: null, claveDemo: b.clave as string,
  };
  await TABLEROS.unirse(b.token, { empleadoId: idInvitado(u.id), esAdmin: false, usuarioId: u.id, nombre, email });
  E.usuarios.push(u);
  return { token: `demo.${u.id}`, refreshToken: null, tipo: "INVITADO", clienteId: null };
}

async function ingresar(req: Request) {
  const b = await cuerpo<{ email?: string; clave?: string }>(req);
  const quien = (b.email ?? "").trim().toLowerCase();
  // El equipo también entra con su usuario de InooWork (en demo: lo que va antes de la @ de su correo).
  const u = E.usuarios.find((x) => x.email.toLowerCase() === quien)
    ?? (quien && !quien.includes("@") ? E.usuarios.find((x) => x.tipo === "EQUIPO" && ((x.inooworkUsuario ?? "").toLowerCase() === quien || x.email.toLowerCase().split("@")[0] === quien)) : undefined);
  if (!u || u.claveDemo !== b.clave || u.activo === false) throw new ErrorApi(401, "CREDENCIALES_INVALIDAS", "Correo o contraseña incorrectos");
  const clienteId = E.miembros.find((m) => m.usuarioId === u.id)?.clienteId ?? null;
  return { token: `demo.${u.id}`, tipo: u.tipo, clienteId, ...(u.esCuentaPruebas ? { cuentaPruebas: true } : {}) };
}

/**
 * Atiende una solicitud a /api/v1/*. `base` es el prefijo que se quita del camino.
 * Latencia artificial opcional (MOCK_LATENCIA_MS) para probar estados de carga.
 */
export async function manejarSolicitud(req: Request, base = "/api/v1", latenciaMs = 0): Promise<Response> {
  const url = new URL(req.url, "http://localhost");
  const camino = url.pathname.startsWith(base) ? url.pathname.slice(base.length) || "/" : url.pathname;
  if (latenciaMs) await new Promise((r) => setTimeout(r, latenciaMs));
  try {
    if (req.method === "POST" && camino === "/__pruebas/ingresar") return Response.json(await ingresar(req));
    // Ingreso (contrato /sesion/*): el entorno de pruebas usa las credenciales de prueba; Cognito solo en el backend real.
    if (req.method === "POST" && camino === "/sesion/ingresar") return Response.json(await ingresar(req));
    if (req.method === "POST" && camino === "/sesion/olvide-clave") return Response.json({ metodo: "ENLACE" });
    // 17 nov: invitados de afuera: qué dice el enlace y crear la cuenta con él.
    if (req.method === "POST" && camino === "/sesion/enlace-invitado") return Response.json(await TABLEROS.enlaceInvitado((await cuerpo<{ token?: unknown }>(req)).token));
    if (req.method === "POST" && camino === "/sesion/invitado") return Response.json(await registrarInvitadoMock(req));
    if (req.method === "POST" && camino === "/sesion/desde-inoowork") {
      const b = await cuerpo<{ pase?: unknown }>(req);
      const empleado = typeof b.pase === "string" ? leerPaseInooWork(b.pase) : null;
      if (!empleado) throw new ErrorApi(401, "PASE_NO_VALIDO", "El acceso desde InooWork venció", "Vuelve a abrir el portal desde InooWork, o ingresa con tu usuario.");
      const u = E.usuarios.find((x) => x.tipo === "EQUIPO" && x.activo !== false && x.inooworkEmpleadoId === empleado);
      if (!u) throw new ErrorApi(403, "CUENTA_NO_ENLAZADA", "Tu usuario de InooWork no está enlazado al portal");
      return Response.json({ token: `demo.${u.id}`, tipo: "EQUIPO", clienteId: null });
    }
    if (req.method === "POST" && camino === "/sesion/crear-clave") {
      const b = await cuerpo<{ token?: string; clave?: unknown }>(req);
      const error = errorClaveNueva(b.clave);
      if (error) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "clave", mensaje: error }]);
      const u = E.usuarios.find((x) => x.id === E.enlacesClave[b.token ?? ""]);
      if (!u) throw new ErrorApi(422, "VALIDACION", "Revisa los campos marcados", undefined, [{ campo: "token", mensaje: "Este enlace ya se usó o venció. Pídele uno nuevo a tu equipo Inoo." }]);
      for (const k of Object.keys(E.enlacesClave)) if (E.enlacesClave[k] === u.id) delete E.enlacesClave[k];
      u.claveDemo = b.clave as string;
      return Response.json({ token: `demo.${u.id}`, refreshToken: null, tipo: u.tipo, clienteId: E.miembros.find((m) => m.usuarioId === u.id)?.clienteId ?? null });
    }
    // 16 nov: la API simulada no pide el 2FA al ingresar (no hay desafíos que verificar).
    if (req.method === "POST" && camino === "/sesion/verificar-2fa") throw new ErrorApi(401, "DESAFIO_VENCIDO", "Pasó mucho tiempo", "Vuelve a ingresar tu contraseña.");
    if (req.method === "POST" && ["/sesion/nueva-clave", "/sesion/restablecer", "/sesion/renovar"].includes(camino)) {
      throw new ErrorApi(409, "SOLO_COGNITO", "Disponible solo con el ingreso de producción (Cognito)");
    }
    if (req.method === "POST" && camino === "/__pruebas/reiniciar") {
      reiniciarMock();
      return new Response(null, { status: 204 });
    }
    if (req.method === "GET" && camino === "/__pruebas/eventos") {
      // Outbox del entorno de pruebas (lo que el despachador real entregaría a n8n).
      const desde = Number(url.searchParams.get("desde") ?? 0);
      return Response.json({ datos: E.outbox.filter((e) => e.id > desde) });
    }
    if (req.method === "POST" && camino === "/webhooks/inoowork") return await webhookInooWork(req);
    // Conexiones personales (9 nov): la vuelta del servicio, sin sesión. En la demo no hay Google: se conecta sola.
    const vuelta = camino.match(/^\/conexiones\/([a-z-]{3,30})\/vuelta$/);
    if (vuelta && req.method === "GET") return vueltaConexionMock(req, vuelta[1]);
    const conVideo = await videoMock(req, camino);
    if (conVideo) return conVideo;
    // Pasarela de IA del equipo: entra con la llave de Jarvis, no con la sesión del portal.
    if (camino.startsWith("/ia-equipo/")) return await pasarelaIa(req, camino.slice("/ia-equipo".length), almacenMock);
    const publico = req.method === "GET" ? camino.match(/^\/publico\/([0-9a-f]{64})$/) : null;
    if (publico) return archivoPublicoMock(publico[1], req);
    const formulario = camino.match(/^\/publico\/formularios\/([0-9a-f]{64})(\/.*)?$/);
    if (formulario) return await formularioPublicoMock(req, formulario[1], formulario[2] ?? "");
    if (req.method === "PUT" && camino.startsWith("/__pruebas/subidas/")) {
      // Simula el PUT directo a S3 con URL prefirmada: no lleva el token del portal.
      return new Response(null, { status: 200 });
    }
    if (req.method === "POST" && camino === "/navegador/vincular") return Response.json(await vincularNavegadorMock(req));
    const ctx = autenticar(req);
    if (ctx.navegador && !(camino.startsWith("/navegador/") || camino.startsWith("/jarvis/") || camino.startsWith("/me/jarvis/") || camino === "/me")) {
      throw new ErrorApi(403, "SIN_PERMISO", "La extensión de Chrome solo usa Jarvis");
    }
    if (ctx.usuario.tipo === "CLIENTE") registrarActividad(E.miembros.filter((m) => m.usuarioId === ctx.usuario.id).map((m) => m.clienteId));
    const clave = req.headers.get("idempotency-key");
    if (clave && req.method === "POST") {
      const previa = E.idempotencia.get(`${ctx.usuario.id}:${clave}`);
      if (previa) return Response.json(previa.cuerpo, { status: previa.status, headers: { "idempotent-replayed": "true" } });
    }
    for (const [metodo, patron, fn] of RUTAS) {
      if (metodo !== req.method) continue;
      const params = coincide(patron, camino);
      if (!params) continue;
      const resultado = await fn(ctx, params, url.searchParams, req);
      if (resultado instanceof Response) return resultado;
      if (resultado === null || resultado === undefined) return new Response(null, { status: 204 });
      let status = 200;
      let datos: Json = resultado as Json;
      if (!Array.isArray(resultado) && typeof resultado === "object" && "__status" in (resultado as object)) {
        const { __status, ...resto } = resultado as { __status: number };
        status = __status;
        datos = resto;
      }
      if (clave && req.method === "POST") E.idempotencia.set(`${ctx.usuario.id}:${clave}`, { status, cuerpo: datos });
      return Response.json(datos, { status });
    }
    throw new ErrorApi(404, "RUTA_NO_IMPLEMENTADA", `El entorno de pruebas no implementa ${req.method} ${camino}`, "Usa el mock de Prism (puerto 4010) para el resto del contrato.");
  } catch (e) {
    if (e instanceof ErrorApi) return problema(e);
    console.error(e);
    return problema(new ErrorApi(500, "ERROR_INTERNO", "Algo salió mal en el entorno de pruebas"));
  }
}

export const RUTAS_IMPLEMENTADAS = RUTAS.map(([m, p]) => `${m} ${p.replace(/:(\w+)/g, "{$1}")}`);
