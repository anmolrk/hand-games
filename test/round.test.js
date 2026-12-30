import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRound, roundReducer, canTakeMove } from '../src/round/machine.js';
import { playRound } from '../src/round/play.js';
import { computerOpponent } from '../src/round/opponent.js';
import { createBrain } from '../src/reader/computer.js';
import { sealMove } from '../src/seal/seal.js';
import { seeded } from '../src/lib/random.js';

const H = 'a'.repeat(64), H2 = 'b'.repeat(64);
const SIGNS = ['stone', 'paper', 'scissors'];

test('your seal is refused until the computer has sealed, and nothing changes after both', () => {
  let s = newRound({ index: 0, kind: 'sign', options: SIGNS });
  assert.equal(canTakeMove(s), false);
  s = roundReducer(s, { type: 'seal', side: 0, hash: H });
  assert.equal(s.refused.why, 'the opponent has not sealed yet');
  assert.equal(s.seals[0], null);
  s = roundReducer(s, { type: 'open', side: 1, opening: {} });
  assert.match(s.refused.why, /after both seals/);
  s = roundReducer(s, { type: 'seal', side: 1, hash: H2 });
  assert.equal(canTakeMove(s), true);
  s = roundReducer(s, { type: 'seal', side: 0, hash: H });
  assert.equal(s.phase, 'sealed');
  s = roundReducer(s, { type: 'seal', side: 1, hash: H });
  assert.equal(s.seals[1], H2, 'a sealed move can not be replaced');
  assert.equal(canTakeMove(s), false);
});

test('a result only after both openings were checked; a bad opening fails the round', () => {
  let s = newRound({ index: 0, kind: 'sign', options: SIGNS });
  for (const e of [{ type: 'seal', side: 1, hash: H2 }, { type: 'seal', side: 0, hash: H }, { type: 'open', side: 1, opening: { move: 'paper' } }]) s = roundReducer(s, e);
  assert.equal(s.moves, null);
  s = roundReducer(s, { type: 'checked', ok: [true, true] });
  assert.equal(s.refused.why, 'nothing to check');
  s = roundReducer(s, { type: 'open', side: 0, opening: { move: 'stone' } });
  const good = roundReducer(s, { type: 'checked', ok: [true, true] });
  assert.deepEqual(good.moves, ['stone', 'paper']);
  const bad = roundReducer(s, { type: 'checked', ok: [true, false] });
  assert.equal(bad.phase, 'failed');
  assert.deepEqual(bad.failed, [false, true]);
  assert.equal(bad.moves, null);
});

test('a full round with the computer: its seal exists before your move is even asked for', async () => {
  const events = [];
  const opponent = computerOpponent({ game: 'sps', getBrain: () => createBrain(), rng: seeded(1) });
  const out = await playRound({
    game: 'sps', round: 0, kind: 'sign', options: SIGNS, opponent,
    situation: { game: 'sps', kind: 'sign' }, history: [], toMove: (i) => SIGNS[i],
    getMove: async () => { events.push('asked for your move'); return 'paper'; },
    onState: (s) => events.push(s.log.at(-1) ?? 'start'),
  });
  assert.equal(out.state.phase, 'result');
  assert.equal(events.indexOf('seal 1') < events.indexOf('asked for your move'), true, events.join(', '));
  assert.deepEqual(out.state.log, ['seal 1', 'seal 0', 'open 1', 'open 0', 'checked']);
  assert.equal(out.state.moves[0], 'paper');
  assert.ok(SIGNS.includes(out.state.moves[1]));
  assert.ok(out.forecast.mix.length === 3);
});

test('the computer move is the same whatever you play: it was fixed before', async () => {
  const moves = [];
  for (const yours of SIGNS) {
    const opponent = computerOpponent({ game: 'sps', getBrain: () => createBrain(), rng: seeded(42) });
    const out = await playRound({
      game: 'sps', round: 3, kind: 'sign', options: SIGNS, opponent,
      situation: { game: 'sps', kind: 'sign' }, history: [], toMove: (i) => SIGNS[i], getMove: async () => yours,
    });
    moves.push(out.state.moves[1]);
  }
  assert.equal(new Set(moves).size, 1);
});

test('an opponent whose opening does not fit its seal loses the round', async () => {
  const cheat = {
    kind: 'computer',
    real: null,
    async seal() { this.real = await sealMove({ room: 'local', game: 'sps', round: 0, player: 1, move: 'stone' }); return this.real.hash; },
    async open() { return { opening: { ...this.real.opening, move: 'paper' } }; },
  };
  const out = await playRound({
    game: 'sps', round: 0, kind: 'sign', options: SIGNS, opponent: cheat,
    situation: {}, history: [], toMove: (i) => SIGNS[i], getMove: async () => 'scissors',
  });
  assert.equal(out.state.phase, 'failed');
  assert.deepEqual(out.state.failed, [false, true]);
});

test('an old seal from another round is caught', async () => {
  const old = await sealMove({ room: 'local', game: 'sps', round: 0, player: 1, move: 'stone' });
  const replay = { kind: 'computer', async seal() { return old.hash; }, async open() { return { opening: old.opening }; } };
  const out = await playRound({
    game: 'sps', round: 5, kind: 'sign', options: SIGNS, opponent: replay,
    situation: {}, history: [], toMove: (i) => SIGNS[i], getMove: async () => 'paper',
  });
  assert.equal(out.state.phase, 'failed');
});

test('a move that is not in the round is refused', async () => {
  const opponent = computerOpponent({ game: 'sps', getBrain: () => createBrain() });
  await assert.rejects(playRound({
    game: 'sps', round: 0, kind: 'sign', options: SIGNS, opponent,
    situation: { game: 'sps', kind: 'sign' }, history: [], toMove: (i) => SIGNS[i], getMove: async () => 'rock',
  }));
});
