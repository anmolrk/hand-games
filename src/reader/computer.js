// The computer's choice: it plays against the forecast of your next move.
//   three signs:        the sign with the best expected result
//   bowling in cricket: the number you most likely bat
//   batting in cricket: the number with the best balance between runs and the risk that you bowl it
// About 15 of 100 of these moves are random, so it can't be read back.
//
// Cricket starts from the rules' own best strategy (equilibrium.js) and moves towards the answer to
// the forecast only as far as the forecast has proved better than luck (the readers' edge).
// With a three-sign game the rules' strategy is pure luck (each sign 1 in 3), and it moves from there the
// same way. Without that, a player who plays what beats its last sign could beat it in the first match.
//
// think() gets only finished rounds. Its result is sealed right after, before your move can arrive.

import { forecast, learn, createReaders, isReaders } from './readers.js';
import { gameDef, outcome } from '../rules/threeSign.js';
import { ruleStrategy } from './equilibrium.js';

export const RANDOM_SHARE = 0.15;
export const EDGE_FULL = 2; // nats of proof that the forecast beats luck before it is fully trusted (cricket)
export const EDGE_FULL_SIGNS = 0.5; // the same for three signs: fewer moves, so less proof is needed

const argmaxAll = (xs, eps = 1e-9) => {
  const top = Math.max(...xs);
  return xs.map((x, i) => (x >= top - eps ? i : -1)).filter((i) => i >= 0);
};

/** Three-sign games: expected result of each of my signs against your forecast. */
export function signValues(game, mix) {
  const { signs } = gameDef(game);
  return signs.map((mine) => signs.reduce((v, yours, j) => v + mix[j] * outcome(game, mine, yours), 0));
}

/** Bowling: the chance that each number gets you out is just the chance you bat it. */
export const bowlValues = (mix) => [...mix];

/**
 * Batting: q[n] is the chance you bowl n (index n - 1).
 * Setting a target: the value of a ball is (1 - q) × (n + V), where V is what the rest of the innings
 * is worth if it keeps going like this (a fixed point).
 * Chasing r runs: the chance of winning, by a short table over the runs still needed. Being out
 * exactly one short is a tie and counts as half.
 */
export function batValues(mix, need = null) {
  const q = mix.map((x) => Math.min(0.95, Math.max(0.005, x)));
  const K = q.length;
  if (need === null) {
    let V = 0;
    for (let it = 0; it < 200; it++) {
      let best = 0;
      for (let i = 0; i < K; i++) best = Math.max(best, (1 - q[i]) * (i + 1 + V));
      if (Math.abs(best - V) < 1e-6) break;
      V = Math.min(best, 5000);
    }
    return q.map((qi, i) => (1 - qi) * (i + 1 + V));
  }
  const f = new Array(need + 1).fill(0);
  const step = (r) => q.map((qi, i) => {
    const left = r - (i + 1);
    return (1 - qi) * (left <= 0 ? 1 : f[left]) + qi * (r === 1 ? 0.5 : 0);
  });
  for (let r = 1; r <= need; r++) f[r] = Math.max(...step(r));
  return step(need);
}

/** How far the forecast is trusted: 0 (pure rules strategy) to 1 (full answer to the forecast). */
export const trustOf = (edge, full = EDGE_FULL) => Math.min(1, Math.max(0, edge / full));

/** Draw one index from chances that add up to 1. */
export function draw(chances, rng) {
  let x = rng();
  for (let i = 0; i < chances.length; i++) {
    x -= chances[i];
    if (x < 0) return i;
  }
  return chances.length - 1;
}

/**
 * The chances of each of the computer's moves:
 *   answer = the best moves against the forecast (15 of 100 spread evenly)
 *   start  = the rules' strategy (cricket), or pure luck (three signs)
 *   plan   = trust × answer + (1 - trust) × start
 */
export function planChances(values, start, trust, randomShare = RANDOM_SHARE) {
  const K = values.length;
  const best = argmaxAll(values);
  const answer = values.map((_, i) => (1 - randomShare) * (best.includes(i) ? 1 / best.length : 0) + randomShare / K);
  if (!start) return answer;
  return answer.map((a, i) => trust * a + (1 - trust) * start[i]);
}

// ── One computer opponent, with one reader set per thing it predicts ──
// keys: swg, sps (your signs), bat (your numbers when you bat), bowl (your numbers when you bowl)
export const BRAIN_KEYS = { swg: 3, sps: 3, bat: 10, bowl: 10 };

export function createBrain(saved = {}) {
  const brain = {};
  for (const [k, K] of Object.entries(BRAIN_KEYS)) brain[k] = isReaders(saved?.[k], K) ? saved[k] : createReaders(K);
  return brain;
}

/** Which reader set a round uses. situation.kind: sign | bat | bowl, from YOUR side. */
export const brainKey = (situation) => (situation.kind === 'sign' ? situation.game : situation.kind);

/**
 * Decide the computer's move for the next round.
 * situation: { game, kind: 'sign' | 'bat' | 'bowl' | 'toss', need? }
 *   kind is what YOU do this round: 'bat' means you bat and the computer bowls.
 *   need: in a chase, the runs the batting side still needs; null or missing in the first innings.
 * history: finished rounds of the same kind, as { me, opp, res } with indices.
 * Returns { move (index), forecast (kept hidden until the reveal), chances, trust }.
 */
export function think(brain, situation, history, { rng = Math.random, randomShare = RANDOM_SHARE, prior = null, edgeFull = null } = {}) {
  if (situation.kind === 'toss') return { move: Math.floor(rng() * 10), forecast: null, chances: null, trust: 0 };
  const key = brainKey(situation);
  const f = forecast(brain[key], history, { prior: prior?.[key] ?? null });
  const need = situation.need ?? null;
  let values;
  let start = null;
  if (situation.kind === 'sign') {
    values = signValues(situation.game, f.mix);
    start = [1 / 3, 1 / 3, 1 / 3];
  }
  else if (situation.kind === 'bat') {
    values = bowlValues(f.mix);
    start = ruleStrategy(need).bowl;
  } else {
    values = batValues(f.mix, need);
    start = ruleStrategy(need).bat;
  }
  const trust = trustOf(f.edge, edgeFull ?? (situation.kind === 'sign' ? EDGE_FULL_SIGNS : EDGE_FULL));
  const chances = planChances(values, start, trust, randomShare);
  return { move: draw(chances, rng), forecast: f, chances, trust };
}

/** After the reveal: learn your move. Returns { brain, right }. */
export function learnRound(brain, situation, history, yourMove, { prior = null } = {}) {
  if (situation.kind === 'toss') return { brain, right: null };
  const key = brainKey(situation);
  const { state, right } = learn(brain[key], history, yourMove, { prior: prior?.[key] ?? null });
  return { brain: { ...brain, [key]: state }, right };
}

/** How a round went for you, as a short text for the readers. */
export function resultCode(situation, me, opp) {
  if (situation.kind === 'sign') {
    const { signs } = gameDef(situation.game);
    const o = outcome(situation.game, signs[me], signs[opp]);
    return o === 1 ? 'w' : o === -1 ? 'l' : 'd';
  }
  // cricket: was the computer's number higher, lower or the same as yours
  return opp > me ? 'h' : opp < me ? 'l' : 'e';
}
