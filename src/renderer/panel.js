// Interfaz de Instinct: una presencia que te escucha y te habla, no un panel de botones.
// El orbe refleja el estado (escucha, te oye, envía, habla); la conversación va debajo
// como subtítulos. Las tareas y recordatorios son cosa de Instinct: aquí solo se le piden.
// WhatsApp va oculto detrás y hace de conexión.
/* global instinct, I18N */
const $ = (id) => document.getElementById(id);
const digits = (s) => String(s || '').replace(/\D/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let S = null;              // último estado recibido
let lastToastAt = 0;
let toastTimer = null;
let stateSince = { key: '', at: Date.now() };
let wasPlaying = false;    // para detectar cuándo termina de hablar Instinct
let wokeByInstinct = false; // Instinct acaba de hablarte: se abre el micro para que le contestes
let skipWake = false;       // lo que sonaba al terminar la conversación no la vuelve a abrir

// ───────────── idioma ─────────────
// Español o inglés. Por defecto, el del sistema/navegador; en Ajustes se puede fijar.
// Hasta recibir el primer estado se usa navigator.language.
let LANG = I18N.resolve('', navigator.language);
let langApplied = null;
const t = (key, vars) => I18N.t(LANG, key, vars);

function applyI18n() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((n) => { n.innerHTML = t(n.dataset.i18nHtml); }); // textos propios, no del chat
  document.querySelectorAll('[data-i18n-title]').forEach((n) => { n.title = t(n.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((n) => { n.placeholder = t(n.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-i18n-alt]').forEach((n) => { n.alt = t(n.dataset.i18nAlt); });
  const letters = t('cfg.sched.days').split('|');
  const names = t('cfg.sched.dayNames').split('|');
  $('schedDays').querySelectorAll('label.day').forEach((l) => {
    const d = Number(l.querySelector('input').dataset.day);
    l.querySelector('span').textContent = letters[d];
    l.title = names[d];
  });
  langApplied = LANG;
}

function setLang(lang) {
  LANG = lang;
  if (langApplied !== LANG) applyI18n();
}

// ───────────── utilidades ─────────────
function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) n.append(c);
  return n;
}

function fmtDuration(s) {
  if (!s) return '';
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function showToast(text, error = false) {
  const box = $('toast');
  box.textContent = text;
  box.classList.toggle('error', error);
  box.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add('hidden'), error ? 5000 : 3500);
}

// Cuánto tiempo lleva la conexión en el mismo estado (para ofrecer ayuda si se atasca)
function secondsIn(key) {
  if (stateSince.key !== key) stateSince = { key, at: Date.now() };
  return (Date.now() - stateSince.at) / 1000;
}

// ───────────── render ─────────────
// Color del orbe: basta con cambiar --orb, el CSS deriva los demás tonos. Solo afecta al
// orbe (núcleo, halo, ondas) y al resplandor de fondo; los botones mantienen su color.
const DEFAULT_ORB = '#8b7cff';
function applyOrbColor(color) {
  const root = document.documentElement.style;
  if (color && /^#[0-9a-f]{6}$/i.test(color)) root.setProperty('--orb', color);
  else root.removeProperty('--orb');
}

function render() {
  if (!S) return;
  setLang(I18N.resolve(S.config.language, S.sysLang || navigator.language));
  applyOrbColor(S.config.orbColor);
  renderSetup();
  renderStatus();
  renderStage();
  renderTranscript();
  if (S.toast && S.toast.at !== lastToastAt) {
    lastToastAt = S.toast.at;
    showToast(S.toast.text);
  }
  $('btnToggleWa').textContent = S.waVisible ? t('wa.hide') : t('wa.show');
  $('appVersion').textContent = S.version || '';
}

function setupStep() {
  const { state } = S.status;
  if (state === 'qr') return 'qr';
  if (state === 'loading') return 'loading';
  if (state === 'ready' && !digits(S.config.phone)) return 'phone';
  return null;
}

function renderSetup() {
  const step = setupStep();
  $('setup').classList.toggle('hidden', !step);
  $('agent').classList.toggle('hidden', Boolean(step));
  $('setupLoading').classList.toggle('hidden', step !== 'loading');
  $('setupQr').classList.toggle('hidden', step !== 'qr');
  $('setupPhone').classList.toggle('hidden', step !== 'phone');
  if (step === 'loading') $('btnShowWaLoading').classList.toggle('hidden', secondsIn('loading') < 20);
  if (step === 'qr') {
    $('qrImg').classList.toggle('hidden', !S.qr);
    $('qrWait').classList.toggle('hidden', Boolean(S.qr));
    if (S.qr && $('qrImg').src !== S.qr) $('qrImg').src = S.qr;
  }
  if (step === 'phone' && document.activeElement !== $('setupPhoneInput')) $('setupPhoneInput').focus();
}

function renderStatus() {
  const { status, config } = S;
  let text = t('status.connecting');
  let cls = '';
  const opening = status.state === 'ready' && digits(config.phone) && !status.inChat;
  if (status.state === 'qr') { text = t('status.qr'); cls = 'warn'; }
  else if (status.state === 'ready' && !digits(config.phone)) { text = t('status.noPhone'); cls = 'warn'; }
  else if (opening) { text = t('status.opening'); cls = 'warn'; }
  else if (status.inChat) { text = t('status.ok'); cls = 'ok'; }
  $('statusDot').className = `dot ${cls}`;
  $('statusText').textContent = text;

  // Banner si no consigue abrir el chat
  $('openingBanner').classList.toggle('hidden', !opening);
  if (opening) {
    const stuck = secondsIn('opening') > 15;
    $('openingText').textContent = stuck
      ? t('status.stuck', { phone: config.phone })
      : t('status.opening');
    $('btnShowWaOpening').classList.toggle('hidden', !stuck);
  } else if (status.state === 'ready') {
    secondsIn('listening');
  }
  $('selectorBanner').classList.toggle('hidden', status.selectorsOk !== false);

  $('btnSend').disabled = !status.inChat;
}

// Estado que ve el usuario: lo refleja el orbe y la frase de debajo
function uiState() {
  const { status, config, playback } = S;
  if (setupStep()) return 'offline';
  if (!status.inChat) return 'connecting';
  if (convo) {
    if (convo.phase === 'listening' && convo.spoke) return 'hearing';
    if (convo.phase === 'sending' || convo.hold) return 'sending';
    if (playback.current) return 'speaking';
    if (convo.awaiting) return 'thinking'; // turno de Instinct: micro cerrado hasta que conteste
    // Mientras se rearma la grabación (cancelar + empezar) se sigue viendo «Te escucho»:
    // así el orbe no parpadea de color cada vez que se descarta una grabación vacía
    return 'listening';
  }
  if (playback.current) return 'speaking';
  if (status.recording) return 'listening';
  if (config.muted || S.mutedBySchedule) return 'muted';
  if (convoPaused === 'idle' || convoPaused === 'manual') return 'rest';
  return 'idle';
}

// Título y frase de cada estado: en i18n.js, como «título|frase» (stage.<estado>)

function renderStage() {
  const st = uiState();
  document.body.dataset.state = st;
  let [title, hint] = t(`stage.${st}`).split('|');
  const { current, pending } = S.playback;
  if (st === 'speaking') hint = current.type === 'tts' ? t('stage.speakingText') : t('stage.speakingAudio');
  if (st === 'thinking' && convo?.awaitSince) {
    const secs = Math.floor((Date.now() - convo.awaitSince) / 1000);
    hint = t('stage.thinkingFor', { t: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` });
  }
  $('stateTitle').textContent = title;
  $('stateHint').textContent = hint;
  $('nowQueue').classList.toggle('hidden', !pending);
  $('nowQueue').textContent = pending ? t('stage.queue', { n: pending }) : '';
  const talk = $('btnTalk');
  talk.classList.toggle('hidden', st === 'offline' || st === 'connecting');
  talk.classList.toggle('stop', Boolean(convo));
  talk.textContent = convo ? t('talk.stop') : t('talk.start');
  if (!convo) document.body.style.setProperty('--level', '0');
}

// ───────────── transcripción ─────────────
function renderTranscript() {
  const box = $('transcript');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  const msgs = S.messages.filter((m) => m.estado !== 'ignorado');
  const playingId = S.playback.current?.msgId;
  const lastIn = [...msgs].reverse().find((m) => m.from !== 'me');
  // Mensajes seguidos del mismo lado = un turno (como en un chat: tú a la derecha, Instinct a la izquierda)
  const turns = [];
  for (const m of msgs) {
    const mine = m.from === 'me';
    const t = turns[turns.length - 1];
    if (t && t.mine === mine) t.msgs.push(m);
    else turns.push({ mine, msgs: [m] });
  }
  $('lines').replaceChildren(...turns.map((t) => turn(t, playingId, lastIn)));
  $('chatEmpty').classList.toggle('hidden', msgs.length > 0);
  if (nearBottom) box.scrollTop = box.scrollHeight;
}

function turn({ mine, msgs }, playingId, lastIn) {
  const parts = [];
  let notes = null; // notas de voz seguidas: una fila de chips
  for (const m of msgs) {
    if (m.kind === 'audio') {
      if (!notes) parts.push(notes = el('div', { class: 'notes' }));
      notes.append(voiceNote(m, m.id === playingId));
    } else {
      notes = null;
      const cls = ['say', m.id === playingId && 'playing', m === lastIn && 'last'].filter(Boolean).join(' ');
      parts.push(el('div', { class: cls }, m.text));
    }
  }
  const time = msgs[msgs.length - 1].time;
  return el('div', { class: `turn ${mine ? 'me' : 'in'}` }, ...parts, time && el('div', { class: 'when' }, time));
}

function voiceNote(m, playing) {
  return el('span', { class: `note${playing ? ' playing' : ''}`, title: t('chat.voiceNote') },
  el('span', { class: 'wave' }, el('i'), el('i'), el('i'), el('i'), el('i')),
  m.duration ? fmtDuration(m.duration) : null);
}

// ───────────── voz (TTS) y audios guardados ─────────────
let playing = null; // { token, audio, utterances, started, watchdog }

function voices() {
  return speechSynthesis.getVoices();
}

function pickVoice(name) {
  const all = voices();
  const ofLang = (l) => all.find((v) => new RegExp(`^${l}(-|_|$)`, 'i').test(v.lang));
  return all.find((v) => v.name === name) || ofLang(LANG) || ofLang('es') || ofLang('en') || null;
}

function cleanForSpeech(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/g, t('speech.link'))
    .replace(/[*_~`#>]/g, '')
    .replace(/\p{Extended_Pictographic}|️/gu, '')
    .replace(/\s+\n/g, '\n')
    .trim();
}

// Las frases largas se cortan en algunos motores: se trocea por frases
function chunks(text) {
  const parts = text.split(/(?<=[.!?…:;\n])\s+/);
  const out = [];
  let buf = '';
  for (const p of parts) {
    if ((buf + ' ' + p).length > 220 && buf) { out.push(buf); buf = p; }
    else buf = buf ? `${buf} ${p}` : p;
  }
  if (buf) out.push(buf);
  return out;
}

function finish(token) {
  if (!playing || playing.token !== token) return;
  clearTimeout(playing.watchdog);
  playing = null;
  instinct.playDone(token);
}

function speak({ token, text, voiceName, rate }) {
  const clean = cleanForSpeech(text);
  const parts = chunks(clean);
  if (!parts.length) return finish(token);
  const voice = pickVoice(voiceName);
  // Las locuciones se guardan en `playing`: si el recolector las libera,
  // Chromium no emite 'end' y la cola se quedaría atascada.
  playing.utterances = parts.map((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || (LANG === 'es' ? 'es-ES' : 'en-US');
    u.rate = rate || 1;
    u.onstart = () => { if (playing && playing.token === token) playing.started = true; };
    if (i === parts.length - 1) {
      u.onend = () => finish(token);
      u.onerror = () => finish(token);
    }
    return u;
  });
  // Por si el motor de voz no avisa nunca del final
  playing.watchdog = setTimeout(() => finish(token), 4000 + (clean.length * 85) / (rate || 1));
  // Al terminar la cola de voz sin 'end' (fallo de algunos motores), se detecta por estado
  const check = setInterval(() => {
    if (!playing || playing.token !== token) return clearInterval(check);
    if (playing.started && !speechSynthesis.speaking && !speechSynthesis.pending) {
      clearInterval(check);
      finish(token);
    }
  }, 500);
  playing.utterances.forEach((u) => speechSynthesis.speak(u));
}

// Salida de audio elegida en Ajustes (se guarda por nombre: los ids cambian entre sesiones)
async function outputDevices() {
  try {
    return (await navigator.mediaDevices.enumerateDevices())
      .filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications' && d.label);
  } catch {
    return [];
  }
}

// '' = altavoces del portátil (automático), 'default' = la predeterminada de Windows
const isLaptopSpeaker = (d) => /altavoces|speaker|auriculares|headphone|realtek/i.test(d.label) && !/pantalla|display|hdmi/i.test(d.label);
async function applyOutput(audio) {
  const label = S?.config?.audioOutput || '';
  if (label === 'default' || !audio.setSinkId) return;
  const devs = await outputDevices();
  const d = (label && devs.find((x) => x.label === label)) || devs.find(isLaptopSpeaker);
  if (d) await audio.setSinkId(d.deviceId).catch(() => {});
}

async function fillOutputs(selected) {
  const devs = await outputDevices();
  $('cfgOutput').replaceChildren(
    el('option', { value: '' }, t('cfg.output.laptop')),
    el('option', { value: 'default', selected: selected === 'default' }, t('cfg.output.default')),
    ...devs.map((d) => el('option', { value: d.label, selected: d.label === selected }, d.label)));
}

instinct.onPlay((p) => {
  stopLocal();
  playing = { token: p.token, audio: null };
  if (p.type === 'tts') return speak(p);
  if (p.type === 'file' && p.file) {
    const a = new Audio(p.file);
    playing.audio = a;
    a.onended = () => finish(p.token);
    a.onerror = () => finish(p.token);
    applyOutput(a).then(() => a.play()).catch(() => finish(p.token));
    return;
  }
  finish(p.token);
});

function stopLocal() {
  if (!playing) return;
  const { token, audio } = playing;
  speechSynthesis.cancel();
  if (audio) audio.pause();
  finish(token);
}

instinct.onStop(stopLocal);

// ───────────── escribir a Instinct ─────────────
const composerText = $('composerText');

function autosize() {
  composerText.style.height = 'auto';
  composerText.style.height = `${Math.min(composerText.scrollHeight, 120)}px`;
}

$('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = composerText.value.trim();
  if (!text) return;
  $('btnSend').disabled = true;
  // Si estaba grabando tu voz, se suelta el micrófono de WhatsApp para poder teclear
  const c = convo;
  if (c) {
    c.hold = true;
    while (convo === c && c.busy) await sleep(100);
    if (convo === c && c.phase === 'listening') await convoVoice('cancel');
    render();
  }
  const r = await instinct.sendText(text);
  if (convo === c && c) {
    c.hold = false;
    c.playedAt = Date.now();
    c.lastActivity = Date.now();
    if (r?.ok) convoAwait(c);
  }
  $('btnSend').disabled = false;
  if (r?.ok) {
    composerText.value = '';
    autosize();
  } else {
    showToast(r?.error || t('err.send'), true);
  }
  composerText.focus();
  render();
});

composerText.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    $('composer').requestSubmit();
  }
});
composerText.addEventListener('input', autosize);

// ───────────── conversación manos libres ─────────────
// Como hablar con una IA por voz: se graba sola una nota de voz en WhatsApp; el micrófono
// del panel detecta cuándo hablas y, al callarte, la envía. La respuesta de Instinct suena
// y, al terminar, se vuelve a escuchar. Arranca sola al conectar (ajuste "manos libres").
// Si llega una respuesta mientras graba y aún no has dicho nada, esa grabación se
// descarta para que suene; si estabas hablando, espera a que termines.
// Tras un rato sin actividad descansa, y despierta en cuanto Instinct te hable.
const CONVO = {
  silenceMs: 1600,          // silencio tras hablar para dar la frase por terminada y enviar
  minSpeechMs: 300,         // voz seguida mínima para considerar que estás hablando
  minUtteranceMs: 900,      // voz total mínima para enviar: una tos o un golpe se descartan
  maxQuietMs: 60000,        // grabación sin voz: se descarta y se empieza otra limpia
  idleStopMs: 2 * 60 * 1000, // nadie dice nada durante este tiempo: la conversación termina sola
  restartDelayMs: 700,      // respiro tras una respuesta antes de volver a grabar
  replyTimeoutMs: 90000,    // por turnos: si Instinct no contesta en este tiempo, vuelve a escucharte
  minLevel: 0.015,          // nivel mínimo absoluto para contar como voz
};
let convo = null;       // { phase: 'wait'|'starting'|'listening'|'sending'|'cancelling', spoke, hold, ... }
let convoPaused = null; // por qué no está activa: null | 'manual' | 'idle' | 'error'

function convoPlaying() {
  return Boolean(S?.playback?.current) || (S?.playback?.pending || 0) > 0;
}

function renderConvo() {
  if (!convo) return;
  document.body.style.setProperty('--level', String(Math.min(1, Math.max(0, (convo.level - convo.floor) * 7))));
}

// Nivel del micrófono (RMS) y detección de voz con suelo de ruido adaptativo
function convoHearing() {
  const c = convo;
  c.analyser.getFloatTimeDomainData(c.buf);
  let sum = 0;
  for (let i = 0; i < c.buf.length; i++) sum += c.buf[i] * c.buf[i];
  const rms = Math.sqrt(sum / c.buf.length);
  c.level = rms;
  // El suelo baja rápido y sube despacio; no se adapta mientras suena Instinct (eco)
  if (c.phase === 'listening' || !convoPlaying()) {
    c.floor = rms < c.floor ? c.floor * 0.85 + rms * 0.15 : c.floor * 0.995 + rms * 0.005;
  }
  return rms > Math.max(CONVO.minLevel, c.floor * 3);
}

async function convoStart({ quiet = false } = {}) {
  if (convo) return;
  if (!S?.status?.inChat) { if (!quiet) showToast(t('err.notConnected'), true); return; }
  if (S.mutedBySchedule && !S.config.muted) {
    if (!quiet) showToast(t('err.schedule'), true);
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch {
    convoPaused = 'error';
    showToast(t('err.mic'), true);
    render();
    return;
  }
  if (convo) { stream.getTracks().forEach((t) => t.stop()); return; }
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  ctx.resume().catch(() => {});
  convo = {
    phase: 'wait', spoke: false, voiceSince: 0, lastVoice: 0, recStart: 0,
    lastActivity: Date.now(), playedAt: 0, fails: 0, busy: false, hold: false,
    voicedMs: 0, lastTick: 0, awaiting: false, awaitSince: 0, awaitAfter: null,
    stream, ctx, analyser, buf: new Float32Array(analyser.fftSize), floor: 0.01, level: 0,
    timer: setInterval(convoTick, 60),
  };
  convoPaused = null;
  wokeByInstinct = false;
  if (S.config.muted) instinct.setConfig({ muted: false }); // sin sonido no hay conversación
  if (!quiet) showToast(t('toast.convoStart'));
  render();
}

function convoStop({ reason, by = 'manual' } = {}) {
  const c = convo;
  if (!c) return;
  convo = null;
  convoPaused = by;
  wokeByInstinct = false;
  skipWake = by === 'manual' && convoPlaying();
  clearInterval(c.timer);
  try { c.stream.getTracks().forEach((t) => t.stop()); } catch { /* ya parado */ }
  c.ctx.close().catch(() => {});
  // Lo que estabas diciendo se envía; una grabación vacía se descarta
  if (c.phase === 'listening' || c.phase === 'starting') voice(c.spoke ? 'send' : 'cancel');
  if (reason) showToast(reason);
  render();
}

async function voice(action) {
  const r = await instinct.voice(action);
  if (!r?.ok && action !== 'cancel') showToast(r?.error || t('err.record'), true);
}

async function convoVoice(action) {
  const c = convo;
  if (!c || c.busy) return;
  c.busy = true;
  c.phase = action === 'start' ? 'starting' : action === 'send' ? 'sending' : 'cancelling';
  render();
  const r = await instinct.voice(action, { keepQueue: true });
  if (convo !== c) return; // se paró mientras tanto
  c.busy = false;
  const now = Date.now();
  if (action === 'start') {
    if (r?.ok) {
      c.phase = 'listening';
      c.spoke = false;
      c.voicedMs = 0;
      c.voiceSince = 0;
      c.lastVoice = 0;
      c.recStart = now;
      c.fails = 0;
    } else {
      c.phase = 'wait';
      c.playedAt = now + 2000; // reintento con calma
      if (++c.fails >= 3) return convoStop({ by: 'error', reason: r?.error || t('err.recordWa') });
    }
  } else {
    c.phase = 'wait';
    c.playedAt = now; // respiro antes de la siguiente grabación
    if (action === 'send' && r?.ok) { c.lastActivity = now; convoAwait(c); }
  }
  render();
}

function lastIncomingId() {
  const m = [...(S?.messages || [])].reverse().find((x) => x.from !== 'me');
  return m ? m.id : null;
}

// Pasa el turno a Instinct: no se vuelve a grabar hasta que llegue un mensaje suyo nuevo
function convoAwait(c) {
  c.awaiting = true;
  c.awaitSince = Date.now();
  c.awaitAfter = lastIncomingId();
}

function convoTick() {
  const c = convo;
  if (!c || !S) return;
  const loud = convoHearing();
  renderConvo();
  if (c.busy) return;
  const now = Date.now();
  const { status } = S;
  const playing = convoPlaying();
  if (playing) c.lastActivity = now;
  const dt = c.lastTick ? Math.min(200, now - c.lastTick) : 0;
  c.lastTick = now;

  if (c.phase === 'listening') {
    if (loud) {
      c.voicedMs += dt;
      if (!c.voiceSince) c.voiceSince = now;
      if (now - c.voiceSince >= CONVO.minSpeechMs && !c.spoke) { c.spoke = true; render(); }
      c.lastVoice = now;
      if (c.spoke) c.lastActivity = now;
    } else {
      c.voiceSince = 0;
    }
    if (c.spoke && now - c.lastVoice >= CONVO.silenceMs) {
      // Una tos, un golpe o un ruido corto no se envían: se descarta y se sigue escuchando
      return convoVoice(c.voicedMs >= CONVO.minUtteranceMs ? 'send' : 'cancel');
    }
    if (!c.spoke && playing) return convoVoice('cancel'); // llega una respuesta: que suene
    if (!c.spoke && now - c.recStart >= CONVO.maxQuietMs) return convoVoice('cancel');
    if (!status.recording && now - c.recStart > 3000) { c.phase = 'wait'; render(); } // WhatsApp cortó la grabación
    return;
  }
  // 'wait': volver a grabar en cuanto no suene nada
  if (c.hold) return; // se está enviando un texto
  if (playing) { c.playedAt = now; c.awaiting = false; return; } // Instinct está hablando: es su respuesta
  // Por turnos: tras enviarle algo, el micro sigue cerrado hasta que Instinct conteste
  if (c.awaiting) {
    const secs = Math.floor((now - c.awaitSince) / 1000);
    if (secs !== c.awaitShown) { c.awaitShown = secs; renderStage(); }
    if (lastIncomingId() !== c.awaitAfter) {
      c.awaiting = false;               // ha contestado: se deja un respiro para que empiece a sonar
      c.playedAt = now + 800;
      c.lastActivity = now;
      render();
    } else if (now - c.awaitSince > CONVO.replyTimeoutMs) {
      c.awaiting = false;               // no contesta: el turno vuelve a ti
      c.lastActivity = now;
      showToast(t('toast.noReply'));
      render();
    }
    return;
  }
  if (status.recording) return;
  if (now - c.lastActivity > CONVO.idleStopMs) return convoStop({ by: 'idle' });
  if (now - c.playedAt < CONVO.restartDelayMs) return;
  if (!status.inChat) return;
  convoVoice('start');
}

// Manos libres: arranca sola al conectar, y tras descansar vuelve cuando Instinct habla
// Sin clic: cuando Instinct termina de hablarte, el micro se abre para que le contestes.
// Una conversación nueva que no sea respuesta a Instinct se empieza con el botón.
function autoConvo() {
  if (!wokeByInstinct) return;
  if (convo || !S || !S.config.handsFree) { wokeByInstinct = false; return; }
  if (setupStep() || !S.status.inChat) return;
  if (S.config.muted || S.mutedBySchedule || convoPaused === 'error') { wokeByInstinct = false; return; }
  wokeByInstinct = false;
  convoStart({ quiet: true });
}

function toggleConvo() {
  if (convo) convoStop({ by: 'manual', reason: t('toast.convoEnd') });
  else convoStart();
}

$('btnTalk').addEventListener('click', toggleConvo);
instinct.onConvoToggle(toggleConvo);

// ───────────── primer uso ─────────────
function validPhone(p) {
  return /^\+?[\d\s().-]{8,}$/.test(p);
}

$('setupPhone').addEventListener('submit', (e) => {
  e.preventDefault();
  const phone = $('setupPhoneInput').value.trim();
  if (!validPhone(phone)) {
    $('setupPhoneInput').setCustomValidity(t('val.phone'));
    $('setupPhoneInput').reportValidity();
    return;
  }
  instinct.setConfig({ phone, voiceReplies: $('setupVoice').checked });
});
$('setupPhoneInput').addEventListener('input', (e) => e.target.setCustomValidity(''));
for (const id of ['btnShowWaLoading', 'btnShowWaQr', 'btnShowWaOpening']) {
  $(id).addEventListener('click', () => { if (!S.waVisible) instinct.toggleWhatsApp(); });
}

// ───────────── ajustes ─────────────
function fillVoices(selected) {
  const sel = $('cfgVoice');
  const mine = (v) => (v.lang.toLowerCase().startsWith(LANG) ? 1 : 0);
  const all = voices().slice().sort((a, b) => (mine(b) - mine(a)) || a.name.localeCompare(b.name));
  const auto = pickVoice('');
  sel.replaceChildren(
    el('option', { value: '' }, `${t('cfg.voice.auto')}${auto ? ` (${auto.name})` : ''}`),
    ...all.map((v) => el('option', { value: v.name, selected: v.name === selected }, `${v.name} · ${v.lang}`)));
}

function openSettings() {
  const c = S.config;
  $('cfgLanguage').value = c.language || '';
  $('cfgPhone').value = c.phone || '';
  $('cfgChatName').value = c.chatName || '';
  $('cfgHandsFree').checked = c.handsFree !== false;
  $('cfgVoiceReplies').checked = c.voiceReplies !== false;
  selectSwatch(c.orbColor || '');
  $('cfgMuted').checked = Boolean(c.muted);
  $('cfgAutoAudio').checked = c.autoAudio;
  $('cfgAutoText').checked = c.autoText;
  const sch = c.schedule || {};
  $('cfgSchedEnabled').checked = Boolean(sch.enabled);
  const days = Array.isArray(sch.days) ? sch.days : [1, 2, 3, 4, 5];
  $('schedDays').querySelectorAll('input').forEach((i) => { i.checked = days.includes(Number(i.dataset.day)); });
  $('cfgSchedFrom').value = sch.from || '08:00';
  $('cfgSchedTo').value = sch.to || '14:00';
  $('cfgRate').value = c.rate;
  $('rateVal').textContent = `${Number(c.rate).toFixed(2)}×`;
  $('cfgTray').checked = c.closeToTray;
  $('cfgNotify').checked = c.notify;
  $('cfgStartup').checked = c.startWithWindows;
  fillVoices(c.voiceName);
  fillOutputs(c.audioOutput || '');
  $('settings').showModal();
}

$('settingsForm').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'ok') return;
  const phone = $('cfgPhone').value.trim();
  if (phone && !validPhone(phone)) {
    e.preventDefault();
    $('cfgPhone').setCustomValidity(t('val.phone'));
    $('cfgPhone').reportValidity();
    return;
  }
  const schedule = {
    enabled: $('cfgSchedEnabled').checked,
    days: [...$('schedDays').querySelectorAll('input:checked')].map((i) => Number(i.dataset.day)),
    from: $('cfgSchedFrom').value || '08:00',
    to: $('cfgSchedTo').value || '14:00',
  };
  if (schedule.enabled && (!schedule.days.length || schedule.from === schedule.to)) {
    e.preventDefault();
    const bad = !schedule.days.length ? $('schedDays').querySelector('input') : $('cfgSchedTo');
    bad.setCustomValidity(!schedule.days.length ? t('val.days') : t('val.hours'));
    bad.reportValidity();
    return;
  }
  const handsFree = $('cfgHandsFree').checked;
  if (handsFree && !S.config.handsFree) convoPaused = null;
  if (!handsFree && convo) convoStop({ by: 'manual' });
  instinct.setConfig({
    language: $('cfgLanguage').value,
    phone,
    chatName: $('cfgChatName').value.trim(),
    handsFree,
    voiceReplies: $('cfgVoiceReplies').checked,
    orbColor: (S.config.orbColor = $('swatches').dataset.value || ''),
    muted: $('cfgMuted').checked,
    schedule,
    autoAudio: $('cfgAutoAudio').checked,
    autoText: $('cfgAutoText').checked,
    voiceName: $('cfgVoice').value,
    audioOutput: $('cfgOutput').value,
    rate: Number($('cfgRate').value),
    closeToTray: $('cfgTray').checked,
    notify: $('cfgNotify').checked,
    startWithWindows: $('cfgStartup').checked,
  });
});
$('cfgPhone').addEventListener('input', (e) => e.target.setCustomValidity(''));
$('schedDays').addEventListener('change', () => $('schedDays').querySelectorAll('input').forEach((i) => i.setCustomValidity('')));
$('cfgSchedTo').addEventListener('input', (e) => e.target.setCustomValidity(''));
// Elegir color del orbe: se previsualiza al momento y se guarda con el resto de ajustes
function selectSwatch(value) {
  const box = $('swatches');
  box.dataset.value = value;
  const preset = [...box.querySelectorAll('.swatch[data-c]')].find((b) => b.dataset.c === value);
  box.querySelectorAll('.swatch').forEach((b) => b.classList.toggle('on', b === preset || (!preset && b.classList.contains('custom'))));
  $('cfgOrbColor').value = value || DEFAULT_ORB;
  applyOrbColor(value);
}
$('swatches').querySelectorAll('.swatch[data-color]').forEach((b) => b.style.setProperty('--c', b.dataset.color));
$('swatches').addEventListener('click', (e) => {
  const b = e.target.closest('.swatch[data-c]');
  if (b) selectSwatch(b.dataset.c);
});
$('cfgOrbColor').addEventListener('input', (e) => selectSwatch(e.target.value));
// Si se cierra sin guardar, vuelve el color guardado
$('settings').addEventListener('close', () => { if ($('settings').returnValue !== 'ok') applyOrbColor(S?.config.orbColor); });
$('cfgRate').addEventListener('input', (e) => { $('rateVal').textContent = `${Number(e.target.value).toFixed(2)}×`; });
$('btnTestVoice').addEventListener('click', () => {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t('cfg.voice.sample'));
  const v = pickVoice($('cfgVoice').value);
  if (v) u.voice = v;
  u.lang = v?.lang || (LANG === 'es' ? 'es-ES' : 'en-US');
  u.rate = Number($('cfgRate').value);
  speechSynthesis.speak(u);
});
$('btnToggleWa').addEventListener('click', () => { instinct.toggleWhatsApp(); $('settings').close(); });
$('btnRescan').addEventListener('click', () => { instinct.rescan(); $('settings').close(); });
$('btnReload').addEventListener('click', () => { instinct.reloadWa(); $('settings').close(); });
$('btnData').addEventListener('click', () => instinct.openDataFolder());
$('btnDonate').addEventListener('click', () => instinct.donate());
document.querySelectorAll('.affinity').forEach((b) => b.addEventListener('click', () => instinct.openAffinity()));

// ───────────── eventos de la interfaz ─────────────
$('btnSettings').addEventListener('click', openSettings);

speechSynthesis.addEventListener('voiceschanged', () => {
  if ($('settings').open) fillVoices($('cfgVoice').value);
});

function onState(s) {
  S = s;
  const nowPlaying = convoPlaying();
  if (wasPlaying && !nowPlaying) {
    // Instinct acaba de hablar (y no queda nada en cola): te toca contestar
    if (skipWake) skipWake = false;
    else if (!convo) wokeByInstinct = true;
  }
  wasPlaying = nowPlaying;
  render();
  autoConvo();
}

applyI18n();
instinct.onState(onState);
instinct.getState().then(onState);

// Los avisos de "se ha atascado" dependen del tiempo, no solo de los cambios de estado
setInterval(() => { if (S) { renderSetup(); renderStatus(); renderStage(); autoConvo(); } }, 2000);
