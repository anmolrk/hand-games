// Hand Cricket. Pure functions, no React or DOM. Every step returns a new state.
// Players are 0 and 1. Against the computer, the visitor is 0 and always calls the toss.
//
// Toss: the caller says odd or even, both show 1 to 10, the sum decides. The winner bats or bowls.
// Each ball both show 1 to 10. Same number: out. Otherwise the batter scores their own number.
// One wicket each. The target is the first score plus 1, and the chaser wins as soon as they reach it.
// Out exactly one run short of the target is a tie. (The old Python version asked for one run more,
// and could end without any winner.)

export const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// a guard against endless innings in saved matches; a real innings never comes near it
export const MAX_BALLS = 1000;

export const isNumber = (n) => Number.isInteger(n) && n >= 1 && n <= 10;

export function createCricket({ caller = 0 } = {}) {
  return {
    game: 'cricket',
    phase: 'call', // call → toss → choose → innings → over
    caller,
    call: null, // 'odd' | 'even'
    toss: null, // [n0, n1]
    tossWinner: null,
    choice: null, // the toss winner's choice: 'bat' | 'bowl'
    innings: [], // [{ batter, runs, balls: [{ bat, bowl, out }], out }]
    target: null,
    result: null, // { winner: 0 | 1 | null, how: 'chased' | 'defended' | 'tie', margin }
  };
}

export function callToss(state, call) {
  if (state.phase !== 'call') throw new Error('Not the time to call');
  if (call !== 'odd' && call !== 'even') throw new Error('Call odd or even');
  return { ...state, phase: 'toss', call };
}

export function playToss(state, n0, n1) {
  if (state.phase !== 'toss') throw new Error('Not the time for the toss');
  if (!isNumber(n0) || !isNumber(n1)) throw new Error('Show 1 to 10');
  const odd = (n0 + n1) % 2 === 1;
  const callerWins = (state.call === 'odd') === odd;
  const tossWinner = callerWins ? state.caller : 1 - state.caller;
  return { ...state, phase: 'choose', toss: [n0, n1], tossWinner };
}

export function chooseRole(state, choice) {
  if (state.phase !== 'choose') throw new Error('Not the time to choose');
  if (choice !== 'bat' && choice !== 'bowl') throw new Error('Choose bat or bowl');
  const batter = choice === 'bat' ? state.tossWinner : 1 - state.tossWinner;
  return { ...state, phase: 'innings', choice, innings: [{ batter, runs: 0, balls: [], out: false }] };
}

/** The innings being played, or null. */
export const currentInnings = (state) => (state.phase === 'innings' ? state.innings[state.innings.length - 1] : null);

/** What the next round asks of both players, or null when a choice (or nothing) is due. */
export function nextRoundCricket(state) {
  if (state.phase === 'toss') return { kind: 'toss', options: NUMBERS, round: 0 };
  const inn = currentInnings(state);
  if (!inn) return null;
  const balls = state.innings.reduce((s, i) => s + i.balls.length, 0);
  return { kind: 'ball', options: NUMBERS, round: 1 + balls, batter: inn.batter, bowler: 1 - inn.batter, innings: state.innings.length };
}

/** One ball. n0 and n1 are what players 0 and 1 showed, whoever bats. */
export function playBall(state, n0, n1) {
  const inn = currentInnings(state);
  if (!inn) throw new Error('No innings is being played');
  if (!isNumber(n0) || !isNumber(n1)) throw new Error('Show 1 to 10');
  const bat = inn.batter === 0 ? n0 : n1;
  const bowl = inn.batter === 0 ? n1 : n0;
  const out = bat === bowl;
  const runs = out ? inn.runs : inn.runs + bat;
  const next = { ...inn, runs, out, balls: [...inn.balls, { bat, bowl, out }] };
  if (next.balls.length > MAX_BALLS) throw new Error('Too many balls');
  const innings = [...state.innings.slice(0, -1), next];
  const second = state.innings.length === 2;

  if (!second) {
    if (!out) return { ...state, innings };
    // first innings over: the other side chases first score + 1
    return {
      ...state,
      innings: [...innings, { batter: 1 - inn.batter, runs: 0, balls: [], out: false }],
      target: runs + 1,
    };
  }
  const chaser = inn.batter;
  if (runs >= state.target) {
    return { ...state, innings, phase: 'over', result: { winner: chaser, how: 'chased', margin: null } };
  }
  if (!out) return { ...state, innings };
  if (runs === state.target - 1) return { ...state, innings, phase: 'over', result: { winner: null, how: 'tie', margin: 0 } };
  return { ...state, innings, phase: 'over', result: { winner: 1 - chaser, how: 'defended', margin: state.target - 1 - runs } };
}

/** Runs the chaser still needs, or null before the chase. */
export function runsNeeded(state) {
  if (state.target === null || state.innings.length < 2) return null;
  return Math.max(0, state.target - state.innings[1].runs);
}
