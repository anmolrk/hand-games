// Opponents. Each one delivers a seal first and an opening later, nothing else:
//   seal(round)  → hash        the move is fixed from now on
//   open()       → opening     { room, game, round, player, move, nonce }, only after both seals
// The computer also gives its forecast, but only together with the opening.
// Stage 2 adds a friend opponent with the same two steps, through the room.

import { sealMove } from '../seal/seal.js';
import { think } from '../reader/computer.js';

/**
 * The computer. getBrain() returns what it knows now; situation and history describe FINISHED
 * rounds only. toMove(index) turns its chosen index into a move (a sign name or a number).
 */
export function computerOpponent({ game, getBrain, rng = Math.random, prior = null }) {
  let sealed = null;
  let plan = null;
  return {
    kind: 'computer',
    async seal({ round, situation, history, toMove }) {
      if (sealed) throw new Error('Already sealed this round');
      plan = think(getBrain(), situation, history, { rng, prior });
      sealed = await sealMove({ room: 'local', game, round, player: 1, move: toMove(plan.move) });
      return sealed.hash;
    },
    async open() {
      if (!sealed) throw new Error('Nothing sealed');
      const out = { opening: sealed.opening, forecast: plan.forecast, chances: plan.chances, trust: plan.trust };
      sealed = null;
      plan = null;
      return out;
    },
  };
}
