# Instinct Desk

🇪🇸 [Español](README.md) · 🇬🇧 English

*by Sico de Andrés* · [Affinity PRo](https://affinitypro.io) · [☕ Buy me a coffee](https://www.paypal.com/donate/?hosted_button_id=7S9XC9RWS7X56)

**Instinct Desk is a free, open-source Windows app for talking by voice with Instinct, your personal agent on WhatsApp.** You press a button, speak, and the app sends what you say as a voice note and reads Instinct's replies out loud, with subtitles. No phone in your hand.

**[⬇ Download for Windows](https://github.com/sicodeandres-lgtm/instinct-desk/releases/latest)**: portable or installer.

It's Instinct's desktop face. It isn't a panel full of buttons: it's a presence you talk to.

- A single screen: **Instinct's orb** in the middle, a glowing plasma sphere that never stands still. It breathes while it's waiting, looks at you when you move the mouse, gets a green ring when it's listening to you, grows with your voice while you speak and pulses with Instinct's voice when it answers. Below it, one single button, **Talk to Instinct**, and what you say to each other shown as **subtitles**.
- **One click, one turn.** When you want to tell it something, press **Talk to Instinct**, speak, and when you stop it gets sent. The mic closes right away: **it never keeps listening**. If Instinct is talking and you want it to stop, press **✋ Interrupt**. There are no conversations to start or end.
- WhatsApp runs **hidden in the background**, only as the connection, and **only the Instinct chat is listened to**.
- **Tasks and reminders are handled by Instinct**, not by this app. If you want it to note something down, just say so: "save this as a task and remind me tomorrow". Ctrl+Alt+T asks it for you.
- It works even when the window is **minimized, covered or closed to the tray**.
- No AI of its own, no tokens, no accounts.
- **In English or Spanish.** The interface follows the Windows language: Spanish if the system is in Spanish, English otherwise. You can set it by hand in Settings › *Language*.

## First run

1. Open `Instinct Desk <version> portable.exe`, or install it with the `setup.exe`.
2. The app shows a **QR code**. Scan it with your phone in *WhatsApp › Linked devices › Link a device*. The session is saved, so you only do this once.
3. Type **Instinct's number** with its prefix, for example `+34600111222`, and press **Start**. The app opens that chat in the background and learns its name by itself.
4. Press **Talk to Instinct**. The first time, Windows will ask for permission to use the **microphone**. A green ring appears on the orb: it's listening. Say something and stop: it gets sent and the mic closes.
5. In Settings (⚙), press **Test voice** and choose the Windows voice and the speed.

## Talking to Instinct

| The orb… | Means |
|---|---|
| With a green ring and halo that breathe | **I'm listening** (only after you press the button). Speak. |
| With the green ring pulsing with your voice | It's hearing you. When you stop for a second and a half, it sends it (or press **✓ Send**). |
| Swirling, with sparks | Sending your note. |
| Swirling, with a clock inside, orbiting sparks, incoming rings and a heartbeat | Waiting for Instinct's reply (mic closed). Below, you can see how long it's been. |
| In your color, pulsing and rippling with its voice, with a wave when it starts | **Instinct is speaking.** Press **✋ Interrupt** to make it stop. |
| In your color, its surface drifting slowly, with a halo and a soft wave every few seconds | **Waiting for Instinct.** The mic is closed. Press **Talk to Instinct** whenever you want to tell it something. |
| Grey | Muted (🔇). |

- **One button that changes with the moment:** **Talk to Instinct** opens the mic for one voice note; while it's listening it becomes **✓ Send** (if you don't want to wait for the silence); while Instinct is speaking it becomes **✋ Interrupt**. Ctrl+Alt+V from any app does the same.
- **The mic only opens when you press.** Not when it connects, not when Instinct finishes speaking, not while it speaks. Once your note is sent, it closes and the orb waits for the reply ("One moment…"). To answer, press **Talk to Instinct** again.
- **Interrupt** stops it and drops whatever was left to play (it stays in the subtitles). It doesn't open the mic: to answer, press **Talk to Instinct**.
- **Short noises aren't sent.** A cough or a bump doesn't count: it keeps listening until you speak. If you press the button and say nothing for 20 seconds, it's discarded without sending.
- If a reply arrives while it's listening, it waits until you're done and plays afterwards.
- You can also **type** in the line at the bottom (Enter sends, Shift+Enter adds a new line). You can keep talking to Instinct from your phone too: whatever you write there shows up in the conversation.
- Ctrl+Alt+R **repeats** Instinct's last reply.
- **Quiet hours** (Settings): they don't switch the app off. During that time Instinct **doesn't talk to you on its own**, but if you ask it something (out loud or in writing), it answers by voice as usual. When they start and end, the app tells Instinct by itself and asks it not to reply to that notice; you don't have to do anything.
- Voice notes play through the **laptop speakers** even if a monitor or TV is connected over HDMI. You can pick another device in Settings › *Audio output*.
- Whatever the app reads to you is **marked as read** in WhatsApp (blue double tick), just as if you had opened the chat yourself. Since the interface covers WhatsApp and the window is usually minimized, the app makes it believe it's in view and focused.
- If the window isn't in view, each message from Instinct also shows a Windows notification and flashes the taskbar. You can turn this off in Settings.
- **Starts with Windows** (on by default; turn it off in Settings): when you sign in, the app opens in the background, minimized to the taskbar. It doesn't listen until you press the button. This only works with the executable, not with `npm start`.
- The orb keeps moving even if Windows *Animation effects* are turned off: it's the sign that Instinct is there. With that setting it just moves more slowly.
- In Settings › **Orb color** you choose the orb's color (eight shades or a custom one). It keeps it in every state; the buttons don't change. When it's listening to you, a green ring appears: that's the sign the microphone is open.

## What to say after each message

When Instinct reads you something, press **Talk to Instinct**, answer, and it notes it down or schedules it. There are no buttons for this; just say it. The app sends these instructions to Instinct by itself the first time the chat is ready (and again if you change the number or the language, or the text is updated), always in the app's language; you'll see the message in the conversation.

It leads with the most important request: **"Always reply to me with audio messages, not text, except for messages that contain URLs"** (in Spanish if the app is in Spanish). Without it Instinct would reply in text and the voice conversation doesn't work, so it's always on: the app is for talking to Instinct.

| You say… | Instinct… |
|---|---|
| "Got it" | Marks it as seen and moves on to the next thing. |
| "Repeat it" | Tells you again. |
| "Next" | Moves on without doing anything with this. |
| "Save it as a task" | Stores it as a task. (Ctrl+Alt+T says it for you.) |
| "Ignore it" | Discards it. |
| "This is done" | Marks it as completed. |
| "Remind me in an hour" | Tells you again in an hour. |
| "Remind me tomorrow" | Tells you again tomorrow. |
| "Keep it open and keep reminding me" | Keeps it open and keeps at it until you close it. |

## Global shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Alt+V` | Talk to Instinct; while it's listening, send; while it's speaking, interrupt it |
| `Ctrl+Alt+I` | Show the window |
| `Ctrl+Alt+R` | Repeat Instinct's last reply |
| `Ctrl+Alt+N` | Skip what's playing |
| `Ctrl+Alt+M` | Mute or unmute |
| `Ctrl+Alt+T` | Ask Instinct to save its last message as a task |

## Data

Everything is stored in `%APPDATA%\Instinct Desk`, outside OneDrive:
- `config.json`: settings.
- `data.json`: the conversation. (Local tasks from versions before 1.3 are kept there but no longer shown.)
- `audios\`: Instinct's voice notes, so they can be repeated. They're deleted after 14 days.
- `diagnostico.json`: what the app sees in WhatsApp (status, open chat, detected messages, selectors found). It updates by itself and helps figure out why something isn't being detected.

In Settings, the **Data folder** button opens that folder.

## Troubleshooting

- **It doesn't hear you:** check that Windows lets the app use the microphone (*Settings › Privacy & security › Microphone*). Remember it only listens after you press **Talk to Instinct**.
- **Messages don't appear or don't play:** in Settings, check Instinct's number and press **Load chat messages**. If it still doesn't work, press **Reconnect**.
- **To see what's going on:** Settings › **Show WhatsApp** shows WhatsApp Web alongside. Press it again to hide it.
- **WhatsApp Web has changed its page:** the *"No messages detected"* warning means the selectors need updating. They're all in a single file: [src/shared/wa-selectors.js](src/shared/wa-selectors.js). To find the new ones, press **Show WhatsApp**, click inside the WhatsApp side, press `F12` (or `Ctrl+Shift+I`) and inspect a message in the chat. `diagnostico.json` tells you which selectors are failing.

## FAQ

**What is Instinct Desk?**
A Windows desktop app that turns your WhatsApp chat with Instinct into a voice conversation: you talk, it sends that as a voice note, and it reads the reply out loud.

**Is it free?**
Yes. It's free and open source, under the MIT license.

**Does it work on Mac or Linux?**
Not yet. Windows 10 and 11 only.

**Do I need an account, an API key or a paid AI?**
No. The app has no AI of its own: Instinct is the one that understands and replies. All you need is WhatsApp on your phone.

**How does it connect to WhatsApp?**
Through WhatsApp Web, inside the app itself. You link it once by scanning a QR code, just like in a browser.

**Does it read my other chats?**
No. It only listens to the Instinct chat. The rest of WhatsApp stays hidden and the app doesn't touch it.

**Where is my data stored? Does it send anything to a server?**
Everything stays on your computer, in `%APPDATA%\Instinct Desk`. The app has no telemetry and no servers of its own: it only talks to WhatsApp.

**Does it work with the window minimized?**
Yes. It works minimized, behind other windows or closed to the tray, and it can start with Windows.

**Can I type instead of talking?**
Yes. There's a text line under the orb, and anything you type to Instinct from your phone also shows up in the conversation.

**Is this an official WhatsApp app?**
No. Instinct Desk is an independent project and isn't affiliated with WhatsApp or Meta.

## Development

Requirements: Node 20 or later.

```bash
npm install
npm start               # run in development
npm run dist            # builds dist/ with the portable .exe and the installer
npm run dist:portable   # portable only
```

If `npm start` fails with `Cannot read properties of undefined (reading 'requestSingleInstanceLock')`, your terminal has the `ELECTRON_RUN_AS_NODE` variable set. This happens in VS Code's integrated terminal. Run it from another terminal or remove the variable before launching: `Remove-Item Env:ELECTRON_RUN_AS_NODE`.

Structure:

```
src/main/       main process: window, playback queue, storage
src/preload/    bridge to the hidden WhatsApp Web (QR, message detection, sending text and voice notes) and to the interface
src/renderer/   the interface: orb, conversation button, subtitles and settings (HTML/CSS/JS)
src/shared/     WhatsApp Web selectors, quiet hours and English/Spanish strings (i18n.js)
```

The visual state lives in `<body data-state="…">` (`offline`, `connecting`, `idle`, `rest`, `listening`, `hearing`, `sending`, `thinking`, `speaking`, `muted`); `orb.js` draws the orb with WebGL from that attribute (without WebGL, the CSS draws it) and the rest of the JS only changes it. The orb stops drawing while the window is hidden or minimized. The chosen color is applied as `--orb` on `:root` (buttons use `--accent`, which doesn't change); the other shades are derived with `color-mix()`.

The strings for the interface, the tray, the notifications and what gets written to Instinct are in [src/shared/i18n.js](src/shared/i18n.js), with the same keys under `es` and `en`. In the HTML they're marked with `data-i18n` (text), `data-i18n-html`, `data-i18n-title`, `data-i18n-placeholder` and `data-i18n-alt`.

Each README exists in both languages ([README.md](README.md) in Spanish, this file in English): when you change one, update the other.

## Support the project

Instinct Desk is free. If you find it useful, you can buy me a coffee: [☕ donate with PayPal](https://www.paypal.com/donate/?hosted_button_id=7S9XC9RWS7X56). It's also in the app, in Settings, next to the version.

## License

[MIT](LICENSE) © 2026 Sico de Andrés. You may use, copy and modify the code, as long as you keep the copyright notice.
