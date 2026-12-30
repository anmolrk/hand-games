import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReaders, forecast, learn, isReaders, READERS, DECAY, SCORE_DECAY } from '../src/reader/readers.js';
import { createBrain, think, learnRound, batValues, planChances, trustOf, EDGE_FULL_SIGNS } from '../src/reader/computer.js';
import { OPEN, chaseBall, solveBall } from '../src/reader/equilibrium.js';
import { visitorBats, computerBats, threeSignMatch, PLAYERS } from './helpers/sim.js';
import { seeded } from '../src/lib/random.js';

const avg = (n, f) => { let s = 0; for (let i = 0; i < n; i++) s += f(); return s / n; };
const share = (n, f) => avg(n, () => (f() ? 1 : 0));
const R10 = (h, r) => 1 + Math.floor(r() * 10);

// ── the rules' strategy ──
test('open innings: V solves sum s/(s+V) = 1, about 48.1', () => {
  const sum = Array.from({ length: 10 }, (_, i) => (i + 1) / (i + 1 + OPEN.value)).reduce((a, b) => a + b);
  assert.ok(Math.abs(sum - 1) < 1e-9);
  assert.ok(Math.abs(OPEN.value - 48.1) < 0.05, String(OPEN.value));
  OPEN.bowl.forEach((p, i) => assert.ok(Math.abs(p - (i + 1) / (i + 1 + OPEN.value)) < 1e-12));
  const inv = Array.from({ length: 10 }, (_, i) => 1 / (i + 1 + OPEN.value));
  const t = inv.reduce((a, b) => a + b);
  OPEN.bat.forEach((x, i) => assert.ok(Math.abs(x - inv[i] / t) < 1e-12));
});

test('open innings: against the rules bowler every number is worth V, and the rules batter leaves the bowler no better number', () => {
  OPEN.bowl.forEach((p, i) => assert.ok(Math.abs((1 - p) * (i + 1 + OPEN.value) - OPEN.value) < 1e-9));
  // the bowler's choice b gives the batter: sum over s != b of x_s (s + V); the same for every b
  const per = Array.from({ length: 10 }, (_, b) => OPEN.bat.reduce((v, x, s) => v + (s === b ? 0 : x * (s + 1 + OPEN.value)), 0));
  per.forEach((v) => assert.ok(Math.abs(v - per[0]) < 1e-9));
});

test('rules batter, 5,000 innings: about 48 runs against any bowler', () => {
  const rng = seeded(21);
  const batEq = (h, r) => { let x = r(); for (let i = 0; i < 10; i++) { x -= OPEN.bat[i]; if (x < 0) return i + 1; } return 10; };
  const innings = (bowl) => { let runs = 0; for (;;) { const a = batEq(null, rng), b = bowl(rng); if (a === b) return runs; runs += a; } };
  for (const bowl of [() => 10, () => 1, (r) => R10(null, r)]) {
    const a = avg(5000, () => innings(bowl));
    assert.ok(Math.abs(a - OPEN.value) < 3, String(a));
  }
});

test('chase: one run needed is worth 0.95, more runs are worth less, and both sides are indifferent', () => {
  assert.ok(Math.abs(chaseBall(1).value - 0.95) < 1e-9);
  let prev = 1;
  for (let r = 1; r <= 120; r++) {
    const c = chaseBall(r);
    assert.ok(c.value <= prev + 1e-12, `f(${r})`);
    prev = c.value;
    const g = Array.from({ length: 10 }, (_, i) => (r - i - 1 <= 0 ? 1 : chaseBall(r - i - 1).value));
    const o = r === 1 ? 0.5 : 0;
    // the rules bowler: every number the batter plays gives at most f(r), and exactly f(r) when played
    g.forEach((gs, s) => {
      const v = (1 - c.bowl[s]) * gs + c.bowl[s] * o;
      assert.ok(v <= c.value + 1e-6, `r ${r} s ${s + 1}`);
      if (c.bat[s] > 0) assert.ok(Math.abs(v - c.value) < 1e-6);
    });
    // the rules batter: every number the bowler plays gives the batter at least f(r)
    for (let b = 0; b < 10; b++) {
      const v = c.bat.reduce((sum, x, s) => sum + x * (s === b ? o : g[s]), 0);
      assert.ok(v >= c.value - 1e-6, `r ${r} b ${b + 1}`);
    }
  }
  assert.throws(() => chaseBall(0));
});

