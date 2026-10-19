// Interfaz de Instinct: una presencia que te escucha y te habla, no un panel de botones.
// El orbe refleja el estado (escucha, te oye, envía, habla); la conversación va debajo
// como subtítulos. Las tareas y recordatorios son cosa de Instinct: aquí solo se le piden.
// WhatsApp va oculto detrás y hace de conexión.
/* global instinct, I18N, Orb */
const $ = (id) => document.getElementById(id);
const digits = (s) => String(s || '').replace(/\D/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let S = null;              // último estado recibido
let lastToastAt = 0;
let toastTimer = null;
let stateSince = { key: '', at: Date.now() };
let transcriptKey = '';     // no rehacer la conversación si no cambia (se perdería el clic en un audio)
let textSending = false;    // se está enviando un mensaje escrito
let textWait = null;        // { since, after, timer }: le has hablado o escrito y se espera su respuesta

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
    if (convo.phase === 'starting') return 'starting'; // sin aro verde hasta que WhatsApp graba de verdad
    if (convo.phase === 'sending') return 'sending';
    return convo.spoke ? 'hearing' : 'listening';
  }
  if (playback.current) return 'speaking';
  if (textSending) return 'sending';
  if (textWait) return 'thinking'; // le has hablado o escrito: se espera su respuesta, con el micro cerrado
  if (status.recording) return 'listening';
  if (config.muted) return 'muted';
  if (S.mutedBySchedule) return 'quiet'; // no te habla por su cuenta, pero puedes preguntarle
  return 'idle';
}

// Título y frase de cada estado: en i18n.js, como «título|frase» (stage.<estado>)

