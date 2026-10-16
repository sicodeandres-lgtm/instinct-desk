// Persistencia en JSON dentro de userData (fuera de OneDrive).
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DEFAULT_SCHEDULE, inSoundSchedule } = require('../shared/sound-schedule');

const MAX_SEEN_IDS = 3000;
const MAX_MESSAGES = 400;

const DEFAULT_CONFIG = {
  language: '',       // idioma de la interfaz: '' = el del sistema, 'es' o 'en'
  phone: '',          // número de Instinct con prefijo, p. ej. +34600111222
  chatName: '',       // nombre del chat en WhatsApp (se aprende solo)
  voiceName: '',      // voz de Windows para leer textos
  audioOutput: '',    // salida de audio por nombre ('' = altavoces del portátil, 'default' = la de Windows)
  rate: 1.05,
  autoAudio: true,    // reproducir notas de voz al llegar
  autoText: true,     // leer en voz alta los textos al llegar
  muted: false,       // silencio manual (botón / Ctrl+Alt+M / check en Ajustes)
  voiceReplies: true, // pedir a Instinct que conteste siempre por nota de voz (salvo mensajes con URLs)
  handsFree: true,    // empezar a escuchar al usuario en cuanto se conecta (conversación por voz)
  orbColor: '',       // color del orbe elegido por el usuario ('' = el morado por defecto)
  schedule: { ...DEFAULT_SCHEDULE }, // horario en el que sí suena; fuera de él, silencio
  panelWidth: 420,
  closeToTray: true,
  notify: true,           // aviso de Windows si la ventana no está a la vista
  startWithWindows: true, // arrancar con Windows, minimizada en la barra de tareas (no escucha hasta que Instinct hable)
  startupDefaulted: false, // la 1.2.1 activó el arranque con Windows en configuraciones anteriores
  trayHintShown: false,
  instructionsSent: { phone: '', version: 0, lang: '', voice: false, at: '' }, // lo último enviado a Instinct: número, versión, idioma y si se le pidió voz
};

const DEFAULT_DATA = {
  messages: [],  // la conversación con Instinct (los suyos y los tuyos)
  items: [],     // tareas locales de versiones anteriores a la 1.3: ya no se usan, se conservan por si acaso
  seenIds: [],   // data-id de WhatsApp ya procesados
};

const dir = () => app.getPath('userData');
const audioDir = () => path.join(dir(), 'audios');

function readJson(file, fallback) {
  try {
    return { ...structuredClone(fallback), ...JSON.parse(fs.readFileSync(path.join(dir(), file), 'utf8')) };
  } catch {
    return structuredClone(fallback);
  }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(dir(), { recursive: true });
  const target = path.join(dir(), file);
  fs.writeFileSync(`${target}.tmp`, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(`${target}.tmp`, target);
}

class Store {
  constructor() {
    this.config = readJson('config.json', DEFAULT_CONFIG);
    this.data = readJson('data.json', DEFAULT_DATA);
    this.seen = new Set(this.data.seenIds);
    this._timer = null;
    // Configuraciones de versiones anteriores: el arranque con Windows pasa a estar activado
    // (se puede volver a quitar en Ajustes)
    if (!this.config.startupDefaulted) this.updateConfig({ startWithWindows: true, startupDefaulted: true });
  }

  isFirstRun() {
    return this.seen.size === 0 && this.data.messages.length === 0;
  }

  updateConfig(patch) {
    this.config = { ...this.config, ...patch };
    if (patch && 'schedule' in patch) this.config.schedule = { ...DEFAULT_SCHEDULE, ...(patch.schedule || {}) };
    writeJsonAtomic('config.json', this.config);
    return this.config;
  }

  /** Silencio efectivo: el manual o el del horario. */
  mutedNow(date = new Date()) {
    return Boolean(this.config.muted) || !inSoundSchedule(this.config.schedule, date);
  }

  /** true cuando el silencio viene solo del horario (no del botón). */
  mutedBySchedule(date = new Date()) {
    return !this.config.muted && !inSoundSchedule(this.config.schedule, date);
  }

  // ---------- ids vistos ----------
  hasSeen(id) {
    return this.seen.has(id);
  }

  markSeen(id) {
    this.seen.add(id);
    if (this.seen.size > MAX_SEEN_IDS) this.seen = new Set([...this.seen].slice(-MAX_SEEN_IDS));
    this.save();
  }

  // ---------- mensajes ----------
  getMessage(id) {
    return this.data.messages.find((m) => m.id === id) || null;
  }

  addMessage(msg) {
    this.data.messages.push(msg);
    if (this.data.messages.length > MAX_MESSAGES) {
      // Se descartan los más antiguos que no estén guardados
      const keep = this.data.messages.filter((m) => m.estado === 'guardado');
      const rest = this.data.messages.filter((m) => m.estado !== 'guardado');
      this.data.messages = [...keep, ...rest.slice(-(MAX_MESSAGES - keep.length))].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
    }
    this.save();
    return msg;
  }

  updateMessage(id, patch) {
    const m = this.getMessage(id);
    if (m) Object.assign(m, patch);
    this.save();
    return m;
  }

  // ---------- pendientes ----------
  addItem(item) {
    const full = {
      id: crypto.randomUUID().slice(0, 8),
      msgId: null,
      kind: 'text',
      categoria: 'otro',
      titulo: '',
      detalle: '',
      fecha: null,
      prioridad: 'media',
      estado: 'pendiente',
      audioFile: null,
      creado: new Date().toISOString(),
      completado: null,
      ...item,
    };
    this.data.items.push(full);
    this.save();
    return full;
  }

  updateItem(id, patch) {
    const it = this.data.items.find((x) => x.id === id);
    if (!it) return null;
    Object.assign(it, patch);
    if (patch.estado === 'hecho') it.completado = new Date().toISOString();
    if (patch.estado === 'pendiente') it.completado = null;
    this.save();
    return it;
  }

  deleteItem(id) {
    const it = this.data.items.find((x) => x.id === id);
    this.data.items = this.data.items.filter((x) => x.id !== id);
    if (it?.msgId) this.updateMessage(it.msgId, { estado: 'nuevo' });
    this.save();
  }

  // ---------- audios ----------
  saveAudio(msgId, bytes, mime) {
    fs.mkdirSync(audioDir(), { recursive: true });
    const ext = /mpeg|mp3/.test(mime) ? 'mp3' : /mp4|aac/.test(mime) ? 'm4a' : /wav/.test(mime) ? 'wav' : /webm/.test(mime) ? 'webm' : 'ogg';
    const name = `${crypto.createHash('sha1').update(msgId).digest('hex').slice(0, 16)}.${ext}`;
    const file = path.join(audioDir(), name);
    fs.writeFileSync(file, Buffer.from(bytes));
    return file;
  }

  // Borra audios de más de 14 días que no estén en ningún pendiente
  cleanupAudios() {
    try {
      const keep = new Set(this.data.items.map((i) => i.audioFile).filter(Boolean));
      const limit = Date.now() - 14 * 24 * 3600 * 1000;
      for (const f of fs.readdirSync(audioDir())) {
        const full = path.join(audioDir(), f);
        if (!keep.has(full) && fs.statSync(full).mtimeMs < limit) fs.rmSync(full, { force: true });
      }
    } catch {
      /* carpeta aún no creada */
    }
  }

  snapshot() {
    return { messages: this.data.messages, items: this.data.items };
  }

  save() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), 400);
  }

  flush() {
    clearTimeout(this._timer);
    this.data.seenIds = [...this.seen];
    writeJsonAtomic('data.json', this.data);
  }
}

module.exports = { Store };
