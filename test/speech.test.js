import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSpoken, parseAlternatives, words } from '../src/input/speech.js';

const move = (t, g, l) => parseSpoken(t, g, l).move;

test('one to ten in English, with the usual mishearings and digits', () => {
  const cases = {
    1: ['one', 'won', 'One.', '1'], 2: ['two', 'to', 'too', '2', 'Two!'], 3: ['three', 'tree', '3'],
    4: ['four', 'for', 'fore', '4'], 5: ['five', '5'], 6: ['six', '6'], 7: ['seven', '7'],
    8: ['eight', 'ate', '8'], 9: ['nine', '9'], 10: ['ten', '10', 'Ten.'],
  };
  for (const [n, list] of Object.entries(cases)) for (const t of list) assert.equal(move(t, 'cricket', 'en'), Number(n), t);
});

test('one to ten in Hindi: Devanagari, Latin spellings and Devanagari digits', () => {
  const cases = {
    1: ['एक', 'ek', '१'], 2: ['दो', 'do', '२'], 3: ['तीन', 'teen', 'tin'], 4: ['चार', 'char', 'chaar'],
    5: ['पांच', 'पाँच', 'paanch'], 6: ['छह', 'chhe', 'छः'], 7: ['सात', 'saat'], 8: ['आठ', 'aath'],
    9: ['नौ', 'nau'], 10: ['दस', 'das', '१०'],
  };
  for (const [n, list] of Object.entries(cases)) for (const t of list) assert.equal(move(t, 'cricket', 'hi'), Number(n), t);
  // English numbers still work in Hindi mode, many people mix them
  assert.equal(move('seven', 'cricket', 'hi'), 7);
  // "tin" is ten in English mode, teen in Hindi mode
  assert.equal(move('tin', 'cricket', 'en'), 10);
  assert.equal(move('tin', 'cricket', 'hi'), 3);
  // English mode hears English only: "now" and "do" are not numbers there
  assert.equal(move('now', 'cricket', 'en'), null);
  assert.equal(move('do it', 'cricket', 'en'), null);
});

test('a number in a sentence, and the same number twice, still count', () => {
  assert.equal(move('I will go with six', 'cricket'), 6);
  assert.equal(move('four, four', 'cricket'), 4);
  assert.equal(move('मैं पाँच', 'cricket', 'hi'), 5);
});

test('two different numbers, none, or a number out of range: ask again', () => {
  assert.deepEqual(parseSpoken('three four', 'cricket'), { move: null, heard: [3, 4], reason: 'many' });
  assert.equal(parseSpoken('hello', 'cricket').reason, 'none');
  assert.equal(parseSpoken('', 'cricket').reason, 'none');
  assert.equal(parseSpoken('eleven', 'cricket').reason, 'none');
  assert.equal(parseSpoken('12', 'cricket').reason, 'none');
  assert.equal(parseSpoken('0', 'cricket').reason, 'none');
});

test('Snake Water Gun in English and Hindi', () => {
  for (const [t, m] of [['snake', 'snake'], ['Snake!', 'snake'], ['water', 'water'], ['gun', 'gun'], ['guns', 'gun']]) assert.equal(move(t, 'swg', 'en'), m, t);
  for (const [t, m] of [['साँप', 'snake'], ['सांप', 'snake'], ['saanp', 'snake'], ['पानी', 'water'], ['paani', 'water'], ['बंदूक', 'gun'], ['bandook', 'gun']]) assert.equal(move(t, 'swg', 'hi'), m, t);
  assert.equal(parseSpoken('snake water', 'swg').reason, 'many');
});

test('Stone Paper Scissors in English and Hindi, rock is stone', () => {
  for (const [t, m] of [['stone', 'stone'], ['rock', 'stone'], ['paper', 'paper'], ['scissors', 'scissors'], ['scissor', 'scissors']]) assert.equal(move(t, 'sps', 'en'), m, t);
  for (const [t, m] of [['पत्थर', 'stone'], ['patthar', 'stone'], ['कागज़', 'paper'], ['kaagaz', 'paper'], ['कैंची', 'scissors'], ['kainchi', 'scissors']]) assert.equal(move(t, 'sps', 'hi'), m, t);
});

test('each game hears only its own words', () => {
  assert.equal(move('snake', 'sps'), null);
  assert.equal(move('stone', 'swg'), null);
  assert.equal(move('five', 'swg'), null);
  assert.equal(move('paper', 'cricket'), null);
});

test('several guesses from the browser: the top one decides, unless it heard nothing', () => {
  assert.equal(parseAlternatives(['ate', 'eight', 'hate'], 'cricket').move, 8);
  assert.equal(parseAlternatives(['hello', 'four'], 'cricket').move, 4);
  assert.equal(parseAlternatives(['hello', 'four', 'five'], 'cricket').reason, 'many');
  assert.equal(parseAlternatives(['hello', 'hi'], 'cricket').reason, 'none');
  assert.equal(parseAlternatives([], 'cricket').move, null);
});

test('words: punctuation and case go, Devanagari digits become digits', () => {
  assert.deepEqual(words('Six, please!'), ['six', 'please']);
  assert.deepEqual(words('१०।'), ['10']);
});
