// Only in development (npm run dev, ?gallery): every scene and every hand on one page, for review.
import SignScene from './SignScene.jsx';
import Stadium from './Stadium.jsx';
import Hand, { shapeOf } from './Hand.jsx';
import { THREE_SIGN_GAMES, outcome } from '../rules/threeSign.js';

export default function Gallery() {
  const pairs = [];
  for (const game of ['swg', 'sps']) {
    const { signs } = THREE_SIGN_GAMES[game];
    for (const you of signs) for (const comp of signs) pairs.push({ game, you, comp, outcome: outcome(game, you, comp) });
  }
  return (
    <div className="gallery">
      <h1>Gallery</h1>
      <div className="gallery-hands">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <figure key={n}><Hand shape={shapeOf('cricket', n)} /><figcaption>{n}</figcaption></figure>)}
        {['snake', 'water', 'gun', 'stone', 'paper', 'scissors'].map((s) => <figure key={s}><Hand shape={shapeOf(s === 'snake' || s === 'water' || s === 'gun' ? 'swg' : 'sps', s)} who="cpu" mirror /><figcaption>{s}</figcaption></figure>)}
      </div>
      <div className="gallery-grid">
        {pairs.map((p, i) => (
          <figure key={i} className="arena arena--sps"><SignScene game={p.game} reveal={{ ...p, key: i }} /><figcaption>{p.you} vs {p.comp}</figcaption></figure>
        ))}
        {[2, 5, 8, 10].map((r) => <figure key={r} className="arena"><Stadium reveal={{ kind: 'ball', runs: r, out: false }} flash={r} /><figcaption>{r} runs</figcaption></figure>)}
        <figure className="arena"><Stadium reveal={{ kind: 'ball', runs: 0, out: true }} flash={1} /><figcaption>out</figcaption></figure>
      </div>
    </div>
  );
}
