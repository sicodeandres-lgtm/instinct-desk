// API segura que el panel usa para hablar con el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch) => (arg) => ipcRenderer.invoke(ch, arg);

contextBridge.exposeInMainWorld('instinct', {
  getState: () => ipcRenderer.invoke('panel:get-state'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),

  setConfig: inv('config:set'),

  // Volver a escuchar un mensaje de Instinct
  msgPlay: inv('msg:play'),
  // Pedirle a Instinct que apunte su último mensaje como tarea (lo mismo que Ctrl+Alt+T)
  askTask: inv('msg:ask-task'),

  skip: inv('playback:skip'),
  clearQueue: inv('playback:clear'),

  openInstinct: inv('wa:open-instinct'),
  rescan: inv('wa:rescan'),
  reloadWa: inv('wa:reload'),
  openDataFolder: inv('app:open-data-folder'),
  donate: inv('app:donate'),
  openAffinity: inv('app:affinity'),
  toggleWhatsApp: inv('wa:toggle-visible'),

  // Hablar con Instinct desde la interfaz
  sendText: inv('wa:send-text'),
  // 'start' | 'send' | 'cancel'. opts.keepQueue: no vaciar la cola de reproducción al empezar
  voice: (action, opts) => ipcRenderer.invoke('wa:voice', opts ? { action, ...opts } : action),
  // Ctrl+Alt+V o la bandeja: hablar, enviar o interrumpir (lo mismo que el botón)
  onConvoToggle: (cb) => ipcRenderer.on('panel:convo-toggle', () => cb()),

  // Reproducción en el panel (TTS y audios guardados)
  onPlay: (cb) => ipcRenderer.on('panel:play', (_e, p) => cb(p)),
  onStop: (cb) => ipcRenderer.on('panel:stop', () => cb()),
  playDone: (token) => ipcRenderer.send('panel:play-done', { token }),
  // Ventana oculta o minimizada: el orbe deja de dibujarse
  onWindow: (cb) => ipcRenderer.on('panel:window', (_e, w) => cb(w)),
});
