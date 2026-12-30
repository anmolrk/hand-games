import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readHand, thumbState, nearestHand } from '../src/input/fingers.js';
import { cricketNumber, swgSign, spsSign } from '../src/input/signs.js';
import { createSteady } from '../src/input/steady.js';
import { makeHand, place } from './helpers/hand.js';
import { seeded } from '../src/lib/random.js';

const F = ['index', 'middle', 'ring', 'pinky'];
const RAD = Math.PI / 180;

// every set of the four fingers with k of them out
function combos(k) {
  const out = [];
  for (let mask = 0; mask < 16; mask++) {
    const on = F.filter((_, i) => mask & (1 << i));
    if (on.length === k) out.push(on);
  }
  return out;
}
const pose = (thumb, outs, fold = 'in') => makeHand({ thumb, ...Object.fromEntries(F.map((f) => [f, outs.includes(f) ? 'out' : fold])) });

// tilted up to 50 degrees towards or away from the camera and sideways, turned any way in the
// picture, mirrored for a left hand; noise: 2 mm on every point
function views(rng, n = 12, noise = 0) {
  const list = noise ? [] : [{}, { mirror: true }];
  for (let i = 0; i < n; i++) {
    list.push({ rx: (rng() * 100 - 50) * RAD, ry: (rng() * 100 - 50) * RAD, rz: (rng() * 360 - 180) * RAD, mirror: i % 2 === 1, noise, scale: 0.85 + rng() * 0.3, rng });
  }
  return list;
}

// how a number is shown: thumb out or in, and how many of the four fingers
const SHOWN = {
  1: ['wrapped', 1], 2: ['across', 2], 3: ['across', 3], 4: ['across', 4], 5: ['out', 4],
  6: ['up', 0], 7: ['out', 1], 8: ['out', 2], 9: ['out', 3], 10: ['wrapped', 0],
};

test('cricket: every number from 1 to 10, with any fingers, tilted, turned and mirrored, both hands', () => {
  const rng = seeded(1);
  let checked = 0;
  for (const [num, [thumb, k]] of Object.entries(SHOWN)) {
    for (const outs of combos(k)) {
      for (const v of views(rng, 6)) {
        const got = cricketNumber(readHand(place(pose(thumb, outs), v)));
        assert.equal(got, Number(num), `${num}: thumb ${thumb}, ${outs.join('+') || 'fist'}, ${JSON.stringify({ ...v, rng: undefined })}`);
        checked++;
      }
    }
  }
  assert.equal(checked, 32 * 8); // 32 ways to show the ten numbers, 8 views each
});

test('with 2 mm of noise on every point: never a wrong number, and rarely not sure', () => {
  const rng = seeded(9);
  let wrong = 0, unsure = 0, n = 0;
  for (const [num, [thumb, k]] of Object.entries(SHOWN)) {
    for (const outs of combos(k)) {
      for (const v of views(rng, 30, 0.002)) {
        const got = cricketNumber(readHand(place(pose(thumb, outs), v)));
        n++;
        if (got === null) unsure++;
        else if (got !== Number(num)) wrong++;
      }
    }
  }
  assert.equal(wrong, 0);
  assert.ok(unsure / n < 0.03, `not sure ${unsure} of ${n}`);
});

test('the thumb: out, up, sideways, folded over the palm, wrapped over a fist, along the index', () => {
  const rng = seeded(2);
  for (const v of views(rng, 20)) {
    for (const fold of ['in', 'out']) {
      const all = fold === 'out' ? F : [];
      assert.equal(thumbState(place(pose('out', all), v)), true, `out, fingers ${fold}`);
      assert.equal(thumbState(place(pose('wide', all), v)), true, `wide, fingers ${fold}`);
      assert.equal(thumbState(place(pose('across', all), v)), false, `across, fingers ${fold}`);
    }
    assert.equal(thumbState(place(pose('up', []), v)), true, 'thumbs up on a fist');
    assert.equal(thumbState(place(pose('up', F), v)), true, 'thumb up beside an open hand');
    assert.equal(thumbState(place(pose('wrapped', []), v)), false, 'wrapped over a fist');
    assert.equal(thumbState(place(pose('along', F), v)), false, 'straight, but laid along the index finger');
  }
});

test('open hand: a flat or relaxed spread hand reads 5, also seen from the back', () => {
  const rng = seeded(5);
  for (const v of views(rng, 20)) {
    for (const thumb of ['flat', 'soft', 'out', 'wide', 'up']) {
      for (const view of [v, { ...v, ry: (v.ry ?? 0) + Math.PI }]) {
        const h = readHand(place(pose(thumb, F), view));
        assert.equal(cricketNumber(h), 5, `${thumb} ${JSON.stringify({ ...view, rng: undefined })}`);
        assert.equal(spsSign(h), 'paper');
        assert.equal(swgSign(h), 'water');
      }
    }
  }
});

test('open hand: the thumb is folded only when bent or across the palm; straight near the index is not sure', () => {
  const rng = seeded(6);
  for (const v of views(rng, 20)) {
    assert.equal(cricketNumber(readHand(place(pose('across', F), v))), 4, 'across the palm');
    for (const thumb of ['loose', 'along']) {
      const h = readHand(place(pose(thumb, F), v));
      assert.equal(h.thumb, null, thumb);
      assert.equal(h.hint, 'spread', thumb);
      assert.equal(cricketNumber(h), null, thumb);
    }
  }
  // with fewer fingers out the old rule stays: a thumb along the index finger is folded
  assert.equal(cricketNumber(readHand(place(pose('along', ['index', 'middle'])))), 2);
  assert.equal(readHand(place(pose('across', ['index']))).hint, null);
});