test('a solved ball always gives chances that add up to 1', () => {
  const s = solveBall([1, 0.9, 0.5, 0.2, 0.1, 0.1, 0.05, 0.02, 0.01, 0.01], 0);
  assert.ok(Math.abs(s.bat.reduce((a, b) => a + b) - 1) < 1e-9);
  assert.ok(Math.abs(s.bowl.reduce((a, b) => a + b) - 1) < 1e-9);
});

// ── readers ──
test('a reader set without data forecasts pure luck', () => {
  const f = forecast(createReaders(3), []);
  f.mix.forEach((x) => assert.ok(Math.abs(x - 1 / 3) < 1e-12));
  assert.equal(READERS.length, 8);
  assert.equal(f.edge, 0);
});

test('learning: counts fade by 0.95, scores by 0.9 plus the log chance, the edge against luck', () => {
  let s = createReaders(3);
  const h = [];
  const f0 = forecast(s, h);
  const r1 = learn(s, h, 2);
  s = r1.state;
  assert.deepEqual(s.counts[1][''], [0, 0, 1]);
  r1.state.scores.forEach((x, i) => assert.ok(Math.abs(x - Math.log(f0.parts[i][2])) < 1e-12));
  assert.ok(Math.abs(s.edge - Math.log(3 * f0.mix[2])) < 1e-12);
  const h1 = [{ me: 2, opp: 0, res: 'l' }];
  const f1 = forecast(s, h1);
  const s2 = learn(s, h1, 2).state;
  assert.deepEqual(s2.counts[1][''].map((x) => +x.toFixed(4)), [0, 0, +(DECAY + 1).toFixed(4)]);
  s2.scores.forEach((x, i) => assert.ok(Math.abs(x - (SCORE_DECAY * s.scores[i] + Math.log(f1.parts[i][2]))) < 1e-9));
  // the repeat reader counted one repeat
  assert.deepEqual(s2.counts[7].r, [1, 0]);
});

test('the luck reader always says every move is equally likely', () => {
  let s = createReaders(10);
  const h = [];
  for (let i = 0; i < 30; i++) { s = learn(s, h, 9).state; h.push({ me: 9, opp: 0, res: 'l' }); }
  forecast(s, h).parts[0].forEach((x) => assert.equal(x, 0.1));
  assert.ok(forecast(s, h).mix[9] > 0.8);
});

test('the repeat reader learns how often you repeat your last move', () => {
  let s = createReaders(3);
  const h = [];
  const seq = [0, 0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2, 0, 0]; // repeats every second move
  for (const m of seq) { s = learn(s, h, m).state; h.push({ me: m, opp: 0, res: 'd' }); }
  const p = forecast(s, h).parts[7];
  assert.ok(p[0] > 0.4 && p[0] < 0.65, String(p)); // the last move was 0
  assert.ok(Math.abs(p[1] - p[2]) < 1e-12);
  // a player who never repeats
  let t = createReaders(3);
  const g = [];
  for (const m of [0, 1, 2, 0, 1, 2, 0, 1, 2, 0]) { t = learn(t, g, m).state; g.push({ me: m, opp: 0, res: 'd' }); }
  assert.ok(forecast(t, g).parts[7][0] < 0.1);
});

