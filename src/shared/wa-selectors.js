// ─────────────────────────────────────────────────────────────────────────────
// Selectores de WhatsApp Web.
// WhatsApp cambia su DOM con frecuencia: si la app deja de detectar mensajes,
// este es el ÚNICO archivo que hay que revisar. Cada clave admite una lista de
// selectores alternativos separados por coma (se usa el primero que encaje).
// ─────────────────────────────────────────────────────────────────────────────
module.exports = {
  // Pantalla de login con código QR
  qr: 'canvas[aria-label*="QR"], div[data-ref] canvas, [data-testid="qrcode"]',

  // Lista de chats (indica que la sesión está iniciada)
  chatList: '#pane-side',

  // Panel del chat abierto
  main: '#main',

  // Nombre del contacto en la cabecera del chat abierto
  headerName: '#main header span[dir="auto"][title], #main header span[dir="auto"], #main header [data-testid="conversation-info-header-chat-title"]',

  // Filas de mensaje (antes el data-id empezaba por "false_"/"true_"; ahora es solo el id)
  messageRow: '#main [data-id]',

  // Dirección del mensaje. La "cola" de la burbuja solo aparece en el primero de un grupo.
  incomingMark: '[data-icon="tail-in"], [data-testid="tail-in"], .message-in',
  outgoingMark: '[data-icon="tail-out"], [data-testid="tail-out"], .message-out',
  // Etiqueta oculta con el remitente en cada burbuja: "PEPA:" (entrante) o "Tú:" (propio)
  senderLabel: '[data-testid="msg-container"] span[aria-label$=":"]',
  ownSenderLabels: ['Tú:', 'You:', 'Usted:', 'Vostè:'],
  // Estado de entrega (solo en mensajes propios)
  outgoingStatus: '[data-testid="msg-meta"] [aria-label*="Leído"], [data-testid="msg-meta"] [aria-label*="Entregado"], [data-testid="msg-meta"] [aria-label*="Enviado"], [data-testid="msg-meta"] [aria-label*="Pendiente"], [data-testid="msg-meta"] [aria-label*="Read"], [data-testid="msg-meta"] [aria-label*="Delivered"], [data-testid="msg-meta"] [aria-label*="Sent"], [data-testid="msg-meta"] [aria-label*="Pending"], [data-icon="msg-dblcheck"], [data-icon="msg-check"], [data-icon="msg-time"]',

  // Contenedor de texto con metadatos "[10:32, 16/10/2026] Instinct: "
  prePlain: '[data-pre-plain-text]',

  // Texto seleccionable del mensaje
  messageText: '[data-testid="selectable-text"], .selectable-text',

  // Reacciones bajo la burbuja (👍 ❤️ ✅…): cada emoji es un <img alt="👍">
  reaction: '[data-testid="reaction-bubble"] img[alt], [data-testid="reaction-bubble-item"] img[alt]',

  // Botón de reproducir/pausar una nota de voz
  audioPlay: 'span[data-icon="audio-play"], span[data-icon="ptt-play"], span[data-icon*="audio-play"], span[data-icon="ic-play-arrow"], button[aria-label*="Reproducir"], button[aria-label*="Play"]',
  audioPause: 'span[data-icon="audio-pause"], span[data-icon="ptt-pause"], span[data-icon*="audio-pause"], span[data-icon="ic-pause"], button[aria-label*="Pausar"], button[aria-label*="Pause"]',
  // Nota de voz aún no descargada
  audioDownload: 'span[data-icon="audio-download"], span[data-icon*="download"]',

  // Barra de grabación de nota de voz activa (para no hablar encima)
  recording: 'footer button[aria-label="Pausar grabación"], footer button[aria-label="Reanudar grabación"], footer button[aria-label*="Pause recording"], footer button[aria-label*="Resume recording"], footer [data-icon*="recording"], footer button[aria-label*="Cancelar grabación"], footer button[aria-label*="Cancel recording"]',

  // Filas de la lista de chats y su título
  chatListRow: '#pane-side [role="listitem"], #pane-side [role="row"]',
  chatListTitle: 'span[title]',

  // Insignia de mensajes no leídos en una fila de la lista de chats
  unreadBadge: 'span[aria-label*="no leído"], span[aria-label*="unread"], span[aria-label*="sin leer"]',

  // Escribir y grabar desde la interfaz (en el pie del chat)
  composer: 'footer div[contenteditable="true"][role="textbox"], footer div[contenteditable="true"]',
  sendButton: 'footer button[aria-label="Enviar"], footer button[aria-label="Send"], footer [data-icon="send"], footer [data-icon="wds-ic-send-filled"], footer [data-icon*="send"]',
  micButton: 'footer button[aria-label="Mensaje de voz"], footer button[aria-label="Voice message"], footer [data-icon="ptt"], footer [data-icon="mic-outlined"], footer [data-icon*="mic"], footer [data-icon*="ptt"]',
  recordCancel: 'footer button[aria-label="Cancelar"], footer button[aria-label="Cancel"], footer button[aria-label*="Eliminar"], footer button[aria-label*="Delete"], footer button[aria-label*="Cancelar"], footer [data-icon="delete"], footer [data-icon*="delete"], footer [data-icon*="trash"]',
};
