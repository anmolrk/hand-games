// The browser's own speech recognition (Chrome, Edge, Safari; not Firefox).
// On-device recognition is used when the browser offers it for the language; otherwise the browser
// may send the sound to its own speech service, and the page says so.

import { parseAlternatives, LANGS } from './speech.js';

const Recognition = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;

export const speechSupported = () => !!Recognition();

/** 'device' if this browser can listen on the device for this language, else 'service'. */
export async function speechWhere(lang = 'en') {
  const R = Recognition();
  if (!R?.available) return 'service';
  try {
    const a = await R.available({ langs: [LANGS[lang]], processLocally: true });
    return a === 'available' ? 'device' : 'service';
  } catch {
    return 'service';
  }
}

/**
 * Listen for one answer. Calls onHeard({ text, move, reason, final }) as words come in.
 * Resolves with the last result when the browser stops, or null on error.
 * Returns { done: Promise, stop() }.
 */
export function listenOnce({ game, lang = 'en', onDevice = false, onHeard = () => {}, maxMs = 6000, parse = null }) {
  const R = Recognition();
  const rec = new R();
  rec.lang = LANGS[lang];
  rec.interimResults = true;
  rec.maxAlternatives = 4;
  rec.continuous = false;
  if (onDevice && 'processLocally' in rec) rec.processLocally = true;
  let last = null;
  let timer = null;
  const done = new Promise((resolve) => {
    rec.onresult = (e) => {
      const result = e.results[e.results.length - 1];
      const texts = Array.from(result, (alt) => alt.transcript);
      last = { ...(parse ? parse(texts) : parseAlternatives(texts, game, lang)), final: result.isFinal };
      onHeard(last);
      if (result.isFinal) rec.stop();
    };
    rec.onerror = (e) => { last = { move: null, reason: e.error === 'no-speech' ? 'none' : 'error', error: e.error, text: '' }; };
    rec.onend = () => { clearTimeout(timer); resolve(last); };
  });
  try {
    rec.start();
    timer = setTimeout(() => rec.stop(), maxMs);
  } catch {
    return { done: Promise.resolve(null), stop() {} };
  }
  return { done, stop: () => { try { rec.abort(); } catch { /* already stopped */ } } };
}

/**
 * Ask for the microphone once, after the tap on "Play with my voice", so the browser's question
 * comes before any countdown. Resolves 'ready', 'denied' or 'failed'.
 */
export async function askMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) return 'ready'; // the recognition asks by itself
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    return 'ready';
  } catch (err) {
    return err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'denied' : 'failed';
  }
}