test('which reader was right: the one that gave your move the highest chance', () => {
  let s = createReaders(3);
  const h = [];
  for (const m of [0, 1, 0, 1, 0, 1, 0, 1]) { s = learn(s, h, m).state; h.push({ me: m, opp: 2, res: 'd' }); }
  const { right } = learn(s, h, 0);
  assert.ok(['last', 'lastTwo', 'lastBoth', 'lastResult', 'repeat'].includes(READERS[right].id), READERS[right].id);
});

test('a broken saved state starts from zero', () => {
  const good = learn(createReaders(3), [], 1).state;
  assert.equal(isReaders(good, 3), true);
  assert.equal(isReaders(good, 10), false);
  assert.equal(isReaders({ ...good, v: 1 }, 3), false);
  assert.equal(isReaders({ ...good, scores: [1, 2] }, 3), false);
  assert.equal(isReaders({ ...good, counts: good.counts.map(() => ({ x: [1, -1, 0] })) }, 3), false);
  assert.equal(isReaders(null, 3), false);
  const brain = createBrain({ swg: 'nonsense', sps: good });
  assert.equal(brain.swg.seen, 0);
  assert.equal(brain.sps.seen, 1);
});

// ── it never sees your current move ──
test('the forecast gets only finished rounds, and the same past gives the same move whatever you play next', () => {
  const ALLOWED = new Set(['game', 'kind', 'need']);
  const situation = new Proxy({ game: 'sps', kind: 'sign' }, {
    get(t, k) { if (typeof k === 'string' && !ALLOWED.has(k)) throw new Error(`think read ${k}`); return t[k]; },
  });
  const history = Object.freeze([Object.freeze({ me: 0, opp: 1, res: 'l' })]);
  const brain = createBrain();
  const a = think(brain, situation, history, { rng: seeded(5) });
  const b = think(brain, situation, history, { rng: seeded(5) });
  assert.equal(a.move, b.move);
  assert.equal(think.length, 3); // brain, situation, history (and options): no move of yours
});

test('trust grows only with proof that the forecast beats luck', () => {
  assert.equal(trustOf(-3), 0);
  assert.equal(trustOf(0), 0);
  assert.equal(trustOf(1), 0.5);
  assert.equal(trustOf(9), 1);
  const start = OPEN.bowl;
  assert.deepEqual(planChances(Array(10).fill(0).map((_, i) => i), start, 0), start);
  const full = planChances([0, 0, 0, 0, 0, 0, 0, 0, 0, 1], start, 1);
  assert.ok(Math.abs(full[9] - (0.85 + 0.015)) < 1e-12);
  assert.ok(Math.abs(full.reduce((a, b) => a + b) - 1) < 1e-12);
});

// ── the guide numbers ──
test('computer bowling: always 10 falls from about 90 to about 20, 6 to 10 from 72 to under 50', () => {
  const rng = seeded(31);
  const ten = avg(2000, () => visitorBats(() => 10, rng).runs);
  const high = avg(2000, () => visitorBats((h, r) => 6 + Math.floor(r() * 5), rng).runs);
  const rand = avg(2000, () => visitorBats(R10, rng).runs);
  assert.ok(ten < 25, `always 10: ${ten}`);
  assert.ok(high < 50, `6 to 10: ${high}`);
  assert.ok(rand > 40 && rand < 55, `random: ${rand}`); // random play can't be read
});

test('computer batting: good against a random bowler, and it can not be read back', () => {
  const rng = seeded(32);
  const random = avg(1500, () => computerBats(R10, rng).runs);
  const always10 = avg(500, () => computerBats(() => 10, rng).runs);
  const copyLast = avg(1500, () => computerBats((h) => (h.length ? h[h.length - 1].opp + 1 : 10), rng).runs);
  const mostOften = avg(1500, () => computerBats((h) => {
    if (!h.length) return 10;
    const c = Array(10).fill(0); h.forEach((x) => c[x.opp]++);
    return c.indexOf(Math.max(...c)) + 1;
  }, rng).runs);
  assert.ok(random > 42, `random bowler: ${random}`);
  assert.ok(always10 > 200, `always 10: ${always10}`);
  assert.ok(copyLast > 40, `bowler copies its last number: ${copyLast}`);
  assert.ok(mostOften > 30, `bowler bowls its most frequent number: ${mostOften}`);
});

