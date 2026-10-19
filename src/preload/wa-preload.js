// Preload de la vista de WhatsApp Web (sandbox + contextIsolation).
// WhatsApp va oculto detrás de la interfaz: solo es la conexión con Instinct.
// Observa su chat, envía los mensajes al proceso principal, reproduce notas de
// voz, escribe/graba cuando se lo pide la interfaz y copia el QR de vinculación.
const { ipcRenderer, webFrame, contextBridge } = require('electron');

let S = null;                 // selectores (llegan desde main)
let cfg = { phone: '', chatName: '', learnChatName: false, waVisible: false };
let firstRun = false;         // nunca se ha procesado nada → solo marcar como vistos
let sessionScanned = false;   // ya se hizo el primer escaneo del chat en esta sesión
let returningLive = false;    // el chat se reabrió por un aviso → tratar como en vivo
let currentMain = null;
let mainObserver = null;
let lastUserInput = Date.now();
let lastStatusKey = '';
let lastQr = '';
let lastDiagKey = '';
let lastDiagAt = 0;
let playingMsgId = null;      // nota de voz que se está reproduciendo por orden de main
let audioWaiter = null;
let awayPending = false;
let windowAway = false;       // ventana minimizada, oculta o sin foco
let lastOpenAttempt = 0;

const RECENT_ROWS = 15;       // solo filas cercanas al final (evita historial al hacer scroll)
const IDLE_RETURN_MS = 15000; // con WhatsApp a la vista: inactividad antes de volver al chat de Instinct

