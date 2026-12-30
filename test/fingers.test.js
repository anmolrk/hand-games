import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bend, nearestHand } from '../src/input/fingers.js';
import { makeHand, place } from './helpers/hand.js';

const F = ['index', 'middle', 'ring', 'pinky'];
const pose = (thumb, outs) => makeHand({ thumb, ...Object.fromEntries(F.map((f) => [f, outs.includes(f) ? 'out' : 'in'])) });

test('bend: 0 for a straight line, 90 for a right angle', () => {
  const p = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }];
  assert.ok(Math.abs(bend(p, 0, 1, 2)) < 1e-9);
  assert.ok(Math.abs(bend(p, 0, 1, 3) - 90) < 1e-9);
});

test('the nearer of two hands is used', () => {
  const small = place(pose('out', F), { scale: 0.5 }).map((p) => ({ x: p.x + 0.3, y: p.y + 0.5, z: p.z }));
  const big = place(pose('across', ['index']), { scale: 1.5 }).map((p) => ({ x: p.x + 0.6, y: p.y + 0.5, z: p.z }));
  const near = nearestHand([{ image: small, world: 'a' }, { image: big, world: 'b' }]);
  assert.equal(near.world, 'b');
  assert.equal(nearestHand([]), null);
});
