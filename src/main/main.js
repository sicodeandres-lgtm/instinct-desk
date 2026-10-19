// Instinct Desk: proceso principal.
// Una ventana con la presencia de Instinct (panel) encima de WhatsApp Web, que va oculto
// y hace de conexión. Las tareas y recordatorios los lleva Instinct: aquí solo se le piden.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const {
  app, BaseWindow, WebContentsView, ipcMain, session, shell,
  Tray, Menu, nativeImage, globalShortcut, Notification,
} = require('electron');
const { Store } = require('./store');
const { Playback } = require('./playback');
const SELECTORS = require('../shared/wa-selectors');
const I18N = require('../shared/i18n');

const WA_URL = 'https://web.whatsapp.com/';
// Donaciones al autor (el mismo enlace que .github/FUNDING.yml)
const DONATE_URL = 'https://www.paypal.com/donate/?hosted_button_id=7S9XC9RWS7X56';
const AFFINITY_URL = 'https://affinitypro.io';
const ICON = path.join(__dirname, '..', '..', 'build', 'icon.png');
// Idioma: el elegido en Ajustes ('' = automático) o el del sistema. Español si empieza por
// «es», inglés en otro caso. Los textos están en src/shared/i18n.js.
const sysLang = () => (app.getPreferredSystemLanguages?.()[0] || app.getLocale() || '');
const lang = () => I18N.resolve(store?.config?.language, sysLang());
const tr = (key, vars) => I18N.t(lang(), key, vars);
// Lo que se le escribe a Instinct (Ctrl+Alt+T y las instrucciones) va en el idioma de la
// interfaz: 'instinct.task' e 'instinct.instructions' en i18n.js.
// Las instrucciones se envían una sola vez por número, versión e idioma. Sube la versión si
// cambias el texto. Si cambia el idioma de la app se le vuelven a enviar en el nuevo.
const INSTRUCTIONS_VERSION = 2;
// WhatsApp Web rechaza el user agent de Electron: se usa el de Chrome
const UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

// Seguir escuchando y hablando con la ventana minimizada, oculta en la bandeja o tapada
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Arranque con Windows: se abre en segundo plano, minimizada en la barra de tareas
// (sin robar el foco), para que el usuario vea su miniatura y pueda ampliarla cuando quiera
const START_HIDDEN = process.argv.includes('--hidden');

if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('io.affinitypro.instinctdesk');

let store;
let win;
let waView;
let panelView;
let tray;
let quitting = false;
let learnChatName = false;
let waStatus = { state: 'loading', inChat: false, chatName: '', awayPending: false, recording: false, selectorsOk: true };
let toast = null;
let waVisible = false; // WhatsApp va oculto detrás de la interfaz; solo se enseña para resolver problemas
let qrImage = null;    // código QR de vinculación (data URL) copiado de WhatsApp Web

const digits = (s) => String(s || '').replace(/\D/g, '');

// ───────────── estado → panel ─────────────
let pushTimer = null;
function pushState() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    if (!panelView || panelView.webContents.isDestroyed()) return;
    panelView.webContents.send('state', fullState());
    updateTitle();
  }, 60);
}

function fullState() {
  return {
    config: store.config,
    mutedNow: store.mutedNow(),
    mutedBySchedule: store.mutedBySchedule(),
    ...store.snapshot(),
    status: waStatus,
    playback: playback.state(),
    toast,
    qr: qrImage,
    waVisible,
    sysLang: sysLang(),
    version: app.getVersion(),
  };
}

function showToast(text) {
  toast = { text, at: Date.now() };
  pushState();
}

function updateTitle() {
  if (!win) return;
  const cur = playback.state().current;
  const title = cur ? tr('win.speaking') : 'Instinct';
  win.setTitle(title);
  tray?.setToolTip(title);
}

// ───────────── ventana fuera de la vista ─────────────
// La app sigue leyendo en voz alta aunque esté minimizada o en la bandeja.
// Además avisa con una notificación de Windows y hace parpadear la barra de tareas.
const liveNotifications = new Set(); // referencias para que el clic siga funcionando

