import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callToss, chooseRole, createCricket, playBall, playToss } from '../src/rules/cricket.js';
import { createThreeSign, playThreeSign } from '../src/rules/threeSign.js';
import { makeRecord, replayRecord, encodeMoves, dayOf, newMatchId } from '../src/rules/record.js';
import { seeded, pick } from '../src/lib/random.js';

const NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function randomCricket(rng) {
  let s = callToss(createCricket({ caller: rng() < 0.5 ? 0 : 1 }), rng() < 0.5 ? 'odd' : 'even');
  s = playToss(s, pick(rng, NUMS), pick(rng, NUMS));
  s = chooseRole(s, rng() < 0.5 ? 'bat' : 'bowl');
  while (s.phase !== 'over') s = playBall(s, pick(rng, NUMS), pick(rng, NUMS));
  return s;
}
function randomThree(rng, game) {
  const signs = game === 'swg' ? ['snake', 'water', 'gun'] : ['stone', 'paper', 'scissors'];
  let s = createThreeSign(game, pick(rng, [3, 5, 10]));
  while (s.winner === null) s = playThreeSign(s, pick(rng, signs), pick(rng, signs));
  return s;
}

test('a cricket record looks as documented', () => {
  let s = callToss(createCricket(), 'odd');
  s = playToss(s, 3, 10); // 13 odd: player 0 wins
  s = chooseRole(s, 'bat');
  s = playBall(s, 10, 2);
  s = playBall(s, 4, 4); // out for 10, target 11
  s = playBall(s, 6, 6); // player 1 out for 0: player 0 wins
  assert.deepEqual(encodeMoves(s), ['O3BA46', 'A246']);
  const r = makeRecord(s, { id: 'x'.repeat(22), day: '2026-12-30' });
  assert.equal(r.result, 'p1');
  assert.ok(JSON.stringify(r).length < 200);
  assert.ok(/^[A-Za-z0-9_-]{22}$/.test(newMatchId()));
  assert.notEqual(newMatchId(), newMatchId());
});

test('a stored row replays to the same result: 500 random matches of each game', () => {
  const rng = seeded(3);
  for (let i = 0; i < 500; i++) {
    for (const s of [randomCricket(rng), randomThree(rng, 'swg'), randomThree(rng, 'sps')]) {
      const r = makeRecord(s, { id: String(i).padStart(22, '0'), day: '2026-12-30', input: 'tap' });
      const back = replayRecord(JSON.parse(JSON.stringify(r)));
      assert.deepEqual(encodeMoves(back), [r.p1, r.p2]);
      if (s.game === 'cricket') assert.deepEqual(back.result, s.result);
      else assert.deepEqual(back.score, s.score);
    }
  }
});

test('a first-to-10 match stays well under 200 bytes', () => {
  const rng = seeded(4);
  let s = createThreeSign('swg', 10);
  while (s.winner === null) s = playThreeSign(s, pick(rng, ['snake', 'water', 'gun']), pick(rng, ['snake', 'water', 'gun']));
  const r = makeRecord(s, { id: 'a'.repeat(22), day: '2026-12-30' });
  // a D1 row holds the values only
  const bytes = Object.values(r).reduce((n, v) => n + String(v).length, 0);
  assert.ok(bytes < 150, String(bytes));
});

test('impossible records are refused', () => {
  const good = makeRecord(randomThree(seeded(5), 'sps'), { id: 'y'.repeat(22), day: '2026-12-30' });
  const bad = [
    { ...good, result: good.result === 'p1' ? 'p2' : 'p1' }, // wrong result
    { ...good, p1: good.p1 + 'R', p2: good.p2 + 'P' }, // moves after the end
    { ...good, p1: good.p1.slice(0, -1), p2: good.p2.slice(0, -1) }, // not finished
    { ...good, p1: good.p1.replace(/./, 'X') }, // not a sign
    { ...good, p2: good.p2 + 'R' }, // lengths differ
    { ...good, rule: 4 },
    { ...good, game: 'chess' },
    { ...good, input: 'mind' },
    { ...good, v: 2 },
    { ...good, day: '30.12.2026' },
    { ...good, model: 'A VERY LONG MODEL NAME' },
  ];
  for (const r of bad) assert.throws(() => replayRecord(r), undefined, JSON.stringify(r));
});

test('impossible cricket records are refused', () => {
  const good = makeRecord(randomCricket(seeded(6)), { id: 'z'.repeat(22), day: '2026-12-30' });
  replayRecord(good);
  const noCall = { ...good, p1: good.p1.replace(/^[OE]/, ''), p2: good.p2.replace(/^[OE]/, '') };
  assert.throws(() => replayRecord(noCall));
  assert.throws(() => replayRecord({ ...good, p1: good.p1.replace(/[BF]/, ''), p2: good.p2.replace(/[BF]/, '') }));
  assert.throws(() => replayRecord({ ...good, p1: good.p1 + '1', p2: good.p2 + '2' }));
  assert.throws(() => replayRecord({ ...good, p1: good.p1 + '0', p2: good.p2 + '0' }));
  assert.throws(() => replayRecord({ ...good, p1: good.p1 + '1'.repeat(2100), p2: good.p2 + '2'.repeat(2100) }), /long/);
});

test('day is only the date', () => {
  assert.equal(dayOf(new Date('2026-12-30T23:59:59Z')), '2026-12-30');
});
