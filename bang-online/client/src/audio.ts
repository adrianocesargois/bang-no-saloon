// Sons sintetizados com Web Audio (sem arquivos externos). Discretos por padrão.
type Sfx = 'card' | 'shot' | 'damage' | 'death' | 'heal' | 'turn' | 'miss' | 'explode' | 'win' | 'click';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxOn = localStorage.getItem('saloon.sfx') !== '0';
let musicOn = localStorage.getItem('saloon.music') === '1';
let musicAllowed = true;
let musicTimer: number | null = null;
const listeners = new Set<() => void>();

function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noise(dur: number) {
  const c = ac();
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}
function env(g: GainNode, t: number, a: number, peak: number, dec: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}
function tone(freq: number, t: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  const c = ac();
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(g, t, 0.005, vol, dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function play(s: Sfx) {
  if (!sfxOn) return;
  try {
    const c = ac();
    const t = c.currentTime;
    switch (s) {
      case 'card': case 'click': {
        const n = noise(0.08), f = c.createBiquadFilter(), g = c.createGain();
        f.type = 'bandpass'; f.frequency.value = s === 'card' ? 3200 : 1800; f.Q.value = 0.8;
        env(g, t, 0.004, s === 'card' ? 0.25 : 0.12, 0.07);
        n.connect(f).connect(g).connect(master!); n.start(t);
        break;
      }
      case 'shot': {
        const n = noise(0.5), f = c.createBiquadFilter(), g = c.createGain();
        f.type = 'lowpass'; f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.4);
        env(g, t, 0.002, 0.7, 0.45);
        n.connect(f).connect(g).connect(master!); n.start(t);
        tone(140, t, 0.18, 'sine', 0.5, 40);
        break;
      }
      case 'explode': {
        const n = noise(1.4), f = c.createBiquadFilter(), g = c.createGain();
        f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(80, t + 1.2);
        env(g, t, 0.01, 0.9, 1.3);
        n.connect(f).connect(g).connect(master!); n.start(t);
        tone(70, t, 0.8, 'sine', 0.6, 25);
        break;
      }
      case 'miss': tone(1400, t, 0.25, 'sine', 0.12, 500); break;
      case 'damage': tone(110, t, 0.25, 'triangle', 0.4, 60); tone(90, t + 0.03, 0.2, 'sine', 0.3, 50); break;
      case 'heal': tone(523, t, 0.15, 'triangle', 0.15); tone(784, t + 0.1, 0.25, 'triangle', 0.15); break;
      case 'turn': tone(660, t, 0.12, 'triangle', 0.12); tone(880, t + 0.09, 0.2, 'triangle', 0.1); break;
      case 'death': [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.18, 0.35, 'triangle', 0.18)); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.13, 0.4, 'triangle', 0.16)); break;
    }
  } catch { /* áudio indisponível */ }
}

// ---------------- música de saloon: piano "honky-tonk" procedural, baixinho
const N = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
// progressão C - F - C - G7 em estilo stride (baixo / acorde) com melodia simples
const PROG = [
  { bass: [48, 55], chord: [60, 64, 67], mel: [76, 74, 72, 74] },
  { bass: [53, 48], chord: [60, 65, 69], mel: [77, 76, 74, 72] },
  { bass: [48, 55], chord: [60, 64, 67], mel: [72, 76, 79, 76] },
  { bass: [43, 50], chord: [59, 62, 65, 67], mel: [74, 71, 67, 71] },
];
function piano(m: number, t: number, vol: number, dur = 0.35) {
  const c = ac();
  for (const det of [-4, 5]) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = N(m);
    o.detune.value = det;
    env(g, t, 0.004, vol, dur);
    o.connect(g).connect(master!);
    o.start(t); o.stop(t + dur + 0.05);
  }
}
function scheduleBar(bar: number, t0: number) {
  const beat = 0.32;
  const p = PROG[bar % PROG.length];
  for (let b = 0; b < 4; b++) {
    const t = t0 + b * beat;
    if (b % 2 === 0) piano(p.bass[b / 2], t, 0.035, 0.3);
    else p.chord.forEach(n => piano(n, t, 0.018, 0.2));
    piano(p.mel[b] + (bar % 8 >= 4 ? 0 : 0), t + (b === 1 ? beat * 0.5 : 0), 0.022, 0.28);
  }
  return t0 + 4 * beat;
}
function startMusic() {
  if (musicTimer !== null || !musicOn || !musicAllowed) return;
  try {
    const c = ac();
    let bar = 0, next = c.currentTime + 0.1;
    const tick = () => {
      while (next < c.currentTime + 1.5) next = scheduleBar(bar++, next);
    };
    tick();
    musicTimer = window.setInterval(tick, 500);
  } catch { /* sem áudio */ }
}
function stopMusic() { if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null; } }

export const audio = {
  get sfx() { return sfxOn; },
  get music() { return musicOn; },
  get musicAllowed() { return musicAllowed; },
  setSfx(v: boolean) { sfxOn = v; localStorage.setItem('saloon.sfx', v ? '1' : '0'); if (v) play('click'); emit(); },
  setMusic(v: boolean) { musicOn = v; localStorage.setItem('saloon.music', v ? '1' : '0'); v ? startMusic() : stopMusic(); emit(); },
  /** a sala pode desativar a música */
  allowMusic(v: boolean) { musicAllowed = v; v ? startMusic() : stopMusic(); emit(); },
  /** precisa de um gesto do usuário para liberar o áudio no celular */
  unlock() { try { ac(); startMusic(); } catch { /* */ } },
  subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; },
};
function emit() { listeners.forEach(l => l()); }
