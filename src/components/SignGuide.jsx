// The picture guide: how to show each move with one hand.
import Hand, { shapeOf } from './Hand.jsx';
import { CATALOG } from '../game/catalog.js';

const HOW = {
  cricket: {
    1: '1 finger', 2: '2 fingers', 3: '3 fingers', 4: '4 fingers', 5: 'Open hand', 6: 'Only the thumb',
    7: 'Thumb and 1', 8: 'Thumb and 2', 9: 'Thumb and 3', 10: 'Fist, held still',
  },
  swg: { snake: 'V sign', water: 'Flat open hand', gun: 'Thumb and pointing finger' },
  sps: { stone: 'Fist, held still', paper: 'Flat open hand', scissors: 'V sign' },
};

export default function SignGuide({ game }) {
  const cat = CATALOG[game];
  return (
    <details className="guide">
      <summary>How to show each {game === 'cricket' ? 'number' : 'sign'}</summary>
      {game === 'cricket' && <p className="guide-note">One hand. 1 to 4: that many fingers, any of them, thumb folded. With the thumb out: 6 is the thumb alone, 7 to 9 add 1 to 3 fingers, 5 is the whole hand. A fist is 10.</p>}
      <ul className={`guide-list guide-list--${game}`}>
        {cat.options.map((m) => (
          <li key={m}>
            <Hand shape={shapeOf(game, m)} who="you" />
            <strong>{cat.label(m)}</strong>
            <span>{HOW[game][m]}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