test('open hand with 2 mm of noise: 5 and 4 are never mixed up', () => {
  const rng = seeded(8);
  let wrong = 0, unsure = 0, n = 0;
  for (const [thumb, want] of [['flat', 5], ['soft', 5], ['out', 5], ['across', 4]]) {
    for (const v of views(rng, 60, 0.002)) {
      for (const view of [v, { ...v, ry: v.ry + Math.PI }]) {
        const got = cricketNumber(readHand(place(pose(thumb, F), view)));
        n++;
        if (got === null) unsure++;
        else if (got !== want) wrong++;
      }
    }
  }
  assert.equal(wrong, 0);
  assert.ok(unsure / n < 0.03, `not sure ${unsure} of ${n}`);
});

test('the thumb: a half-bent thumb is not sure, and a not-sure thumb gives no number', () => {
  const rng = seeded(3);
  for (const v of views(rng, 10)) {
    const h = readHand(place(pose('half', ['index']), v));
    assert.equal(h.thumb, null);
    assert.equal(cricketNumber(h), null);
  }
});

test('a half-bent finger is not sure: no number and no sign, never a guess', () => {
  for (const f of F) {
    const hand = makeHand({ thumb: 'across', index: 'out', middle: 'out', ring: 'in', pinky: 'in', [f]: 'half' });
    const h = readHand(place(hand));
    assert.equal(h[f], null, f);
    assert.equal(cricketNumber(h), null);
    assert.equal(spsSign(h), null);
    assert.equal(swgSign(h), null);
  }
});

test('loose and tight fingers still read', () => {
  const h = readHand(place(makeHand({ thumb: 'across', index: 'loose', middle: 'loose', ring: 'tight', pinky: 'tight' })));
  assert.equal(cricketNumber(h), 2);
});

test('Snake Water Gun: V is the snake, a flat hand is water, thumb and index is the gun', () => {
  const rng = seeded(4);
  for (const v of views(rng, 10)) {
    assert.equal(swgSign(readHand(place(pose('across', ['index', 'middle']), v))), 'snake');
    assert.equal(swgSign(readHand(place(pose('out', F), v))), 'water');
    assert.equal(swgSign(readHand(place(pose('wide', ['index']), v))), 'gun');
    // not signs of this game
    assert.equal(swgSign(readHand(place(pose('wrapped', []), v))), null, 'fist');
    assert.equal(swgSign(readHand(place(pose('across', ['index']), v))), null, 'one finger');
    assert.equal(swgSign(readHand(place(pose('out', ['index', 'middle']), v))), null, 'V with the thumb out');
  }
});

test('Stone Paper Scissors: fist, flat hand, V sign', () => {
  const rng = seeded(5);
  for (const v of views(rng, 10)) {
    assert.equal(spsSign(readHand(place(pose('wrapped', []), v))), 'stone');
    assert.equal(spsSign(readHand(place(pose('out', F), v))), 'paper');
    assert.equal(spsSign(readHand(place(pose('across', ['index', 'middle']), v))), 'scissors');
    assert.equal(spsSign(readHand(place(pose('up', []), v))), null, 'thumbs up is no sign here');
    assert.equal(spsSign(readHand(place(pose('wide', ['index']), v))), null, 'the gun is no sign here');
  }
});

test('the same hand means different things in each game', () => {
  const v = readHand(place(pose('across', ['index', 'middle'])));
  assert.deepEqual([cricketNumber(v), swgSign(v), spsSign(v)], [2, 'snake', 'scissors']);
  const open = readHand(place(pose('out', F)));
  assert.deepEqual([cricketNumber(open), swgSign(open), spsSign(open)], [5, 'water', 'paper']);
  const fist = readHand(place(pose('wrapped', [])));
  assert.deepEqual([cricketNumber(fist), swgSign(fist), spsSign(fist)], [10, null, 'stone']);
});

test('the nearer of two hands is used', () => {
  const small = place(pose('out', F), { scale: 0.5 }).map((p) => ({ x: p.x + 0.3, y: p.y + 0.5, z: p.z }));
  const big = place(pose('across', ['index']), { scale: 1.5 }).map((p) => ({ x: p.x + 0.6, y: p.y + 0.5, z: p.z }));
  const near = nearestHand([{ image: small, world: 'a' }, { image: big, world: 'b' }]);
  assert.equal(near.world, 'b');
  assert.equal(nearestHand([]), null);
});

test('a sign counts only after the same reading several looks in a row', () => {
  const s = createSteady({ looks: 4 });
  assert.equal(s.push(3).steady, null);
  assert.equal(s.push(3).steady, null);
  assert.equal(s.push(null).steady, null); // a look without a reading starts again
  for (let i = 0; i < 3; i++) assert.equal(s.push(3).steady, null);
  assert.equal(s.push(3).steady, 3);
  assert.equal(s.push(4).steady, null);
});

test('a fist counts as 10 only when held still for longer', () => {
  const s = createSteady({ looks: 4, slow: { 10: 8 }, still: { 10: 0.04 } });
  const w = (x) => ({ x, y: 0.5 });
  for (let i = 0; i < 7; i++) assert.equal(s.push(10, w(0.5)).steady, null);
  assert.equal(s.push(10, w(0.51)).steady, 10);
  // a moving fist (a hand at rest, swinging) does not count
  const m = createSteady({ looks: 4, slow: { 10: 8 }, still: { 10: 0.04 } });
  let last = null;
  for (let i = 0; i < 12; i++) last = m.push(10, w(0.3 + i * 0.02)).steady;
  assert.equal(last, null);
});
