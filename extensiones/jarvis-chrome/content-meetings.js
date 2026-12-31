// Captura de subtítulos en Google Meet y Zoom (adaptado de glosa/chrome-extension/content-meetings.js para Jarvis).
(() => {
  if (window.__jarvisInooMeetings) return;
  window.__jarvisInooMeetings = true;

  const isZoom = location.hostname.includes("zoom.us");
  function enReunionActiva() {
    if (isZoom) return /^\/(wc|j|s)\//i.test(location.pathname);
    return /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i.test(location.pathname);
  }

  const bloques = [];
  const porNodo = new WeakMap();
  let capturando = false;
  let pausado = false;
  let observador = null;
  let montado = false;

  function nodosSubtitulo() {
    return [
      ...document.querySelectorAll(
        '[aria-live="polite"] span, [role="region"][aria-label*="subtítul" i] span, [role="region"][aria-label*="caption" i] span, .iOzk7, .caption, .captions-text, .live-transcription-subtitle__item',
      ),
    ].filter((n) => !n.closest("#jarvis-meet-widget") && !n.closest("[data-message-text]"));
  }

  function capturarUnaVez() {
    if (!capturando || pausado) return;
    for (const nodo of nodosSubtitulo()) {
      const texto = (nodo.textContent || "").trim();
      if (!texto) continue;
      const hablante =
        nodo.closest("[data-sender-name]")?.getAttribute("data-sender-name") ||
        nodo.parentElement?.querySelector(".zs7s8d, .name, .username")?.textContent?.trim() ||
        "Participante";
      const previo = porNodo.get(nodo);
      if (previo) {
        previo.texto = texto;
        previo.hablante = hablante;
        continue;
      }
      const b = { hablante, texto, en: new Date().toISOString() };
      porNodo.set(nodo, b);
      bloques.push(b);
    }
    actualizarCuenta();
  }

  function iniciarObs() {
    if (observador) return;
    observador = new MutationObserver(() => capturarUnaVez());
    observador.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }
  function detenerObs() {
    if (!observador) return;
    observador.disconnect();
    observador = null;
  }

  let cuentaEl = null;
  let btnIniciar = null;
  let btnPausa = null;
  let btnEnviar = null;
  const actualizarCuenta = () => {
    if (cuentaEl) cuentaEl.textContent = `${bloques.length} líns`;
  };

  function montar() {
    if (montado || !enReunionActiva()) return;
    montado = true;
    const caja = document.createElement("div");
    caja.id = "jarvis-meet-widget";
    caja.style.cssText =
      "position:fixed;right:16px;bottom:84px;z-index:2147483000;background:#111827;color:#f9fafb;border:1px solid rgba(168,85,247,.5);border-radius:12px;padding:8px 10px;display:flex;align-items:center;gap:6px;font:12px/1.2 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);";

    const tit = document.createElement("strong");
    tit.textContent = "Jarvis";
    tit.style.color = "#c084fc";

    cuentaEl = document.createElement("span");
    cuentaEl.textContent = "0 líns";
    cuentaEl.style.color = "#cbd5e1";

    const estilBtn = "background:#1f2937;color:#f9fafb;border:1px solid #374151;border-radius:7px;padding:4px 8px;cursor:pointer;font:11px system-ui,sans-serif;";
    btnIniciar = document.createElement("button");
    btnIniciar.textContent = "Capturar";
    btnIniciar.style.cssText = estilBtn;
    btnIniciar.onclick = () => {
      if (!capturando) {
        capturando = true;
        pausado = false;
        iniciarObs();
        capturarUnaVez();
        btnIniciar.textContent = "Detener";
        btnPausa.hidden = false;
      } else {
        capturando = false;
        pausado = false;
        detenerObs();
        btnIniciar.textContent = "Capturar";
        btnPausa.hidden = true;
      }
    };

    btnPausa = document.createElement("button");
    btnPausa.textContent = "Pausa";
    btnPausa.hidden = true;
    btnPausa.style.cssText = estilBtn;
    btnPausa.onclick = () => {
      pausado = !pausado;
      btnPausa.textContent = pausado ? "Seguir" : "Pausa";
    };

    btnEnviar = document.createElement("button");
    btnEnviar.textContent = "Enviar";
    btnEnviar.style.cssText = "background:#7c3aed;color:#fff;border:none;border-radius:7px;padding:4px 8px;cursor:pointer;font:11px system-ui,sans-serif;";
    btnEnviar.onclick = () => {
      capturarUnaVez();
      const texto = bloques.map((b) => `[${b.hablante}] ${b.texto}`).join("\n").slice(0, 12000);
      if (!texto.trim()) {
        btnEnviar.textContent = "Sin subtítulos";
        setTimeout(() => (btnEnviar.textContent = "Enviar"), 1800);
        return;
      }
      chrome.runtime.sendMessage(
        {
          tipo: "transcripcion_reunion",
          titulo: (document.title || (isZoom ? "Reunión Zoom" : "Reunión Meet")).slice(0, 160),
          url: location.href,
          texto,
        },
        () => {
          btnEnviar.textContent = "Enviado ✓";
          setTimeout(() => (btnEnviar.textContent = "Enviar"), 2000);
        },
      );
    };

    caja.append(tit, cuentaEl, btnIniciar, btnPausa, btnEnviar);
    document.body.appendChild(caja);
  }

  montar();
  const revisar = setInterval(() => {
    if (montado) clearInterval(revisar);
    else montar();
  }, 2500);
})();
