// The match record: one row per finished match, the same shape the backend will save in stage 2.
// Everything else can be calculated again from the moves with the rules, so a record is replayed
// before it is trusted (replayRecord), and an impossible one is refused.
//
//   { id, v, day, game, rule, input, opponent, model, p1, p2, result }
//
// rule: first to 3, 5 or 10 in the three-sign games; 1 (innings each, one wicket) in cricket.
// p1, p2: one character per move.
//   numbers 1 to 9, and A for ten
//   Snake Water Gun: S W G      Stone Paper Scissors: R (stone, or rock) P S
//   cricket also has the toss call (O odd, E even, in the caller's string first) and the toss
//   winner's choice (B bat, F field, right after the winner's toss number). Then every ball in order.
// result: 'p1' | 'p2' | 'tie'

import { callToss, chooseRole, createCricket, playBall, playToss, MAX_BALLS } from './cricket.js';
import { createThreeSign, FIRST_TO, gameDef, playThreeSign } from './threeSign.js';

export const RECORD_VERSION = 1;
export const GAMES = ['cricket', 'swg', 'sps'];
export const INPUTS = ['show', 'say', 'tap'];
export const OPPONENTS = ['computer', 'friend'];
const MAX_MOVES = 2 * MAX_BALLS + 3;

export const numChar = (n) => (n === 10 ? 'A' : String(n));
export const charNum = (c) => (c === 'A' ? 10 : /^[1-9]$/.test(c) ? Number(c) : null);

/** A random id for one match: 128 bits as 22 base64url characters. It links nothing else. */
export function newMatchId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Today as YYYY-MM-DD in UTC: only the day, never the time. */
export const dayOf = (date = new Date()) => date.toISOString().slice(0, 10);

const resultOf = (winner) => (winner === 0 ? 'p1' : winner === 1 ? 'p2' : 'tie');

/** Moves of both players as the two strings of a record. */
export function encodeMoves(state) {
  if (state.game === 'cricket') {
    if (state.phase !== 'over') throw new Error('The match is not finished');
    const s = ['', ''];
    s[state.caller] += state.call === 'odd' ? 'O' : 'E';
    for (const p of [0, 1]) {
      s[p] += numChar(state.toss[p]);
      if (state.tossWinner === p) s[p] += state.choice === 'bat' ? 'B' : 'F';
    }
    for (const inn of state.innings) {
      for (const b of inn.balls) {
        const [n0, n1] = inn.batter === 0 ? [b.bat, b.bowl] : [b.bowl, b.bat];
        s[0] += numChar(n0);
        s[1] += numChar(n1);
      }
    }
    return s;
  }
  if (state.winner === null) throw new Error('The match is not finished');
  const { chars } = gameDef(state.game);
  return [0, 1].map((p) => state.rounds.map((r) => chars[r.moves[p]]).join(''));
}

/** The result of a finished match: 'p1', 'p2' or 'tie'. */
export const resultOfState = (state) => resultOf(state.game === 'cricket' ? state.result.winner : state.winner);

export function makeRecord(state, { id, day = dayOf(), input = 'tap', opponent = 'computer', model = 'm0' }) {
  const [p1, p2] = encodeMoves(state);
  return {
    id,
    v: RECORD_VERSION,
    day,
    game: state.game,
    rule: state.game === 'cricket' ? 1 : state.firstTo,
    input,
    opponent,
    model,
    p1,
    p2,
    result: resultOfState(state),
  };
}

function replayCricket(p1, p2) {
  let s;
  let i = 0;
  let j = 0;
  if (p1[0] === 'O' || p1[0] === 'E') {
    s = callToss(createCricket({ caller: 0 }), p1[0] === 'O' ? 'odd' : 'even');
    i = 1;
  } else if (p2[0] === 'O' || p2[0] === 'E') {
    s = callToss(createCricket({ caller: 1 }), p2[0] === 'O' ? 'odd' : 'even');
    j = 1;
  } else throw new Error('No toss call');
  const t0 = charNum(p1[i++]);
  const t1 = charNum(p2[j++]);
  if (t0 === null || t1 === null) throw new Error('Bad toss number');
  s = playToss(s, t0, t1);
  const winnerStr = s.tossWinner === 0 ? p1 : p2;
  const k = s.tossWinner === 0 ? i++ : j++;
  const c = winnerStr[k];
  if (c !== 'B' && c !== 'F') throw new Error('No toss choice');
  s = chooseRole(s, c === 'B' ? 'bat' : 'bowl');
  const a = p1.slice(i);
  const b = p2.slice(j);
  if (a.length !== b.length) throw new Error('Both players need the same number of balls');
  for (let x = 0; x < a.length; x++) {
    if (s.phase === 'over') throw new Error('Balls after the end of the match');
    const n0 = charNum(a[x]);
    const n1 = charNum(b[x]);
    if (n0 === null || n1 === null) throw new Error('Bad ball');
    s = playBall(s, n0, n1);
  }
  if (s.phase !== 'over') throw new Error('The match is not finished');
  return s;
}

function replayThreeSign(game, firstTo, p1, p2) {
  const { chars, signs } = gameDef(game);
  const back = Object.fromEntries(signs.map((sg) => [chars[sg], sg]));
  if (p1.length !== p2.length) throw new Error('Both players need the same number of moves');
  let s = createThreeSign(game, firstTo);
  for (let x = 0; x < p1.length; x++) {
    if (s.winner !== null) throw new Error('Moves after the end of the match');
    const a = back[p1[x]];
    const b = back[p2[x]];
    if (!a || !b) throw new Error('Bad sign');
    s = playThreeSign(s, a, b);
  }
  if (s.winner === null) throw new Error('The match is not finished');
  return s;
}

/**
 * Replays a record with the rules and checks every field. Returns the final state.
 * Throws on anything impossible: an unknown field value, bad moves, a match that isn't
 * finished or goes on after its end, a result that doesn't follow from the moves, or one too long.
 */
export function replayRecord(r) {
  if (!r || typeof r !== 'object') throw new Error('Not a record');
  if (r.v !== RECORD_VERSION) throw new Error('Unknown version');
  if (!GAMES.includes(r.game)) throw new Error('Unknown game');
  if (!INPUTS.includes(r.input)) throw new Error('Unknown input');
  if (!OPPONENTS.includes(r.opponent)) throw new Error('Unknown opponent');
  if (typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(r.id)) throw new Error('Bad id');
  if (typeof r.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) throw new Error('Bad day');
  if (typeof r.model !== 'string' || !/^[a-z0-9.-]{1,16}$/.test(r.model)) throw new Error('Bad model version');
  if (typeof r.p1 !== 'string' || typeof r.p2 !== 'string') throw new Error('Bad moves');
  if (r.p1.length > MAX_MOVES || r.p2.length > MAX_MOVES) throw new Error('Too long');
  let s;
  if (r.game === 'cricket') {
    if (r.rule !== 1) throw new Error('Bad rule');
    s = replayCricket(r.p1, r.p2);
  } else {
    if (!FIRST_TO.includes(r.rule)) throw new Error('Bad rule');
    s = replayThreeSign(r.game, r.rule, r.p1, r.p2);
  }
  if (resultOfState(s) !== r.result) throw new Error('The result does not follow from the moves');
  return s;
}