function windowAway() {
  return !win || !win.isVisible() || win.isMinimized() || !win.isFocused();
}

function sendWindowState() {
  if (waView && !waView.webContents.isDestroyed()) waView.webContents.send('wa:window', { away: windowAway() });
  if (panelView && !panelView.webContents.isDestroyed()) {
    panelView.webContents.send('panel:window', { hidden: !win || !win.isVisible() || win.isMinimized() });
  }
}

const fmtDur = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

function notifyIfAway(msg) {
  if (!store.config.notify || !windowAway()) return;
  if (Notification.isSupported()) {
    const body = msg.kind === 'audio'
      ? `${tr('notif.voiceNote')}${msg.duration ? ` · ${fmtDur(msg.duration)}` : ''}`
      : msg.text.slice(0, 220);
    // Sin sonido propio: ya habla la app (salvo si está silenciada a mano). En horario de
    // silencio tampoco suena: Instinct no tiene que hablarte si no le preguntas.
    const n = new Notification({ title: 'Instinct', body, icon: ICON, silent: !store.config.muted });
    liveNotifications.add(n);
    const forget = () => liveNotifications.delete(n);
    n.on('click', () => { forget(); showWindow(); });
    n.on('close', forget);
    n.show();
    setTimeout(forget, 5 * 60 * 1000);
  }
  if (win && !win.isFocused()) win.flashFrame(true);
}

function applyLoginItem() {
  if (!app.isPackaged) return; // en desarrollo registraría electron.exe
  app.setLoginItemSettings({
    openAtLogin: Boolean(store.config.startWithWindows),
    path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
    args: ['--hidden'], // minimizada en la barra de tareas; no escucha hasta que Instinct hable o pulses el botón
  });
}

// ───────────── reproducción ─────────────
const waWaiters = new Map();     // msgId → resolve
const panelWaiters = new Map();  // token → resolve
let tokenSeq = 0;

const playback = new Playback({
  playWaAudio: (item) => new Promise((resolve) => {
    const t = setTimeout(() => { waWaiters.delete(item.msgId); resolve('timeout'); }, ((item.duration || 180) + 30) * 1000);
    waWaiters.set(item.msgId, (r) => { clearTimeout(t); resolve(r); });
    waView.webContents.send('wa:play-audio', { msgId: item.msgId, duration: item.duration });
  }),
  playInPanel: (item) => new Promise((resolve) => {
    const token = ++tokenSeq;
    panelWaiters.set(token, resolve);
    panelView.webContents.send('panel:play', {
      token, type: item.type, text: item.text, file: item.file ? pathToFileURL(item.file).href : null,
      voiceName: store.config.voiceName, rate: store.config.rate,
    });
  }),
  stopAll: () => {
    waView.webContents.send('wa:stop-audio');
    panelView.webContents.send('panel:stop');
  },
  isBlocked: () => waStatus.recording,
  fallbackFile: (item) => store.getMessage(item.msgId)?.audioFile || null,
  onMissing: (item) => { if (item.manual) showToast(tr('err.audioGone')); },
  onStart: (item) => {
    const msg = item.msgId && store.getMessage(item.msgId);
    if (msg && !msg.heard) store.updateMessage(msg.id, { heard: true });
  },
  onChange: () => pushState(),
});

function playMessage(msg, { now = false, manual = false } = {}) {
  let item;
  if (msg.kind === 'audio') {
    item = msg.audioFile && !waStatus.inChat
      ? { type: 'file', msgId: msg.id, file: msg.audioFile }
      : { type: 'wa-audio', msgId: msg.id, duration: msg.duration };
  } else {
    item = { type: 'tts', msgId: msg.id, text: msg.text };
  }
  if (manual) item.manual = true; // pedido con un clic: no es una respuesta nueva de Instinct
  if (now) playback.playNow(item);
  else playback.enqueue(item);
}

