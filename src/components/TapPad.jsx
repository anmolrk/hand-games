// Ten large buttons in cricket (keys 1 to 9, and 0 for ten), three in the sign games
// (S W G, or 1 2 3). Always there, also while the camera or the microphone is on: then slim, one
// row with only the numbers (or the signs' names).
import Hand, { shapeOf } from './Hand.jsx';
import { CATALOG } from '../game/catalog.js';

export default function TapPad({ game, enabled, onMove, picked, pressed = null, slim = false }) {
  const cat = CATALOG[game];
  return (
    <div className={`pad pad--${game} ${slim ? 'pad--slim' : ''}`} role="group" aria-label={game === 'cricket' ? 'Your number' : 'Your sign'}>
      {cat.options.map((m) => (
        <button
          key={m}
          type="button"
          className={`pad-btn ${picked === m ? 'is-picked' : ''} ${pressed === m ? 'is-pressed' : ''}`}
          disabled={!enabled}
          aria-keyshortcuts={cat.keyOf(m)}
          onClick={() => onMove(m)}
        >
          {!slim && <span className="pad-hand"><Hand shape={shapeOf(game, m)} who="you" /></span>}
          <span className="pad-label">{cat.label(m)}</span>
          <kbd aria-hidden="true">{cat.keyOf(m)}</kbd>
        </button>
      ))}
    </div>
  );
}
