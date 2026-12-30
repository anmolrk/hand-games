// The three games: titles, moves, keys and words, for the page.
import { NUMBERS } from '../rules/cricket.js';
import { THREE_SIGN_GAMES } from '../rules/threeSign.js';

export const CATALOG = {
  cricket: {
    id: 'cricket',
    title: 'Hand Cricket',
    short: 'Cricket',
    options: NUMBERS,
    // keys 1 to 9, and 0 for ten
    keys: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 0: 10 },
    keyOf: (n) => (n === 10 ? '0' : String(n)),
    label: (n) => String(n),
    toIndex: (n) => n - 1,
    fromIndex: (i) => i + 1,
  },
  swg: {
    id: 'swg',
    title: 'Snake Water Gun',
    short: 'Snake Water Gun',
    options: THREE_SIGN_GAMES.swg.signs,
    keys: { s: 'snake', w: 'water', g: 'gun' },
    keyOf: (s) => s[0].toUpperCase(),
    label: (s) => s[0].toUpperCase() + s.slice(1),
    toIndex: (s) => THREE_SIGN_GAMES.swg.signs.indexOf(s),
    fromIndex: (i) => THREE_SIGN_GAMES.swg.signs[i],
    lines: { snake: 'The snake drinks the water.', water: 'The water drowns the gun.', gun: 'The gun shoots the snake.' },
  },
  sps: {
    id: 'sps',
    title: 'Stone Paper Scissors',
    short: 'Stone Paper Scissors',
    options: THREE_SIGN_GAMES.sps.signs,
    keys: { 1: 'stone', 2: 'paper', 3: 'scissors' },
    keyOf: (s) => String(THREE_SIGN_GAMES.sps.signs.indexOf(s) + 1),
    label: (s) => s[0].toUpperCase() + s.slice(1),
    toIndex: (s) => THREE_SIGN_GAMES.sps.signs.indexOf(s),
    fromIndex: (i) => THREE_SIGN_GAMES.sps.signs[i],
    lines: { stone: 'Stone breaks scissors.', scissors: 'Scissors cut paper.', paper: 'Paper wraps stone.' },
  },
};

export const GAME_IDS = ['cricket', 'swg', 'sps'];