// ───────────── mensajes ─────────────
function addMessage(m, live) {
  const msg = store.addMessage({
    id: m.id,
    kind: m.kind,
    text: m.text,
    time: m.time,
    duration: m.duration || 0,
    receivedAt: new Date().toISOString(),
    estado: 'nuevo',
    audioFile: null,
  });
  const c = store.config;
  if (live) notifyIfAway(msg);
  // En horario de silencio solo suena lo que contesta a algo que le has dicho
  const mayTalk = !store.config.muted && (!store.mutedBySchedule() || askedRecently());
  if (live && mayTalk && ((msg.kind === 'audio' && c.autoAudio) || (msg.kind === 'text' && c.autoText))) {
    playMessage(msg);
  }
  pushState();
}

function lastInstinctMessage() {
  const list = store.data.messages.filter((m) => m.from !== 'me');
  return list.length ? list[list.length - 1] : null;
}

// Mensajes que escribes tú: se muestran en la conversación, sin acciones
// La 1.1.0 guardaba como propios los mensajes de Instinct (WhatsApp dejó de marcar
// la dirección en el data-id). Al volver a verlos se corrigen.
function fixMisclassified(m) {
  const old = store.getMessage(m.id);
  if (!old || old.from !== 'me') return false;
  store.updateMessage(m.id, {
    from: undefined,
    estado: 'nuevo',
    duration: m.duration || old.duration || 0,
  });
  return true;
}

function addOwnMessage(m) {
  const old = store.getMessage(m.id);
  if (old) {
    const patch = {};
    if (!old.duration && m.duration) patch.duration = m.duration;
    if (old.kind !== 'audio' && m.kind === 'audio') Object.assign(patch, { kind: 'audio', text: '' });
    if (Object.keys(patch).length) store.updateMessage(m.id, patch);
    return;
  }
  store.addMessage({
    id: m.id, from: 'me', kind: m.kind, text: m.text, time: m.time, duration: m.duration || 0,
    receivedAt: new Date().toISOString(), estado: 'propio', audioFile: null,
  });
}

// Ctrl+Alt+T: pedirle a Instinct que apunte su último mensaje como tarea. Las tareas y
// los recordatorios los lleva él; esta app no guarda nada.
async function askInstinctTask() {
  if (!lastInstinctMessage()) return;
  const r = await sendText(tr('instinct.task'));
  if (!r?.ok) return showToast(r?.error || tr('err.askTask'), true);
  showToast(tr('toast.taskAsked'));
  if (!store.config.muted) playback.enqueue({ type: 'tts', msgId: null, text: tr('tts.taskAsked') });
}

// Horario de silencio: no es silencio total, es que Instinct no te habla si no le preguntas.
// Lo que llega poco después de que le digas o escribas algo es su respuesta y sí suena.
const ASK_WINDOW_MS = 5 * 60 * 1000;
let lastAskAt = 0;
const markAsked = () => { lastAskAt = Date.now(); };
const askedRecently = () => Date.now() - lastAskAt < ASK_WINDOW_MS;

// Al entrar o salir del horario de silencio se avisa al panel y a Instinct
let lastBySchedule = null;
function checkSchedule() {
  const m = store.mutedBySchedule();
  if (lastBySchedule === null) { lastBySchedule = m; return; }
  if (m === lastBySchedule) return;
  lastBySchedule = m;
  if (m && !askedRecently()) playback.clear(); // si te está contestando, que termine
  showToast(m ? tr('toast.schedOff') : tr('toast.schedOn'));
  pushState();
  maybeSendInstructions(); // en silencio, que no te hable por su cuenta; al acabar, que pueda
}

// ───────────── WhatsApp ─────────────
function loadWhatsApp() {
  const ph = digits(store.config.phone);
  learnChatName = Boolean(ph) && !store.config.chatName;
  waView.webContents.loadURL(ph ? `${WA_URL}send?phone=${ph}` : WA_URL);
}

function sendWaConfig() {
  waView.webContents.send('wa:config', {
    phone: store.config.phone,
    chatName: store.config.chatName,
    notify: store.config.notify,
    audioOutput: store.config.audioOutput,
    waVisible,
    learnChatName,
  });
}

ipcMain.handle('wa:init', () => ({
  selectors: SELECTORS,
  config: { phone: store.config.phone, chatName: store.config.chatName, audioOutput: store.config.audioOutput, waVisible, learnChatName },
  firstRun: store.isFirstRun(),
  windowAway: windowAway(),
}));

