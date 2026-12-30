// Runs one round from start to finish with the reducer, for any opponent:
//   1. the opponent seals            (with the computer: before your move can be given)
//   2. your move arrives and is sealed on this device
//   3. both open, both openings are checked against their seals
// getMove() is a promise for your move (tap, voice or hand). It is asked for only after step 1.

import { newRound, roundReducer, canTakeMove } from './machine.js';
import { sealMove, checkSeal } from '../seal/seal.js';

export async function playRound({ game, round, kind, options, opponent, situation, history, toMove, getMove, onState = () => {} }) {
  let s = newRound({ index: round, kind, options, opponentFirst: opponent.kind === 'computer' });
  const step = (e) => { s = roundReducer(s, e); onState(s); return s; };
  onState(s);

  const opponentHash = await opponent.seal({ round, situation, history, toMove });
  step({ type: 'seal', side: 1, hash: opponentHash });

  if (!canTakeMove(s)) throw new Error('Your move can not be taken yet');
  const move = await getMove();
  if (!options.includes(move)) throw new Error('Not a move in this round');
  const mine = await sealMove({ room: 'local', game, round, player: 0, move });
  step({ type: 'seal', side: 0, hash: mine.hash });
  if (s.phase !== 'sealed') throw new Error('Both seals are needed');

  const theirs = await opponent.open();
  step({ type: 'open', side: 1, opening: theirs.opening });
  step({ type: 'open', side: 0, opening: mine.opening });

  const expect = (player) => ({ room: 'local', game, round, player });
  const ok = [
    await checkSeal(s.seals[0], s.openings[0], expect(0)),
    (await checkSeal(s.seals[1], s.openings[1], expect(1))) && options.includes(s.openings[1].move),
  ];
  step({ type: 'checked', ok });
  return { state: s, seals: [mine, { hash: opponentHash, opening: theirs.opening }], forecast: theirs.forecast, chances: theirs.chances, trust: theirs.trust };
}
