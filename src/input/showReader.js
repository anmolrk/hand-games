// Reading one move from the camera's looks, after "show". Pure, so the tests can feed it looks.
//
// The vote decides the move (handModel.js). It gives up only after 4 seconds AND at least 20 looks,
// both counted from the first real look after "show": while the camera or the model is still
// starting, or on a slow laptop, no time is lost.
import { moveChances, thumbHint, voteFor } from './handModel.js';

export const GIVE_UP_MS = 4000;
export const GIVE_UP_LOOKS = 20;

export const SAY_WHY = {
  nohand: 'I can\'t see a hand. Hold it up in the picture and show again.',
  spread: 'Is your thumb out or folded? Spread it away from your fingers for 5, or fold it over your palm for 4.',
  unsure: 'I could not read your hand for sure. Show it again, a little closer.',
};

export function createShowReader(game) {
  let vote = voteFor(game);
  let first = null; // time of the first look after "show"
  let looks = 0;
  let lastHand = false;
  let lastHint = null;
  return {
    /** A new "show": count from zero. */
    start() { vote = voteFor(game); first = null; looks = 0; lastHand = false; lastHint = null; },
    /**
     * One look: { hand, at }. Returns { move } when the vote counts a move, { giveUp: why } when it
     * gives up (why: nohand | spread | unsure), else {}.
     */
    push({ hand, at }) {
      if (first === null) first = at;
      looks += 1;
      const pts = hand ? (hand.world?.length === 21 ? hand.world : hand.image) : null;
      const chances = pts ? moveChances(game, pts) : null;
      lastHand = !!hand;
      lastHint = game === 'cricket' ? thumbHint(chances) : null;
      const r = vote.push(chances, hand ? hand.image[0] : null);
      if (r.steady !== null) return { move: r.steady };
      if (at - first >= GIVE_UP_MS && looks >= GIVE_UP_LOOKS) return { giveUp: !lastHand ? 'nohand' : lastHint === 'spread' ? 'spread' : 'unsure' };
      return {};
    },
  };
}

/** What a look shows right now, for the number on the picture: { value, sure } (value null: none). */
export function createLiveReader(game) {
  const vote = voteFor(game);
  return {
    push({ hand }) {
      const pts = hand ? (hand.world?.length === 21 ? hand.world : hand.image) : null;
      const r = vote.push(pts ? moveChances(game, pts) : null);
      return { value: r.value, sure: r.sure };
    },
  };
}
