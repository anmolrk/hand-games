// After the match: the result, what the computer noticed, and "Check the seals": every move of the
// computer with its random text and its code, checked again in this browser.
import { useState } from 'react';
import Icon from './Icon.jsx';
import { checkSeal } from '../seal/seal.js';
import { CATALOG } from '../game/catalog.js';

export function SealCheck({ game, seals }) {
  const cat = CATALOG[game];
  const [results, setResults] = useState(null);
  const run = async () => {
    setResults(null);
    const r = await Promise.all(seals.map((s) => checkSeal(s.computer.hash, s.computer.opening, { room: 'local', game, round: s.round, player: 1 })));
    setResults(r);
  };
  const all = results && results.every(Boolean);
  return (
    <details className="seals" onToggle={(e) => { if (e.currentTarget.open && !results) run(); }}>
      <summary>Check the seals</summary>
      <p className="seals-why">
        Before each of your moves, the computer wrote its move and a long random text, and showed you only the SHA-256 code of both.
        Your browser now makes the code again from the move and the text: if it is the same, the move was not changed after you played.
      </p>
      {results && <p className={`seals-sum ${all ? 'is-ok' : 'is-bad'}`} role="status"><Icon name={all ? 'check' : 'cross'} /> {all ? `All ${seals.length} seals fit their moves.` : 'A seal does not fit its move.'}</p>}
      <div className="seals-scroll">
        <table className="seals-table">
          <thead><tr><th scope="col">Round</th><th scope="col">Its move</th><th scope="col">Fits</th><th scope="col">Random text</th><th scope="col">Code (SHA-256)</th></tr></thead>
          <tbody>
            {seals.map((s, i) => (
              <tr key={i}>
                <td>{s.kind === 'toss' ? 'Toss' : game === 'cricket' ? `Ball ${s.round}` : s.round + 1}</td>
                <td>{cat.label(s.computer.opening.move)}</td>
                <td>{results ? (results[i] ? <span className="fit is-ok"><Icon name="check" />Yes</span> : <span className="fit is-bad"><Icon name="cross" />No</span>) : '…'}</td>
                <td><code className="hex">{s.computer.opening.nonce}</code></td>
                <td><code className="hex">{s.computer.hash}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn--sm btn--ghost" onClick={run}>Check again</button>
    </details>
  );
}

export default function MatchEnd({ game, view, onAgain, hint = null }) {
  return (
    <section className="card end" aria-labelledby="end-title">
      <h2 id="end-title" className="end-title">{view.message}</h2>
      <h3 className="card-title">What I noticed</h3>
      <ul className="notes">{view.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      <SealCheck game={game} seals={view.seals} />
      <div className="end-actions">
        <button type="button" className="btn btn--primary choice" onClick={onAgain} autoFocus data-main><span className="choice-label">Play again</span>{hint}</button>
      </div>
    </section>
  );
}
