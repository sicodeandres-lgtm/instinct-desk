// Cola única de reproducción para que nada se solape.
// Tipos de elemento:
//   { type: 'wa-audio', msgId, duration }   nota de voz reproducida dentro de WhatsApp
//   { type: 'file', msgId, file }           audio guardado reproducido en el panel
//   { type: 'tts', msgId, text }            texto leído en voz alta en el panel
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Playback {
  /**
   * @param {object} h
   * @param {(item) => Promise<string>} h.playWaAudio  resuelve con el resultado
   * @param {(item) => Promise<string>} h.playInPanel
   * @param {() => void} h.stopAll
   * @param {() => boolean} h.isBlocked  true mientras el usuario graba una nota de voz
   * @param {(item) => string|null} h.fallbackFile  audio local si WhatsApp no lo encuentra
   * @param {(item) => void} [h.onMissing]  no está ni en WhatsApp ni guardado
   * @param {(state) => void} h.onChange
   */
  constructor(h) {
    this.h = h;
    this.queue = [];
    this.current = null;
    this.running = false;
  }

  enqueue(item, { front = false } = {}) {
    if (front) this.queue.unshift(item);
    else this.queue.push(item);
    this.emit();
    this.run();
  }

  /** Reproduce ya, interrumpiendo lo actual. */
  playNow(item) {
    this.queue.unshift(item);
    if (this.current) this.skip();
    else this.run();
  }

  skip() {
    if (this.current) this.h.stopAll();
  }

  clear() {
    this.queue = [];
    this.skip();
    this.emit();
  }

  state() {
    return { current: this.current, pending: this.queue.length };
  }

  emit() {
    this.h.onChange(this.state());
  }

  async run() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        // No hablar encima mientras grabas una nota de voz
        while (this.h.isBlocked()) await sleep(300);
        this.current = this.queue.shift();
        this.h.onStart?.(this.current);
        this.emit();
        try {
          if (this.current.type === 'wa-audio') {
            const result = await this.h.playWaAudio(this.current);
            const file = result === 'not-found' ? this.h.fallbackFile(this.current) : null;
            if (file) await this.h.playInPanel({ ...this.current, type: 'file', file });
            else if (result === 'not-found') this.h.onMissing?.(this.current);
          } else {
            await this.h.playInPanel(this.current);
          }
        } catch {
          /* se pasa al siguiente */
        }
        this.current = null;
        this.emit();
        await sleep(250);
      }
    } finally {
      this.running = false;
      this.current = null;
      this.emit();
    }
  }
}

module.exports = { Playback };
