// Sounds made with Web Audio, nothing from the internet: bat, crowd, countdown, out, a seal, win.
// The audio starts only after a tap (unlock), and there is always a mute switch (kept on this device).

const KEY = 'hand-games:muted';
let ctx = null;
let muted = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
const listeners = new Set();

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* fine without storage */ }
  listeners.forEach((f) => f(m));
}
export function onMuted(f) { listeners.add(f); return () => listeners.delete(f); }

/** Call from a tap or key press: creates or wakes the audio context. */
export function unlock() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function ready() {
  return !muted && ctx && ctx.state === 'running' ? ctx : null;
}

function tone(c, { f = 440, to = null, t = 0, d = 0.12, type = 'sine', v = 0.2 }) {
  const o = c.createOscillator();
  const g = c.createGain();
  const at = c.currentTime + t;
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + d);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + d + 0.02);
}

function noise(c, { t = 0, d = 0.3, v = 0.15, from = 800, to = 1600, q = 0.8, attack = 0.05 }) {
  const len = Math.ceil(c.sampleRate * d);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = q;
  const at = c.currentTime + t;
  bp.frequency.setValueAtTime(from, at);
  bp.frequency.linearRampToValueAtTime(to, at + d);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  src.connect(bp).connect(g).connect(c.destination);
  src.start(at);
}

export const SOUNDS = {
  // the countdown: two short ticks and a higher "show"
  tick: (c) => tone(c, { f: 660, d: 0.08, type: 'triangle', v: 0.12 }),
  show: (c) => tone(c, { f: 990, d: 0.16, type: 'triangle', v: 0.16 }),
  // wood on leather: a short click and a low knock
  bat: (c) => { noise(c, { d: 0.05, v: 0.35, from: 2500, to: 1800, q: 2, attack: 0.002 }); tone(c, { f: 220, to: 120, d: 0.09, v: 0.25 }); },
  // the crowd: a swell of filtered noise, bigger for bigger hits
  crowd: (c, size = 1) => noise(c, { d: 0.6 + size * 0.5, v: 0.05 + size * 0.06, from: 500, to: 1100, q: 0.5, attack: 0.15 }),
  out: (c) => { tone(c, { f: 180, to: 60, d: 0.35, type: 'square', v: 0.12 }); noise(c, { t: 0.05, d: 0.5, v: 0.12, from: 900, to: 300 }); },
  seal: (c) => tone(c, { f: 320, to: 260, d: 0.07, type: 'sine', v: 0.1 }),
  open: (c) => noise(c, { d: 0.12, v: 0.08, from: 3000, to: 5000, q: 1, attack: 0.01 }),
  win: (c) => [523, 659, 784, 1047].forEach((f, i) => tone(c, { f, t: i * 0.09, d: 0.18, type: 'triangle', v: 0.13 })),
  lose: (c) => [392, 330, 262].forEach((f, i) => tone(c, { f, t: i * 0.12, d: 0.22, type: 'triangle', v: 0.1 })),
  draw: (c) => tone(c, { f: 440, d: 0.14, type: 'triangle', v: 0.1 }),
  point: (c) => tone(c, { f: 740, to: 880, d: 0.12, type: 'triangle', v: 0.12 }),
  miss: (c) => tone(c, { f: 300, to: 240, d: 0.14, type: 'triangle', v: 0.1 }),
};

export function play(name, ...args) {
  const c = ready();
  if (!c) return;
  try { SOUNDS[name]?.(c, ...args); } catch { /* sound is never needed to play */ }
}
