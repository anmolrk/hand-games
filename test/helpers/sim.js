// Simulated players for the reader tests. They exist only in the tests.
import { createBrain, think, learnRound, resultCode } from '../../src/reader/computer.js';
import { outcome, gameDef } from '../../src/rules/threeSign.js';

/** One innings with the visitor batting: batter(history, rng) returns 1..10. Returns the runs. */
export function visitorBats(batter, rng, { brain = createBrain(), maxBalls = 1000, randomShare, edgeFull } = {}) {
  const situation = { game: 'cricket', kind: 'bat' };
  const history = [];
  let runs = 0;
  for (let b = 0; b < maxBalls; b++) {
    const plan = think(brain, situation, history, { rng, randomShare, edgeFull });
    const bat = batter(history, rng);
    const bowl = plan.move + 1;
    ({ brain } = learnRound(brain, situation, history, bat - 1));
    history.push({ me: bat - 1, opp: plan.move, res: resultCode(situation, bat - 1, plan.move) });
    if (bat === bowl) return { runs, balls: b + 1, brain };
    runs += bat;
  }
  return { runs, balls: maxBalls, brain };
}

/** One innings with the computer batting: bowler(history, rng) returns 1..10. need: chase target or null. */
export function computerBats(bowler, rng, { brain = createBrain(), maxBalls = 1000, target = null, randomShare, edgeFull } = {}) {
  const situation = { game: 'cricket', kind: 'bowl' };
  const history = [];
  let runs = 0;
  for (let b = 0; b < maxBalls; b++) {
    const need = target === null ? null : target - runs;
    const plan = think(brain, { ...situation, need }, history, { rng, randomShare, edgeFull });
    const bowl = bowler(history, rng);
    const bat = plan.move + 1;
    ({ brain } = learnRound(brain, situation, history, bowl - 1));
    history.push({ me: bowl - 1, opp: plan.move, res: resultCode(situation, bowl - 1, plan.move) });
    if (bat === bowl) return { runs, balls: b + 1, out: true, brain };
    runs += bat;
    if (target !== null && runs >= target) return { runs, balls: b + 1, out: false, brain };
  }
  return { runs, balls: maxBalls, out: false, brain };
}

/** One three-sign match, first to n. player(history, rng) returns a sign index. Returns 'computer' | 'visitor'. */
export function threeSignMatch(game, firstTo, player, rng, { brain = createBrain(), randomShare, edgeFull } = {}) {
  const { signs } = gameDef(game);
  const situation = { game, kind: 'sign' };
  const history = [];
  const score = [0, 0]; // visitor, computer
  while (score[0] < firstTo && score[1] < firstTo) {
    const plan = think(brain, situation, history, { rng, randomShare, edgeFull });
    const mine = player(history, rng, game);
    ({ brain } = learnRound(brain, situation, history, mine));
    const o = outcome(game, signs[mine], signs[plan.move]);
    if (o === 1) score[0]++;
    if (o === -1) score[1]++;
    history.push({ me: mine, opp: plan.move, res: resultCode(situation, mine, plan.move) });
  }
  return { winner: score[1] >= firstTo ? 'computer' : 'visitor', brain, rounds: history.length };
}

const r3 = (rng) => Math.floor(rng() * 3);
// the index of the sign that beats sign i
const beaterOf = (game, i) => {
  const { signs } = gameDef(game);
  return signs.findIndex((x) => outcome(game, x, signs[i]) === 1);
};
export const PLAYERS = {
  random: (h, rng) => r3(rng),
  // never plays the same sign twice in a row
  neverRepeat: (h, rng) => {
    if (!h.length) return r3(rng);
    const last = h[h.length - 1].me;
    return (last + 1 + Math.floor(rng() * 2)) % 3;
  },
  // 60% of the time: after a win keep the sign, after a loss change it; otherwise random
  winStayLoseShift: (h, rng) => {
    if (!h.length || rng() >= 0.6) return r3(rng);
    const { me, res } = h[h.length - 1];
    if (res === 'w') return me;
    if (res === 'l') return (me + 1 + Math.floor(rng() * 2)) % 3;
    return r3(rng);
  },
  // the same, but a loss shifts to the sign that beats the computer's last sign
  winStayLoseBeat: (h, rng, game) => {
    if (!h.length || rng() >= 0.6) return r3(rng);
    const { me, opp, res } = h[h.length - 1];
    if (res === 'w') return me;
    if (res === 'l') return beaterOf(game, opp);
    return r3(rng);
  },
};
