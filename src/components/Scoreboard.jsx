// Score, target, balls, runs needed and the last balls: always visible, also with the camera open.
// Numbers flip when they change.
import { runsNeeded } from '../rules/cricket.js';

function Flip({ value, label }) {
  return (
    <span className="flip" aria-label={`${label}: ${value}`}>
      <span className="flip-num" key={value} aria-hidden="true">{value}</span>
    </span>
  );
}

export function CricketBoard({ rules, lastBalls }) {
  const inn = rules.innings[rules.innings.length - 1];
  const balls = inn ? inn.balls.length : 0;
  const need = runsNeeded(rules);
  const who = !inn ? null : inn.batter === 0 ? 'You bat' : 'Computer bats';
  const first = rules.innings[0];
  return (
    <div className="board" aria-label="Scoreboard">
      <div className="board-row">
        <span className="board-who">{who ?? (rules.phase === 'call' || rules.phase === 'toss' ? 'Toss' : 'Choose')}</span>
        {rules.innings.length === 2 && <span className="board-inn">Chase</span>}
      </div>
      <dl className="board-cells">
        <div><dt>Runs</dt><dd><Flip value={inn ? inn.runs : 0} label="Runs" /></dd></div>
        <div><dt>Balls</dt><dd><Flip value={balls} label="Balls" /></dd></div>
        <div><dt>Target</dt><dd>{rules.target ? <Flip value={rules.target} label="Target" /> : <span className="board-dash" aria-label="Target: none yet">–</span>}</dd></div>
        <div><dt>Need</dt><dd>{need !== null ? <Flip value={need} label="Runs needed" /> : <span className="board-dash" aria-label="Runs needed: none yet">–</span>}</dd></div>
      </dl>
      <div className="board-last">
        <span className="board-label">Last balls</span>
        <ol className="balls" aria-label="Last balls">
          {lastBalls.filter((b) => b.innings === rules.innings.length || rules.phase === 'over').map((b, i) => (
            <li key={i} className={`ball ${b.out ? 'is-out' : ''}`}>{b.out ? 'W' : b.runs}</li>
          ))}
          {!lastBalls.length && <li className="ball is-empty" aria-label="none yet">·</li>}
        </ol>
      </div>
      {rules.innings.length === 2 && (
        <p className="board-note">{first.batter === 0 ? 'You' : 'The computer'} made {first.runs}.</p>
      )}
    </div>
  );
}

export function SignBoard({ rules }) {
  const last = rules.rounds.slice(-6);
  return (
    <div className="board" aria-label="Scoreboard">
      <div className="board-row"><span className="board-who">First to {rules.firstTo}</span></div>
      <dl className="board-cells board-cells--two">
        <div><dt>You</dt><dd><Flip value={rules.score[0]} label="You" /></dd></div>
        <div><dt>Computer</dt><dd><Flip value={rules.score[1]} label="Computer" /></dd></div>
      </dl>
      <div className="board-last">
        <span className="board-label">Last rounds</span>
        <ol className="balls" aria-label="Last rounds">
          {last.map((r, i) => (
            <li key={i} className={`ball is-${r.outcome === 1 ? 'won' : r.outcome === -1 ? 'lost' : 'draw'}`} title={r.outcome === 1 ? 'You won' : r.outcome === -1 ? 'You lost' : 'Draw'}>
              {r.outcome === 1 ? 'W' : r.outcome === -1 ? 'L' : 'D'}
            </li>
          ))}
          {!last.length && <li className="ball is-empty" aria-label="none yet">·</li>}
        </ol>
      </div>
    </div>
  );
}
