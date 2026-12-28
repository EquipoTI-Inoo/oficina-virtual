/**
 * MCP remoto del portal (26 nov): POST con JSON-RPC (Streamable HTTP, sin SSE). Sin sesión válida responde 401
 * con la dirección de los metadatos de OAuth, para que Claude, Grok u otra IA abran «Conectar una IA» del portal.
 *
 * Dos tipos de token:
 *  - «a.…» → conexión compartida (conexion_ia): puede actuar como varias personas inscritas. Los miembros se
 *    leen en vivo; la identidad activa se guarda por sesión MCP (cabecera Mcp-Session-Id, o el token si no viene).
 *  - «iw.…» → token viejo de un solo usuario: se comporta como antes (una identidad, sin elegir).
 */
import { randomUUID } from "node:crypto";
import { atenderMcp, type CtxMcp } from "../../../src/servidor/mcp-remoto";
import { llamarComo } from "../../../src/servidor/despachar-api";
import { leerAcceso, origenPublico } from "../../../src/servidor/oauth-mcp";
import { cargarConexionIa } from "../../../src/servidor/conexion-ia";
import { firmarSesion } from "../../../src/servidor/sesion-inoowork";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id",
  "access-control-expose-headers": "www-authenticate, mcp-session-id",
};
// Validez de cada token (1 minuto), para no pedir /me en cada mensaje.
const vistos = new Map<string, { hasta: number; ok: boolean }>();
// Identidad activa por sesión MCP (se pierde al reiniciar: la IA vuelve a «entrar_como»; las escrituras fallan seguras).
const activas = new Map<string, string>();

function sinSesion(req: Request, motivo = "Conéctate con tu cuenta del portal") {
  const meta = `${origenPublico(req)}/.well-known/oauth-protected-resource/api/mcp`;
  return Response.json({ error: "invalid_token", error_description: motivo }, { status: 401, headers: { ...CORS, "www-authenticate": `Bearer resource_metadata="${meta}"` } });
}

async function esEquipo(llamar: ReturnType<typeof llamarComo>) {
  const me = await llamar("GET", "/me");
  const tipo = (me.json as { usuario?: { tipo?: string } } | null)?.usuario?.tipo;
  return me.status === 200 && tipo === "EQUIPO";
}

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return sinSesion(req);
  const origin = new URL(req.url).origin;

  let mensaje: unknown;
  try {
    mensaje = await req.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, { status: 400, headers: CORS });
  }
  const metodo = (mensaje as { method?: unknown } | null)?.method;
  // Id de sesión MCP: el que manda el cliente o, en el initialize, uno nuevo que le devolvemos.
  let sid = req.headers.get("mcp-session-id") ?? undefined;
  if (!sid && metodo === "initialize") sid = randomUUID();
  const claveSesion = sid ?? token;

  const acceso = leerAcceso(token);
  let ctx: CtxMcp;
  if (acceso?.cx) {
    // Conexión compartida.
    const cx = await cargarConexionIa(acceso.cx);
    const cache = vistos.get(token);
    if (!cache || cache.hasta < Date.now()) {
      const ok = !!cx && cx.miembros.some((m) => m.esDueno) && (await esEquipo(llamarComo(origin, firmarSesion(cx.dueno).token)));
      vistos.set(token, { hasta: Date.now() + 60_000, ok });
      if (vistos.size > 500) for (const [k, x] of vistos) if (x.hasta < Date.now()) vistos.delete(k);
    }
    if (!vistos.get(token)!.ok || !cx) return sinSesion(req, "Esa conexión ya no es válida: vuelve a conectarla");
    ctx = {
      modo: "compartida",
      dueno: cx.dueno,
      miembros: cx.miembros,
      activa: activas.get(claveSesion) ?? null,
      setActiva: (usuarioId) => activas.set(claveSesion, usuarioId),
      llamarPara: (usuarioId) => llamarComo(origin, firmarSesion(usuarioId).token),
    };
  } else {
    // Token viejo de un solo usuario (sesión firmada del equipo).
    const llamar = llamarComo(origin, token);
    const cache = vistos.get(token);
    if (!cache || cache.hasta < Date.now()) {
      vistos.set(token, { hasta: Date.now() + 60_000, ok: await esEquipo(llamar) });
      if (vistos.size > 500) for (const [k, x] of vistos) if (x.hasta < Date.now()) vistos.delete(k);
    }
    if (!vistos.get(token)!.ok) return sinSesion(req, "Solo el equipo de Inoo puede conectar una IA, o la sesión venció");
    ctx = { modo: "legacy", llamar };
  }

  const r = await atenderMcp(mensaje, ctx);
  const cabeceras = { ...CORS, ...(sid ? { "mcp-session-id": sid } : {}) };
  return r === null ? new Response(null, { status: 202, headers: cabeceras }) : Response.json(r, { headers: cabeceras });
}

export async function GET() {
  return new Response("Este MCP no usa SSE: manda POST.", { status: 405, headers: { ...CORS, allow: "POST" } });
}
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "POST, GET, OPTIONS" } });
}
