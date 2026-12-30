// Snake Water Gun and Stone Paper Scissors: "three signs, each beats one".
// Pure functions, no React or DOM. A match state is never changed in place: every step returns a new one.
// Players are 0 and 1. Against the computer, the visitor is 0.

export const THREE_SIGN_GAMES = {
  swg: {
    id: 'swg',
    title: 'Snake Water Gun',
    signs: ['snake', 'water', 'gun'],
    // the snake drinks the water, the water drowns the gun, the gun shoots the snake
    beats: { snake: 'water', water: 'gun', gun: 'snake' },
    chars: { snake: 'S', water: 'W', gun: 'G' },
  },
  sps: {
    id: 'sps',
    title: 'Stone Paper Scissors',
    signs: ['stone', 'paper', 'scissors'],
    // stone breaks scissors, scissors cut paper, paper wraps stone
    beats: { stone: 'scissors', scissors: 'paper', paper: 'stone' },
    chars: { stone: 'R', paper: 'P', scissors: 'S' },
  },
};

export const FIRST_TO = [3, 5, 10];

export function gameDef(game) {
  const def = THREE_SIGN_GAMES[game];
  if (!def) throw new Error(`Unknown game: ${game}`);
  return def;
}

/** 1 if a beats b, -1 if b beats a, 0 for the same sign. */
export function outcome(game, a, b) {
  const { beats, signs } = gameDef(game);
  if (!signs.includes(a) || !signs.includes(b)) throw new Error(`Not a sign in ${game}: ${a}, ${b}`);
  if (a === b) return 0;
  return beats[a] === b ? 1 : -1;
}

export function createThreeSign(game, firstTo) {
  gameDef(game);
  if (!FIRST_TO.includes(firstTo)) throw new Error(`First to must be one of ${FIRST_TO.join(', ')}`);
  return { game, firstTo, rounds: [], score: [0, 0], winner: null };
}

/** What the next round asks of both players, or null when the match is over. */
export function nextRoundThreeSign(state) {
  if (state.winner !== null) return null;
  return { kind: 'sign', options: gameDef(state.game).signs, round: state.rounds.length };
}

/** Play one round: a is player 0's sign, b is player 1's sign. */
export function playThreeSign(state, a, b) {
  if (state.winner !== null) throw new Error('The match is over');
  const o = outcome(state.game, a, b);
  const score = [...state.score];
  if (o === 1) score[0] += 1;
  if (o === -1) score[1] += 1;
  const winner = score[0] >= state.firstTo ? 0 : score[1] >= state.firstTo ? 1 : null;
  return { ...state, rounds: [...state.rounds, { moves: [a, b], outcome: o }], score, winner };
}
