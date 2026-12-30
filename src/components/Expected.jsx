// After each round: what the computer expected you to play, as bars, next to what you really played,
// and which of its readers was right. Never shown before your move.
import { CATALOG } from '../game/catalog.js';

export function Meter({ reads }) {
  if (!reads.n) return null;
  const luck = reads.n / reads.K;
  const pct = Math.round((100 * reads.hits) / reads.n);
  const luckPct = Math.round(100 / reads.K);
  const hits = reads.hits;
  return (
    <div className="meter">
      <p className="meter-text">
        It guessed your move <strong>{hits} of {reads.n}</strong> {reads.n === 1 ? 'time' : 'times'}. Pure luck would get about {Math.round(luck * 10) / 10} (1 in {reads.K}).
      </p>
      <div className="meter-bar" role="img" aria-label={`Reading you: ${pct}%. Luck: ${luckPct}%.`}>
        <span className="meter-fill" style={{ transform: `scaleX(${Math.min(1, reads.hits / reads.n)})` }} />
        <span className="meter-luck" style={{ left: `${luckPct}%` }}><span>luck</span></span>
      </div>
    </div>
  );
}

export default function Expected({ game, reveal, reads }) {
  const cat = CATALOG[game];
  if (!reveal?.forecast) return null;
  const top = Math.max(...reveal.forecast);
  const K = reveal.forecast.length;
  // bars against a scale, so pure luck looks like luck; the top is marked only when it really expected it
  const scale = Math.max(top, 1.5 / K);
  const sure = top > 1 / K + 0.03;
  return (
    <section className="card expected" aria-labelledby="exp-title">
      <h2 id="exp-title" className="card-title">What I expected</h2>
      <ol className={`bars bars--${reveal.forecast.length}`}>
        {reveal.forecast.map((p, i) => {
          const move = cat.fromIndex(i);
          const yours = i === reveal.yourIndex;
          return (
            <li key={i} className={`bar ${yours ? 'is-yours' : ''} ${sure && p >= top - 1e-9 ? 'is-top' : ''}`}>
              <span className="bar-track"><span className="bar-fill" style={{ transform: `scaleY(${p / scale})` }} /></span>
              <span className="bar-label">{game === 'cricket' ? move : cat.label(move)}</span>
              <span className="bar-pct">{Math.round(p * 100)}%</span>
              {yours && <span className="bar-you">you</span>}
            </li>
          );
        })}
      </ol>
      {!sure && <p className="expected-luck">No favourite yet: every move looked about equally likely.</p>}
      <p className="expected-note">
        You played <strong>{cat.label(reveal.you)}</strong>. {reveal.reader ? <>Closest reader: <strong>{reveal.reader.toLowerCase()}</strong>.</> : null}
        {game === 'cricket' && reveal.trust !== undefined && (reveal.trust > 0
          ? <> It followed this forecast {Math.round(reveal.trust * 100)}% and the rules&apos; mix for the rest.</>
          : <> It has no proof yet that it reads you, so it played the rules&apos; own mix.</>)}
      </p>
      <Meter reads={reads} />
    </section>
  );
}