test('computer batting in a chase: it takes the safe win when the bowler is predictable', () => {
  // 3 runs needed, the bowler always bowls 3: any of 4..10 wins at once
  const mix = Array(10).fill(0.01); mix[2] = 0.91;
  const v = batValues(mix, 3);
  const best = v.indexOf(Math.max(...v)) + 1;
  assert.ok(best >= 4, String(best));
  // a chase never makes the computer bat 0 or more than 10
  const rng = seeded(4);
  for (let i = 0; i < 200; i++) {
    const r = computerBats(R10, rng, { target: 1 + Math.floor(rng() * 80) });
    assert.ok(r.runs >= 0);
  }
});

test('first to 10, new player: never repeats lost about 99%, random 50%', () => {
  const rng = seeded(33);
  for (const game of ['swg', 'sps']) {
    const never = share(1000, () => threeSignMatch(game, 10, PLAYERS.neverRepeat, rng).winner === 'computer');
    const random = share(2000, () => threeSignMatch(game, 10, PLAYERS.random, rng).winner === 'computer');
    assert.ok(never > 0.95, `${game} never repeats: ${never}`);
    assert.ok(random > 0.45 && random < 0.55, `${game} random: ${random}`);
  }
});

test('first to 10, memory kept: win stay, lose shift is beaten in most matches after the first', () => {
  const rng = seeded(34);
  for (const game of ['swg', 'sps']) {
    let first = 0, later = 0, laterN = 0, randomLater = 0;
    for (let p = 0; p < 150; p++) {
      let brain = createBrain();
      let rb = createBrain();
      for (let m = 0; m < 6; m++) {
        const r = threeSignMatch(game, 10, PLAYERS.winStayLoseBeat, rng, { brain });
        brain = r.brain;
        const q = threeSignMatch(game, 10, PLAYERS.random, rng, { brain: rb });
        rb = q.brain;
        if (m === 0) first += r.winner === 'computer';
        else { later += r.winner === 'computer'; randomLater += q.winner === 'computer'; laterN++; }
      }
    }
    assert.ok(later / laterN > 0.75, `${game} later matches: ${later / laterN}`);
    assert.ok(later / laterN > first / 150, 'it knows them better next time');
    assert.ok(randomLater / laterN > 0.42 && randomLater / laterN < 0.58, `${game} random with memory: ${randomLater / laterN}`);
  }
});

test('three signs, first match: no simple player beats it clearly more often than luck would', () => {
  // it starts from pure luck and answers the forecast only as far as the forecast has proved itself
  const rng = seeded(35);
  for (const game of ['swg', 'sps']) {
    for (const [name, player] of Object.entries(PLAYERS)) {
      const won = share(1500, () => threeSignMatch(game, 5, player, rng).winner === 'computer');
      assert.ok(won > 0.45, `${game} ${name}: ${won}`);
    }
  }
});

test('three signs: trust starts at nothing and grows with proof', () => {
  const b = createBrain();
  assert.equal(think(b, { game: 'sps', kind: 'sign' }, [], { rng: seeded(1) }).trust, 0);
  const proved = { ...b, sps: { ...b.sps, edge: EDGE_FULL_SIGNS } };
  assert.equal(think(proved, { game: 'sps', kind: 'sign' }, [], { rng: seeded(1) }).trust, 1);
});

test('learnRound uses the right reader set and leaves the others alone', () => {
  const b = createBrain();
  const { brain } = learnRound(b, { game: 'cricket', kind: 'bat' }, [], 9);
  assert.equal(brain.bat.seen, 1);
  assert.equal(brain.bowl.seen, 0);
  assert.equal(brain.swg.seen, 0);
});
