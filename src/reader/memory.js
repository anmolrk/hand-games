// What the computer learned stays on this device only: localStorage, one key per game.
// It never leaves the device. Everything works without storage (private windows, blocked storage):
// then the computer simply starts from zero each time.

import { createBrain, BRAIN_KEYS } from './computer.js';

const PREFIX = 'hand-games:readers:';
// which reader sets each game uses
export const GAME_KEYS = { cricket: ['bat', 'bowl'], swg: ['swg'], sps: ['sps'] };

function store() {
  try {
    const s = globalThis.localStorage;
    const probe = `${PREFIX}probe`;
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** The saved brain (all games), or a new one. Broken entries start from zero. */
export function loadBrain(storage = store()) {
  const saved = {};
  if (storage) {
    for (const key of Object.keys(BRAIN_KEYS)) {
      try {
        const raw = storage.getItem(PREFIX + key);
        if (raw) saved[key] = JSON.parse(raw);
      } catch {
        /* a broken entry: that part starts from zero */
      }
    }
  }
  return createBrain(saved);
}

/** Save the reader sets of one game. Returns false if storage isn't there or is full. */
export function saveGame(brain, game, storage = store()) {
  if (!storage) return false;
  try {
    for (const key of GAME_KEYS[game]) storage.setItem(PREFIX + key, JSON.stringify(brain[key]));
    return true;
  } catch {
    return false;
  }
}

/** Forget me: remove everything the computer learned about you on this device. */
export function forgetAll(storage = store()) {
  if (!storage) return;
  for (const key of Object.keys(BRAIN_KEYS)) {
    try { storage.removeItem(PREFIX + key); } catch { /* nothing to remove */ }
  }
}

/** Has it learned anything about you in this game? */
export const knowsYou = (brain, game) => GAME_KEYS[game].some((k) => brain[k].seen > 0);
