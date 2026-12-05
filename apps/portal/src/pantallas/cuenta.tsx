"use client";
/**
 * «Mi cuenta» (reunión 12 oct): se abre desde la foto de perfil. Reúne lo que el cliente consulta poco:
 * sus datos y contrato, pagos, usuarios, correos y ayuda. Así el menú queda en lo que usa a diario y el
 * soporte queda a mano para quien lo busca, sin estar en primera pantalla (como en la app de un banco).
 * El WhatsApp de Ayuda es la línea pública de Inoo, hasta que cada área tenga la suya.
 */
import { SeccionDosPasos } from "./dos-pasos";
import { useState, type FormEvent, type ReactNode } from "react";
import { LuFileText, LuMail, LuMessageCircle, LuTicket } from "react-icons/lu";
import { descargarDesde, actualizarSesion, api, clienteActivo, Enlace, fCorta, fDiaHora, fDiaMes, type ProblemaApi, useConsulta, useNavegacion, type S, rolCliente, cuentaActiva, vistaClienteActiva } from "../base";
import { Cabecera, Cargando, ErrorCarga, Estructura, Etiqueta, useAviso, usePortal } from "../componentes";

export const PESTANAS_CUENTA = [
  { a: "/cuenta", texto: "Mi cuenta" },
  { a: "/cuenta/pagos", texto: "Pagos", soloAdmin: true },
  { a: "/cuenta/usuarios", texto: "Usuarios" },
  { a: "/cuenta/notificaciones", texto: "Notificaciones" },
  { a: "/cuenta/ayuda", texto: "Ayuda" },
];

const ROL_CLIENTE: Record<string, string> = { ADMIN_CLIENTE: "Administra la cuenta", APROBADOR: "Aprueba entregables", LECTOR: "Solo lectura" };
const DESTINATARIOS: Record<string, string> = { MIEMBROS_CLIENTE: "Tu equipo", ACCOUNT_MANAGER: "Inoo", AMBOS: "Tu equipo e Inoo" };

export function PantallaCuenta() {
  return (
    <Estructura espacio="cliente" migas="Mi cuenta">
      <Cuenta />
    </Estructura>
  );
}

function Cuenta() {
  const { ruta } = useNavegacion();
  const { sesion } = usePortal();
  const esAdmin = rolCliente(sesion) === "ADMIN_CLIENTE";
  const pestanas = PESTANAS_CUENTA.filter((x) => !x.soloAdmin || esAdmin);
  const actual = pestanas.find((x) => x.a === ruta)?.a ?? "/cuenta";
  return (
    <>
      <Cabecera antetitulo={cuentaActiva(sesion)?.nombre} titulo="Mi cuenta" bajada="Tus datos, pagos, usuarios y cómo contactarnos." />
      <nav className="pestanas" role="tablist" aria-label="Secciones de mi cuenta" style={{ marginBottom: 20, maxWidth: "100%", overflowX: "auto" }}>
        {pestanas.map((x) => (
          <Enlace key={x.a} a={x.a} role="tab" aria-selected={x.a === actual} className="pestana" style={{ display: "inline-flex", alignItems: "center", whiteSpace: "nowrap" }}>
            {x.texto}
          </Enlace>
        ))}
      </nav>
      {actual === "/cuenta" && <MisDatos />}
      {actual === "/cuenta/pagos" && <Pagos />}
      {actual === "/cuenta/usuarios" && (
        <div className="pila">
          <Usuarios esAdmin={esAdmin} />
          {esAdmin && <CambioResponsable />}
        </div>
      )}
      {actual === "/cuenta/notificaciones" && <Notificaciones />}
      {actual === "/cuenta/ayuda" && <Ayuda />}
    </>
  );
}

