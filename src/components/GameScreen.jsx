import { useCallback, useEffect, useState } from 'react';
import { useMatch } from '../game/useMatch.js';
import { CATALOG } from '../game/catalog.js';
import { FIRST_TO } from '../rules/threeSign.js';
import { isMuted, onMuted, setMuted } from '../audio/sound.js';
import { speechSupported } from '../input/listen.js';
import { cameraSupported } from '../input/handTracker.js';
import { useReducedMotion } from '../useReducedMotion.js';
import ModeSwitch from './ModeSwitch.jsx';
import TapPad from './TapPad.jsx';
import Envelope from './Envelope.jsx';
import Players from './Players.jsx';
import Stadium from './Stadium.jsx';
import SignScene from './SignScene.jsx';
import { CricketBoard, SignBoard } from './Scoreboard.jsx';
import Expected from './Expected.jsx';
import MatchEnd from './MatchEnd.jsx';
import CameraView from './CameraView.jsx';
import ListenView from './ListenView.jsx';
import SignGuide from './SignGuide.jsx';
import Icon from './Icon.jsx';

const OWN_KEYS = 'input, select, textarea, [contenteditable]';

export default function GameScreen({ game, onBack }) {
  const cat = CATALOG[game];
  const reduced = useReducedMotion();
  const [mode, setMode] = useState('tap');
  const [lang, setLang] = useState('en');
  const [muted, setMutedState] = useState(isMuted);
  const { view, actions, gateOpen } = useMatch(game, { mode, slow: reduced });
  const { stage, round, reveal, rules } = view;
  const canSay = speechSupported();
  const canShow = cameraSupported();
  const inRound = stage === 'round' && round && round.phase === 'ready' && !!round.sealHash;

  useEffect(() => onMuted(setMutedState), []);

  const tap = useCallback((m) => actions.offer(m, 'tap'), [actions]);
  const onShow = useCallback((m) => actions.offer(m, 'show'), [actions]);
  const onSay = useCallback((m) => actions.offer(m, 'say'), [actions]);
  const askAgain = useCallback((why) => actions.askAgain(why), [actions]);

  // keys: 1 to 9 and 0 in cricket, S W G, 1 2 3; O / E for the toss call, B / F for bat or field
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.(OWN_KEYS)) return;
      const k = e.key.toLowerCase();
      if (stage === 'call' && (k === 'o' || k === 'e')) { actions.call(k === 'o' ? 'odd' : 'even'); return; }
      if (stage === 'choose' && (k === 'b' || k === 'f')) { actions.choose(k === 'b' ? 'bat' : 'bowl'); return; }
      const move = cat.keys[k];
      if (move !== undefined && gateOpen()) { e.preventDefault(); actions.offer(move, 'tap'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, cat, gateOpen, stage]);

  const wantInput = stage === 'round';
  const revealKey = reveal ? { ...reveal, key: view.seals.length } : null;

  return (
    <section className={`game game--${game}`} aria-labelledby="game-title">
      <div className="game-bar">
        <button type="button" className="btn btn--sm btn--ghost" onClick={onBack}><Icon name="back" />All games</button>
        <h1 id="game-title" className="game-title">{cat.title}</h1>
        <ModeSwitch mode={mode} onChange={setMode} canSay={canSay} canShow={canShow} />
        <button type="button" className="icon-btn" aria-pressed={muted} aria-label={muted ? 'Sound off' : 'Sound on'} title={muted ? 'Sound off' : 'Sound on'} onClick={() => setMuted(!muted)}>
          <Icon name={muted ? 'muted' : 'sound'} />
        </button>
      </div>

      <div className="game-grid">
        <div className="arena-col">
          <div className={`arena arena--${game}`}>
            {game === 'cricket' ? <Stadium reveal={revealKey} flash={view.seals.length} /> : <SignScene game={game} reveal={revealKey} />}
            <Players game={game} round={round} reveal={revealKey} />
            {view.banner && (
              <div className="toss-banner" aria-hidden="true">
                <strong>{view.banner.won ? 'You won the toss' : 'The computer won the toss'}</strong>
                <span>{view.banner.youBat ? 'You bat first' : 'The computer bats first'}</span>
              </div>
            )}
            {stage === 'round' && round && (
              <div className="arena-top">
                <Envelope hash={round.sealHash} open={round.phase === 'result' && !!reveal} label={reveal ? cat.label(reveal.comp) : ''} />
                {round.countdown !== null && round.countdown !== undefined && (
                  <span className={`count ${round.countdown === 'show' ? 'is-show' : ''}`} key={round.countdown} aria-hidden="true">
                    {round.countdown === 'show' ? (mode === 'say' ? 'Say it!' : 'Show!') : round.countdown}
                  </span>
                )}
              </div>
            )}
          </div>
          <p className={`status ${view.message ? '' : 'is-empty'}`} role="status" aria-live="polite">{view.message}</p>
        </div>

        <div className="side-col">
          {game === 'cricket' ? <CricketBoard rules={rules} lastBalls={view.lastBalls} /> : rules && <SignBoard rules={rules} />}

          {stage === 'setup' && (
            <div className="card step">
              <h2 className="card-title">First to how many points?</h2>
              <div className="step-btns">
                {FIRST_TO.map((n) => <button key={n} type="button" className={`btn ${n === 5 ? 'btn--primary' : 'btn--line'}`} onClick={() => actions.startThreeSign(n)} autoFocus={n === 5}>First to {n}</button>)}
              </div>
            </div>
          )}
          {stage === 'call' && (
            <div className="card step">
              <h2 className="card-title">The toss: odd or even?</h2>
              <p className="step-note">Then both show 1 to 10. The sum decides who wins the toss.</p>
              <div className="step-btns">
                <button type="button" className="btn btn--primary" onClick={() => actions.call('odd')} autoFocus>Odd <kbd>O</kbd></button>
                <button type="button" className="btn btn--line" onClick={() => actions.call('even')}>Even <kbd>E</kbd></button>
              </div>
            </div>
          )}
          {stage === 'choose' && (
            <div className="card step">
              <h2 className="card-title">You won the toss. Bat or bowl?</h2>
              <div className="step-btns">
                <button type="button" className="btn btn--primary" onClick={() => actions.choose('bat')} autoFocus>Bat first <kbd>B</kbd></button>
                <button type="button" className="btn btn--line" onClick={() => actions.choose('bowl')}>Bowl first <kbd>F</kbd></button>
              </div>
            </div>
          )}

          {stage === 'round' && (
            <div className="card input">
              {mode === 'show' && <CameraView game={game} wanted={wantInput} reading={!!round?.reading && inRound} onMove={onShow} onUnsure={askAgain} onOff={() => setMode('tap')} />}
              {mode === 'say' && <ListenView game={game} wanted={wantInput} reading={!!round?.reading && inRound} onMove={onSay} onUnsure={askAgain} lang={lang} setLang={setLang} />}
              <TapPad game={game} enabled={inRound} onMove={tap} picked={round?.phase === 'result' ? reveal?.you : null} />
              <p className="input-note">{inRound ? (round.kind === 'toss' ? 'Toss: show any number from 1 to 10.' : round.kind === 'ball' ? (rules.innings.at(-1).batter === 0 ? 'You bat: your number is your runs, unless the computer shows the same.' : 'You bowl: show the same number as the computer to get it out.') : 'Your sign.') : round?.phase === 'result' ? 'Next round in a moment.' : 'The computer is sealing its move…'}</p>
            </div>
          )}

          {stage === 'over' && <MatchEnd game={game} view={view} onAgain={actions.again} />}
          <Expected game={game} reveal={reveal} reads={view.reads} />
          <div className="tools">
            <SignGuide game={game} />
            <button type="button" className="btn btn--sm btn--ghost" onClick={actions.forget}><Icon name="reset" />Forget me</button>
          </div>
          <p className="tools-note">What the computer learns about how you play stays in this browser, separately for each game. Forget me removes it.</p>
        </div>
      </div>
    </section>
  );
}
