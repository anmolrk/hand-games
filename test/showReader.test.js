import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShowReader, GIVE_UP_LOOKS, GIVE_UP_MS } from '../src/input/showReader.js';
import { pickTip, handHeight, SMALL_HAND } from '../src/input/useCamera.js';
import { makeHand, place } from './helpers/hand.js';

const asHand = (pts) => ({ image: pts, world: pts, side: 'Right' });

test('gives up only after 4 seconds AND 20 looks (a slow laptop: few looks)', () => {
  const r = createShowReader('cricket');
  r.start();
  // a look every 300 ms: 4 seconds pass after 14 looks, but it must wait for 20
  let out = {};
  let n = 0;
  for (; n < GIVE_UP_LOOKS - 1; n++) {
    out = r.push({ hand: null, at: 1000 + n * 300 });
    assert.equal(out.giveUp, undefined, `look ${n + 1}`);
  }
  out = r.push({ hand: null, at: 1000 + n * 300 });
  assert.equal(out.giveUp, 'nohand');
});

test('gives up only after 4 seconds AND 20 looks (a fast laptop: many looks)', () => {
  const r = createShowReader('cricket');
  r.start();
  for (let n = 0; n < 60; n++) assert.equal(r.push({ hand: null, at: n * 50 }).giveUp, undefined, `look ${n + 1}`);
  assert.equal(r.push({ hand: null, at: GIVE_UP_MS }).giveUp, 'nohand');
});

test('the 4 seconds count from the first real look, not from "show"', () => {
  const r = createShowReader('cricket');
  r.start();
  // the camera was still starting: the first look comes 10 s after start()
  for (let n = 0; n < 25; n++) assert.equal(r.push({ hand: null, at: 10_000 + n * 100 }).giveUp, undefined);
  r.start();
  for (let n = 0; n < 25; n++) assert.equal(r.push({ hand: null, at: 20_000 + n * 100 }).giveUp, undefined, 'start() counts again from zero');
});

test('a steady hand is read as its move', () => {
  const r = createShowReader('cricket');
  r.start();
  const two = asHand(place(makeHand({ thumb: 'wrapped', index: 'out', middle: 'out', ring: 'in', pinky: 'in' })));
  let move = null;
  for (let n = 0; n < 12 && move === null; n++) move = r.push({ hand: two, at: n * 66 }).move ?? null;
  assert.equal(move, 2);
});

test('hints: one at a time, darkness first, and only when a hand is wanted', () => {
  assert.equal(pickTip({ darkFor: 2000, noHandFor: 5000, smallFor: 0, wantHand: true }), 'dark');
  assert.equal(pickTip({ darkFor: 1999, noHandFor: 0, smallFor: 0, wantHand: false }), null);
  assert.equal(pickTip({ darkFor: 2000, noHandFor: 0, smallFor: 0, wantHand: false }), 'dark');
  assert.equal(pickTip({ darkFor: 0, noHandFor: 1500, smallFor: 0, wantHand: true }), 'nohand');
  assert.equal(pickTip({ darkFor: 0, noHandFor: 1500, smallFor: 0, wantHand: false }), null);
  assert.equal(pickTip({ darkFor: 0, noHandFor: 0, smallFor: 1000, wantHand: true }), 'closer');
  assert.equal(pickTip({ darkFor: 0, noHandFor: 0, smallFor: 999, wantHand: true }), null);
});

test('hand size: wrist to middle knuckle as a share of the picture height', () => {
  const h = { image: [{ x: 0.5, y: 0.6 }, ...Array(8).fill({ x: 0, y: 0 }), { x: 0.5, y: 0.5 }] };
  assert.ok(handHeight(h, 4 / 3) < SMALL_HAND);
  const big = { image: [{ x: 0.5, y: 0.8 }, ...Array(8).fill({ x: 0, y: 0 }), { x: 0.5, y: 0.5 }] };
  assert.ok(handHeight(big, 4 / 3) > SMALL_HAND);
});

test('the setup: an open hand, then a fist; other signs do not count', async () => {
  const { createSetup } = await import('../src/input/setup.js');
  const s = createSetup();
  const open = asHand(place(makeHand({ thumb: 'out' })));
  const fist = asHand(place(makeHand({ thumb: 'wrapped', index: 'in', middle: 'in', ring: 'in', pinky: 'in' })));
  const seen = [];
  for (let i = 0; i < 12; i++) { const r = s.push(fist); if (r) seen.push(r); }
  assert.deepEqual(seen, [], 'a fist first does not count');
  for (let i = 0; i < 12; i++) { const r = s.push(open); if (r) seen.push(r); }
  for (let i = 0; i < 15; i++) { const r = s.push(fist); if (r) seen.push(r); }
  assert.deepEqual(seen, ['open', 'fist']);
  assert.equal(s.step, 'done');
});
