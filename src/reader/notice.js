// What the computer noticed in one match, in plain sentences.
// It only says what the counts of this match really show: each claim needs a count that pure luck
// would reach less than 1 time in 20 (a one-sided binomial test), and at least 5 cases.

import { gameDef, outcome } from '../rules/threeSign.js';

export const P_LIMIT = 0.05;
const MIN_CASES = 5;

function choose(n, k) {
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return c;
}
/** Chance that luck gives at least k of n, when one case has chance p. */
export function atLeast(k, n, p) {
  let sum = 0;
  for (let i = k; i <= n; i++) sum += choose(n, i) * p ** i * (1 - p) ** (n - i);
  return Math.min(1, sum);
}

const times = (k, n) => `${k} of ${n} times`;

function claim(list, k, n, p, text) {
  if (n < MIN_CASES) return;
  const pv = atLeast(k, n, p);
  if (pv < P_LIMIT) list.push({ text, p: pv, k, n });
}

/** rounds: [{ me, opp }] signs of one three-sign match, you first. */
export function noticeThreeSign(game, rounds) {
  const { signs } = gameDef(game);
  const out = [];
  const after = { w: [], l: [], d: [] };
  for (let i = 1; i < rounds.length; i++) {
    const prev = rounds[i - 1];
    const o = outcome(game, prev.me, prev.opp);
    after[o === 1 ? 'w' : o === -1 ? 'l' : 'd'].push({ prev, now: rounds[i].me });
  }
  for (const [res, word] of [['l', 'a loss'], ['w', 'a win'], ['d', 'a draw']]) {
    const cases = after[res];
    const n = cases.length;
    const changed = cases.filter((c) => c.now !== c.prev.me).length;
    claim(out, changed, n, 2 / 3, `After ${word} you changed your sign ${times(changed, n)}.`);
    claim(out, n - changed, n, 1 / 3, `After ${word} you kept your sign ${times(n - changed, n)}.`);
    if (res === 'l') {
      const beat = cases.filter((c) => outcome(game, c.now, c.prev.opp) === 1).length;
      claim(out, beat, n, 1 / 3, `After a loss you played the sign that beats my last one ${times(beat, n)}.`);
    }
  }
  const n = rounds.length;
  for (const s of signs) {
    const k = rounds.filter((r) => r.me === s).length;
    claim(out, k, n, 1 / 3, `You showed ${s} in ${k} of ${n} rounds.`);
  }
  const pairs = n - 1;
  const repeats = rounds.filter((r, i) => i > 0 && r.me === rounds[i - 1].me).length;
  claim(out, pairs - repeats, pairs, 2 / 3, repeats === 0
    ? `You never showed the same sign twice in a row, in ${n} rounds.`
    : `You changed your sign from one round to the next ${times(pairs - repeats, pairs)}.`);
  return finish(out);
}

/** balls: your numbers in order, as { bat: [..], bowl: [..] } (one innings each). */
export function noticeCricket({ bat = [], bowl = [] }) {
  const out = [];
  for (const [list, role] of [[bat, 'batting'], [bowl, 'bowling']]) {
    const n = list.length;
    for (let num = 1; num <= 10; num++) {
      const k = list.filter((x) => x === num).length;
      claim(out, k, n, 0.1, `When ${role} you showed ${num} on ${k} of ${n} balls.`);
    }
    const high = list.filter((x) => x >= 6).length;
    claim(out, high, n, 0.5, `When ${role}, ${high} of your ${n} numbers were 6 or more.`);
    claim(out, n - high, n, 0.5, `When ${role}, ${n - high} of your ${n} numbers were 5 or less.`);
    const rep = list.filter((x, i) => i > 0 && x === list[i - 1]).length;
    claim(out, rep, n - 1, 0.1, `When ${role} you showed the same number as the ball before ${times(rep, n - 1)}.`);
  }
  return finish(out);
}

function finish(list) {
  list.sort((a, b) => a.p - b.p);
  // one sentence per kind of habit is enough: keep the strongest three
  return list.slice(0, 3);
}

export const NO_HABIT = 'I saw no clear habit in this match. That is the hardest kind of player to read.';