ipcMain.on('wa:messages', (_e, { mode, messages }) => {
  const fresh = messages.filter((m) => !m.own && !store.hasSeen(m.id)).length;
  let catchupSkip = Math.max(0, fresh - 5);
  for (const m of messages) {
    if (m.own) {
      if (mode === 'rescan') { store.markSeen(m.id); addOwnMessage(m); continue; }
      if (store.hasSeen(m.id)) {
        if (store.getMessage(m.id)) addOwnMessage(m); // corrige lo leído a medio enviar
        continue;
      }
      store.markSeen(m.id);
      if (mode === 'baseline') continue;
      addOwnMessage(m);
      continue;
    }
    if (fixMisclassified(m)) {
      store.markSeen(m.id);
      continue;
    }
    if (mode === 'rescan') {
      store.markSeen(m.id);
      if (!store.getMessage(m.id)) addMessage(m, false);
      continue;
    }
    if (store.hasSeen(m.id)) continue;
    store.markSeen(m.id);
    // Lo que llegó con la app cerrada también se lee al abrirla (las últimas respuestas)
    if (mode !== 'baseline') addMessage(m, mode === 'live' || (mode === 'catchup' && catchupSkip-- <= 0));
  }
  // Las reacciones (👍 ❤️ ✅…) llegan o cambian después del mensaje: se copian siempre
  for (const m of messages) {
    const old = store.getMessage(m.id);
    if (old && (old.reactions || '') !== (m.reactions || '')) store.updateMessage(m.id, { reactions: m.reactions || '' });
  }
  pushState();
});

ipcMain.on('wa:audio-data', (_e, { msgId, mime, bytes }) => {
  const msg = store.getMessage(msgId);
  if (!msg || msg.audioFile) return;
  try {
    const file = store.saveAudio(msgId, bytes, mime);
    store.updateMessage(msgId, { audioFile: file });
    pushState();
  } catch {
    /* sin espacio o permisos: se reproducirá desde WhatsApp */
  }
});

ipcMain.on('wa:audio-done', (_e, { msgId, result }) => {
  const w = waWaiters.get(msgId);
  if (w) {
    waWaiters.delete(msgId);
    w(result);
  }
});

ipcMain.on('wa:status', (_e, status) => {
  waStatus = status;
  if (status.state !== 'qr') qrImage = null;
  pushState();
  maybeSendInstructions();
});

// Enviar las instrucciones a Instinct la primera vez que el chat está listo. Se recuerda en
// la configuración (número, versión, idioma, voz y horario de silencio) para no repetirlas;
// si cambia el número, el texto o el idioma, se vuelven a enviar enteras.
// La app es para hablar con Instinct: siempre se le pide que conteste por audio (salvo los
// mensajes con URLs). En horario de silencio se le pide además que no te hable por su
// cuenta, y al acabar, que ya puede; esos avisos sueltos piden que no los conteste.
let instructionsTimer = null;
let sendingInstructions = false;
const quietNow = () => store.mutedBySchedule();
function instructionsPending() {
  const ph = digits(store.config.phone);
  if (!ph) return null;
  const sent = store.config.instructionsSent || {};
  if (sent.phone !== ph || (sent.version || 0) < INSTRUCTIONS_VERSION || sent.lang !== lang()) return 'all';
  if (!sent.voice || Boolean(sent.silent) !== quietNow()) return 'voice';
  return null;
}
function voiceText() {
  return quietNow() ? `${tr('instinct.voice')} ${tr('instinct.silenceOn')}` : tr('instinct.voice');
}
function instructionsText(what) {
  if (what === 'voice') {
    // Configuraciones anteriores sin la petición de voz: se pide ahora. Si ya la tenía,
    // solo cambia el horario de silencio.
    const change = !store.config.instructionsSent?.voice ? voiceText()
      : tr(quietNow() ? 'instinct.silenceOn' : 'instinct.silenceOff');
    return `${change} ${tr('instinct.noReply')}`;
  }
  return `${voiceText()}

${tr('instinct.instructions')}`;
}
function instructionsToast(what, { silent, hadVoice }) {
  if (what === 'voice' && hadVoice) return tr(silent ? 'toast.silenceOn' : 'toast.silenceOff');
  return tr(silent ? 'toast.silenceOn' : 'toast.voiceOn');
}
function maybeSendInstructions() {
  if (!instructionsPending() || notReady() || sendingInstructions) return;
  clearTimeout(instructionsTimer);
  // Un respiro tras conectar, para que el chat termine de cargar antes de escribir
  instructionsTimer = setTimeout(async () => {
    const what = instructionsPending();
    if (!what || notReady() || sendingInstructions) return;
    sendingInstructions = true;
    try {
      const silent = quietNow();
      const hadVoice = Boolean(store.config.instructionsSent?.voice);
      const r = await sendText(instructionsText(what));
      if (!r?.ok) return;
      store.updateConfig({ instructionsSent: {
        phone: digits(store.config.phone), version: INSTRUCTIONS_VERSION, lang: lang(), voice: true, silent, at: new Date().toISOString(),
      } });
      showToast(instructionsToast(what, { silent, hadVoice }));
      pushState();
    } finally {
      sendingInstructions = false;
    }
    maybeSendInstructions(); // por si se cambió algo mientras se enviaba
  }, 4000);
}

