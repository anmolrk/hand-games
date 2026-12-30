import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBrain, saveGame, forgetAll, knowsYou } from '../src/reader/memory.js';
import { learnRound } from '../src/reader/computer.js';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test('what it learned is kept per game and comes back next time', () => {
  const s = fakeStorage();
  let brain = loadBrain(s);
  ({ brain } = learnRound(brain, { game: 'swg', kind: 'sign' }, [], 1));
  ({ brain } = learnRound(brain, { game: 'sps', kind: 'sign' }, [], 1));
  assert.equal(saveGame(brain, 'swg', s), true);
  const again = loadBrain(s);
  assert.equal(again.swg.seen, 1);
  assert.equal(again.sps.seen, 0); // not saved: each game separately
  assert.equal(knowsYou(again, 'swg'), true);
  assert.equal(knowsYou(again, 'cricket'), false);
});

test('Forget me removes everything', () => {
  const s = fakeStorage();
  let { brain } = learnRound(loadBrain(s), { game: 'cricket', kind: 'bat' }, [], 3);
  saveGame(brain, 'cricket', s);
  forgetAll(s);
  assert.equal(s.m.size, 0);
  assert.equal(loadBrain(s).bat.seen, 0);
});

test('it works without storage and with broken or full storage', () => {
  assert.equal(loadBrain(null).swg.seen, 0);
  assert.equal(saveGame(loadBrain(null), 'swg', null), false);
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('no'); } };
  assert.equal(loadBrain(broken).sps.seen, 0);
  assert.equal(saveGame(loadBrain(null), 'sps', broken), false);
  forgetAll(broken);
});
