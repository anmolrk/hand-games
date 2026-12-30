// The first screen: a big hand waves and asks what to play. Point at a game and the hand shows its
// sign; one tap starts it. No reading, no permission question, no login.
import { useEffect, useState } from 'react';
import Hand, { OPEN, shapeOf } from './Hand.jsx';

const CHOICES = [
  { id: 'cricket', title: 'Hand Cricket', line: 'Bat, bowl and chase, one hand at a time.', shape: shapeOf('cricket', 6), say: 'Hand Cricket? Show 1 to 10.' },
  { id: 'swg', title: 'Snake Water Gun', line: 'Snake drinks water, water drowns gun, gun shoots snake.', shape: shapeOf('swg', 'snake'), say: 'Snake Water Gun? V is the snake.' },
  { id: 'sps', title: 'Stone Paper Scissors', line: 'Stone breaks scissors, scissors cut paper, paper wraps stone.', shape: shapeOf('sps', 'stone'), say: 'Stone Paper Scissors? A fist is stone.' },
];

export default function Home({ onPlay }) {
  const [pointed, setPointed] = useState(null);
  const choice = CHOICES.find((c) => c.id === pointed);
  // keys 1, 2 and 3 choose the game (also on the number pad; never while typing in a field)
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, textarea, [contenteditable]')) return;
      const k = /^Numpad\d$/.test(e.code) ? e.code.slice(6) : e.key;
      const c = CHOICES[Number(k) - 1];
      if (c && /^[123]$/.test(k)) { e.preventDefault(); onPlay(c.id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPlay]);
  return (
    <section className="home" aria-labelledby="home-title">
      <div className="home-hand">
        <p className="bubble" aria-live="polite">{choice ? choice.say : 'Hi! What do you want to play?'}</p>
        <div className={`big-hand ${choice ? 'is-showing' : 'is-waving'}`} key={pointed || 'wave'}>
          <Hand shape={choice ? choice.shape : OPEN} who="you" />
        </div>
      </div>
      <div className="home-text">
        <p className="eyebrow">Hand Games</p>
        <h1 id="home-title">What do you want to play?</h1>
        <p className="lede">Show your fingers to the camera, say it out loud, or tap. The computer learns how you play, and seals its move before yours.</p>
        <ul className="choices">
          {CHOICES.map((c) => (
            <li key={c.id} className={`choice choice--${c.id}`}>
              <button
                type="button"
                className="choice-btn"
                onClick={() => onPlay(c.id)}
                onPointerEnter={() => setPointed(c.id)}
                onPointerLeave={() => setPointed(null)}
                onFocus={() => setPointed(c.id)}
                onBlur={() => setPointed(null)}
              >
                <span className="choice-hand"><Hand shape={c.shape} who="you" /></span>
                <span className="choice-text">
                  <span className="choice-title">{c.title}</span>
                  <span className="choice-line">{c.line}</span>
                </span>
                <span className="choice-go" aria-hidden="true">Play <kbd>{CHOICES.indexOf(c) + 1}</kbd></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
