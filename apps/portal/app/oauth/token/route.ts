/**
 * 26 nov: canje del código (PKCE) y renovación para el MCP remoto. El acceso y la renovación apuntan a una
 * «conexión» (conexion_ia), que puede actuar como varias personas inscritas; el acceso dura 7 días y la
 * renovación 90. Los tokens viejos (de antes de compartir) llevan un solo usuario y se siguen aceptando.
 */
import { canjearCodigo, emitirAcceso, emitirRenovacion, leerRenovacion, VIGENCIA_ACCESO } from "../../../src/servidor/oauth-mcp";
import { firmarSesion, HORAS_SESION } from "../../../src/servidor/sesion-inoowork";
import { baseDatos } from "../../../src/servidor/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization" };
const fallo = (error: string) => Response.json({ error }, { status: 400, headers: { ...CORS, "cache-control": "no-store" } });
const enDb = () => (process.env.API_MODO ?? "mock") === "db";

/** Que siga siendo alguien activo del equipo y no haya cerrado sus sesiones después de `desde` (token viejo). */
async function sigueValida(usuarioId: string, desde?: number) {
  if (!enDb()) return true;
  const u = await (await baseDatos()).transaccion(async (c) =>
    (await c.query<{ tipo: string; activo: boolean; sesiones_desde: Date | null }>("SELECT tipo::text AS tipo, activo, sesiones_desde FROM usuario WHERE id = $1", [usuarioId])).rows[0]);
  return !!u && u.activo && u.tipo === "EQUIPO" && !(desde !== undefined && u.sesiones_desde && u.sesiones_desde.getTime() > desde + 2000);
}

/** Que la conexión siga existiendo (el dueño puede haberla borrado). Los miembros se validan luego, en el MCP. */
async function conexionExiste(conexionId: string) {
  if (!enDb()) return true;
  const row = await (await baseDatos()).transaccion(async (c) =>
    (await c.query("SELECT 1 FROM conexion_ia WHERE id = $1", [conexionId])).rows[0]);
  return !!row;
}

const tokensConexion = (conexionId: string) =>
  Response.json(
    { access_token: emitirAcceso(conexionId), token_type: "Bearer", expires_in: VIGENCIA_ACCESO, refresh_token: emitirRenovacion(conexionId), scope: "portal" },
    { headers: { ...CORS, "cache-control": "no-store" } },
  );

export async function POST(req: Request) {
  try {
    return await canjear(req);
  } catch {
    return Response.json({ error: "temporarily_unavailable" }, { status: 503, headers: CORS });
  }
}
async function canjear(req: Request) {
  const tipo = req.headers.get("content-type") ?? "";
  const b: Record<string, string> = tipo.includes("application/json")
    ? ((await req.json().catch(() => ({}))) as Record<string, string>)
    : Object.fromEntries(new URLSearchParams(await req.text()));
  if (b.grant_type === "authorization_code") {
    const r = canjearCodigo(b);
    if (!r.ok) return fallo(r.error);
    if (!(await conexionExiste(r.conexionId))) return fallo("invalid_grant");
    return tokensConexion(r.conexionId);
  }
  if (b.grant_type === "refresh_token") {
    const r = leerRenovacion(b.refresh_token);
    if (!r) return fallo("invalid_grant");
    if (r.cx) {
      if (!(await conexionExiste(r.cx))) return fallo("invalid_grant");
      return tokensConexion(r.cx);
    }
    if (r.u) {
      // Token viejo de un solo usuario: se sigue honrando con la sesión firmada clásica.
      if (!(await sigueValida(r.u, r.iat))) return fallo("invalid_grant");
      const s = firmarSesion(r.u);
      return Response.json(
        { access_token: s.token, token_type: "Bearer", expires_in: HORAS_SESION * 3600, refresh_token: b.refresh_token, scope: "portal" },
        { headers: { ...CORS, "cache-control": "no-store" } },
      );
    }
    return fallo("invalid_grant");
  }
  return fallo("unsupported_grant_type");
}
export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "POST, OPTIONS" } });
}
