// The short setup, once per visit, after the camera starts: "Show me an open hand", a tick, "Now a
// fist", a tick, and the game starts. It shows the visitor where their hand works in the picture,
// and the model's first looks are done before anything counts. Skip is always there.
import { moveChances, voteFor } from './handModel.js';

export const SETUP_KEY = 'hand-games:setup'; // sessionStorage: done or skipped in this visit
export const TICK_MS = 650;

export const setupDone = () => { try { return sessionStorage.getItem(SETUP_KEY) === '1'; } catch { return false; } };
export const markSetupDone = () => { try { sessionStorage.setItem(SETUP_KEY, '1'); } catch { /* private mode */ } };

/** Pure: push(hand) → 'open' | 'fist' when that step was just seen, else null. */
export function createSetup() {
  let step = 'open';
  let vote = voteFor('sps');
  return {
    get step() { return step; },
    push(hand) {
      if (step === 'done') return null;
      const pts = hand ? (hand.world?.length === 21 ? hand.world : hand.image) : null;
      const r = vote.push(pts ? moveChances('sps', pts) : null, hand ? hand.image[0] : null);
      const want = step === 'open' ? 'paper' : 'stone';
      if (r.steady !== want) return null;
      const seen = step;
      step = step === 'open' ? 'fist' : 'done';
      vote = voteFor('sps');
      return seen;
    },
  };
}