const Tarjeta = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="tarjeta" style={{ padding: "22px 20px", display: "grid", gap: 14, alignContent: "start" }}>
    <h2 className="tarjeta-titulo">{titulo}</h2>
    {children}
  </section>
);
const Dato = ({ etiqueta, children }: { etiqueta: string; children: ReactNode }) => (
  <div style={{ display: "grid", gap: 4 }}>
    <span className="texto-xs texto-muted">{etiqueta}</span>
    <span className="texto-sm negrita">{children}</span>
  </div>
);

// ───────────────────────────── Mi cuenta

export function CambiarClave() {
  const avisar = useAviso();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (nueva !== repetir) return setErrores({ repetir: "Las contraseñas no coinciden" });
    setErrores({});
    setEnviando(true);
    try {
      const r = await api<{ token: string }>("/me/clave", { metodo: "POST", cuerpo: { actual, nueva } });
      actualizarSesion({ token: r.token });
      setActual(""); setNueva(""); setRepetir("");
      avisar({ titulo: "Cambiamos tu contraseña", texto: "Se cerró tu sesión en los demás dispositivos." });
    } catch (x) {
      const p = x as ProblemaApi;
      if (p.errores?.length) setErrores(Object.fromEntries(p.errores.map((y) => [y.campo, y.mensaje])));
      else avisar({ titulo: "No pudimos cambiarla", texto: p.titulo });
    } finally {
      setEnviando(false);
    }
  };
  const campo = (id: string, etiqueta: string, valor: string, cambiar: (v: string) => void, auto: string) => (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="entrada"><input id={id} type="password" autoComplete={auto} value={valor} onChange={(e) => cambiar(e.target.value)} required /></div>
      {errores[id.replace("clave-", "")] && <p className="texto-xs" role="alert" style={{ color: "var(--c-alerta)" }}>{errores[id.replace("clave-", "")]}</p>}
    </div>
  );
  return (
    <Tarjeta titulo="Cambiar contraseña">
      <form className="pila" style={{ gap: 12 }} onSubmit={enviar}>
        {campo("clave-actual", "Contraseña actual", actual, setActual, "current-password")}
        {campo("clave-nueva", "Contraseña nueva", nueva, setNueva, "new-password")}
        {campo("clave-repetir", "Repite la nueva", repetir, setRepetir, "new-password")}
        <button className="boton boton--primario" style={{ justifySelf: "start" }} disabled={enviando || !actual || !nueva || !repetir}>Cambiar contraseña</button>
      </form>
    </Tarjeta>
  );
}

function MisDatos() {
  const { sesion } = usePortal();
  const avisar = useAviso();
  const { datos: c, error, recargar } = useConsulta<S<"Cliente">>(`/clientes/${clienteActivo()}`);
  if (error) return <ErrorCarga error={error} reintentar={recargar} />;
  if (!c || !sesion) return <Cargando />;
  const verContrato = async () => {
    try {
      const u = await api<{ url: string }>(`/clientes/${clienteActivo()}/plan/contrato`);
      descargarDesde(u.url);
    } catch {
      avisar({ titulo: "No encontramos el contrato", texto: "Pídeselo a tu equipo Inoo." });
    }
  };
  return (
    <div className="grid-2" style={{ alignItems: "start" }}>
      <Tarjeta titulo="Tus datos">
        <Dato etiqueta="Nombre">{sesion.usuario.nombre}</Dato>
        <Dato etiqueta="Correo">{sesion.usuario.email}</Dato>
        <Dato etiqueta="Tu permiso">{ROL_CLIENTE[rolCliente(sesion) ?? ""] ?? "—"}</Dato>
        <p className="texto-xs texto-muted">Para cambiar tus datos, escríbele a tu equipo Inoo.</p>
      </Tarjeta>
      {sesion.usuario.tipo === "CLIENTE" && <CambiarClave />}
      {sesion.usuario.tipo === "CLIENTE" && <SeccionDosPasos />}
      <Tarjeta titulo="Tu plan">
        <Dato etiqueta="Empresa">{c.nombre}</Dato>
        <Dato etiqueta="Plan">{c.plan?.nombre ?? "—"}</Dato>
        <Dato etiqueta="Vigencia">
          {c.plan ? `Del ${fCorta(c.plan.fechaInicio!)}${c.plan.fechaFin ? ` al ${fCorta(c.plan.fechaFin)}` : ""}` : "—"}
        </Dato>
        <Dato etiqueta="Responsable en Inoo">{c.accountManager?.nombre ?? "—"}</Dato>
        {c.plan?.tieneContrato && (
          <button className="boton" onClick={verContrato} style={{ justifySelf: "start" }}>
            <LuFileText size={16} /> Ver contrato
          </button>
        )}
      </Tarjeta>
    </div>
  );
}

