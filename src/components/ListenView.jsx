// "Say": the browser's speech recognition. After "3, 2, 1" there is an open moment with a listening
// sign. It shows what it heard before it counts; two different moves or none ask again.
import { useEffect, useRef, useState } from 'react';
import { listenOnce, speechWhere } from '../input/listen.js';
import { CATALOG } from '../game/catalog.js';
import Icon from './Icon.jsx';

const WORDS = {
  cricket: { en: 'one to ten', hi: 'ek to das' },
  swg: { en: 'snake, water or gun', hi: 'saanp, paani or bandook' },
  sps: { en: 'stone (or rock), paper or scissors', hi: 'patthar, kaagaz or kainchi' },
};

export default function ListenView({ game, wanted, reading, onMove, onUnsure, lang, setLang }) {
  const cat = CATALOG[game];
  const [allowed, setAllowed] = useState(false);
  const [where, setWhere] = useState(null); // device | service
  const [heard, setHeard] = useState(null);
  const [listening, setListening] = useState(false);
  const cb = useRef({ onMove, onUnsure });
  cb.current = { onMove, onUnsure };

  useEffect(() => { let on = true; speechWhere(lang).then((w) => on && setWhere(w)); return () => { on = false; }; }, [lang]);

  useEffect(() => {
    if (!allowed || !wanted || !reading) return undefined;
    setHeard(null);
    setListening(true);
    let over = false;
    const l = listenOnce({ game, lang, onDevice: where === 'device', onHeard: (r) => !over && setHeard(r) });
    l.done.then((r) => {
      if (over) return;
      setListening(false);
      setHeard(r);
      if (r?.move != null) {
        // show what it heard for a moment before it counts
        setTimeout(() => !over && cb.current.onMove(r.move), 450);
      } else if (r?.error === 'not-allowed' || r?.error === 'service-not-allowed') {
        cb.current.onUnsure('The microphone is not allowed. You can allow it in the browser\'s settings, or tap.');
      } else {
        cb.current.onUnsure(r?.reason === 'many' ? `I heard ${r.heard.map((h) => cat.label(h)).join(' and ')}. Say just one.` : 'I did not catch that. Say it again.');
      }
    });
    return () => { over = true; l.stop(); setListening(false); };
  }, [allowed, wanted, reading, game, lang, where, cat]);

  const privacy = where === 'device'
    ? 'Your voice is turned into words on this device. The sound is not sent anywhere.'
    : 'Your browser may send the sound to its own speech service to turn it into words. This page keeps only the word.';

  if (!allowed) {
    return (
      <div className="cam cam--off">
        <p className="cam-line">{privacy}</p>
        <div className="lang" role="group" aria-label="Language">
          <button type="button" className={`chip ${lang === 'en' ? 'is-on' : ''}`} aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
          <button type="button" className={`chip ${lang === 'hi' ? 'is-on' : ''}`} aria-pressed={lang === 'hi'} onClick={() => setLang('hi')} lang="hi">हिन्दी</button>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => setAllowed(true)}>Play with my voice</button>
        <p className="cam-small">Say {WORDS[game][lang]}. Tap always works too.</p>
      </div>
    );
  }
  return (
    <div className={`listen ${listening ? 'is-listening' : ''}`}>
      <span className="listen-mic" aria-hidden="true"><Icon name="mic" /></span>
      <p className="listen-text" aria-live="polite">
        {listening && !heard?.text && 'Listening…'}
        {heard?.text && <>Heard “{heard.text}”{heard.move != null && <> → <strong>{cat.label(heard.move)}</strong></>}</>}
        {!listening && !heard && `Wait for the count, then say ${WORDS[game][lang]}.`}
      </p>
      <p className="cam-small">{privacy}</p>
      <button type="button" className="btn btn--sm btn--ghost" onClick={() => setAllowed(false)}>Microphone off</button>
    </div>
  );
}
