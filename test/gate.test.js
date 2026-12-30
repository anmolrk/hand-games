import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGate } from '../src/game/gate.js';

test('the gate takes one move, only while open, only from the options', async () => {
  const g = createGate();
  assert.equal(g.offer(3, 'tap'), false, 'closed before the round asks');
  const p = g.wait([1, 2, 3]);
  assert.equal(g.offer(11, 'tap'), false);
  assert.equal(g.offer(3, 'show'), true);
  assert.equal(g.offer(2, 'tap'), false, 'the first move counts');
  assert.deepEqual(await p, { move: 3, source: 'show' });
  const q = g.wait(['stone']);
  g.cancel();
  await assert.rejects(q);
});
