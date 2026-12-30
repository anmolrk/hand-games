// The two hands: yours on the left, the computer's on the right (mirrored). Fists while waiting,
// a bob on each count of "3, 2, 1", and both come up with their signs on "show".
import Hand, { FIST, shapeOf } from './Hand.jsx';
import { CATALOG } from '../game/catalog.js';

export default function Players({ game, round, reveal }) {
  const cat = CATALOG[game];
  const up = !!reveal && (!round || round.phase === 'result');
  const count = round?.countdown;
  const state = up ? 'is-up' : typeof count === 'number' ? `is-count is-count-${count}` : 'is-down';
  return (
    <div className={`players ${state}`} key={up ? `up-${reveal.key}` : `c-${count}`}>
      <figure className="player player--you">
        <Hand shape={up ? shapeOf(game, reveal.you) : FIST} who="you" />
        <figcaption>You{up && <strong> {cat.label(reveal.you)}</strong>}</figcaption>
      </figure>
      <figure className="player player--cpu">
        <Hand shape={up ? shapeOf(game, reveal.comp) : FIST} who="cpu" mirror />
        <figcaption>Computer{up && <strong> {cat.label(reveal.comp)}</strong>}</figcaption>
      </figure>
    </div>
  );
}
