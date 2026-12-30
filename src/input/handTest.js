// The hand test (local only, ?debug on the dev server): it asks for every cricket number 1 to 10, three
// times with each hand, reads each one the way the game does, and keeps the hand points so they can
// become test data (test/fixtures/hands/). Pure functions here; the page is HandTest.jsx.
//
// File format, version 1:
//   { v: 1, kind: 'hand-points', day: 'YYYY-MM-DD', trials: [trial] }
//   trial: { want: 1..10, hand: 'right' | 'left', got: 1..10 | null, frames: [frame] }
//   frame: { world: [[x, y, z] × 21], image: [[x, y, z] × 21], side: 'Left' | 'Right' | null }
// frames are the looks while the game was reading, in order. No pictures, no time of day.

import { moveChances, voteFor } from './handModel.js';
import { shuffle } from '../lib/random.js';

export const HAND_TEST_VERSION = 1;
export const REPEATS = 3;
export const HANDS = ['right', 'left'];
export const MAX_FRAMES = 60; // about 4 seconds of looks

/** The 60 prompts: for each hand, three rounds of 1 to 10, each round in a new order. */
export function makePlan(rng = Math.random) {
  const plan = [];
  for (const hand of HANDS) {
    for (let r = 0; r < REPEATS; r++) {
      for (const want of shuffle(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])) plan.push({ want, hand });
    }
  }
  return plan;
}

const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
/** A look from MediaPipe ({ world, image, side }) as a small frame for the file. */
export const toFrame = (hand) => ({
  world: hand.world.map((p) => [round(p.x, 5), round(p.y, 5), round(p.z, 5)]),
  image: hand.image.map((p) => [round(p.x, 4), round(p.y, 4), round(p.z, 4)]),
  side: hand.side ?? null,
});
const points = (arr) => arr.map(([x, y, z]) => ({ x, y, z }));

/** The chances of 1 to 10 for one frame, from the world points as in the game. */
export function frameChances(frame) {
  const pts = frame.world?.length === 21 ? frame.world : frame.image;
  return moveChances('cricket', points(pts));
}

/** The likeliest number of one frame, or null when none reaches 50%. */
export function readFrame(frame) {
  const [n, p] = Object.entries(frameChances(frame)).reduce((a, b) => (b[1] > a[1] ? b : a));
  return p >= 0.5 ? Number(n) : null;
}

/** The game's answer for a trial: its frames, in order, through the same vote. */
export function replayTrial(trial) {
  const s = voteFor('cricket');
  for (const f of trial.frames) {
    const r = s.push(frameChances(f), f.image ? { x: f.image[0][0], y: f.image[0][1] } : null);
    if (r.steady !== null) return r.steady;
  }
  return null;
}

/** right | wrong | unsure, for a trial's answer. */
export const verdict = (want, got) => (got === null ? 'unsure' : got === want ? 'right' : 'wrong');

/** Counts per hand and per number: { total, right, wrong, unsure, byHand, byNumber, mistakes }. */
export function summarize(trials) {
  const blank = () => ({ n: 0, right: 0, wrong: 0, unsure: 0 });
  const sum = { ...blank(), byHand: { right: blank(), left: blank() }, byNumber: {}, mistakes: [] };
  for (const t of trials) {
    const v = verdict(t.want, t.got);
    for (const c of [sum, sum.byHand[t.hand], (sum.byNumber[t.want] ??= blank())]) { c.n++; c[v]++; }
    if (v === 'wrong') sum.mistakes.push({ want: t.want, got: t.got, hand: t.hand });
  }
  return sum;
}

export function isHandFile(data) {
  return !!data && data.kind === 'hand-points' && data.v === HAND_TEST_VERSION && Array.isArray(data.trials) &&
    data.trials.every((t) => Number.isInteger(t.want) && t.want >= 1 && t.want <= 10 && HANDS.includes(t.hand) && Array.isArray(t.frames));
}