// ───────────── hooks en el "main world": notificaciones y <audio> ─────────────
// WhatsApp no muestra notificaciones propias: los avisos de Instinct los da la app
// y los de otros chats no interesan.
// executeInMainWorld es síncrono: los hooks quedan puestos antes de que cargue WhatsApp
const mainWorldHooks = () => {
  if (window.__instinctHooked) return;
  window.__instinctHooked = true;
  const post = (data, transfer) => { try { window.postMessage({ __instinct: true, ...data }, '*', transfer || []); } catch (e) {} };

  // ── WhatsApp siempre "a la vista y con el foco" ──
  // WhatsApp Web solo marca como leídos los mensajes del chat abierto cuando cree
  // que su ventana está visible y con el foco. Aquí nunca lo está: la interfaz lo
  // tapa y se queda con el foco, o la ventana va minimizada o en la bandeja. Sin
  // esto, lo que la app te lee en voz alta seguía como "no leído" en el móvil.
  try {
    Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true });
    Object.defineProperty(document, 'hidden', { get: () => false, configurable: true });
    document.hasFocus = () => true;
    // Solo se tragan los eventos de página (target = window/document), no los blur
    // de los campos de WhatsApp, que necesita para su propia interfaz.
    const swallow = (e) => { if (e.target === window || e.target === document) e.stopImmediatePropagation(); };
    window.addEventListener('blur', swallow, true);
    window.addEventListener('visibilitychange', swallow, true);
    document.addEventListener('visibilitychange', swallow, true);
    window.addEventListener('pagehide', swallow, true);
  } catch (e) {}

  const Orig = window.Notification;
  if (Orig) {
    const N = function (title, opts) {
      post({ kind: 'notif', title: String(title || ''), body: String((opts && opts.body) || '') });
      return { title, close() {}, addEventListener() {}, removeEventListener() {}, onclick: null, onclose: null, onerror: null, onshow: null };
    };
    N.prototype = Orig.prototype;
    Object.defineProperty(N, 'permission', { get: () => Orig.permission });
    N.requestPermission = (...a) => Orig.requestPermission(...a);
    window.Notification = N;
  }
  if (window.ServiceWorkerRegistration) {
    ServiceWorkerRegistration.prototype.showNotification = function (title, opts) {
      post({ kind: 'notif', title: String(title || ''), body: String((opts && opts.body) || '') });
      return Promise.resolve();
    };
  }

  // ── Salida de audio ──
  // Windows puede mandar el audio de WhatsApp a otro dispositivo (p. ej. la pantalla
  // por HDMI). Se fuerza la salida elegida en la app en todos sus AudioContext y <audio>:
  // '' = altavoces del portátil (automático), 'default' = la predeterminada de Windows.
  let wantedLabel = '';
  let wantedId = '';
  const contexts = [];
  const media = new Set();
  const captured = new Set();
  const sinkOf = new WeakMap(); // setSinkId original de cada contexto/elemento según su "realm"
  const applyTo = (obj) => {
    const orig = sinkOf.get(obj);
    if (!orig || obj.state === 'closed' || obj.sinkId === wantedId) return;
    try { Promise.resolve(orig.call(obj, wantedId)).catch(() => {}); } catch (e) {}
  };
  const applyAll = () => { contexts.forEach(applyTo); media.forEach(applyTo); };
  const resolveSink = async () => {
    wantedId = '';
    if (wantedLabel !== 'default') {
      try {
        const devs = (await navigator.mediaDevices.enumerateDevices())
          .filter((x) => x.kind === 'audiooutput' && x.deviceId !== 'default' && x.deviceId !== 'communications');
        const d = (wantedLabel && devs.find((x) => x.label === wantedLabel))
          || devs.find((x) => /altavoces|speaker|auriculares|headphone|realtek/i.test(x.label) && !/pantalla|display|hdmi/i.test(x.label));
        if (d) wantedId = d.deviceId;
      } catch (e) {}
    }
    applyAll();
  };

  const trackMedia = (el, origSink) => {
    if (origSink && !sinkOf.has(el)) sinkOf.set(el, origSink);
    media.add(el);
    applyTo(el);
    if (el.__instinctTracked) return;
    el.__instinctTracked = true;
    el.addEventListener('ended', () => { if (el === current) post({ kind: 'audio-ended' }); });
    el.addEventListener('pause', () => { if (el === current && !el.ended) post({ kind: 'audio-paused' }); });
  };

  // ── Solo suena lo que pide la app, y de uno en uno ──
  // Al acabar una nota de voz WhatsApp reproduce sola la siguiente (también las tuyas):
  // eso se corta. Una reproducción se permite si la app la acaba de pedir (marca
  // data-instinct-arm en <html>, compartida con el preload) o si la pulsas tú.
  let current = null;
  let lastTrusted = 0;
  for (const ev of ['pointerdown', 'keydown']) {
    window.addEventListener(ev, (e) => { if (e.isTrusted) lastTrusted = Date.now(); }, true);
  }
  const takeArm = () => {
    const root = document.documentElement;
    const until = Number(root && root.getAttribute('data-instinct-arm')) || 0;
    if (until < Date.now()) return false;
    root.removeAttribute('data-instinct-arm');
    return true;
  };
  const stopCurrent = () => {
    const el = current;
    current = null;
    if (el && !el.paused) try { el.pause(); } catch (e) {}
  };

  // Engancha AudioContext y <audio> de una ventana: la principal y cualquier iframe,
  // porque WhatsApp puede sacar copias "limpias" de estas APIs de un iframe temporal.
  const hookRealm = (w) => {
    if (!w || w.__instinctRealm) return;
    w.__instinctRealm = true;
    const AC = w.AudioContext;
    if (AC) {
      const origCtxSink = AC.prototype.setSinkId;
      const Hooked = class extends AC {
        constructor(...a) { super(...a); if (origCtxSink) sinkOf.set(this, origCtxSink); contexts.push(this); applyTo(this); }
      };
      w.AudioContext = Hooked;
      if (w.webkitAudioContext) w.webkitAudioContext = Hooked;
      // WhatsApp no puede cambiar la salida por su cuenta
      AC.prototype.setSinkId = function () { if (origCtxSink && !sinkOf.has(this)) { sinkOf.set(this, origCtxSink); contexts.push(this); } applyTo(this); return Promise.resolve(); };
    }
    const MP = w.HTMLMediaElement && w.HTMLMediaElement.prototype;
    if (!MP) return;
    const origElSink = MP.setSinkId;
    MP.setSinkId = function () { trackMedia(this, origElSink); return Promise.resolve(); };
    const origPlay = MP.play;
    MP.play = function (...a) {
      trackMedia(this, origElSink);
      if (this !== current) {
        // Las notas de voz son blob:; los sonidos de la interfaz (avisos de otros chats) no gastan el permiso
        const uiSound = /^https?:/.test(this.currentSrc || this.src || '');
        if (Date.now() - lastTrusted > 1500 && (uiSound || !takeArm())) {
          // No pedido: se para al instante (WhatsApp recibe la pausa y deja su botón en "play")
          const p = origPlay.apply(this, a);
          try { this.pause(); } catch (e) {}
          return p;
        }
        stopCurrent();
        current = this;
      }
      media.forEach((m) => { if (m !== this && !m.paused) try { m.pause(); } catch (e) {} });
      post({ kind: 'audio-started' });
      // Copia del audio para poder guardarlo como pendiente
      const src = this.currentSrc || this.src;
      if (src && !captured.has(src)) {
        captured.add(src);
        fetch(src).then((r) => r.blob()).then((b) => b.arrayBuffer().then((buf) => {
          post({ kind: 'audio-data', mime: b.type || 'audio/ogg', bytes: buf }, [buf]);
        })).catch(() => {});
      }
      return origPlay.apply(this, a);
    };
  };
  hookRealm(window);
  const cw = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
  if (cw && cw.get) {
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      configurable: true,
      get() { const w = cw.get.call(this); try { hookRealm(w); } catch (e) {} return w; },
    });
  }

  navigator.mediaDevices && navigator.mediaDevices.addEventListener('devicechange', resolveSink);
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (d && d.__instinctCmd === 'sink') { wantedLabel = String(d.label || ''); resolveSink(); }
    if (d && d.__instinctCmd === 'stop') stopCurrent();
  });
  window.__instinctAudio = () => ({
    wantedLabel, wantedId,
    contexts: contexts.map((c) => ({ sink: c.sinkId, state: c.state })),
    media: [...media].map((m) => ({ sink: m.sinkId, paused: m.paused, current: m === current })),
    domAudio: document.querySelectorAll('audio, video').length,
  });
};
try {
  contextBridge.executeInMainWorld({ func: mainWorldHooks });
} catch {
  webFrame.executeJavaScript(`(${mainWorldHooks})()`).catch(() => {});
}

