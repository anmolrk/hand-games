// "Say": the browser's speech recognition. The microphone is asked for once, after the tap on
// "Play with my voice", so no countdown starts before it is ready (useVoice). After "3, 2, 1" there
// is an open moment with a listening sign. It shows what it heard before it counts; two different
// moves or none ask again.
import { useCallback, useEffect, useRef, useState } from 'react';
import { askMicrophone, listenOnce, speechWhere } from '../input/listen.js';
import { CATALOG } from '../game/catalog.js';
import Icon from './Icon.jsx';

const WORDS = {
  cricket: { en: 'one to ten', hi: 'ek to das' },
  swg: { en: 'snake, water or gun', hi: 'saanp, paani or bandook' },
  sps: { en: 'stone (or rock), paper or scissors', hi: 'patthar, kaagaz or kainchi' },
};

/** The microphone for the match: off → asking → on, or denied | failed | lost (an error mid-match). */
export function useVoice() {
  const [status, setStatus] = useState('off');
  const run = useRef(0);
  const allow = useCallback(async () => {
    const my = ++run.current;
    setStatus('asking');
    const r = await askMicrophone();
    if (run.current === my) setStatus(r === 'ready' ? 'on' : r);
  }, []);
  const off = useCallback(() => { run.current++; setStatus('off'); }, []);
  const lose = useCallback((why = 'lost') => { run.current++; setStatus(why); }, []);
  return { status, allow, off, lose, ready: status === 'on' };
}

export function VoicePrompt({ voice, game, lang, setLang }) {
  const [where, setWhere] = useState(null);
  useEffect(() => { let on = true; speechWhere(lang).then((w) => on && setWhere(w)); return () => { on = false; }; }, [lang]);
  const again = voice.status === 'denied' || voice.status === 'failed' || voice.status === 'lost';
  return (
    <div className="cam cam--off">
      {voice.status === 'denied' && <p className="msg msg--error" role="alert">The microphone is not allowed. You can allow it in the browser&apos;s settings, or play by tap.</p>}
      {(voice.status === 'failed' || voice.status === 'lost') && <p className="msg msg--error" role="alert">The microphone could not start. Tap still works.</p>}
      <p className="cam-line">{privacyOf(where)}</p>
      <div className="lang" role="group" aria-label="Language">
        <button type="button" className={`chip ${lang === 'en' ? 'is-on' : ''}`} aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
        <button type="button" className={`chip ${lang === 'hi' ? 'is-on' : ''}`} aria-pressed={lang === 'hi'} onClick={() => setLang('hi')} lang="hi">हिन्दी</button>
      </div>
      <button type="button" className="btn btn--primary" data-main disabled={voice.status === 'asking'} onClick={voice.allow}>
        {voice.status === 'asking' ? 'Asking for the microphone…' : again ? 'Try the microphone again' : 'Play with my voice'}
      </button>
      <p className="cam-small">Say {WORDS[game][lang]}. Tap always works too.</p>
    </div>
  );
}

const privacyOf = (where) => (where === 'device'
  ? 'Your voice is turned into words on this device. The sound is not sent anywhere.'
  : 'Your browser may send the sound to its own speech service to turn it into words. This page keeps only the word.');

/**
 * Listens while `reading`. parse(texts) → { move, ... } turns words into an answer (default: a move
 * of the game); label(move) says it back.
 */
export default function ListenView({ voice, game, reading, onMove, onUnsure, lang, parse, label, hint, again = 0 }) {
  const cat = CATALOG[game];
  const [where, setWhere] = useState(null);
  const [heard, setHeard] = useState(null);
  const [listening, setListening] = useState(false);
  const cb = useRef({ onMove, onUnsure, parse, label });
  cb.current = { onMove, onUnsure, parse, label };
  const say = (m) => (cb.current.label ? cb.current.label(m) : cat.label(m));

  useEffect(() => { let on = true; speechWhere(lang).then((w) => on && setWhere(w)); return () => { on = false; }; }, [lang]);

  useEffect(() => {
    if (!voice.ready || !reading) return undefined;
    setHeard(null);
    setListening(true);
    let over = false;
    const p = cb.current.parse;
    const l = listenOnce({ game, lang, onDevice: where === 'device', parse: p, onHeard: (r) => !over && setHeard(r) });
    l.done.then((r) => {
      if (over) return;
      setListening(false);
      setHeard(r);
      if (r?.move != null) {
        // show what it heard for a moment before it counts
        setTimeout(() => !over && cb.current.onMove(r.move), 450);
      } else if (r?.error === 'not-allowed' || r?.error === 'service-not-allowed') {
        voice.lose('denied');
      } else if (r?.error === 'audio-capture' || r?.error === 'network') {
        voice.lose('lost');
      } else {
        cb.current.onUnsure(r?.reason === 'many' ? `I heard ${r.heard.map(say).join(' and ')}. Say just one.` : 'I did not catch that. Say it again.');
      }
    });
    return () => { over = true; l.stop(); setListening(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.ready, reading, game, lang, where, again]);

  return (
    <div className={`listen ${listening ? 'is-listening' : ''}`}>
      <span className="listen-mic" aria-hidden="true"><Icon name="mic" /></span>
      <p className="listen-text" aria-live="polite">
        {listening && !heard?.text && 'Listening…'}
        {heard?.text && <>Heard “{heard.text}”{heard.move != null && <> → <strong>{say(heard.move)}</strong></>}</>}
        {!listening && !heard && (hint || `Wait for the count, then say ${WORDS[game][lang]}.`)}
      </p>
      <p className="cam-small">{privacyOf(where)}</p>
      <button type="button" className="btn btn--sm btn--ghost" onClick={voice.off}>Microphone off</button>
    </div>
  );
}