ipcMain.on('wa:qr', (_e, dataUrl) => {
  qrImage = dataUrl;
  pushState();
});

// Lo que la app ve en WhatsApp Web, para diagnosticar si deja de detectar mensajes
ipcMain.on('wa:diag', (_e, diag) => {
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'diagnostico.json'),
      JSON.stringify({ at: new Date().toISOString(), config: { phone: store.config.phone, chatName: store.config.chatName }, ...diag }, null, 2));
  } catch { /* no crítico */ }
});

// Preguntas de main a la vista de WhatsApp con respuesta
const waAsks = new Map();
let askSeq = 0;
function askWa(channel, payload, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const id = ++askSeq;
    const t = setTimeout(() => { waAsks.delete(id); resolve({ ok: false, error: tr('err.waNoReply') }); }, timeoutMs);
    waAsks.set(id, (r) => { clearTimeout(t); resolve(r); });
    waView.webContents.send('wa:ask', { id, channel, payload });
  });
}
ipcMain.on('wa:reply', (_e, { id, result }) => {
  const r = waAsks.get(id);
  // Los errores de WhatsApp llegan con un código: el texto va en el idioma de la interfaz
  if (result?.code) result.error = tr(`err.${result.code}`);
  if (r) { waAsks.delete(id); r(result); }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const notReady = () => waStatus.state !== 'ready' || !waStatus.inChat;

// Escribir a Instinct desde la interfaz: se teclea en WhatsApp Web (oculto) y se envía
async function sendText(text) {
  const t = String(text || '').trim();
  if (!t) return { ok: false };
  if (notReady()) return { ok: false, error: tr('err.notConnected') };
  const f = await askWa('focus-composer');
  if (!f.ok) return f;
  const wc = waView.webContents;
  wc.focus();
  const lines = t.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (i) {
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter', modifiers: ['shift'] });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter', modifiers: ['shift'] });
    }
    if (lines[i]) await wc.insertText(lines[i]);
  }
  await sleep(150);
  let r = await askWa('click-send');
  if (!r.ok) {
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
    wc.sendInputEvent({ type: 'char', keyCode: '\r' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
    r = { ok: true };
  }
  if (win?.isFocused()) panelView.webContents.focus();
  return r;
}

ipcMain.on('wa:learned-chat-name', (_e, name) => {
  learnChatName = false;
  store.updateConfig({ chatName: name });
  sendWaConfig();
  pushState();
});

// Reabrir por URL recarga WhatsApp: como mucho una vez cada 30 s para no entrar en bucle
let lastOpenByUrl = 0;
ipcMain.on('wa:open-by-url', () => {
  if (Date.now() - lastOpenByUrl < 30000) return;
  lastOpenByUrl = Date.now();
  loadWhatsApp();
});
ipcMain.on('wa:away', () => pushState());

function setWaVisible(v) {
  waVisible = v;
  layout();
  sendWaConfig();
  pushState();
}

// ───────────── panel ─────────────
ipcMain.handle('panel:get-state', () => fullState());

ipcMain.handle('config:set', (_e, patch) => {
  const prev = store.config;
  const next = { ...patch };
  if ('phone' in next && digits(next.phone) !== digits(prev.phone)) next.chatName = '';
  store.updateConfig(next);
  if ('phone' in next && digits(next.phone) !== digits(prev.phone)) loadWhatsApp();
  if ('chatName' in next || 'phone' in next || 'audioOutput' in next) sendWaConfig();
  if ('startWithWindows' in next) applyLoginItem();
  if ('muted' in next && store.config.muted) playback.clear();
  if ('muted' in next || 'language' in next) buildTrayMenu();
  if ('language' in next) updateTitle();
  if ('panelWidth' in next) layout();
  if ('language' in next || 'schedule' in next) maybeSendInstructions();
  pushState();
  return store.config;
});

ipcMain.handle('msg:play', (_e, msgId) => {
  const msg = store.getMessage(msgId);
  if (msg) playMessage(msg, { now: true, manual: true });
});
ipcMain.handle('msg:ask-task', () => askInstinctTask());

ipcMain.handle('playback:skip', () => playback.skip());
ipcMain.handle('playback:clear', () => playback.clear());
ipcMain.on('panel:play-done', (_e, { token }) => {
  const w = panelWaiters.get(token);
  if (w) {
    panelWaiters.delete(token);
    w('ended');
  }
});

ipcMain.handle('wa:open-instinct', () => waView.webContents.send('wa:open-instinct'));
ipcMain.handle('wa:rescan', () => waView.webContents.send('wa:rescan'));
ipcMain.handle('wa:reload', () => loadWhatsApp());
ipcMain.handle('wa:toggle-visible', () => setWaVisible(!waVisible));
ipcMain.handle('wa:send-text', async (_e, text) => {
  const r = await sendText(text);
  if (r?.ok) markAsked();
  return r;
});
ipcMain.handle('wa:voice', async (_e, arg) => {
  const { action, keepQueue } = typeof arg === 'string' ? { action: arg } : (arg || {});
  if (notReady()) return { ok: false, error: tr('err.notConnected') };
  // Que no hable mientras grabas. En modo conversación la cola se conserva: la
  // respuesta que llegue sonará en cuanto termine la grabación.
  if (action === 'start' && !keepQueue) playback.clear();
  const r = await askWa('voice', action);
  if (action === 'send' && r?.ok) markAsked();
  return r;
});
ipcMain.handle('app:open-data-folder', () => shell.openPath(app.getPath('userData')));
ipcMain.handle('app:donate', () => shell.openExternal(DONATE_URL));
ipcMain.handle('app:affinity', () => shell.openExternal(AFFINITY_URL));

// ───────────── ventana ─────────────
// La interfaz ocupa toda la ventana y tapa a WhatsApp, que sigue funcionando debajo
// con tamaño real (así carga mensajes y audios). Solo al pedir "Mostrar WhatsApp"
// se ponen lado a lado.
function layout() {
  if (!win) return;
  const { width, height } = win.getContentBounds();
  if (!waVisible) {
    waView.setBounds({ x: 0, y: 0, width, height });
    panelView.setBounds({ x: 0, y: 0, width, height });
    return;
  }
  const pw = Math.max(360, Math.min(440, width - 420));
  waView.setBounds({ x: 0, y: 0, width: width - pw, height });
  panelView.setBounds({ x: width - pw, y: 0, width: pw, height });
}

function createWindow() {
  win = new BaseWindow({
    width: 1180,
    height: 800,
    minWidth: 520,
    minHeight: 560,
    title: 'Instinct',
    icon: ICON,
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    show: !START_HIDDEN,
  });

  const waSession = session.fromPartition('persist:whatsapp');
  waSession.setUserAgent(UA);
  const allowed = new Set(['notifications', 'media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'speaker-selection']);
  waSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.has(perm)));
  waSession.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));

  waView = new WebContentsView({
    webPreferences: {
      session: waSession,
      preload: path.join(__dirname, '..', 'preload', 'wa-preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
      spellcheck: true,
    },
  });
  waView.webContents.setUserAgent(UA);
  // Ctrl+Shift+I / F12: herramientas de desarrollo, para revisar los selectores si WhatsApp cambia
  waView.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))) {
      waView.webContents.toggleDevTools();
    }
  });
  waView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  panelView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'panel-preload.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  panelView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  panelView.webContents.on('will-navigate', (e) => e.preventDefault());

  win.contentView.addChildView(waView);
  win.contentView.addChildView(panelView);
  layout();
  win.on('resize', layout);
  if (START_HIDDEN) startInBackground();

  win.on('close', (e) => {
    if (store.config.closeToTray && !quitting) {
      e.preventDefault();
      win.hide();
      if (!store.config.trayHintShown) {
        store.updateConfig({ trayHintShown: true });
        tray?.displayBalloon({
          iconType: 'info',
          title: tr('tray.hintTitle'),
          content: tr('tray.hintText'),
        });
      }
    }
  });
  for (const ev of ['minimize', 'restore', 'hide', 'show', 'focus', 'blur']) win.on(ev, sendWindowState);
  win.on('focus', () => win.flashFrame(false));

  panelView.webContents.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  loadWhatsApp();
}