// ───────────────────────────── Pagos (solo quien administra la cuenta)
// Reunión 15 oct: los pagos los lleva Administración y Finanzas. Aquí solo se ve si está al día;
// sin cuotas ni montos.

function Pagos() {
  const { datos: d, error, recargar } = useConsulta<S<"EstadoPago">>(`/clientes/${clienteActivo()}/estado-pago`);
  if (error) return <ErrorCarga error={error} reintentar={error.status === 403 ? undefined : recargar} />;
  if (!d) return <Cargando />;
  const atrasado = d.situacion === "ATRASADO";
  return (
    <div className="pila">
      <Tarjeta titulo="Estado de tus pagos">
        <div className="fila" style={{ gap: 12 }}>
          <Etiqueta tono={atrasado ? "rojo" : "verde"}>{atrasado ? `Atrasado · ${d.diasAtraso} ${d.diasAtraso === 1 ? "día" : "días"}` : "Al día"}</Etiqueta>
        </div>
        <p className="texto-sm" style={{ lineHeight: 1.5 }}>
          {atrasado
            ? "Tienes un pago pendiente. Si ya lo hiciste, envíale el comprobante a administración para actualizarlo."
            : "Estás al día con tus pagos. ¡Gracias!"}
        </p>
        <p className="texto-xs texto-muted">¿Dudas con una factura o un pago? Escríbele a administración desde la pestaña Ayuda.</p>
      </Tarjeta>
    </div>
  );
}

// ───────────────────────────── Usuarios
// Quien administra la cuenta invita a su gente (aprobador o solo lectura). Quitar y cambiar el permiso lo hace el equipo.

const PERMISO_INVITABLE: Record<"APROBADOR" | "LECTOR", string> = { APROBADOR: "Aprueba entregables", LECTOR: "Solo lectura" };

