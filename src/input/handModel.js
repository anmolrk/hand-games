// Reads a hand from its 21 points with a small trained model: two logistic regressions, one shared by
// the four fingers and one for the thumb. Trained on 404 photos of real hands (356 stone, paper and
// scissors, 48 other signs; Google's MediaPipe sample set), the thumb also on 240 simulated hands. On
// photos it had not seen (10-fold): 83% right, 14% not sure, 3% wrong, at the 70% limit. It gives
// chances, never a hard yes or no per finger. All measurements are ratios or angles, so size, side and turning don't matter.
import { bend, FINGERS } from './fingers.js';

export const FINGER = { w: [14.409, 5.429, -2.487], b: -19.247 };
export const THUMB = { w: [-2.689, -0.339, 3.168, 0.677, 1.346, -0.664, 0.686, 8.191, -5.37, 2.035, 1.076, 1.782], b: -4.024 };

const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
const chance = (m, x) => 1 / (1 + Math.exp(-m.w.reduce((s, w, i) => s + w * x[i], m.b)));

export function fingerChance(p, name) {
  const [m, k, e, t] = FINGERS[name];
  return chance(FINGER, [
    d(p[0], p[t]) / d(p[0], p[k]), // is the tip further from the wrist than the middle joint?
    d(p[m], p[t]) / (d(p[m], p[k]) + d(p[k], p[e]) + d(p[e], p[t])), // how stretched is it?
    (bend(p, m, k, e) + bend(p, k, e, t)) / 100, // how curled is it?
  ]);
}

export function thumbChance(p) {
  const palm = d(p[0], p[9]) || 1;
  const c = { x: 0, y: 0, z: 0 };
  for (const i of [0, 5, 9, 13, 17]) for (const a of ['x', 'y', 'z']) c[a] += (p[i][a] ?? 0) / 5;
  const near = (list) => Math.min(...list.map((i) => d(p[4], p[i]))) / palm;
  const v = (a, b) => ['x', 'y', 'z'].map((k) => (p[a][k] ?? 0) - (p[b][k] ?? 0));
  const dot = (a, b) => a.reduce((s, q, i) => s + q * b[i], 0);
  const across = v(5, 17); // from the little finger's knuckle to the index finger's
  const wide = Math.hypot(...across) || 1;
  return chance(THUMB, [
    bend(p, 1, 2, 4) / 50, bend(p, 2, 3, 4) / 50, d(p[4], p[17]) / d(p[3], p[17]),
    d(p[4], p[17]) / palm, d(p[4], p[9]) / palm, d(p[4], p[5]) / palm, d(p[4], c) / palm,
    near([6, 7, 10, 11, 14, 15, 18, 19]), // is the tip resting on another finger?
    near([5, 9, 13, 17]), // or on a knuckle?
    dot(v(4, 5), across) / wide / palm, // how far out to the side is the tip?
    dot(v(4, 5), v(9, 0)) / palm / palm, // how far up?
    dot(v(3, 5), across) / wide / palm, // and the thumb's last joint, to the side
  ]);}

/** The chance of every move of a game, from the 21 world points. The rest up to 1 is "something else". */
export function moveChances(game, p) {
  const [i, m, r, l] = Object.keys(FINGERS).map((n) => fingerChance(p, n));
  const t = thumbChance(p);
  if (game === 'cricket') {
    let c = [1]; // chance of 0, 1, 2, 3, 4 fingers out, whichever they are
    for (const q of [i, m, r, l]) c = Array.from({ length: c.length + 1 }, (_, k) => (c[k] ?? 0) * (1 - q) + (c[k - 1] ?? 0) * q);
    return { 1: (1 - t) * c[1], 2: (1 - t) * c[2], 3: (1 - t) * c[3], 4: (1 - t) * c[4], 5: t * c[4], 6: t * c[0], 7: t * c[1], 8: t * c[2], 9: t * c[3], 10: (1 - t) * c[0] };
  }
  const open = i * m * r * l;
  const v = i * m * (1 - r) * (1 - l);
  if (game === 'swg') return { snake: v, water: open, gun: t * i * (1 - m) * (1 - r) * (1 - l) };
  return { stone: (1 - i) * (1 - m) * (1 - r) * (1 - l), paper: open, scissors: v };
}

/**
 * Many looks decide together. Keeps the last looks and averages their chances, so one bad look
 * doesn't start the count again.
 *   push(chances | null, wrist) → { value, sure, steady }   steady: the counted move, or null
 */
export function createVote({ looks = 8, need = 5, sure = 0.7, slow = {}, still = {} } = {}) {
  let seen = [];
  return {
    push(chances, wrist = null) {
      seen.push({ chances, wrist });
      const most = Math.max(looks, ...Object.values(slow));
      if (seen.length > most) seen.shift();
      const good = seen.slice(-looks).filter((s) => s.chances);
      if (!chances || !good.length) return { value: null, sure: 0, steady: null };
      let value = null; let best = 0;
      for (const k of Object.keys(chances)) {
        const mean = good.reduce((a, s) => a + s.chances[k], 0) / good.length;
        if (mean > best) { best = mean; value = k; }
      }
      const move = /^\d+$/.test(value) ? Number(value) : value;
      let ok = best >= sure && good.length >= need;
      if (ok && slow[move]) {
        const last = seen.slice(-slow[move]);
        ok = last.length >= slow[move] && last.every((s) => s.chances);
        if (ok && still[move] !== undefined) {
          const xs = last.map((s) => s.wrist?.x ?? 0); const ys = last.map((s) => s.wrist?.y ?? 0);
          ok = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) <= still[move];
        }
      }
      return { value: best >= 0.5 ? move : null, sure: best, steady: ok ? move : null };
    },
    reset() { seen = []; },
  };
}

/** The vote for a game. A resting hand is often a fist, so a fist needs more looks and a still hand. */
export const voteFor = (game) => {
  const fist = game === 'cricket' ? '10' : game === 'sps' ? 'stone' : null;
  return createVote(fist ? { slow: { [fist]: 9 }, still: { [fist]: 0.035 } } : {});
};

/** 'spread' when an open hand leaves the thumb in doubt (5 or 4), else null. */
export const thumbHint = (chances) => (chances && chances[4] + chances[5] > 0.8 && Math.max(chances[4], chances[5]) < 0.7 ? 'spread' : null);