window.addEventListener('message', (ev) => {
  const d = ev.data;
  if (!d || d.__instinct !== true) return;
  if (d.kind === 'notif') onNotification(d.title, d.body);
  else if (d.kind === 'audio-ended' && audioWaiter) audioWaiter('ended');
  else if (d.kind === 'audio-paused' && audioWaiter) audioWaiter('paused');
  else if (d.kind === 'audio-data' && playingMsgId) {
    ipcRenderer.send('wa:audio-data', { msgId: playingMsgId, mime: d.mime, bytes: new Uint8Array(d.bytes) });
  }
});

// ───────────── utilidades DOM ─────────────
const q = (sel, root = document) => { try { return root.querySelector(sel); } catch { return null; } };
const qa = (sel, root = document) => { try { return [...root.querySelectorAll(sel)]; } catch { return []; } };
const digits = (s) => String(s || '').replace(/\D/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clickEl = (el) => (el.closest('button, [role="button"]') || el).click();
// Pulsación completa (puntero + ratón + clic): algunos botones del pie, como el
// micrófono, solo reaccionan a pointerdown y no a un click() suelto.
function pressEl(el) {
  const b = el.closest('button, [role="button"]') || el;
  const r = b.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  b.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 }));
  b.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
  b.dispatchEvent(new PointerEvent('pointerup', o));
  b.dispatchEvent(new MouseEvent('mouseup', o));
  b.dispatchEvent(new MouseEvent('click', o));
}
const sendSink = () => window.postMessage({ __instinctCmd: 'sink', label: cfg.audioOutput || '' }, '*');

function textOf(el) {
  // innerText ignora los emojis (<img alt="😀">), así que se recorren los nodos
  let out = '';
  const walk = (n) => {
    if (n.nodeType === Node.TEXT_NODE) out += n.nodeValue;
    else if (n.nodeName === 'IMG' && n.alt) out += n.alt;
    else if (n.nodeName === 'BR') out += '\n';
    else n.childNodes.forEach(walk);
  };
  walk(el);
  return out.trim();
}

function headerName() {
  const el = q(S.headerName);
  return el ? (el.getAttribute('title') || el.textContent || '').trim() : '';
}

function messageRows() {
  return qa(S.messageRow).filter((r) => r.getAttribute('data-id'));
}

function isInstinctChat() {
  if (!q(S.main)) return false;
  const name = headerName();
  if (cfg.chatName && name === cfg.chatName) return true;
  const ph = digits(cfg.phone);
  if (!ph) return false;
  if (messageRows().some((r) => (r.getAttribute('data-id') || '').includes(`${ph}@`))) return true;
  // Contacto no guardado: el título es el propio número
  const nd = digits(name);
  return nd.length >= 9 && nd.endsWith(ph.slice(-9));
}