// Arranque con Windows: la ventana aparece minimizada en la barra de tareas sin activarse.
// Así no molesta al iniciar sesión, pero su miniatura queda a la vista para ampliarla con un clic.
function startInBackground() {
  if (!win) return;
  win.minimize(); // en una ventana aún no mostrada Electron la enseña ya minimizada
  if (!win.isVisible()) win.showInactive();
  if (!win.isMinimized()) win.minimize();
  win.setSkipTaskbar(false);
}

// Aunque esté en segundo plano (bandeja o arrancada minimizada) siempre se puede abrir
function showWindow({ maximize = false } = {}) {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  if (maximize) win.maximize();
  win.setSkipTaskbar(false);
  win.moveTop();
  win.focus();
}

function toggleMute() {
  store.updateConfig({ muted: !store.config.muted });
  if (store.config.muted) playback.clear();
  showToast(store.config.muted ? tr('toast.muted') : tr('toast.unmuted'));
  buildTrayMenu();
}

function toggleConvo() {
  if (panelView && !panelView.webContents.isDestroyed()) panelView.webContents.send('panel:convo-toggle');
}

function buildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: tr('tray.show'), click: () => showWindow() },
    { label: tr('tray.maximize'), click: () => showWindow({ maximize: true }) },
    { label: tr('tray.talk'), click: toggleConvo },
    { label: tr('tray.mute'), type: 'checkbox', checked: store.config.muted, click: toggleMute },
    { type: 'separator' },
    { label: tr('tray.quit'), click: () => { quitting = true; app.quit(); } },
  ]));
}

function createTray() {
  const img = nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('Instinct');
  tray.on('click', () => showWindow());
  tray.on('double-click', () => showWindow({ maximize: true }));
  buildTrayMenu();
}

function registerShortcuts() {
  const map = {
    'Control+Alt+I': () => showWindow(),
    'Control+Alt+R': () => { const m = lastInstinctMessage(); if (m) playMessage(m, { now: true }); },
    'Control+Alt+N': () => playback.skip(),
    'Control+Alt+M': toggleMute,
    'Control+Alt+T': askInstinctTask,
    'Control+Alt+V': toggleConvo,
  };
  for (const [acc, fn] of Object.entries(map)) {
    try { globalShortcut.register(acc, fn); } catch { /* atajo ocupado por otra app */ }
  }
}

app.on('second-instance', () => showWindow());

app.whenReady().then(() => {
  store = new Store();
  store.cleanupAudios();
  createWindow();
  createTray();
  registerShortcuts();
  applyLoginItem();
  setTimeout(checkSchedule, 15000);
  setInterval(checkSchedule, 30000);
});

app.on('before-quit', () => {
  quitting = true;
  store?.flush();
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