function Usuarios({ esAdmin }: { esAdmin: boolean }) {
  const { sesion } = usePortal();
  const avisar = useAviso();
  const puedeInvitar = esAdmin && !vistaClienteActiva();
  const miembros = useConsulta<{ datos: S<"Miembro">[] }>(esAdmin ? `/clientes/${clienteActivo()}/miembros` : null);
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<"APROBADOR" | "LECTOR">("LECTOR");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const invitar = async (e: FormEvent) => {
    e.preventDefault();
    setErrores({});
    setEnviando(true);
    try {
      await api(`/clientes/${clienteActivo()}/miembros`, { metodo: "POST", idempotente: true, cuerpo: { nombre: nombre.trim(), email: email.trim(), rol } });
      avisar({ titulo: `Invitamos a ${nombre.trim()}`, texto: "Le llega un correo para crear su contraseña." });
      setAbierto(false);
      setNombre("");
      setEmail("");
      setRol("LECTOR");
      void miembros.recargar();
    } catch (x) {
      const p = x as ProblemaApi;
      if (p.errores?.length) setErrores(Object.fromEntries(p.errores.map((y) => [y.campo, y.mensaje])));
      else avisar({ titulo: p.titulo, texto: p.detalle });
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Tarjeta titulo="Usuarios del portal">
      {!esAdmin ? (
        <p className="texto-sm texto-muted">La lista de usuarios la ve la persona que administra la cuenta. Para dar acceso a alguien más, escríbele a tu equipo Inoo.</p>
      ) : miembros.error ? (
        <ErrorCarga error={miembros.error} reintentar={miembros.recargar} />
      ) : !miembros.datos ? (
        <Cargando />
      ) : (
        <>
          {puedeInvitar && (
            <div className="fila" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="boton boton--chico boton--primario" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
                Invitar
              </button>
            </div>
          )}
          <div className="tabla-envoltura">
            <table className="tabla tabla--tarjetas" style={{ fontSize: "var(--t-xs)" }}>
              <thead>
                <tr>
                  <th>Persona</th>
                  <th>Permiso</th>
                </tr>
              </thead>
              <tbody>
                {miembros.datos.datos.map((m) => (
                  <tr key={m.usuarioId} style={{ cursor: "default" }}>
                    <td>
                      <p className="negrita">
                        {m.nombre} {m.usuarioId === sesion?.usuario.id && <span className="texto-muted">(tú)</span>}
                      </p>
                      <p className="texto-xs texto-muted" style={{ marginTop: 4 }}>
                        {m.email} {m.invitacionPendiente && <Etiqueta tono="ambar">Invitación pendiente</Etiqueta>}
                      </p>
                    </td>
                    <td data-etiqueta="Permiso">{ROL_CLIENTE[m.rol] ?? m.rol}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {puedeInvitar && abierto && (
            <form aria-label="Invitar a tu equipo" className="pila" style={{ gap: 12 }} onSubmit={(e) => void invitar(e)}>
              <div className="campo">
                <label htmlFor="inv-nombre">Nombre</label>
                <div className="entrada"><input id="inv-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" required /></div>
                {errores.nombre && <p className="texto-xs" role="alert" style={{ color: "var(--c-alerta)" }}>{errores.nombre}</p>}
              </div>
              <div className="campo">
                <label htmlFor="inv-email">Correo</label>
                <div className="entrada"><input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required /></div>
                {errores.email && <p className="texto-xs" role="alert" style={{ color: "var(--c-alerta)" }}>{errores.email}</p>}
              </div>
              <div className="campo">
                <label htmlFor="inv-rol">Permiso</label>
                <select id="inv-rol" className="input" value={rol} onChange={(e) => setRol(e.target.value as "APROBADOR" | "LECTOR")}>
                  {(Object.keys(PERMISO_INVITABLE) as ("APROBADOR" | "LECTOR")[]).map((x) => <option key={x} value={x}>{PERMISO_INVITABLE[x]}</option>)}
                </select>
                {errores.rol && <p className="texto-xs" role="alert" style={{ color: "var(--c-alerta)" }}>{errores.rol}</p>}
              </div>
              <p className="texto-xs texto-muted">Le llega un correo para crear su contraseña. Todavía no ve los proyectos compartidos: eso lo activa tu equipo Inoo. No puedes quitar accesos ni nombrar a otro administrador.</p>
              <div className="fila" style={{ gap: 10, flexWrap: "wrap" }}>
                <button className="boton boton--primario" disabled={enviando || !nombre.trim() || !email.trim()}>Enviar invitación</button>
                <button type="button" className="boton" onClick={() => { setAbierto(false); setErrores({}); }}>Cancelar</button>
              </div>
            </form>
          )}
          <p className="texto-xs texto-muted">
            {puedeInvitar
              ? "Puedes invitar a tu equipo como aprobador o solo lectura. Para quitar un acceso o cambiar un permiso, escríbele a tu equipo Inoo."
              : "Desde esta vista no se invitan usuarios. Quien administra la cuenta lo hace desde su sesión."}
          </p>
        </>
      )}
    </Tarjeta>
  );
}


// ───────────────────────────── Cambio de responsable (reunión 12 oct)

type Responsable = { responsable: S<"PersonaMini"> | null; solicitudes: S<"SolicitudResponsable">[] };

/** Si quien sigue la cuenta deja la empresa, deja los datos de su sucesor; el equipo lo aprueba y le da acceso. */
function CambioResponsable() {
  const avisar = useAviso();
  const { datos: d, recargar } = useConsulta<Responsable>(`/clientes/${clienteActivo()}/cambio-responsable`);
  const [abierto, setAbierto] = useState(false);
  const [f, setF] = useState({ nombre: "", email: "", telefono: "", cargo: "", motivo: "" });
  const [quitar, setQuitar] = useState(true);
  const [errores, setErrores] = useState<Record<string, string>>({});
  if (!d) return <Cargando />;
  const pendiente = d.solicitudes.find((x) => x.estado === "PENDIENTE");
  const ultima = d.solicitudes[0];
  const enviar = async () => {
    setErrores({});
    try {
      await api(`/clientes/${clienteActivo()}/cambio-responsable`, { metodo: "POST", cuerpo: { ...f, quitarAccesoAnterior: quitar }, idempotente: true });
      avisar({ titulo: "Solicitud enviada", texto: "Tu equipo Inoo contactará a tu sucesor y le dará acceso." });
      setAbierto(false);
      void recargar();
    } catch (e) {
      const p = e as ProblemaApi;
      setErrores(Object.fromEntries(p.errores.map((x) => [x.campo, x.mensaje])));
      if (!p.errores.length) avisar({ titulo: p.titulo, texto: p.detalle });
    }
  };
  const campo = (k: keyof typeof f, etiqueta: string, tipo = "text") => (
    <div className="campo">
      <label htmlFor={`resp-${k}`}>{etiqueta}</label>
      <div className="entrada">
        <input id={`resp-${k}`} type={tipo} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={!!errores[k]} />
      </div>
      {errores[k] && (
        <span className="ayuda-campo" role="alert" style={{ color: "var(--c-alerta)" }}>
          {errores[k]}
        </span>
      )}
    </div>
  );
  return (
    <Tarjeta titulo="Responsable de la cuenta">
      <Dato etiqueta="Hoy sigue la cuenta">{d.responsable?.nombre ?? "Tu equipo Inoo la está asignando"}</Dato>
      {pendiente ? (
        <p className="texto-sm">
          <Etiqueta tono="azul">En revisión</Etiqueta> Pediste que <strong>{pendiente.nombre}</strong> ({pendiente.email}) sea el nuevo responsable. Te avisaremos cuando tenga acceso.
        </p>
      ) : (
        <>
          {ultima?.estado === "RECHAZADA" && (
            <p className="texto-xs" style={{ color: "var(--c-alerta)" }}>
              No pudimos hacer el último cambio: {ultima.notaEquipo}
            </p>
          )}
          <p className="texto-xs texto-muted">¿Dejas la empresa o cambia quién sigue los proyectos? Déjanos los datos de tu sucesor y le daremos acceso para que no se pierda el seguimiento.</p>
          {!abierto ? (
            <button className="boton" style={{ justifySelf: "start" }} onClick={() => setAbierto(true)}>
              Cambiar responsable
            </button>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {campo("nombre", "Nombre del nuevo responsable")}
              {campo("email", "Correo", "email")}
              {campo("telefono", "Teléfono", "tel")}
              {campo("cargo", "Cargo (opcional)")}
              {campo("motivo", "Motivo (opcional)")}
              <label className="fila texto-sm" style={{ gap: 8 }}>
                <input type="checkbox" checked={quitar} onChange={(e) => setQuitar(e.target.checked)} />
                Quitar mi acceso cuando se apruebe el cambio
              </label>
              <div className="fila" style={{ gap: 10 }}>
                <button className="boton boton--primario" onClick={() => void enviar()}>
                  Enviar solicitud
                </button>
                <button className="boton" onClick={() => setAbierto(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Tarjeta>
  );
}

// ───────────────────────────── Notificaciones (correos automáticos)

function Notificaciones() {
  const correos = useConsulta<{ reglas: S<"ReglaCorreo">[]; recientes: S<"CorreoEnviado">[] }>(`/clientes/${clienteActivo()}/correos-automaticos`);
  if (correos.error) return <ErrorCarga error={correos.error} reintentar={correos.recargar} />;
  if (!correos.datos) return <Cargando />;
  return (
    <div className="grid-2" style={{ alignItems: "start" }}>
      <Tarjeta titulo="Correos que te enviamos">
        {correos.datos.reglas.map((r) => (
          <div key={r.evento} className="fila" style={{ gap: 12 }}>
            <LuMail size={16} color="var(--c-primario)" />
            <span style={{ flex: 1 }}>
              <span className="negrita" style={{ display: "block", fontSize: "var(--t-xs)" }}>{r.descripcion}</span>
              <span className="texto-xs texto-muted">Para: {DESTINATARIOS[r.destinatarios ?? "MIEMBROS_CLIENTE"]}</span>
            </span>
            <Etiqueta tono={r.activa ? "verde" : "gris"}>{r.activa ? "Activo" : "Pausado"}</Etiqueta>
          </div>
        ))}
      </Tarjeta>
      <Tarjeta titulo="Últimos correos enviados">
        <div className="lista-suave">
          {correos.datos.recientes.map((c) => (
            <div key={c.id} className="fila-suave" style={{ padding: "12px 6px", display: "grid", gap: 4 }}>
              <span className="negrita" style={{ fontSize: "var(--t-xs)" }}>{c.asunto}</span>
              <span className="texto-xs texto-muted">
                {c.para} · {c.enviadoEn ? fDiaHora(c.enviadoEn) : "Pendiente"}
              </span>
            </div>
          ))}
        </div>
      </Tarjeta>
    </div>
  );
}

// ───────────────────────────── Ayuda (soporte escondido, con el canal humano directo)

/** La línea pública de WhatsApp de Inoo (inoo.pe/contacto). Se reemplaza si cada área tiene la suya. */
const CONTACTOS = [
  { area: "Pagos y facturación", detalle: "Facturas, detracciones y fechas de pago.", whatsapp: "51955229312" },
  { area: "Tu proyecto", detalle: "Avance, fechas de entrega o algo que te preocupa de un servicio.", whatsapp: "51955229312", responsable: true },
];

function Ayuda() {
  const { datos: c } = useConsulta<S<"Cliente">>(`/clientes/${clienteActivo()}`);
  return (
    <div className="pila">
      <Tarjeta titulo="¿Con quién hablo?">
        {CONTACTOS.map((x) => (
          <div key={x.area} className="fila entre" style={{ alignItems: "center", gap: 16 }}>
            <span>
              <span className="negrita" style={{ display: "block", fontSize: "var(--t-sm)" }}>{x.area}</span>
              <span className="texto-xs texto-muted">
                {x.detalle}
                {x.responsable && c?.accountManager ? ` Te atiende ${c.accountManager.nombre}.` : ""}
              </span>
            </span>
            <a className="boton boton--chico" href={`https://wa.me/${x.whatsapp}`} target="_blank" rel="noreferrer" style={{ whiteSpace: "nowrap" }}>
              <LuMessageCircle size={16} /> WhatsApp
            </a>
          </div>
        ))}
      </Tarjeta>
      <Tarjeta titulo="¿Algo no funciona en el portal?">
        <p className="texto-sm texto-muted">Si ves un error o algo que no carga, déjanos un ticket y lo revisamos.</p>
        <span className="fila" style={{ gap: 8, flexWrap: "wrap" }}>
          <Enlace a="/soporte/nuevo" className="boton" style={{ justifySelf: "start" }}>
            <LuTicket size={16} /> Reportar un problema
          </Enlace>
          {/* 13 nov (auditoría): los tickets ya enviados también se encuentran desde aquí. */}
          <Enlace a="/soporte" className="boton">Ver mis tickets</Enlace>
        </span>
      </Tarjeta>
    </div>
  );
}
