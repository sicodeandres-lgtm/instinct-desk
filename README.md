# Instinct Desk

🇪🇸 Español · 🇬🇧 [English](README.en.md)

*by Sico de Andrés* · [Affinity PRo](https://affinitypro.io) · [☕ Invítame a un café](https://www.paypal.com/donate/?hosted_button_id=7S9XC9RWS7X56)

**Instinct Desk es una app gratuita y de código abierto para Windows para hablar por voz con Instinct, tu agente personal en WhatsApp.** Pulsas un botón, le hablas, y la app le envía lo que dices como nota de voz y te lee sus respuestas en voz alta, con subtítulos. No hay que tocar el móvil.

**[⬇ Descargar para Windows](https://github.com/sicodeandres-lgtm/instinct-desk/releases/latest)**: portable o instalador.

Es la cara de escritorio de Instinct. No es un panel con botones: es una presencia con la que hablas.

- Una sola pantalla: el **orbe de Instinct** en el centro, una esfera de plasma con luz propia que nunca se queda quieta: respira cuando está atento, te mira si mueves el ratón, le sale un aro verde cuando te escucha, crece con tu voz mientras hablas y late con la voz de Instinct cuando te responde. Debajo, un único botón, **Hablar con Instinct**, y lo que os vais diciendo como **subtítulos**.
- **Un clic, un turno.** Cuando quieres decirle algo, pulsas **Hablar con Instinct**, hablas, y al callarte se lo envía. El micro se cierra enseguida: **nunca se queda escuchando**. Si Instinct te está hablando y quieres que se calle, pulsas **✋ Interrumpir**. No hay conversaciones que empezar ni terminar.
- WhatsApp funciona **oculto por detrás**, solo como conexión, y **solo se escucha el chat de Instinct**.
- Las **tareas y recordatorios los lleva Instinct**, no esta app. Si quieres que apunte algo, díselo: «apúntame esto como tarea y recuérdamelo mañana». Ctrl+Alt+T se lo pide por ti.
- Funciona aunque la ventana esté **minimizada, tapada o cerrada en la bandeja**.
- No usa IA propia, no necesita token ni cuentas.
- **En español o en inglés.** La interfaz sale en el idioma de Windows: español si el sistema está en español, inglés en cualquier otro caso. En Ajustes › *Idioma · Language* se puede fijar a mano.

## Primer uso

1. Abre `Instinct Desk <versión> portable.exe`, o instálala con el `setup.exe`.
2. La app muestra un **código QR**. Escanéalo con el móvil en *WhatsApp › Dispositivos vinculados › Vincular un dispositivo*. La sesión queda guardada y no hay que repetirlo.
3. Escribe el **número de Instinct** con prefijo, por ejemplo `+34600111222`, y pulsa **Empezar**. La app abre ese chat por detrás y aprende su nombre sola.
4. Pulsa **Hablar con Instinct**. Windows pedirá permiso para usar el **micrófono** la primera vez. Al orbe le sale un aro verde: ya te escucha. Di algo y cállate: se lo envía y el micro se cierra.
5. En Ajustes (⚙), pulsa **Probar voz** y elige la voz de Windows (Helena, Laura, Pablo…) y la velocidad.

## Cómo se habla con Instinct

| El orbe… | Significa |
|---|---|
| Con un aro y un halo verdes que respiran | **Te escucho** (solo tras pulsar el botón). Habla. |
| Con el aro verde latiendo con tu voz | Te está oyendo. Cuando te calles un segundo y medio, lo envía (o pulsa **✓ Enviar**). |
| En remolino, con chispas | Enviando tu nota. |
| En remolino, con un reloj dentro, chispas en órbita, anillos que llegan y un latido | Esperando la respuesta de Instinct (micro cerrado). Debajo se ve cuánto lleva. |
| De tu color, latiendo y ondulando con su voz, con una onda al empezar | **Instinct está hablando.** Pulsa **✋ Interrumpir** para que se calle. |
| De tu color, con su materia moviéndose despacio, un halo y una onda suave cada pocos segundos | **Pendiente de Instinct.** El micro está cerrado. Pulsa **Hablar con Instinct** cuando quieras decirle algo. |
| Gris | Silenciado (🔇). |

- **Un solo botón, que cambia según el momento:** **Hablar con Instinct** abre el micro para una nota de voz; mientras te escucha pasa a **✓ Enviar** (por si no quieres esperar al silencio); mientras Instinct habla pasa a **✋ Interrumpir**. Ctrl+Alt+V desde cualquier app hace lo mismo.
- **El micro solo se abre cuando pulsas.** Ni al conectar, ni cuando Instinct termina de hablarte, ni mientras habla. Enviada tu nota, se cierra y el orbe espera su respuesta («Un momento…»). Para contestarle, vuelve a pulsar **Hablar con Instinct**.
- **Interrumpir** le calla y descarta lo que quedaba por sonar (sigue en los subtítulos). No abre el micro: si quieres contestarle, pulsa **Hablar con Instinct**.
- **Los ruidos cortos no se envían.** Una tos o un golpe no cuentan: sigue escuchando hasta que hables. Si pulsas el botón y en 20 segundos no dices nada, se descarta sin enviar.
- Si llega una respuesta mientras te escucha, espera a que termines y suena después.
- Puedes **escribirle** en la línea de abajo (Intro envía, Mayús+Intro hace salto de línea). También puedes seguir hablándole desde el móvil: lo que escribas allí aparece en la conversación.
- Ctrl+Alt+R **repite** la última respuesta de Instinct.
- **Horario de silencio** (Ajustes): no apaga la app. Durante ese tiempo Instinct **no te habla por su cuenta**, pero si le preguntas algo (hablando o por escrito), te contesta por voz como siempre. Al empezar y al terminar, la app se lo dice a Instinct ella sola y le pide que no conteste a ese aviso; no hay que hacer nada.
- Las notas de voz salen por los **altavoces del portátil** aunque haya una pantalla o televisor conectado por HDMI. En Ajustes › *Salida de audio* puedes elegir otro dispositivo.
- Lo que la app te lee queda **marcado como leído** en WhatsApp (doble check azul), igual que si hubieras abierto el chat tú. Como la interfaz tapa a WhatsApp y la ventana suele ir minimizada, la app le hace creer que está a la vista y con el foco.
- Si la ventana no está a la vista, cada mensaje de Instinct también muestra una notificación de Windows y hace parpadear la barra de tareas. Se puede desactivar en Ajustes.
- **Arranca con Windows** (activado por defecto; se quita en Ajustes): al iniciar sesión la app se abre en segundo plano, minimizada en la barra de tareas. No escucha hasta que pulses el botón. Solo funciona con el ejecutable, no con `npm start`.
- El orbe se mueve aunque en Windows estén desactivados los *Efectos de animación*: es la señal de que Instinct está ahí. Con ese ajuste solo va más despacio.
- En Ajustes › **Color del orbe** eliges el color del orbe (ocho tonos o uno a medida). Lo mantiene en todos los estados; los botones no cambian. Cuando te escucha le sale un aro verde: es la señal de que el micrófono está abierto.

## Qué decirle tras cada mensaje

Cuando Instinct te lee algo, pulsas **Hablar con Instinct**, le contestas y él lo apunta o lo programa. No hay botones para esto; basta con decirlo. La app le envía estas instrucciones a Instinct ella sola la primera vez que el chat está listo (y de nuevo si cambias de número o de idioma, o se actualiza el texto), siempre en el idioma de la app; verás el mensaje en la conversación.

Delante va la petición más importante: **«Respóndeme siempre por mensaje de audio y no de texto, salvo los mensajes que lleven URLs»** (en inglés si la app está en inglés). Sin ella Instinct contestaría por escrito y la conversación por voz no funciona, así que va siempre: la app es para hablar con Instinct.

| Dices… | Instinct… |
|---|---|
| «Escuchado» | Lo da por visto y pasa a lo siguiente. |
| «Repítelo» | Te lo vuelve a decir. |
| «Otro» | Salta a lo siguiente sin hacer nada con esto. |
| «Apúntalo como tarea» | Lo guarda como tarea. (Ctrl+Alt+T lo dice por ti.) |
| «Ignóralo» | Lo descarta. |
| «Esto ya está hecho» | Lo marca como realizado. |
| «Recuérdamelo en una hora» | Te lo vuelve a decir dentro de una hora. |
| «Recuérdamelo mañana» | Te lo vuelve a decir mañana. |
| «Déjalo pendiente y me lo vas recordando» | Lo mantiene abierto e insiste hasta que lo cierres. |

## Atajos globales

| Atajo | Acción |
|---|---|
| `Ctrl+Alt+V` | Hablar con Instinct; mientras te escucha, enviar; mientras habla, interrumpirle |
| `Ctrl+Alt+I` | Mostrar la ventana |
| `Ctrl+Alt+R` | Repetir la última respuesta de Instinct |
| `Ctrl+Alt+N` | Saltar lo que está sonando |
| `Ctrl+Alt+M` | Silenciar o activar el sonido |
| `Ctrl+Alt+T` | Pedirle a Instinct que apunte su último mensaje como tarea |

## Datos

Todo se guarda en `%APPDATA%\Instinct Desk`, fuera de OneDrive:
- `config.json`: ajustes.
- `data.json`: la conversación. (Las tareas locales de versiones anteriores a la 1.3 se conservan ahí pero ya no se muestran.)
- `audios\`: notas de voz de Instinct, para repetirlas. Se borran a los 14 días.
- `diagnostico.json`: lo que la app ve de WhatsApp (estado, chat abierto, mensajes detectados, selectores encontrados). Se actualiza solo y sirve para averiguar por qué algo no se detecta.

En Ajustes, el botón **Carpeta de datos** abre esa carpeta.

## Si algo no funciona

- **No te escucha:** comprueba que Windows deja usar el micrófono a la app (*Configuración › Privacidad › Micrófono*). Recuerda que solo escucha después de pulsar **Hablar con Instinct**.
- **No aparecen mensajes o no suenan:** en Ajustes, revisa el número de Instinct y pulsa **Cargar mensajes del chat**. Si sigue sin ir, pulsa **Reconectar**.
- **Para ver qué está pasando:** Ajustes › **Mostrar WhatsApp** enseña la web de WhatsApp al lado. Vuelve a pulsarlo para ocultarla.
- **WhatsApp Web ha cambiado su página:** el aviso *"No se detectan mensajes"* indica que hay que actualizar los selectores. Están todos en un único archivo: [src/shared/wa-selectors.js](src/shared/wa-selectors.js). Para encontrar los nuevos, pulsa **Mostrar WhatsApp**, haz clic en la parte de WhatsApp, pulsa `F12` (o `Ctrl+Shift+I`) e inspecciona un mensaje del chat. `diagnostico.json` dice qué selectores fallan.

## Preguntas frecuentes

**¿Qué es Instinct Desk?**
Una app de escritorio para Windows que convierte el chat de WhatsApp con Instinct en una conversación por voz: hablas, se lo envía como nota de voz, y te lee la respuesta en voz alta.

**¿Es gratis?**
Sí. Es gratis y de código abierto, con licencia MIT.

**¿Funciona en Mac o Linux?**
Por ahora solo en Windows 10 y 11.

**¿Necesito una cuenta, una clave de API o pagar una IA?**
No. La app no usa IA propia: quien entiende y contesta es Instinct. Solo necesitas WhatsApp en el móvil.

**¿Cómo se conecta a WhatsApp?**
Con WhatsApp Web, dentro de la propia app. La vinculas una vez escaneando un código QR, igual que en el navegador.

**¿Lee mis otros chats?**
No. Solo escucha el chat de Instinct. El resto de WhatsApp queda oculto y la app no lo toca.

**¿Dónde se guardan mis datos? ¿Envía algo a algún servidor?**
Todo se queda en tu ordenador, en `%APPDATA%\Instinct Desk`. La app no tiene telemetría ni servidores propios: solo habla con WhatsApp.

**¿Funciona con la ventana minimizada?**
Sí. Funciona minimizada, tapada por otras ventanas o cerrada en la bandeja, y puede arrancar con Windows.

**¿Puedo escribirle en vez de hablarle?**
Sí. Hay una línea de texto debajo del orbe, y lo que le escribas desde el móvil también aparece en la conversación.

**¿Es una app oficial de WhatsApp?**
No. Instinct Desk es un proyecto independiente y no está afiliado a WhatsApp ni a Meta.

## Desarrollo

Requisitos: Node 20 o superior.

```bash
npm install
npm start               # ejecutar en desarrollo
npm run dist            # genera dist/ con el .exe portable y el instalador
npm run dist:portable   # solo el portable
```

Si `npm start` falla con `Cannot read properties of undefined (reading 'requestSingleInstanceLock')`, la terminal tiene definida la variable `ELECTRON_RUN_AS_NODE`. Pasa en la terminal integrada de VS Code. Ejecuta desde otra terminal o quita la variable antes de lanzar: `Remove-Item Env:ELECTRON_RUN_AS_NODE`.

Estructura:

```
src/main/       proceso principal: ventana, cola de reproducción, almacenamiento
src/preload/    puente con WhatsApp Web oculto (QR, detección de mensajes, enviar texto y notas de voz) y con la interfaz
src/renderer/   la interfaz: orbe, botón de conversación, subtítulos y ajustes (HTML/CSS/JS)
src/shared/     selectores de WhatsApp Web, horario de silencio y textos en español e inglés (i18n.js)
```

El estado visual vive en `<body data-state="…">` (`offline`, `connecting`, `idle`, `rest`, `listening`, `hearing`, `sending`, `thinking`, `speaking`, `muted`); `orb.js` dibuja el orbe con WebGL según ese atributo (si no hay WebGL, lo pinta el CSS) y el resto del JS solo lo cambia. El orbe deja de dibujarse con la ventana oculta o minimizada. El color elegido se aplica como `--orb` en `:root` (los botones usan `--accent`, que no cambia); los demás tonos se derivan con `color-mix()`.

Los textos de la interfaz, la bandeja, las notificaciones y lo que se le escribe a Instinct están en [src/shared/i18n.js](src/shared/i18n.js), con las mismas claves en `es` y `en`. En el HTML se marcan con `data-i18n` (texto), `data-i18n-html`, `data-i18n-title`, `data-i18n-placeholder` y `data-i18n-alt`.

El README está en los dos idiomas (este en español, [README.en.md](README.en.md) en inglés): si cambias uno, cambia también el otro.

## Apoya el proyecto

Instinct Desk es gratis. Si te resulta útil, puedes invitarme a un café: [☕ donar con PayPal](https://www.paypal.com/donate/?hosted_button_id=7S9XC9RWS7X56). También está en la app, en Ajustes, junto a la versión.

## Licencia

[MIT](LICENSE) © 2026 Sico de Andrés. Puedes usar, copiar y modificar el código, manteniendo el aviso de autoría.
