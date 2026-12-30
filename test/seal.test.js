import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSeal, newNonce, sealMove, sealText, sha256 } from '../src/seal/seal.js';

const base = { room: 'local', game: 'sps', round: 3, player: 1, move: 'paper' };

test('sha256 matches a known value', async () => {
  assert.equal(await sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('the random text is 256 bits and never repeats', () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i++) seen.add(newNonce());
  assert.equal(seen.size, 1000);
  assert.match(newNonce(), /^[0-9a-f]{64}$/);
});

test('every seal checks out', async () => {
  for (const move of ['stone', 'paper', 'scissors', 1, 10]) {
    const { hash, opening } = await sealMove({ ...base, move });
    assert.equal(await checkSeal(hash, opening), true);
    assert.equal(await checkSeal(hash, opening, { room: 'local', game: 'sps', round: 3, player: 1 }), true);
  }
});

test('a changed move or random text is caught', async () => {
  const { hash, opening } = await sealMove(base);
  assert.equal(await checkSeal(hash, { ...opening, move: 'stone' }), false);
  assert.equal(await checkSeal(hash, { ...opening, move: 'scissors' }), false);
  const flipped = opening.nonce.replace(/^./, (c) => (c === '0' ? '1' : '0'));
  assert.equal(await checkSeal(hash, { ...opening, nonce: flipped }), false);
  assert.equal(await checkSeal(hash, { ...opening, nonce: 'short' }), false);
  assert.equal(await checkSeal(hash.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')), opening), false);
});

test('an old seal from another round, player, room or game is caught', async () => {
  const { hash, opening } = await sealMove(base);
  assert.equal(await checkSeal(hash, { ...opening, round: 4 }), false);
  assert.equal(await checkSeal(hash, opening, { round: 4 }), false);
  assert.equal(await checkSeal(hash, opening, { player: 0 }), false);
  assert.equal(await checkSeal(hash, opening, { room: 'other' }), false);
  assert.equal(await checkSeal(hash, opening, { game: 'swg' }), false);
});

test('a sealed move can not be changed after sealing', async () => {
  const sealed = await sealMove(base);
  assert.throws(() => { 'use strict'; sealed.opening.move = 'stone'; });
  assert.equal(sealed.opening.move, 'paper');
});

test('a random text under 128 bits or a field with | is refused', async () => {
  await assert.rejects(sealMove(base, 'abc'));
  assert.throws(() => sealText({ ...base, move: 'a|b', nonce: newNonce() }));
});
