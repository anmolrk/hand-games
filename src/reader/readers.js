// The computer reads you: a small online learning model in plain JavaScript.
//
// Eight "readers" each give a chance for every possible next move. Six of them count what you do in
// one situation; one says every move is equally likely (pure luck); one learns how often you repeat
// your last move. Readers that were right lately get more weight, and the weighted mix is the forecast.
//
//   counts fade:  every count × DECAY (0.95) per round, then +1 for the move you really played
//   scores:       score × SCORE_DECAY (0.9) per round, plus log(chance the reader gave your real move)
//   weights:      softmax of the scores
//   chance:       (count + ALPHA + PRIOR_WEIGHT × shared chance) / (total + ...), per situation
//   edge:         edge × SCORE_DECAY per round, plus log(K × chance the MIX gave your real move):
//                 how far the forecast has lately proved better than luck, in nats (0 = luck)
//
// Moves are indices 0..K-1 (three signs: K = 3, cricket numbers 1..10: K = 10).
// A history is a list of FINISHED rounds only: { me, opp, res }, where me is your move, opp the
// computer's, and res a short text for how it went for you (w / l / d, or h / l / e in cricket).
// Nothing here ever sees the move you are about to play.

export const DECAY = 0.95;
export const SCORE_DECAY = 0.9;
export const ALPHA = 0.4;
export const SHARP = 1; // weights = softmax(SHARP × scores)
export const PRIOR_WEIGHT = 6; // a situation from the shared file counts like about 6 seen moves

const last = (h) => h[h.length - 1];

// kind: count (counts per situation, K values) | luck (always equal) | repeat (2 values: repeat, change)
export const READERS = [
  { id: 'luck', label: 'Pure luck', kind: 'luck', ctx: () => null },
  { id: 'general', label: 'In general', kind: 'count', ctx: () => '' },
  { id: 'last', label: 'After your last move', kind: 'count', ctx: (h) => (h.length ? `${last(h).me}` : null) },
  { id: 'result', label: 'After a win or loss', kind: 'count', ctx: (h) => (h.length ? last(h).res : null) },
  { id: 'lastResult', label: 'After your last move and how it went', kind: 'count', ctx: (h) => (h.length ? `${last(h).me}${last(h).res}` : null) },
  { id: 'lastTwo', label: 'After your last two moves', kind: 'count', ctx: (h) => (h.length >= 2 ? `${h[h.length - 2].me},${last(h).me}` : null) },
  { id: 'lastBoth', label: 'After your last move and mine', kind: 'count', ctx: (h) => (h.length ? `${last(h).me},${last(h).opp}` : null) },
  { id: 'repeat', label: 'How often you repeat your last move', kind: 'repeat', ctx: (h) => (h.length ? 'r' : null) },
];

export const STATE_VERSION = 2;

/** A reader set that knows nothing yet. */
export function createReaders(K) {
  return { v: STATE_VERSION, K, counts: READERS.map(() => ({})), scores: READERS.map(() => 0), edge: 0, seen: 0 };
}

const width = (i, K) => (READERS[i].kind === 'repeat' ? 2 : K);

/** Is this a usable saved state for K moves? Anything else starts from zero. */
export function isReaders(s, K) {
  return (
    !!s && s.v === STATE_VERSION && s.K === K && Number.isFinite(s.edge) && Number.isFinite(s.seen) &&
    Array.isArray(s.counts) && s.counts.length === READERS.length &&
    Array.isArray(s.scores) && s.scores.length === READERS.length && s.scores.every(Number.isFinite) &&
    s.counts.every((c, i) => c && typeof c === 'object' && Object.values(c).every((a) => Array.isArray(a) && a.length === width(i, K) && a.every((x) => Number.isFinite(x) && x >= 0)))
  );
}

const uniform = (K) => Array(K).fill(1 / K);

function smoothed(c, p, n, opts) {
  const alpha = opts.alpha ?? ALPHA;
  const pw = opts.priorWeight ?? PRIOR_WEIGHT;
  const out = new Array(n);
  let total = 0;
  for (let m = 0; m < n; m++) {
    out[m] = (c ? c[m] : 0) + alpha + (p ? pw * p[m] : 0);
    total += out[m];
  }
  return out.map((x) => x / total);
}

function readerChance(state, i, ctx, history, prior, opts) {
  const { K } = state;
  const r = READERS[i];
  if (r.kind === 'luck' || ctx === null) return uniform(K);
  const p = prior?.[i]?.[ctx];
  if (r.kind === 'repeat') {
    const [rep] = smoothed(state.counts[i][ctx], p, 2, opts);
    const lastMove = last(history).me;
    return Array.from({ length: K }, (_, m) => (m === lastMove ? rep : (1 - rep) / (K - 1)));
  }
  return smoothed(state.counts[i][ctx], p, K, opts);
}

export function weightsOf(scores, sharp = SHARP) {
  const top = Math.max(...scores);
  const e = scores.map((s) => Math.exp(sharp * (s - top)));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / sum);
}

/**
 * The forecast for your next move, from finished rounds only.
 * prior: the shared start (stage 3), per reader { ctx: chances }, or null.
 * Returns { mix, parts, weights, ctxs, edge }: mix[m] is the chance you play m.
 */
export function forecast(state, history, { prior = null, ...opts } = {}) {
  const ctxs = READERS.map((r) => r.ctx(history));
  const parts = ctxs.map((ctx, i) => readerChance(state, i, ctx, history, prior, opts));
  const weights = weightsOf(state.scores, opts.sharp ?? SHARP);
  const mix = new Array(state.K).fill(0);
  parts.forEach((p, i) => p.forEach((x, m) => (mix[m] += weights[i] * x)));
  return { mix, parts, weights, ctxs, edge: state.edge };
}

/**
 * Learn from one finished round: the history before it, and the move you played.
 * Returns { state, right, forecast }: the new state, the index of the reader that gave your move
 * the highest chance (the one that "was right"), and the forecast it had made.
 */
export function learn(state, history, actual, { prior = null, ...opts } = {}) {
  if (!Number.isInteger(actual) || actual < 0 || actual >= state.K) throw new Error('Not a move');
  const decay = opts.decay ?? DECAY;
  const scoreDecay = opts.scoreDecay ?? SCORE_DECAY;
  const f = forecast(state, history, { prior, ...opts });
  const { parts, ctxs, mix } = f;
  const scores = state.scores.map((s, i) => scoreDecay * s + Math.log(parts[i][actual]));
  const edge = scoreDecay * state.edge + Math.log(state.K * mix[actual]);
  let right = 0;
  parts.forEach((p, i) => { if (p[actual] > parts[right][actual] + 1e-12) right = i; });

  const counts = state.counts.map((table, i) => {
    const next = {};
    for (const [ctx, arr] of Object.entries(table)) {
      const faded = arr.map((x) => x * decay);
      // forget situations that have faded to almost nothing, so the saved state stays small
      if (faded.some((x) => x > 1e-3)) next[ctx] = faded.map((x) => (x > 1e-4 ? +x.toFixed(4) : 0));
    }
    const ctx = ctxs[i];
    const kind = READERS[i].kind;
    if (ctx !== null && kind !== 'luck') {
      const arr = next[ctx] || new Array(width(i, state.K)).fill(0);
      if (kind === 'repeat') arr[actual === last(history).me ? 0 : 1] += 1;
      else arr[actual] += 1;
      next[ctx] = arr;
    }
    return next;
  });
  return { state: { ...state, counts, scores, edge, seen: state.seen + 1 }, right, forecast: f };
}
