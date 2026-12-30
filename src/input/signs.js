// Each game looks only for its own signs, so the same hand can mean different things.
//
// Hand Cricket, one hand:
//   1 2 3 4   that many fingers, any of them, without the thumb
//   5         the whole open hand: four fingers and the thumb
//   6         only the thumb
//   7 8 9     the thumb and any 1, 2 or 3 other fingers
//   10        a closed fist ("mutti"); counted only after "show", when it is held still (steady.js)
// Snake Water Gun: V sign (index and middle) = snake, flat open hand = water, thumb and index = gun
// Stone Paper Scissors: fist = stone, flat open hand = paper, V sign = scissors
// Anything else, or a finger that is not sure, is null: ask again, never guess.

import { fourFingers } from './fingers.js';

export function cricketNumber(hand) {
  if (!hand || hand.thumb === null) return null;
  const n = fourFingers(hand);
  if (n === null) return null;
  if (!hand.thumb) return n === 0 ? 10 : n;
  if (n === 4) return 5;
  return 6 + n;
}

const only = (hand, outs) => ['index', 'middle', 'ring', 'pinky'].every((f) => hand[f] === outs.includes(f));

export function swgSign(hand) {
  if (!hand) return null;
  if (only(hand, ['index', 'middle', 'ring', 'pinky'])) return 'water';
  if (only(hand, ['index', 'middle']) && hand.thumb !== true) return 'snake';
  if (only(hand, ['index']) && hand.thumb === true) return 'gun';
  return null;
}

export function spsSign(hand) {
  if (!hand) return null;
  if (only(hand, []) && hand.thumb !== true) return 'stone';
  if (only(hand, ['index', 'middle', 'ring', 'pinky'])) return 'paper';
  if (only(hand, ['index', 'middle'])) return 'scissors';
  return null;
}

export const SIGN_READERS = { cricket: cricketNumber, swg: swgSign, sps: spsSign };

/** The move a hand shows in a game, or null. */
export const readSign = (game, hand) => SIGN_READERS[game](hand);
