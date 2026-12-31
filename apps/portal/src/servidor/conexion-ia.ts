/**
 * Conexiones de IA compartidas (28 dic 2026). Una conexión del MCP (conexion_ia) puede actuar como varias
 * personas inscritas del equipo. Estas funciones las lee el route del MCP (fuera de RLS, como el canje de
 * tokens) para saber a quién puede «ser» una conexión. La inscripción y la gestión viven en api.ts.
 */
import { baseDatos, comoUsuario } from "./db";

const enDb = () => (process.env.API_MODO ?? "mock") === "db";

export interface MiembroConexion {
  id: string;
  nombre: string;
  estado: "PENDIENTE" | "APROBADO";
  esDueno: boolean;
}
export interface ConexionIa {
  id: string;
  app: string;
  dueno: string; // usuarioId del dueño = identidad por defecto en lecturas
  miembros: MiembroConexion[]; // solo personas activas del equipo (aprobadas y pendientes)
}

/** Carga la conexión con sus miembros vigentes (activos y del equipo). `null` si no existe o no estamos en db. */
export async function cargarConexionIa(conexionId: string): Promise<ConexionIa | null> {
  if (!enDb()) return null;
  return (await baseDatos()).transaccion(async (c) => {
    await comoUsuario(c, { usuarioId: "", tipo: "SERVICIO", clienteIds: [] });
    const cx = (await c.query<{ app: string; creada_por: string }>("SELECT app, creada_por FROM conexion_ia WHERE id = $1", [conexionId])).rows[0];
    if (!cx) return null;
    const filas = (await c.query<{ id: string; nombre: string; estado: "PENDIENTE" | "APROBADO"; activo: boolean; tipo: string }>(
      `SELECT u.id, u.nombre, m.estado, u.activo, u.tipo::text AS tipo
         FROM conexion_ia_miembro m JOIN usuario u ON u.id = m.usuario_id
        WHERE m.conexion_id = $1
        ORDER BY (m.usuario_id = $2) DESC, u.nombre`,
      [conexionId, cx.creada_por])).rows;
    return {
      id: conexionId,
      app: cx.app,
      dueno: cx.creada_por,
      miembros: filas
        .filter((x) => x.activo && x.tipo === "EQUIPO")
        .map((x) => ({ id: x.id, nombre: x.nombre, estado: x.estado, esDueno: x.id === cx.creada_por })),
    };
  });
}

/** Los ids que una conexión puede «ser» ahora mismo: miembros aprobados (incluido el dueño). */
export const idsAprobados = (cx: ConexionIa) => cx.miembros.filter((m) => m.estado === "APROBADO").map((m) => m.id);
