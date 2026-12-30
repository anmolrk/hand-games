import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callToss, chooseRole, createCricket, playBall, playToss, runsNeeded, nextRoundCricket } from '../src/rules/cricket.js';
import { createThreeSign, outcome, playThreeSign, THREE_SIGN_GAMES } from '../src/rules/threeSign.js';
import { seeded, pick } from '../src/lib/random.js';

// player 0 bats first after winning the toss
function batFirst() {
  let s = callToss(createCricket(), 'even');
  s = playToss(s, 2, 4); // 6: even, caller 0 wins
  assert.equal(s.tossWinner, 0);
  return chooseRole(s, 'bat');
}
function balls(s, list) {
  for (const [a, b] of list) s = playBall(s, a, b);
  return s;
}

test('toss: odd and even decide, caller 0 or 1', () => {
  let s = playToss(callToss(createCricket(), 'odd'), 3, 4);
  assert.equal(s.tossWinner, 0);
  s = playToss(callToss(createCricket(), 'odd'), 3, 5);
  assert.equal(s.tossWinner, 1);
  s = playToss(callToss(createCricket({ caller: 1 }), 'even'), 10, 10);
  assert.equal(s.tossWinner, 1);
  assert.throws(() => playToss(callToss(createCricket(), 'odd'), 0, 4));
  assert.throws(() => playToss(callToss(createCricket(), 'odd'), 11, 4));
  assert.throws(() => playToss(createCricket(), 1, 2)); // before the call
});

test('toss winner choosing to bowl makes the other side bat', () => {
  let s = playToss(callToss(createCricket(), 'even'), 1, 1);
  s = chooseRole(s, 'bowl');
  assert.equal(s.innings[0].batter, 1);
  assert.deepEqual(nextRoundCricket(s).batter, 1);
});

test('batter scores their own number, same number is out, target is first score plus 1', () => {
  let s = balls(batFirst(), [[4, 1], [6, 2], [3, 3]]);
  assert.equal(s.innings[0].runs, 10);
  assert.equal(s.innings[0].out, true);
  assert.equal(s.target, 11);
  assert.equal(s.innings[1].batter, 1);
  assert.equal(runsNeeded(s), 11);
});

test('the chaser wins as soon as they reach the target exactly', () => {
  let s = balls(batFirst(), [[4, 1], [6, 2], [3, 3]]); // 10, target 11
  s = balls(s, [[1, 5], [2, 6]]); // player 1 bats: 5 + 6 = 11
  assert.equal(s.phase, 'over');
  assert.deepEqual(s.result, { winner: 1, how: 'chased', margin: null });
  assert.throws(() => playBall(s, 1, 2));
});

test('the chaser also wins when one ball takes them past the target', () => {
  let s = balls(batFirst(), [[4, 1], [3, 3]]); // 4, target 5
  s = balls(s, [[1, 10]]);
  assert.equal(s.result.winner, 1);
  assert.equal(s.innings[1].runs, 10);
});

test('out exactly one run short of the target is a tie', () => {
  let s = balls(batFirst(), [[4, 1], [6, 2], [3, 3]]); // 10, target 11
  s = balls(s, [[1, 4], [2, 6], [7, 7]]); // 4 + 6 = 10, then out
  assert.equal(s.phase, 'over');
  assert.deepEqual(s.result, { winner: null, how: 'tie', margin: 0 });
});

test('out earlier: the side that batted first wins by the runs short', () => {
  let s = balls(batFirst(), [[4, 1], [6, 2], [3, 3]]); // 10, target 11
  s = balls(s, [[1, 3], [5, 5]]); // 3 then out
  assert.deepEqual(s.result, { winner: 0, how: 'defended', margin: 7 });
});

test('out on the first ball of the match: 0 runs, target 1', () => {
  let s = balls(batFirst(), [[5, 5]]);
  assert.equal(s.target, 1);
  s = balls(s, [[2, 2]]); // the chaser is out for 0: one short of 1 is a tie
  assert.equal(s.result.how, 'tie');
});

test('a fist (0) or 11 is no number in cricket', () => {
  assert.throws(() => playBall(batFirst(), 0, 3));
  assert.throws(() => playBall(batFirst(), 3, 11));
  assert.throws(() => playBall(batFirst(), 2.5, 3));
});

function innings(rng, batterOf) {
  let s = batFirst();
  while (s.innings.length === 1) s = playBall(s, batterOf(rng), pick(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
  return s.innings[0].runs;
}

test('random bowler, 10,000 innings: always 10 averages about 90', () => {
  const rng = seeded(7);
  let sum = 0;
  for (let i = 0; i < 10000; i++) sum += innings(rng, () => 10);
  const avg = sum / 10000;
  assert.ok(Math.abs(avg - 90) < 3, `average ${avg}`);
});

test('random bowler, 10,000 innings: random numbers average about 49.5', () => {
  const rng = seeded(8);
  let sum = 0;
  for (let i = 0; i < 10000; i++) sum += innings(rng, (r) => pick(r, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
  const avg = sum / 10000;
  assert.ok(Math.abs(avg - 49.5) < 2, `average ${avg}`);
});

const ALL = {
  swg: [
    ['snake', 'snake', 0], ['snake', 'water', 1], ['snake', 'gun', -1],
    ['water', 'snake', -1], ['water', 'water', 0], ['water', 'gun', 1],
    ['gun', 'snake', 1], ['gun', 'water', -1], ['gun', 'gun', 0],
  ],
  sps: [
    ['stone', 'stone', 0], ['stone', 'paper', -1], ['stone', 'scissors', 1],
    ['paper', 'stone', 1], ['paper', 'paper', 0], ['paper', 'scissors', -1],
    ['scissors', 'stone', -1], ['scissors', 'paper', 1], ['scissors', 'scissors', 0],
  ],
};

for (const game of ['swg', 'sps']) {
  test(`${game}: all 9 pairs`, () => {
    for (const [a, b, o] of ALL[game]) assert.equal(outcome(game, a, b), o, `${a} vs ${b}`);
    assert.throws(() => outcome(game, 'rock', THREE_SIGN_GAMES[game].signs[0]));
  });

  test(`${game}: first to 3 ends at 3, draws score nothing`, () => {
    const [x, y] = ALL[game].find((r) => r[2] === 1); // x beats y
    let s = createThreeSign(game, 3);
    s = playThreeSign(s, x, x);
    assert.deepEqual(s.score, [0, 0]);
    s = playThreeSign(s, x, y);
    s = playThreeSign(s, y, x);
    s = playThreeSign(s, x, y);
    assert.equal(s.winner, null);
    s = playThreeSign(s, x, y);
    assert.deepEqual(s.score, [3, 1]);
    assert.equal(s.winner, 0);
    assert.throws(() => playThreeSign(s, x, y));
  });
}

test('first to must be 3, 5 or 10', () => {
  assert.throws(() => createThreeSign('swg', 4));
  assert.equal(createThreeSign('sps', 10).firstTo, 10);
});