function isIncoming(row) {
  const id = row.getAttribute('data-id') || '';
  if (id.startsWith('false_')) return true;
  if (id.startsWith('true_')) return false;
  // Etiqueta oculta del remitente: está en todas las burbujas, también en las agrupadas
  const label = q(S.senderLabel, row);
  if (label) return !S.ownSenderLabels.includes((label.getAttribute('aria-label') || '').trim());
  if (q(S.outgoingMark, row) || q(S.outgoingStatus, row)) return false;
  if (q(S.incomingMark, row) || row.closest(S.incomingMark)) return true;
  // Último recurso: el remitente en los metadatos del texto
  const pre = q(S.prePlain, row);
  const sender = pre ? ((pre.getAttribute('data-pre-plain-text') || '').match(/\]\s*([^:]+):/) || [])[1] : '';
  return Boolean(sender && cfg.chatName && sender.trim() === cfg.chatName);
}

function isRecording() {
  const footer = q('#main footer') || q('footer');
  return Boolean(footer && q(S.recording, footer));
}

function parseRow(row) {
  const id = row.getAttribute('data-id');
  if (!id) return null;
  const hasAudio = Boolean(q(S.audioPlay, row) || q(S.audioPause, row) || q(S.audioDownload, row));
  const pre = q(S.prePlain, row);
  const prePlain = pre ? pre.getAttribute('data-pre-plain-text') || '' : '';
  const timeMatch = prePlain.match(/\[([^\],]+)/);
  // En una nota de voz aparecen la duración (antes) y la hora (al final, en los metadatos).
  // Se miran los elementos hoja (la duración va en un <div>, la hora en un <span>).
  const clock = qa('span, div', row)
    .filter((s) => !s.firstElementChild)
    .map((s) => s.textContent.trim())
    .filter((s) => /^\d{1,2}:\d{2}(\s?[ap]\.?\s?m\.?)?$/i.test(s));
  const time = timeMatch ? timeMatch[1].trim() : clock[clock.length - 1] || '';
  const txtEl = q(S.messageText, pre || row);
  let text = txtEl ? textOf(txtEl) : '';
  // Nota de voz recién enviada: aún sin botón de reproducir, solo se ve la duración.
  // Un texto de verdad siempre trae data-pre-plain-text.
  if (!hasAudio && !prePlain && /^\d{1,2}:\d{2}$/.test(text)) {
    const [m, sec] = text.split(':').map(Number);
    return { id, kind: 'audio', text: '', time, duration: m * 60 + sec, reactions: '' };
  }
  let duration = 0;
  if (hasAudio) {
    const d = clock.find((s, i) => i < clock.length - 1 || timeMatch);
    if (d && /^\d{1,2}:\d{2}$/.test(d)) {
      const [m, sec] = d.split(':').map(Number);
      duration = m * 60 + sec;
    }
  }
  if (!hasAudio && !text) return null; // imágenes sin pie, stickers, etc.
  // Reacciones que Instinct (o tú) pone a la burbuja; suelen llegar después del mensaje
  const reactions = [...new Set(qa(S.reaction, row).map((i) => i.alt).filter(Boolean))].join('');
  return { id, kind: hasAudio ? 'audio' : 'text', text, time, duration, reactions };
}

// ───────────── escaneo del chat ─────────────
// mode: 'baseline' (solo marcar), 'catchup' (añadir sin reproducir), 'live' (añadir y reproducir)
// Los mensajes propios van con own: true (se muestran en la conversación; "#tarea" crea tarea)
function collect(rows) {
  const msgs = [];
  for (const row of rows) {
    const m = parseRow(row);
    if (m) msgs.push(isIncoming(row) ? m : { ...m, own: true });
  }
  return msgs;
}

function scan(mode) {
  if (!isInstinctChat()) return;
  const msgs = collect(messageRows().slice(-RECENT_ROWS));
  if (msgs.length) ipcRenderer.send('wa:messages', { mode, messages: msgs });
}

function attachMain() {
  const main = q(S.main);
  if (main === currentMain) return;
  currentMain = main;
  if (mainObserver) mainObserver.disconnect();
  mainObserver = null;
  if (!main) return;

  if (cfg.learnChatName) {
    setTimeout(() => {
      const name = headerName();
      if (name && isInstinctChat()) {
        cfg.chatName = name;
        cfg.learnChatName = false;
        ipcRenderer.send('wa:learned-chat-name', name);
      }
    }, 1500);
  }

  // Primer escaneo cuando ya se han pintado los mensajes
  setTimeout(() => {
    if (!isInstinctChat()) return;
    let mode = 'live';
    if (!sessionScanned) mode = firstRun ? 'baseline' : 'catchup';
    if (returningLive) mode = 'live';
    sessionScanned = true;
    returningLive = false;
    firstRun = false;
    scan(mode);
  }, 2500);

  let debounce = null;
  mainObserver = new MutationObserver(() => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { if (sessionScanned) scan('live'); }, 250);
  });
  mainObserver.observe(main, { childList: true, subtree: true, characterData: true });
}

