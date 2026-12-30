// The choices around the balls, hands free: the toss call, bat or bowl, first to how many, and
// the next match. Each has a cricket sign for the camera, words for the voice (English and Hindi),
// and a key. Pure, for the tests.
import { moveChances, voteFor } from '../input/handModel.js';
import { words } from '../input/speech.js';

const SIGN_TEXT = { 1: '1 finger', 2: '2 fingers', 3: '3 fingers', 5: 'open hand', 6: 'thumbs up', 10: 'fist' };

export const CHOICES = {
  call: [
    { id: 'odd', sign: 1, key: '1', words: ['odd', 'ऑड', 'आड', 'visham', 'vishum', 'विषम'] },
    { id: 'even', sign: 2, key: '2', words: ['even', 'ईवन', 'इवन', 'sam', 'सम'] },
  ],
  choose: [
    { id: 'bat', sign: 1, key: '1', words: ['bat', 'batting', 'bat first', 'बैट', 'बैटिंग', 'ballebazi', 'ballebaazi', 'बल्लेबाजी', 'बल्लेबाज़ी'] },
    { id: 'bowl', sign: 2, key: '2', words: ['bowl', 'bowling', 'bowl first', 'ball', 'field', 'fielding', 'बॉल', 'बॉलिंग', 'बोलिंग', 'gendbazi', 'gendbaazi', 'गेंदबाजी', 'गेंदबाज़ी'] },
  ],
  setup: [
    { id: 3, sign: 3, key: '3', words: ['three', '3', 'teen', 'तीन'] },
    { id: 5, sign: 5, key: '5', words: ['five', '5', 'paanch', 'panch', 'पांच', 'पाँच'] },
    { id: 10, sign: 10, key: '0', words: ['ten', '10', 'das', 'दस'] },
  ],
  over: [
    { id: 'again', sign: 6, key: 'Enter', words: ['play again', 'again', 'once more', 'another', 'next', 'phir se', 'fir se', 'फिर से', 'phir', 'dobara', 'दोबारा', 'ek aur', 'एक और'] },
  ],
};

export const signText = (sign) => SIGN_TEXT[sign];

/** The choice in a spoken answer: { move: id | null, reason, text }. Two different choices: none. */
export function parseChoice(texts, stage) {
  const list = CHOICES[stage] || [];
  for (const text of texts) {
    const ws = words(text);
    const joined = ` ${ws.join(' ')} `;
    const found = new Set(list.filter((o) => o.words.some((w) => joined.includes(` ${w.toLowerCase()} `))).map((o) => o.id));
    if (found.size === 1) return { move: [...found][0], reason: null, heard: [...found], text };
    if (found.size > 1) return { move: null, reason: 'many', heard: [...found], text };
  }
  return { move: null, reason: 'none', heard: [], text: texts[0] ?? '' };
}

export const ARM_MS = 400; // the first looks of a new choice: what they show was held from before

/**
 * Reads a choice from the camera's looks. A sign that was already held when the choice appeared
 * (the last ball's number, say) counts only after the hand changed or went away.
 */
export function createChoiceReader(stage) {
  const list = CHOICES[stage] || [];
  let vote = voteFor('cricket');
  let t0 = null;
  let stale = null;
  let changed = 0; // looks in a row that showed something else
  return {
    push({ hand, at }) {
      if (t0 === null) t0 = at;
      const pts = hand ? (hand.world?.length === 21 ? hand.world : hand.image) : null;
      const r = vote.push(pts ? moveChances('cricket', pts) : null, hand ? hand.image[0] : null);
      const value = r.value ?? null;
      if (at - t0 < ARM_MS) { stale = r.steady ?? value; return null; }
      changed = stale !== null && value !== stale ? changed + 1 : 0;
      if (changed >= 3) stale = null; // the hand changed (for a few looks, not one unsure look)
      if (r.steady === null) return null;
      const steady = Number(r.steady);
      if (stale !== null && steady === Number(stale)) { vote = voteFor('cricket'); return null; }
      const pick = list.find((o) => o.sign === steady);
      vote = voteFor('cricket');
      return pick ? pick.id : null;
    },
  };
}
