// The sealed move: proof that the computer (or a friend) picked before seeing your move.
//
// seal = SHA-256 of one line: "hg1|room|game|round|player|move|nonce"
// The nonce is 32 random bytes (256 bits) from the browser's crypto. Without it, anyone could try
// every possible move and find the one that fits the seal. With the round number and the room in it,
// an old seal can't be used again.
//
// Uses only the Web Crypto API (crypto.subtle and crypto.getRandomValues), also in Node for the tests.

const PREFIX = 'hg1';
const NONCE_BYTES = 32;

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function newNonce() {
  return hex(crypto.getRandomValues(new Uint8Array(NONCE_BYTES)));
}

/** The exact text that is hashed. Fields may not contain "|". */
export function sealText({ room, game, round, player, move, nonce }) {
  const parts = [PREFIX, room, game, round, player, move, nonce].map(String);
  if (parts.some((p) => p.includes('|'))) throw new Error('A seal field may not contain |');
  return parts.join('|');
}

export async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return hex(new Uint8Array(digest));
}

/**
 * Seal a move. Returns a frozen { hash, opening } pair: share the hash now, the opening after
 * both sides are sealed. opening = { room, game, round, player, move, nonce }.
 */
export async function sealMove({ room = 'local', game, round, player, move }, nonce = newNonce()) {
  if (typeof nonce !== 'string' || !/^[0-9a-f]{32,}$/.test(nonce)) throw new Error('The random text must be at least 128 bits of hex');
  const opening = Object.freeze({ room, game, round, player, move, nonce });
  const hash = await sha256(sealText(opening));
  return Object.freeze({ hash, opening });
}

/** Does this opening fit this seal? Also checks it belongs to the expected room, game, round and player. */
export async function checkSeal(hash, opening, expect = {}) {
  if (!opening || typeof hash !== 'string') return false;
  for (const k of ['room', 'game', 'round', 'player']) {
    if (k in expect && String(expect[k]) !== String(opening[k])) return false;
  }
  if (typeof opening.nonce !== 'string' || !/^[0-9a-f]{32,}$/.test(opening.nonce)) return false;
  try {
    return (await sha256(sealText(opening))) === hash;
  } catch {
    return false;
  }
}