// ───────────── volver al chat de Instinct ─────────────
function instinctListRow() {
  if (!cfg.chatName) return null;
  return qa(S.chatListRow).find((r) => qa(S.chatListTitle, r).some((t) => t.getAttribute('title') === cfg.chatName)) || null;
}

function openInstinctChat() {
  const row = instinctListRow();
  if (!row) {
    ipcRenderer.send('wa:open-by-url');
    return;
  }
  returningLive = true;
  const target = q(S.chatListTitle, row) || row;
  for (const type of ['mousedown', 'mouseup', 'click']) {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
  }
}

function onNotification(title) {
  if (!cfg.chatName || title !== cfg.chatName || isInstinctChat()) return;
  awayPending = true;
  ipcRenderer.send('wa:away');
}

// ───────────── QR de vinculación ─────────────
function sendQr(state) {
  let data = '';
  if (state === 'qr') {
    const el = q(S.qr);
    const canvas = el && (el.tagName === 'CANVAS' ? el : q('canvas', el));
    try { data = canvas ? canvas.toDataURL('image/png') : ''; } catch { data = ''; }
  }
  if (data !== lastQr) {
    lastQr = data;
    ipcRenderer.send('wa:qr', data || null);
  }
}

// ───────────── diagnóstico ─────────────
// Se guarda en diagnostico.json (carpeta de datos) para ver qué detecta la app.
function sendDiag(state, inChat) {
  const counts = {};
  for (const [k, sel] of Object.entries(S)) if (typeof sel === 'string') counts[k] = qa(sel).length;
  const rows = messageRows();
  const ids = rows.map((r) => r.getAttribute('data-id'));
  const diag = {
    state,
    inChat,
    header: headerName(),
    url: location.href.split('?')[0],
    rows: rows.length,
    sampleIds: [...ids.slice(0, 2), ...ids.slice(-3)],
    lastParsed: rows.slice(-3).map((r) => ({ incoming: isIncoming(r), ...(parseRow(r) || { unparsed: true }) })),
    counts,
  };
  const key = JSON.stringify(diag);
  if (key === lastDiagKey && Date.now() - lastDiagAt < 60000) return;
  lastDiagKey = key;
  lastDiagAt = Date.now();
  ipcRenderer.send('wa:diag', diag);
}

// ───────────── bucle de estado ─────────────
let tickCount = 0;
function tick() {
  if (!S) return;
  tickCount++;
  const state = q(S.chatList) ? 'ready' : q(S.qr) ? 'qr' : 'loading';
  const inChat = state === 'ready' && isInstinctChat();
  if (state === 'ready') attachMain();
  sendQr(state);

  if (state === 'ready' && !inChat && digits(cfg.phone)) {
    // Con WhatsApp oculto siempre hay que estar en el chat de Instinct
    if (!cfg.waVisible) awayPending = true;
    const row = instinctListRow();
    if (row && q(S.unreadBadge, row)) awayPending = true;
  }
  if (inChat) awayPending = false;
  const returnNow = !cfg.waVisible || windowAway || Date.now() - lastUserInput > IDLE_RETURN_MS;
  if (awayPending && returnNow && Date.now() - lastOpenAttempt > 4000) {
    lastOpenAttempt = Date.now();
    openInstinctChat();
  }

  const status = {
    state,
    inChat,
    chatName: cfg.chatName || '',
    awayPending,
    recording: state === 'ready' && isRecording(),
    selectorsOk: !inChat || messageRows().length > 0,
  };
  const key = JSON.stringify(status);
  if (key !== lastStatusKey) {
    lastStatusKey = key;
    ipcRenderer.send('wa:status', status);
  }
  if (tickCount % 10 === 0) sendDiag(state, inChat);
}

['mousedown', 'keydown', 'wheel'].forEach((ev) =>
  window.addEventListener(ev, (e) => { if (e.isTrusted) lastUserInput = Date.now(); }, true)
);

// ───────────── reproducción de notas de voz ─────────────
const findRow = (msgId) => messageRows().find((r) => r.getAttribute('data-id') === msgId);

