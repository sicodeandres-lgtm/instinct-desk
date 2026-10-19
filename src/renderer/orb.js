// El orbe de Instinct dibujado con WebGL: una esfera de plasma que respira, gira, mira a
// su alrededor (y al ratón) y late de verdad con tu voz y con la de Instinct.
// Lee el estado de <body data-state>, el nivel del micro de --level y el color de --orb,
// así que panel.js apenas tiene que avisarle de nada. Sin WebGL se queda el orbe CSS.
/* exported Orb */
const Orb = (() => {
  const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const FRAG = `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uFlow, uSpin, uEnergy, uLevel, uSat, uBright, uRim, uOrbit, uPulse, uThink, uThinkT;
uniform vec3 uC1, uC2, uC3, uListen;
uniform vec2 uGaze, uShift;

// Ruido simplex 3D (Ashima Arts, MIT)
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  vec3 ns = 0.142857142857 * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
float fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * snoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}
// exp(-x²); pow() con base negativa no está definido en GLSL (en Windows da basura)
float gauss(float x) { return exp(-x * x); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
  vec2 p = (vUv * 2.0 - 1.0) - uShift;
  float r = length(p);
  vec2 dir = p / max(r, 1e-4);
  float aa = 3.0 / uRes.x;

  // Contorno: casi una esfera, que ondula con la energía y se deforma con la voz
  float wobLow = snoise(vec3(dir * 1.3, uFlow * 0.45)) * (0.012 + uEnergy * 0.02 + uLevel * 0.05);
  float wobHigh = snoise(vec3(dir * 3.1, uFlow * 1.1 + 7.0)) * (uLevel * 0.03 + uEnergy * 0.006);
  // Esperando a Instinct: late como un corazón tranquilo (dos golpes y pausa)
  float beat = uThink * (0.018 * pow(max(sin(uThinkT * 6.2832), 0.0), 6.0) + 0.01 * pow(max(sin(uThinkT * 6.2832 - 1.2), 0.0), 6.0));
  float Rs = 0.44 * (1.0 + uLevel * 0.09 + beat) * (1.0 + wobLow); // contorno suave, para el aro
  float R = Rs * (1.0 + wobHigh);
  float d = r - R;

  vec3 col = vec3(0.0);
  float a = 0.0;
  if (d < aa) {
    vec2 q2 = p / R;
    float z = sqrt(max(0.0, 1.0 - dot(q2, q2)));
    vec3 n = vec3(q2, z);
    // Cerca del contorno la textura se comprime y hace moiré: ahí se muestrea más ancho
    vec3 s = normalize(vec3(q2, max(z, 0.3)));
    // La materia gira sobre sí misma; mientras espera, en remolino (más deprisa por fuera)
    s.xy = rot(uSpin + uThink * 2.4 * dot(q2, q2)) * s.xy;
    vec3 q = s * 0.95 + vec3(0.0, 0.0, uFlow * 0.18);
    vec2 w = vec2(fbm(q + vec3(0.0, 0.0, uFlow * 0.12)), fbm(q + vec3(5.2, 1.3, -uFlow * 0.1)));
    float f = fbm(q + 1.6 * vec3(w, w.x * w.y) + vec3(uFlow * 0.08));
    col = mix(uC3, uC1, smoothstep(-0.7, 0.35, f));
    col = mix(col, uC2, smoothstep(0.15, 0.75, f + w.y * 0.35) * (0.6 + 0.4 * uEnergy));
    // Brilla desde dentro: más luz en el centro, como una gota de luz y no una piedra
    col += uC2 * pow(z, 2.0) * (0.12 + 0.12 * uEnergy);
    // Luz suave desde arriba a la izquierda, borde luminoso y un brillo que mira
    float lam = dot(n, normalize(vec3(-0.35, 0.45, 0.82)));
    col *= 0.78 + 0.32 * max(lam, 0.0);
    float fr = pow(1.0 - z, 2.2);
    col += mix(uC2, uListen, uRim) * fr * (0.35 + 0.5 * uEnergy + 0.6 * uLevel);
    float sp = max(dot(n, normalize(vec3(uGaze, 0.85))), 0.0);
    col += vec3(1.0) * (pow(sp, 40.0) * 0.55 + pow(sp, 6.0) * 0.1);
    // Destellos que nadan dentro
    float glint = smoothstep(0.7, 0.95, snoise(s * 4.5 + vec3(uFlow * 0.5)));
    col += uC2 * glint * (0.18 + 0.4 * uEnergy) * z;
    // El corazón se enciende con la voz
    col += uC2 * pow(z, 3.0) * uLevel * 0.35;
    // Mientras espera, ondas de luz que van del borde al centro: está pensando
    float rq = length(q2);
    for (int k = 0; k < 2; k++) {
      float ph = fract(uThinkT * 0.8 + float(k) * 0.5);
      col += uC2 * gauss((rq - (1.0 - ph)) / 0.13) * sin(ph * 3.1416) * uThink * 0.3;
    }
    a = 1.0 - smoothstep(-aa, aa, d);
  }

  float od = max(d, 0.0);
  // Halo
  float halo = exp(-od * (11.0 - 4.0 * uLevel)) * (0.18 + 0.3 * uEnergy + 0.5 * uLevel + beat * 12.0);
  // Mientras espera, anillos que llegan desde fuera y se funden en la esfera
  float gather = 0.0;
  for (int k = 0; k < 3; k++) {
    float ph = fract(uThinkT * 0.55 + float(k) / 3.0);
    float gr = Rs + (1.0 - ph) * 0.42;
    gather += gauss((r - gr) / (0.006 + 0.012 * (1.0 - ph))) * ph * ph * (1.0 - ph) * 2.2;
  }
  gather *= uThink;
  // Aro verde: el micrófono está abierto
  float ring = gauss((r - Rs * (1.0 + uLevel * 0.03 + uEnergy * 0.006) - 0.03) / 0.007) * uRim * (0.75 + 0.25 * uLevel);
  // Onda que sale al empezar a hablar o al enviar
  float pw = 0.012 + uPulse * 0.03;
  float pulse = gauss((r - R - uPulse * 0.5) / pw) * pow(1.0 - uPulse, 2.0) * 0.7;
  // Chispas que orbitan mientras piensa: las de delante pasan por encima de la esfera
  float front = 0.0, back = 0.0;
  if (uOrbit > 0.01) {
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float ang = uSpin * (1.0 + fi * 0.13) + fi * 2.39996;
      float rr = R * (1.2 + 0.08 * sin(uFlow * 0.7 + fi * 1.7));
      vec2 pp = rot(-0.35) * vec2(cos(ang) * rr, sin(ang) * rr * 0.32);
      vec2 dp = p - pp;
      float spark = exp(-dot(dp, dp) / (0.00028 + 0.00014 * sin(fi * 3.1 + uFlow))) * 1.3;
      if (sin(ang) < 0.0) front += spark; else back += spark;
    }
    front *= uOrbit; back *= uOrbit;
  }

  vec3 glowC = mix(uC1, uListen, uRim) * halo + uListen * ring + uC2 * (pulse + back + gather);
  float glowA = clamp(halo + ring + pulse + back + gather, 0.0, 1.0);
  vec3 outC = col * a + glowC * (1.0 - a) + uC2 * front;
  float outA = clamp(a + glowA * (1.0 - a) + front, 0.0, 1.0);
  // Apagado o silenciado: sin color
  float lum = dot(outC, vec3(0.299, 0.587, 0.114));
  outC = mix(vec3(lum), outC, uSat) * uBright;
  gl_FragColor = vec4(outC, outA);
}`;

  // Cómo es en cada estado. Todo se interpola despacio: nunca hay saltos.
  const LOOK = {
    offline: { energy: 0.05, flow: 0.25, swirl: 0.05, sat: 0.2, bright: 0.6, rim: 0, orbit: 0 },
    connecting: { energy: 0.1, flow: 0.35, swirl: 0.15, sat: 0.3, bright: 0.7, rim: 0, orbit: 0 },
    idle: { energy: 0.35, flow: 0.6, swirl: 0.12, sat: 1, bright: 1, rim: 0, orbit: 0 },
    rest: { energy: 0.2, flow: 0.4, swirl: 0.08, sat: 0.8, bright: 0.85, rim: 0, orbit: 0 },
    quiet: { energy: 0.2, flow: 0.4, swirl: 0.08, sat: 0.8, bright: 0.85, rim: 0, orbit: 0 }, // horario de silencio: como en reposo
    muted: { energy: 0.08, flow: 0.25, swirl: 0.05, sat: 0.25, bright: 0.7, rim: 0, orbit: 0 },
    starting: { energy: 0.4, flow: 0.65, swirl: 0.15, sat: 1, bright: 1, rim: 0, orbit: 0 }, // abriendo el micro: aún sin aro
    listening: { energy: 0.45, flow: 0.7, swirl: 0.15, sat: 1, bright: 1, rim: 1, orbit: 0 },
    hearing: { energy: 0.55, flow: 0.9, swirl: 0.2, sat: 1, bright: 1.05, rim: 1, orbit: 0 },
    sending: { energy: 0.8, flow: 1.6, swirl: 1.4, sat: 1, bright: 1.1, rim: 0, orbit: 1 },
    thinking: { energy: 0.55, flow: 1, swirl: 0.8, sat: 1, bright: 1, rim: 0, orbit: 1 },
    speaking: { energy: 0.8, flow: 1.2, swirl: 0.3, sat: 1.1, bright: 1.1, rim: 0, orbit: 0 },
  };
  const PULSE_ON = new Set(['speaking', 'sending', 'hearing']);
  const GAZE_BASE = [-0.32, 0.38];

  let gl = null, prog = null, U = {}, canvas = null, orbEl = null;
  let raf = 0, hidden = false, last = 0;
  const cur = { ...LOOK.offline };
  let flow = 0, spin = 0, level = 0, pulse = 1, state = '', think = 0, thinkT = 0;
  let colors = null, colorCheck = 0;
  const gaze = [...GAZE_BASE];
  let look = null; // { x, y, until }: hacia dónde está el ratón
  // Más despacio con «Efectos de animación» desactivados, pero nunca quieto
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // ── colores ──
  function hex(s, fallback) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(s || '').trim());
    const v = m ? m[1] : fallback;
    return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  }
  const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const c = hex(cs.getPropertyValue('--orb'), '8b7cff');
    return {
      c1: c,
      c2: mix(c, [1, 1, 1], 0.45),
      c3: mix(c, [0.02, 0.02, 0.06], 0.45),
      listen: hex(cs.getPropertyValue('--listen'), '3ddc97'),
    };
  }

  // ── nivel de voz ──
  // Micrófono: lo pone panel.js en --level. Instinct: se analiza el audio que suena; si no
  // se puede (voz del sistema o audio que no deja analizarse), una cadencia de habla.
  let actx = null, analyser = null, abuf = null, source = null, realAt = 0;
  function attachAudio(audio) {
    try {
      if (!actx) {
        actx = new AudioContext();
        analyser = actx.createAnalyser();
        analyser.fftSize = 1024;
        abuf = new Float32Array(analyser.fftSize);
      }
      actx.resume().catch(() => {});
      audio.addEventListener('playing', () => {
        try {
          const stream = audio.captureStream && audio.captureStream();
          if (!stream || !stream.getAudioTracks().length) return;
          if (source) source.disconnect();
          // Solo se escucha la copia: el audio sigue saliendo por su altavoz
          source = actx.createMediaStreamSource(stream);
          source.connect(analyser);
        } catch { /* se usa la cadencia de habla */ }
      }, { once: true });
    } catch { /* sin análisis */ }
  }

  function playbackLevel(t) {
    if (analyser && source) {
      analyser.getFloatTimeDomainData(abuf);
      let sum = 0;
      for (let i = 0; i < abuf.length; i++) sum += abuf[i] * abuf[i];
      const rms = Math.sqrt(sum / abuf.length);
      if (rms > 0.004) realAt = t;
      if (t - realAt < 1.5) return Math.min(1, Math.max(0, (rms - 0.008) * 6));
    }
    const syl = Math.max(0, Math.sin(t * 27 + Math.sin(t * 1.7) * 2)); // ~4 sílabas por segundo
    const phrase = 0.55 + 0.45 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1);
    return Math.min(1, 0.15 + 0.6 * syl ** 1.5 * phrase * (0.7 + 0.3 * Math.sin(t * 7.3)));
  }

  // ── WebGL ──
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function setupGl() {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    U = {};
    for (const n of ['uRes', 'uFlow', 'uSpin', 'uEnergy', 'uLevel', 'uSat', 'uBright', 'uRim', 'uOrbit', 'uPulse', 'uThink', 'uThinkT',
      'uC1', 'uC2', 'uC3', 'uListen', 'uGaze', 'uShift']) U[n] = gl.getUniformLocation(prog, n);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (w && h && (canvas.width !== w || canvas.height !== h)) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function frame(now) {
    raf = 0;
    if (!gl || hidden) return;
    const t = now / 1000;
    const dt = Math.min(0.1, last ? t - last : 0.016);
    last = t;

    const st = document.body.dataset.state || 'offline';
    if (st !== state) {
      if (PULSE_ON.has(st) && state && state !== 'hearing') pulse = 0;
      state = st;
    }
    const target = LOOK[st] || LOOK.idle;
    const k = 1 - Math.exp(-dt * 3);
    for (const key in target) cur[key] += (target[key] - cur[key]) * k;

    let want = 0;
    if (st === 'hearing' || st === 'listening') want = parseFloat(document.body.style.getPropertyValue('--level')) || 0;
    else if (st === 'speaking') want = playbackLevel(t);
    level += (want - level) * (want > level ? 0.45 : 0.12);

    const speed = reduced.matches ? 0.7 : 1;
    flow += dt * speed * (cur.flow + level * 1.5);
    spin += dt * speed * cur.swirl;
    pulse = Math.min(1, pulse + dt / 1.3);
    // Espera a Instinct: remolino, latido y anillos que llegan. Sin pausa, para que nunca
    // parezca colgado.
    think += ((st === 'thinking' || st === 'sending' ? 1 : 0) - think) * k;
    thinkT += dt * speed;

    // Mira a su alrededor; si mueves el ratón, te mira a ti un rato
    let gx = GAZE_BASE[0] + Math.sin(t * 0.23) * 0.22 + Math.sin(t * 0.61) * 0.07;
    let gy = GAZE_BASE[1] + Math.cos(t * 0.17) * 0.16 + Math.sin(t * 0.47) * 0.05;
    if (look && now < look.until) { gx = look.x; gy = look.y; }
    gaze[0] += (gx - gaze[0]) * (1 - Math.exp(-dt * 2.5));
    gaze[1] += (gy - gaze[1]) * (1 - Math.exp(-dt * 2.5));

    if (!colors || now > colorCheck) { colors = readColors(); colorCheck = now + 500; }

    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uFlow, flow);
    gl.uniform1f(U.uSpin, spin);
    gl.uniform1f(U.uEnergy, cur.energy);
    gl.uniform1f(U.uLevel, level);
    gl.uniform1f(U.uSat, cur.sat);
    gl.uniform1f(U.uBright, cur.bright);
    gl.uniform1f(U.uRim, cur.rim);
    gl.uniform1f(U.uOrbit, cur.orbit);
    gl.uniform1f(U.uPulse, pulse);
    gl.uniform1f(U.uThink, think);
    gl.uniform1f(U.uThinkT, thinkT);
    gl.uniform3fv(U.uC1, colors.c1);
    gl.uniform3fv(U.uC2, colors.c2);
    gl.uniform3fv(U.uC3, colors.c3);
    gl.uniform3fv(U.uListen, colors.listen);
    gl.uniform2f(U.uGaze, gaze[0], gaze[1]);
    gl.uniform2f(U.uShift, (gaze[0] - GAZE_BASE[0]) * 0.05, (gaze[1] - GAZE_BASE[1]) * 0.05);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    schedule();
  }

  function schedule() {
    if (!raf && gl && !hidden) raf = requestAnimationFrame(frame);
  }

  function onPointer(e) {
    const b = orbEl.getBoundingClientRect();
    const dx = e.clientX - (b.left + b.width / 2);
    const dy = (b.top + b.height / 2) - e.clientY;
    const dist = Math.hypot(dx, dy) || 1;
    const reach = Math.min(1, dist / 260) * 0.55;
    look = { x: (dx / dist) * reach, y: (dy / dist) * reach, until: performance.now() + 2500 };
  }

  function init() {
    orbEl = document.getElementById('orb');
    if (!orbEl) return;
    canvas = document.createElement('canvas');
    canvas.className = 'gl';
    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false })
        || canvas.getContext('experimental-webgl');
      if (!gl) throw new Error('sin WebGL');
      setupGl();
    } catch (err) {
      console.warn('Orbe WebGL no disponible, se usa el CSS:', err && err.message);
      gl = null;
      return;
    }
    orbEl.prepend(canvas);
    orbEl.classList.add('gl');
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      orbEl.classList.remove('gl');
      cancelAnimationFrame(raf);
      raf = 0;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      try { setupGl(); orbEl.classList.add('gl'); schedule(); } catch { /* se queda el CSS */ }
    });
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', () => setHidden(document.hidden));
    schedule();
  }

  // Con la ventana oculta o minimizada no se dibuja (no gasta nada en la bandeja)
  function setHidden(h) {
    hidden = Boolean(h);
    if (hidden) { cancelAnimationFrame(raf); raf = 0; } else { last = 0; schedule(); }
  }

  init();
  return { attachAudio, setHidden };
})();
