import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { makePlan, replayTrial, readFrame, summarize, verdict, isHandFile, toFrame } from '../src/input/handTest.js';
import { makeHand, place } from './helpers/hand.js';
import { seeded } from '../src/lib/random.js';

test('the hand test asks for every number three times with each hand, in a new order each round', () => {
  const plan = makePlan(seeded(1));
  assert.equal(plan.length, 60);
  for (const hand of ['right', 'left']) {
    for (let n = 1; n <= 10; n++) assert.equal(plan.filter((p) => p.hand === hand && p.want === n).length, 3);
  }
  const rounds = [0, 1, 2].map((r) => plan.slice(r * 10, r * 10 + 10).map((p) => p.want).join());
  assert.ok(new Set(rounds).size > 1);
});

test('a trial is replayed like the game: steady looks give the number, a short or mixed trial gives none', () => {
  const frame = (thumb, outs) => toFrame({
    world: place(makeHand({ thumb, index: outs > 0 ? 'out' : 'in', middle: outs > 1 ? 'out' : 'in', ring: outs > 2 ? 'out' : 'in', pinky: outs > 3 ? 'out' : 'in' })),
    image: Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 })),
    side: 'Right',
  });
  const five = frame('out', 4);
  assert.equal(readFrame(five), 5);
  assert.equal(replayTrial({ want: 5, frames: Array(5).fill(five) }), 5);
  assert.equal(replayTrial({ want: 5, frames: Array(4).fill(five) }), null);
  const fist = frame('wrapped', 0);
  assert.equal(replayTrial({ want: 10, frames: Array(8).fill(fist) }), null, 'a fist needs 9 looks');
  assert.equal(replayTrial({ want: 10, frames: Array(9).fill(fist) }), 10);
  const s = summarize([{ want: 5, hand: 'right', got: 5 }, { want: 4, hand: 'left', got: 5 }, { want: 1, hand: 'left', got: null }]);
  assert.deepEqual([s.n, s.right, s.wrong, s.unsure], [3, 1, 1, 1]);
  assert.deepEqual(s.mistakes, [{ want: 4, got: 5, hand: 'left' }]);
  assert.equal(verdict(3, 3), 'right');
});

// real hands, from test/fixtures/hands/*.json (made with the hand test)
const DIR = new URL('./fixtures/hands/', import.meta.url);
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')) : [];

test('real hands: never a wrong number', { skip: files.length ? false : 'no hand files yet in test/fixtures/hands/' }, () => {
  const all = [];
  for (const f of files) {
    const data = JSON.parse(readFileSync(new URL(f, DIR), 'utf8'));
    assert.ok(isHandFile(data), `${f} is a hand file`);
    for (const t of data.trials) all.push({ ...t, got: replayTrial(t), file: f });
  }
  const s = summarize(all);
  console.log(`real hands: ${s.right} right, ${s.wrong} wrong, ${s.unsure} not sure, of ${s.n}`);
  for (const [n, c] of Object.entries(s.byNumber)) console.log(`  ${n}: ${c.right}/${c.n} right, ${c.unsure} not sure, ${c.wrong} wrong`);
  assert.deepEqual(s.mistakes, []);
});