ipcRenderer.on('wa:play-audio', async (_e, { msgId, duration }) => {
  const done = (result) => {
    playingMsgId = null;
    ipcRenderer.send('wa:audio-done', { msgId, result });
  };
  let row = findRow(msgId);
  if (!row) return done('not-found');
  row.scrollIntoView({ block: 'center' });

  // Si no está descargada, descargar y esperar al botón de play
  const dl = q(S.audioDownload, row);
  if (dl && !q(S.audioPlay, row)) {
    clickEl(dl);
    for (let i = 0; i < 40 && !q(S.audioPlay, findRow(msgId) || row); i++) await sleep(250);
    row = findRow(msgId) || row;
  }
  const btn = q(S.audioPlay, row);
  if (!btn) return done('not-found');

  playingMsgId = msgId;
  let started = false;
  let poll = null;
  let timeout = null;
  const finish = (result) => {
    if (!audioWaiter) return;
    audioWaiter = null;
    clearInterval(poll);
    clearTimeout(timeout);
    done(result);
  };
  audioWaiter = finish;
  // Respaldo por si el hook de <audio> no salta: vigilar el icono de pausa
  poll = setInterval(() => {
    const r = findRow(msgId);
    if (!r) return finish('ended');
    if (q(S.audioPause, r)) started = true;
    else if (started) finish('ended');
  }, 400);
  timeout = setTimeout(() => finish('timeout'), ((duration || 180) + 10) * 1000);
  // Permiso para que suene (lo lee el hook del main world de forma síncrona)
  document.documentElement.setAttribute('data-instinct-arm', String(Date.now() + 20000));
  clickEl(btn);
});

ipcRenderer.on('wa:stop-audio', () => {
  document.documentElement.removeAttribute('data-instinct-arm');
  window.postMessage({ __instinctCmd: 'stop' }, '*');
  if (audioWaiter) audioWaiter('skipped');
});

// ───────────── escribir y grabar desde la interfaz ─────────────
const asks = {
  'focus-composer': () => {
    const box = q(S.composer);
    if (!box) return { ok: false, code: 'noComposer', error: 'No encuentro la caja de texto de WhatsApp' };
    box.focus();
    return { ok: true };
  },
  'click-send': () => {
    const btn = q(S.sendButton);
    if (!btn) return { ok: false };
    pressEl(btn);
    return { ok: true };
  },
  voice: async (action) => {
    if (action === 'start') {
      const mics = qa(S.micButton);
      const mic = mics[mics.length - 1];
      if (!mic) return { ok: false, code: 'noMic', error: 'No encuentro el botón de nota de voz de WhatsApp' };
      pressEl(mic);
      for (let i = 0; i < 30 && !isRecording(); i++) await sleep(100); // cuanto antes se sepa, antes puedes hablar
      return isRecording() ? { ok: true } : { ok: false, code: 'notRecording', error: 'WhatsApp no ha empezado a grabar (¿permiso de micrófono?)' };
    }
    const sel = action === 'send' ? S.sendButton : S.recordCancel;
    const btn = q(sel, q('footer') || document);
    if (!btn) return { ok: false, code: 'noStop', error: 'No encuentro el botón para terminar la grabación' };
    pressEl(btn);
    return { ok: true };
  },
};

ipcRenderer.on('wa:ask', async (_e, { id, channel, payload }) => {
  let result;
  try {
    result = asks[channel] ? await asks[channel](payload) : { ok: false };
  } catch (err) {
    result = { ok: false, error: String(err?.message || err) };
  }
  ipcRenderer.send('wa:reply', { id, result });
});

// ───────────── órdenes de main ─────────────
ipcRenderer.on('wa:rescan', () => {
  if (!isInstinctChat()) return;
  ipcRenderer.send('wa:messages', { mode: 'rescan', messages: collect(messageRows()) });
});

ipcRenderer.on('wa:open-instinct', () => openInstinctChat());

ipcRenderer.on('wa:window', (_e, { away }) => { windowAway = away; });

ipcRenderer.on('wa:config', (_e, next) => {
  const changed = next.phone !== cfg.phone;
  cfg = { ...cfg, ...next };
  sendSink();
  if (changed) {
    sessionScanned = false;
    currentMain = null;
  }
});

// ───────────── arranque ─────────────
(async () => {
  const init = await ipcRenderer.invoke('wa:init');
  S = init.selectors;
  cfg = { ...cfg, ...init.config };
  firstRun = init.firstRun;
  windowAway = init.windowAway;
  sendSink();
  setInterval(tick, 500);
})();
