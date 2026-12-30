// What a spoken answer means, in each game. Pure: text in, move out.
// It understands one to ten, snake water gun, stone (or rock) paper scissors, in English and in Hindi
// (Devanagari as the browser writes it, and the usual Latin spellings), digits, and the usual
// mishearings: "to" and "too" for two, "for" for four, "ate" for eight.
// If it heard two different moves, or none, the answer is null: ask again, never guess.

const EN_NUMBERS = {
  1: ['one', 'won', 'wan', 'juan', 'first'],
  2: ['two', 'to', 'too', 'tu', 'tew', 'second'],
  3: ['three', 'tree', 'free', 'thee', 'third'],
  4: ['four', 'for', 'fore', 'fourth', 'faar'],
  5: ['five', 'fife', 'hive', 'fifth'],
  6: ['six', 'sicks', 'sex', 'sixth', 'sax'],
  7: ['seven', 'sevan', 'seventh'],
  8: ['eight', 'ate', 'eighth', 'ait'],
  9: ['nine', 'nein', 'ninth', 'nain'],
  10: ['ten', 'tin', 'tenth', 'then'],
};
const HI_NUMBERS = {
  1: ['ek', 'एक', 'ik'],
  2: ['do', 'doh', 'dho', 'दो'],
  3: ['teen', 'tin', 'theen', 'तीन'],
  4: ['char', 'chaar', 'chár', 'चार'],
  5: ['paanch', 'panch', 'paach', 'पांच', 'पाँच'],
  6: ['chhe', 'chhah', 'che', 'chhai', 'chah', 'छह', 'छः', 'छे', 'छै'],
  7: ['saat', 'sat', 'सात'],
  8: ['aath', 'aat', 'आठ'],
  9: ['nau', 'now', 'naw', 'नौ', 'नो'],
  10: ['das', 'dus', 'dass', 'दस'],
};
const SIGNS = {
  swg: {
    snake: { en: ['snake', 'snakes', 'sneak', 'snack', 'snek'], hi: ['saanp', 'sanp', 'saap', 'saamp', 'सांप', 'साँप', 'सॉंप', 'सांफ', 'सर्प'] },
    water: { en: ['water', 'waters', 'wata', 'warter', 'wotter'], hi: ['paani', 'pani', 'paanee', 'पानी'] },
    gun: { en: ['gun', 'guns', 'gan', 'gum'], hi: ['bandook', 'banduk', 'bandooq', 'bandook', 'बंदूक', 'बन्दूक', 'बंदूक़'] },
  },
  sps: {
    stone: { en: ['stone', 'stones', 'rock', 'rocks', 'stoned'], hi: ['patthar', 'pathar', 'pathhar', 'पत्थर', 'पथर'] },
    paper: { en: ['paper', 'papers', 'pepper', 'paypa'], hi: ['kaagaz', 'kagaz', 'kagaj', 'kaagaj', 'kaghaz', 'कागज', 'कागज़', 'काग़ज़', 'कागद'] },
    scissors: { en: ['scissors', 'scissor', 'sizzors', 'scissor', 'caesars'], hi: ['kainchi', 'kenchi', 'kaichi', 'kainchee', 'कैंची', 'कैची', 'केंची'] },
  },
};
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/** Lower case, Devanagari digits as 0-9, punctuation removed; split into words. */
export function words(text) {
  return String(text)
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
    .replace(/[.,!?;:"'()[\]{}।॥\-–—]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function table(game, lang) {
  const map = new Map();
  const put = (word, move) => { if (!map.has(word)) map.set(word, move); };
  if (game === 'cricket') {
    // Hindi mode: Hindi first ("tin" is teen there), and English numbers too, many people mix them.
    // English mode: English only, so words like "now" or "do" are never taken as a number.
    const order = lang === 'hi' ? [HI_NUMBERS, EN_NUMBERS] : [EN_NUMBERS];
    for (const t of order) for (const [n, ws] of Object.entries(t)) for (const w of ws) put(w, Number(n));
  } else {
    for (const [sign, by] of Object.entries(SIGNS[game])) {
      for (const w of lang === 'hi' ? [...by.hi, ...by.en] : by.en) put(w, sign);
    }
  }
  return map;
}
const TABLES = {};
const tableFor = (game, lang) => (TABLES[`${game}:${lang}`] ||= table(game, lang));

/**
 * The move in a spoken answer.
 * Returns { move, heard, reason }: move is the move or null; heard is every move it recognised, in
 * order; reason is null, 'none' (nothing it knows) or 'many' (two different moves).
 */
export function parseSpoken(text, game, lang = 'en') {
  const t = tableFor(game, lang);
  const heard = [];
  for (const w of words(text)) {
    if (game === 'cricket' && /^\d+$/.test(w)) {
      const n = Number(w);
      if (n >= 1 && n <= 10) heard.push(n);
      else heard.push(`?${w}`); // a number out of range is something it heard, but no move
      continue;
    }
    if (t.has(w)) heard.push(t.get(w));
  }
  const distinct = [...new Set(heard)];
  if (distinct.length === 0) return { move: null, heard, reason: 'none' };
  if (distinct.length > 1) return { move: null, heard, reason: 'many' };
  if (typeof distinct[0] === 'string' && distinct[0].startsWith('?')) return { move: null, heard, reason: 'none' };
  return { move: distinct[0], heard, reason: null };
}

/**
 * The browser gives several guesses for one answer (alternatives). Use the first that gives a
 * move; if the guesses disagree on the move, ask again.
 */
export function parseAlternatives(texts, game, lang = 'en') {
  const results = texts.map((t) => parseSpoken(t, game, lang));
  const moves = [...new Set(results.filter((r) => r.move !== null).map((r) => r.move))];
  const first = results.find((r) => r.move !== null);
  if (!first) return { move: null, heard: results[0]?.heard ?? [], reason: results.some((r) => r.reason === 'many') ? 'many' : 'none', text: texts[0] ?? '' };
  // the top guess decides; lower guesses that disagree only matter when the top one had nothing
  if (results[0].move === null && moves.length > 1) return { move: null, heard: results[0].heard, reason: 'many', text: texts[0] };
  return { ...first, text: texts[results.indexOf(first)] };
}

export const LANGS = { en: 'en-IN', hi: 'hi-IN' };
