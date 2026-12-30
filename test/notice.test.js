import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noticeThreeSign, noticeCricket, atLeast } from '../src/reader/notice.js';
import { outcome } from '../src/rules/threeSign.js';
import { seeded, pick } from '../src/lib/random.js';

test('the binomial tail is right', () => {
  assert.ok(Math.abs(atLeast(0, 5, 0.3) - 1) < 1e-12);
  assert.ok(Math.abs(atLeast(5, 5, 0.5) - 1 / 32) < 1e-12);
  assert.ok(Math.abs(atLeast(1, 1, 0.25) - 0.25) < 1e-12);
});

test('a player who always changes after a loss is told so, with the real counts', () => {
  const signs = ['stone', 'paper', 'scissors'];
  const rounds = [];
  let me = 'stone';
  const rng = seeded(1);
  for (let i = 0; i < 30; i++) {
    const opp = pick(rng, signs);
    rounds.push({ me, opp });
    if (outcome('sps', me, opp) === -1) me = signs[(signs.indexOf(me) + 1) % 3];
  }
  const said = noticeThreeSign('sps', rounds);
  const loss = said.find((s) => s.text.startsWith('After a loss you changed'));
  assert.ok(loss, JSON.stringify(said));
  // the counts in the sentence are the real ones
  let n = 0, k = 0;
  for (let i = 1; i < rounds.length; i++) if (outcome('sps', rounds[i - 1].me, rounds[i - 1].opp) === -1) { n++; if (rounds[i].me !== rounds[i - 1].me) k++; }
  assert.equal(loss.text, `After a loss you changed your sign ${k} of ${n} times.`);
});

test('random play: it says almost nothing, never with fewer than 5 cases', () => {
  const rng = seeded(2);
  const signs = ['snake', 'water', 'gun'];
  let claims = 0;
  for (let m = 0; m < 200; m++) {
    const rounds = Array.from({ length: 25 }, () => ({ me: pick(rng, signs), opp: pick(rng, signs) }));
    const said = noticeThreeSign('swg', rounds);
    said.forEach((s) => assert.ok(s.n >= 5 && s.p < 0.05));
    claims += said.length > 0;
  }
  // false alarms happen, but only in a minority of random matches
  assert.ok(claims / 200 < 0.45, String(claims / 200));
});

test('cricket: a favourite number is noticed, a short innings says nothing', () => {
  const said = noticeCricket({ bat: [10, 10, 10, 4, 10, 10, 2, 10], bowl: [1, 2] });
  assert.ok(said.some((s) => s.text === 'When batting you showed 10 on 6 of 8 balls.'), JSON.stringify(said));
  assert.deepEqual(noticeCricket({ bat: [10, 10, 10], bowl: [] }), []);
});
