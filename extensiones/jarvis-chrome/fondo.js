// Jarvis de Inoo para Chrome (v2.3.0). Abre el panel lateral, mantiene el menú de clic derecho, recibe
// transcripciones de Meet/Zoom y dispara notificaciones cuando Jarvis espera permiso con el panel oculto.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "pagina", title: "Enviar esta página a Jarvis", contexts: ["page"] });
  chrome.contextMenus.create({ id: "seleccion", title: "Enviar «%s» a Jarvis", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "enlace", title: "Enviar este enlace a Jarvis", contexts: ["link"] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (tab?.windowId !== undefined) chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  const contexto = info.menuItemId === "enlace"
    ? { t: info.linkUrl, u: info.linkUrl, s: "" }
    : { t: (tab?.title || "").slice(0, 300), u: tab?.url || "", s: (info.menuItemId === "seleccion" ? info.selectionText || "" : "").slice(0, 6000) };
  chrome.storage.session.set({ contexto }).then(() => chrome.runtime.sendMessage({ tipo: "contexto" })).catch(() => {});
});

chrome.runtime.onMessage.addListener((m, sender, responder) => {
  if (m?.tipo === "transcripcion_reunion") {
    const contexto = {
      t: `Reunión: ${(m.titulo || "Sin título").slice(0, 200)}`,
      u: m.url || "",
      s: String(m.texto || "").slice(0, 12000),
    };
    chrome.storage.session
      .set({ contexto })
      .then(() => {
        chrome.runtime.sendMessage({ tipo: "contexto" }).catch(() => {});
        chrome.notifications?.create({
          type: "basic",
          iconUrl: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><rect width='64' height='64' rx='14' fill='%237c3aed'/><text x='32' y='42' font-size='32' text-anchor='middle' fill='white'>J</text></svg>",
          title: "Jarvis de Inoo",
          message: "Transcripción lista en el panel lateral.",
        }).catch?.(() => {});
        if (sender?.tab?.windowId !== undefined) chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
        responder({ ok: true });
      })
      .catch(() => responder({ ok: false }));
    return true;
  }
  if (m?.tipo === "notificar_permiso") {
    try {
      chrome.notifications?.create({
        type: "basic",
        iconUrl: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><rect width='64' height='64' rx='14' fill='%237c3aed'/><text x='32' y='42' font-size='32' text-anchor='middle' fill='white'>J</text></svg>",
        title: "Jarvis espera tu aprobación",
        message: String(m.texto || "Abre el panel lateral para aprobar o rechazar la acción.").slice(0, 180),
      });
    } catch {
      /* notificaciones no disponibles */
    }
  }
});

// Avisos con el portal cerrado (v2.4.0, patrón erp 2.3): revisa cada 3 min solo si no hay pestaña del portal abierta.
const ALARMA_AVISOS = "jarvis_notificaciones";
chrome.alarms?.create?.(ALARMA_AVISOS, { periodInMinutes: 3 });
chrome.alarms?.onAlarm?.addListener(async (alarm) => {
  if (alarm?.name !== ALARMA_AVISOS) return;
  try {
    const [{ portal }, { llave }, ses] = await Promise.all([
      chrome.storage.sync.get("portal"),
      chrome.storage.local.get("llave"),
      chrome.storage.session.get("ultimoSinLeer"),
    ]);
    if (!llave || !portal) return;
    const base = String(portal).replace(/\/$/, "");
    const pestanas = await chrome.tabs.query({});
    if (pestanas.some((t) => (t.url || "").startsWith(base))) return;
    const r = await fetch(`${base}/api/v1/me`, { headers: { "x-navegador-inoo": llave } });
    if (!r.ok) return;
    const j = await r.json().catch(() => ({}));
    const actual = Number(j.notificacionesSinLeer || 0);
    const previo = Number(ses.ultimoSinLeer || 0);
    await chrome.storage.session.set({ ultimoSinLeer: actual });
    if (actual > previo) {
      chrome.notifications?.create({
        type: "basic",
        iconUrl: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><rect width='64' height='64' rx='14' fill='%237c3aed'/><text x='32' y='42' font-size='32' text-anchor='middle' fill='white'>J</text></svg>",
        title: "Portal de Inoo",
        message: actual === 1 ? "Tienes 1 notificación sin leer." : `Tienes ${actual} notificaciones sin leer.`,
      });
    }
  } catch {
    /* silencio ante falta de red */
  }
});