function renderStage() {
  const st = uiState();
  document.body.dataset.state = st;
  let [title, hint] = t(`stage.${st}`).split('|');
  const { current, pending } = S.playback;
  if (st === 'speaking') {
    const mine = S.messages.find((m) => m.id === current.msgId)?.from === 'me';
    hint = current.type === 'tts' ? t('stage.speakingText') : mine ? t('stage.speakingMine') : t('stage.speakingAudio');
  }
  if (st === 'sending' && textSending) hint = t('stage.sendingText');
  if (st === 'thinking' && textWait) {
    const secs = Math.floor((Date.now() - textWait.since) / 1000);
    hint = t('stage.thinkingFor', { t: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` });
  }
  $('stateTitle').textContent = title;
  $('stateHint').textContent = hint;
  $('nowQueue').classList.toggle('hidden', !pending);
  $('nowQueue').textContent = pending ? t('stage.queue', { n: pending }) : '';
  const talk = $('btnTalk');
  talk.classList.toggle('hidden', st === 'offline' || st === 'connecting');
  // Un solo botón: «Hablar con Instinct», «Enviar» mientras te escucha, «Interrumpir» mientras habla
  talk.classList.toggle('send', Boolean(convo));
  talk.disabled = Boolean(convo) && convo.phase !== 'listening';
  talk.textContent = convo ? t('talk.send') : st === 'speaking' ? t('talk.interrupt') : t('talk.start');
  if (!convo) document.body.style.setProperty('--level', '0');
}

// ───────────── transcripción ─────────────
function renderTranscript() {
  const msgs = S.messages.filter((m) => m.estado !== 'ignorado');
  const playingId = S.playback.current?.msgId;
  const lastIn = [...msgs].reverse().find((m) => m.from !== 'me');
  const key = JSON.stringify([LANG, playingId, msgs.map((m) => [m.id, m.kind, m.text, m.duration, m.time])]);
  if (key === transcriptKey) return;
  transcriptKey = key;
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
  if (stickToBottom) toBottom();
}

// La conversación se abre y se queda en lo último, sin tener que bajar. Solo deja de seguir
// el final si subes tú a leer; al volver abajo, sigue otra vez. También al cambiar de tamaño
// (ventana, orbe, avisos) o al mostrarse tras estar oculta, se vuelve a pegar al final.
const transcriptBox = $('transcript');
let stickToBottom = true;
function toBottom() { transcriptBox.scrollTop = transcriptBox.scrollHeight; }
transcriptBox.addEventListener('scroll', () => {
  if (!transcriptBox.clientHeight) return; // oculta: no cuenta como que hayas subido
  stickToBottom = transcriptBox.scrollHeight - transcriptBox.scrollTop - transcriptBox.clientHeight < 40;
});
new ResizeObserver(() => { if (stickToBottom) toBottom(); }).observe(transcriptBox);
new ResizeObserver(() => { if (stickToBottom) toBottom(); }).observe($('lines'));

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
      parts.push(el('div', { class: cls }, m.text, reactions(m)));
    }
  }
  const time = msgs[msgs.length - 1].time;
  return el('div', { class: `turn ${mine ? 'me' : 'in'}` }, ...parts, time && el('div', { class: 'when' }, time));
}

// Cada nota de voz, tuya o de Instinct, se escucha con un clic; otro clic la para
function voiceNote(m, playing) {
  const label = playing ? t('chat.stopNote') : t('chat.playNote');
  return el('button', { type: 'button', class: `note${playing ? ' playing' : ''}`, 'data-id': m.id, title: label, 'aria-label': label },
  el('span', { class: 'wave' }, el('i'), el('i'), el('i'), el('i'), el('i')),
  m.duration ? fmtDuration(m.duration) : null, reactions(m));
}

// Los emojis con los que Instinct reacciona a un mensaje, como en WhatsApp
function reactions(m) {
  return m.reactions ? el('span', { class: 'react', 'aria-label': m.reactions }, m.reactions) : null;
}

$('lines').addEventListener('click', (e) => {
  const note = e.target.closest('.note[data-id]');
  if (!note) return;
  if (note.classList.contains('playing')) instinct.skip();
  else instinct.msgPlay(note.dataset.id);
});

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
    Orb.attachAudio(a); // el orbe late con su voz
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
instinct.onWindow?.((w) => Orb.setHidden(w.hidden));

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
  textSending = true;
  render();
  // Si estaba grabando tu voz, se descarta y se suelta el micrófono de WhatsApp para poder teclear
  const c = convo;
  if (c) {
    while (convo === c && c.busy) await sleep(100);
    if (convo === c) { convoEnd(); await sleep(300); }
  }
  const after = lastIncomingId();
  const r = await instinct.sendText(text);
  textSending = false;
  if (r?.ok) textWaitStart(after);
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

// Tras hablarle o escribirle, el orbe queda esperando su respuesta (con el reloj) hasta que
// llegue un mensaje suyo, empiece a sonar algo o pase el plazo. El micro sigue cerrado.
function textWaitStart(after) {
  textWaitEnd();
  textWait = { since: Date.now(), after, timer: setInterval(textWaitTick, 500) };
}

function textWaitEnd() {
  if (!textWait) return;
  clearInterval(textWait.timer);
  textWait = null;
}

function textWaitTick() {
  const w = textWait;
  if (!w || !S) return;
  if (convo || S.playback.current || lastIncomingId() !== w.after) textWaitEnd();
  else if (Date.now() - w.since > CONVO.replyTimeoutMs) {
    textWaitEnd();
    showToast(t('toast.noReplyText'));
  }
  render();
}

// ───────────── hablar con Instinct ─────────────
// Un clic, un turno: pulsas «Hablar con Instinct» y se graba una nota de voz en WhatsApp.
// El micrófono del panel detecta cuándo hablas y, al callarte, la envía (o pulsas «Enviar»).
// Enviada, el micro se cierra: nunca se queda escuchando. Su respuesta suena sola; si
// quieres que se calle, «Interrumpir». Para volver a hablarle, otra vez el botón.
const CONVO = {
  tickMs: 40,               // cada cuánto se mira el micro (el analizador cubre todo el intervalo, sin huecos)
  silenceMs: 1500,          // silencio tras hablar para dar la frase por terminada y enviar
  onsetMs: 250,             // voz (con huecos cortos entre sílabas) para considerar que estás hablando
  gapMs: 250,               // hueco que no corta una racha de voz
  minUtteranceMs: 700,      // voz total mínima para enviar al callarte: una tos o un golpe no bastan
  maxQuietMs: 20000,        // pulsaste el botón y no dices nada: se descarta
  mutedMs: 3000,            // el micro solo da ceros: está silenciado (Windows o la tecla del portátil)
  replyTimeoutMs: 90000,    // si Instinct no contesta en este tiempo, se deja de esperar
  floorMs: 3000,            // ventana del ruido de fondo: el mínimo de estos últimos segundos
  minLevel: 0.002,          // nivel mínimo absoluto (en la banda de la voz) para contar como voz
  onRatio: 3.2,             // ~10 dB sobre el ruido de fondo para empezar a contar como voz…
  holdRatio: 2,             // …y ~6 dB para seguir: los finales de frase suaves no se cortan
  dynMs: 600,               // la voz sube y baja con las sílabas; un ventilador o un zumbido, no:
  dynRatio: 2,              // sin ~6 dB de variación en este tiempo, no es voz
};
let convo = null; // tu turno en curso: { phase: 'starting'|'listening'|'sending', spoke, ... }

function convoPlaying() {
  return Boolean(S?.playback?.current) || (S?.playback?.pending || 0) > 0;
}

// Nivel que se ve en el orbe: dB sobre el ruido de fondo, igual en un micro flojo que en uno fuerte
function renderConvo() {
  const c = convo;
  if (!c) return;
  const db = 20 * Math.log10(c.level / Math.max(c.floor, CONVO.minLevel / 2));
  const want = Math.min(1, Math.max(0, (db - 4) / 22));
  c.shown = want > c.shown ? want : c.shown * 0.85 + want * 0.15;
  document.body.style.setProperty('--level', c.shown.toFixed(3));
}

// Micro solo para saber cuándo hablas (lo que se envía lo graba WhatsApp). Sin control
// automático de ganancia: subiría el ruido al callarte y movería el volumen del micro de
// Windows, que también usa WhatsApp. Se analiza solo la banda de la voz (zumbidos,
// ventiladores, golpes en la mesa y siseos quedan fuera).
async function openMic() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 },
  });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 120;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 4000;
  const analyser = ctx.createAnalyser();
  // Ventana al menos tan larga como el intervalo entre lecturas: no se pierde ni una sílaba
  analyser.fftSize = 2 ** Math.ceil(Math.log2((ctx.sampleRate * CONVO.tickMs) / 1000));
  src.connect(hp).connect(lp).connect(analyser);
  await ctx.resume().catch(() => {});
  return { stream, ctx, analyser, buf: new Float32Array(analyser.fftSize) };
}

function closeMic(m) {
  if (!m) return;
  try { m.stream.getTracks().forEach((t) => t.stop()); } catch { /* ya parado */ }
  m.ctx.close().catch(() => {});
}

// ¿Hay voz ahora? Nivel (RMS) frente al ruido de fondo, que es el mínimo de los últimos
// segundos: al hablar siempre hay huecos entre palabras, así que no sube mientras hablas;
// si aparece un ruido constante (un ventilador), no cuenta (no varía) y pronto es el fondo.
function convoHearing(c, dt) {
  const m = c.mic;
  m.analyser.getFloatTimeDomainData(m.buf);
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < m.buf.length; i++) {
    const v = m.buf[i];
    sum += v * v;
    if (v > peak) peak = v; else if (-v > peak) peak = -v;
  }
  const rms = Math.sqrt(sum / m.buf.length);
  c.level = rms;
  c.zeroMs = peak === 0 ? c.zeroMs + dt : 0;
  c.hist.push(rms);
  if (c.hist.length > CONVO.floorMs / CONVO.tickMs) c.hist.shift();
  c.floor = Math.min(...c.hist);
  c.inVoice = rms > Math.max(CONVO.minLevel, c.floor * (c.inVoice ? CONVO.holdRatio : CONVO.onRatio));
  c.recent.push(rms);
  if (c.recent.length > CONVO.dynMs / CONVO.tickMs) c.recent.shift();
  return c.inVoice && Math.max(...c.recent) >= Math.min(...c.recent) * CONVO.dynRatio;
}

async function convoStart() {
  if (convo) return;
  if (!S?.status?.inChat) { showToast(t('err.notConnected'), true); return; }
  const c = convo = {
    phase: 'starting', spoke: false, busy: true, mic: null, timer: null,
    burstMs: 0, voicedMs: 0, lastVoice: 0, recStart: 0, lastTick: 0, zeroMs: 0,
    hist: [], recent: [], floor: 0, level: 0, shown: 0, inVoice: false,
  };
  textWaitEnd();
  if (S.config.muted) instinct.setConfig({ muted: false }); // si le hablas, quieres oír su respuesta
  render();
  // El micro del panel y la grabación de WhatsApp se abren a la vez: se tarda la mitad.
  // Lo que llegue mientras hablas espera en la cola y suena al terminar.
  const micP = openMic().then((m) => {
    if (convo !== c) return closeMic(m);
    c.mic = m;
    // Mientras WhatsApp arranca ya se va midiendo el ruido de fondo
    c.timer = setInterval(convoTick, CONVO.tickMs);
    m.stream.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (convo === c) convoEnd({ error: t('err.micLost') });
    });
    return true;
  }, () => false);
  const [micOk, r] = await Promise.all([micP, instinct.voice('start', { keepQueue: true })]);
  if (convo !== c) return;
  c.busy = false;
  if (!micOk) return convoEnd({ error: t('err.mic') });
  if (!r?.ok) return convoEnd({ error: r?.error || t('err.recordWa') });
  c.phase = 'listening';
  c.recStart = Date.now();
  render();
}

// Cierra el micro. Si no se ha enviado, la grabación de WhatsApp se descarta.
function convoEnd({ error, toast } = {}) {
  const c = convo;
  if (!c) return;
  convo = null;
  clearInterval(c.timer);
  closeMic(c.mic);
  if (c.phase === 'listening' || c.phase === 'starting') voice('cancel');
  if (error) showToast(error, true);
  else if (toast) showToast(toast);
  render();
}

async function voice(action) {
  const r = await instinct.voice(action);
  if (!r?.ok && action !== 'cancel') showToast(r?.error || t('err.record'), true);
  return r;
}

// Envía lo que has dicho y cierra el micro; queda esperando su respuesta
async function convoSend() {
  const c = convo;
  if (!c || c.busy || c.phase !== 'listening') return;
  c.busy = true;
  c.phase = 'sending';
  render();
  const after = lastIncomingId();
  const r = await instinct.voice('send', { keepQueue: true });
  if (convo !== c) return;
  c.phase = 'sent';
  convoEnd(r?.ok ? {} : { error: r?.error || t('err.record') });
  if (r?.ok) textWaitStart(after);
}

function lastIncomingId() {
  const m = [...(S?.messages || [])].reverse().find((x) => x.from !== 'me');
  return m ? m.id : null;
}

function convoTick() {
  const c = convo;
  if (!c || !S || !c.mic) return;
  const now = Date.now();
  const dt = c.lastTick ? Math.min(200, now - c.lastTick) : CONVO.tickMs;
  c.lastTick = now;
  const loud = convoHearing(c, dt);
  renderConvo();
  if (c.busy || c.phase !== 'listening') return;
  if (loud) {
    // Una racha de voz admite huecos cortos (entre sílabas, consonantes sordas)
    if (now - c.lastVoice > CONVO.gapMs) c.burstMs = 0;
    c.burstMs += dt;
    c.voicedMs += dt;
    c.lastVoice = now;
    if (!c.spoke && c.burstMs >= CONVO.onsetMs) { c.spoke = true; render(); }
  }
  if (c.spoke && now - c.lastVoice >= CONVO.silenceMs) {
    if (c.voicedMs >= CONVO.minUtteranceMs) return convoSend();
    c.spoke = false; // una tos o un golpe: se sigue escuchando
    c.voicedMs = 0;
    render();
  }
  if (!c.spoke && c.zeroMs >= CONVO.mutedMs) return convoEnd({ error: t('err.micMuted') });
  if (!c.spoke && now - c.recStart >= CONVO.maxQuietMs && now - c.lastVoice >= CONVO.silenceMs) {
    return convoEnd({ toast: t('toast.notHeard') });
  }
  if (!S.status.recording && now - c.recStart > 3000) return convoEnd({ error: t('err.recordWa') }); // WhatsApp cortó la grabación
}

// Pulsar «Enviar» mientras te escucha: se envía ya (si no se te ha oído nada, se descarta)
function convoSendNow() {
  const c = convo;
  if (!c || c.busy) return;
  if (c.voicedMs >= CONVO.onsetMs) convoSend();
  else convoEnd({ toast: t('toast.notHeard') });
}

// Que Instinct se calle: se para lo que suena y lo que quedaba en cola (sigue en los subtítulos).
// No abre el micro: para contestarle, pulsa «Hablar con Instinct».
function interruptInstinct() {
  instinct.clearQueue();
  textWaitEnd();
  render();
}

// El mismo botón (y Ctrl+Alt+V): interrumpir si habla, enviar si te escucha, hablar si no
function toggleConvo() {
  if (convo) convoSendNow();
  else if (convoPlaying()) interruptInstinct();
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
  instinct.setConfig({ phone });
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
  instinct.setConfig({
    language: $('cfgLanguage').value,
    phone,
    chatName: $('cfgChatName').value.trim(),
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

// El micro solo se abre cuando pulsas el botón: ni al conectar ni cuando Instinct te habla
function onState(s) {
  S = s;
  render();
}

applyI18n();
instinct.onState(onState);
instinct.getState().then(onState);

// Los avisos de "se ha atascado" dependen del tiempo, no solo de los cambios de estado
setInterval(() => { if (S) { renderSetup(); renderStatus(); renderStage(); } }, 2000);
