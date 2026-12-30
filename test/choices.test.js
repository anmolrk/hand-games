import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHOICES, createChoiceReader, parseChoice, ARM_MS } from '../src/game/choices.js';
import { makeHand, place } from './helpers/hand.js';

const F = ['index', 'middle', 'ring', 'pinky'];
const sign = (thumb, n) => { const p = place(makeHand({ thumb, ...Object.fromEntries(F.map((f, i) => [f, i < n ? 'out' : 'in'])) })); return { image: p, world: p }; };
const ONE = sign('wrapped', 1);
const TWO = sign('wrapped', 2);
const UP = sign('up', 0);

// a new choice: no hand for the first second, then the sign
const fresh = (stage, hand, n = 40) => { const r = createChoiceReader(stage); feed(r, null, 0, Math.ceil(ARM_MS / 66) + 2); return feed(r, hand, ARM_MS + 200, n); };
const feed = (r, hand, from, n) => { let got = null; for (let i = 0; i < n && got === null; i++) got = r.push({ hand, at: from + i * 66 }); return got; };

test('voice: odd, even, bat, bowl, play again, first to, in English and Hindi', () => {
  assert.equal(parseChoice(['odd'], 'call').move, 'odd');
  assert.equal(parseChoice(['I say even'], 'call').move, 'even');
  assert.equal(parseChoice(['विषम'], 'call').move, 'odd');
  assert.equal(parseChoice(['सम'], 'call').move, 'even');
  assert.equal(parseChoice(['odd or even'], 'call').reason, 'many');
  assert.equal(parseChoice(['batting'], 'choose').move, 'bat');
  assert.equal(parseChoice(['बॉलिंग'], 'choose').move, 'bowl');
  assert.equal(parseChoice(['play again'], 'over').move, 'again');
  assert.equal(parseChoice(['फिर से'], 'over').move, 'again');
  assert.equal(parseChoice(['dobara'], 'over').move, 'again');
  assert.equal(parseChoice(['five'], 'setup').move, 5);
  assert.equal(parseChoice(['दस'], 'setup').move, 10);
  assert.equal(parseChoice(['hello'], 'call').move, null);
});

test('camera: 1 finger is odd, 2 is even; 1 is bat, 2 is bowl; thumbs up is play again', () => {
  assert.equal(fresh('call', ONE), 'odd');
  assert.equal(fresh('call', TWO), 'even');
  assert.equal(fresh('choose', ONE), 'bat');
  assert.equal(fresh('choose', TWO), 'bowl');
  assert.equal(fresh('over', UP), 'again');
  assert.equal(fresh('setup', sign('out', 4)), 5);
  assert.equal(fresh('setup', sign('wrapped', 0)), 10);
});

test('camera: a sign still held when the choice appears does not count until the hand changes', () => {
  const r = createChoiceReader('choose');
  // the toss was 2, and the hand stays: no choice
  assert.equal(feed(r, TWO, 0, 60), null);
  // the hand goes away, then shows 2 again: bowl
  assert.equal(feed(r, null, 60 * 66, 6), null);
  assert.equal(feed(r, TWO, 66 * 66, 30), 'bowl');
});

test('every choice has a key and words', () => {
  for (const list of Object.values(CHOICES)) for (const o of list) { assert.ok(o.key); assert.ok(o.words.length); }
});
