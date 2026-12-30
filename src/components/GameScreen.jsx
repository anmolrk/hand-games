import { useCallback, useEffect, useRef, useState } from 'react';
import { useMatch } from '../game/useMatch.js';
import { CATALOG } from '../game/catalog.js';
import { FIRST_TO } from '../rules/threeSign.js';
import { isMuted, onMuted, setMuted } from '../audio/sound.js';
import { speechSupported } from '../input/listen.js';
import { cameraSupported } from '../input/handTracker.js';
import { useCamera, useLooks } from '../input/useCamera.js';
import { createLiveReader, createShowReader, SAY_WHY } from '../input/showReader.js';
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
import { CameraPrompt, CameraWindow } from './CameraView.jsx';
import ListenView, { VoicePrompt, useVoice } from './ListenView.jsx';
import SignGuide from './SignGuide.jsx';
import HandSetup, { useHandSetup } from './HandSetup.jsx';
import Icon from './Icon.jsx';

const OWN_KEYS = 'input, select, textarea, [contenteditable]';

// while a round waits for the camera or the microphone, the line under the picture says why
// (not allowed / could not start: the camera's or the microphone's own line says it, once)
const WAIT_CAM = {
  off: 'Tap "Play with my hand" to start the camera, or tap a number.',
  loading: 'Loading the hand model. The count starts when it is ready.',
  starting: 'Starting the camera. The count starts when it is ready.',
  warming: 'Getting ready. The count starts in a moment.',
  lost: 'The camera stopped. Start it again, or tap a number.',
};
const WAIT_VOICE = {
  off: 'Tap "Play with my voice" to start, or tap a number.',
  asking: 'Waiting for the microphone. The count starts when it is ready.',
  lost: 'The microphone stopped. Start it again, or tap a number.',
};

export default function GameScreen({ game, onBack }) {
  const cat = CATALOG[game];
  const reduced = useReducedMotion();
  const [mode, setMode] = useState('tap');
  const [lang, setLang] = useState('en');
  const [muted, setMutedState] = useState(isMuted);
  const cam = useCamera();
  const voice = useVoice();
  // once per visit, after the camera starts: an open hand, then a fist (or Skip)
  const setup = useHandSetup(cam, mode === 'show');
  const inputReady = mode === 'show' ? cam.ready && setup.done : mode === 'say' ? voice.ready : true;
  const waitText = mode === 'show' ? (setup.active ? `${setup.text} Or skip.` : WAIT_CAM[cam.status] ?? '') : mode === 'say' ? WAIT_VOICE[voice.status] ?? '' : '';
  const { view, actions, gateOpen } = useMatch(game, { mode, slow: reduced, inputReady, waitText });
  const { stage, round, reveal, rules } = view;
  const canSay = speechSupported();
  const canShow = cameraSupported();
  const inRound = stage === 'round' && round && round.phase === 'ready' && !!round.sealHash;
  const reading = !!round?.reading && inRound;

  useEffect(() => onMuted(setMutedState), []);

  const tap = useCallback((m) => actions.offer(m, 'tap'), [actions]);
  const onSay = useCallback((m) => actions.offer(m, 'say'), [actions]);
  const askAgain = useCallback((why) => actions.askAgain(why), [actions]);

  // the camera: a hand is expected only while it reads
  cam.want.current = mode === 'show' && (reading || setup.active);
  const show = useRef(createShowReader(game));
  const liveRead = useRef(createLiveReader(game));
  const [seen, setSeen] = useState(null);
  const readingRef = useRef(false);
  useEffect(() => { readingRef.current = reading; if (reading) show.current.start(); }, [reading]);
  useLooks(cam, (look) => {
    const now = liveRead.current.push(look);
    const next = now.value != null ? { label: cat.label(now.value), sure: now.sure } : look.hand ? { label: '?', sure: null } : null;
    setSeen((old) => (old?.label === next?.label && old?.sure === next?.sure ? old : next));
    if (mode !== 'show' || !readingRef.current) return;
    const r = show.current.push(look);
    if (r.move != null) { readingRef.current = false; actions.offer(r.move, 'show'); }
    else if (r.giveUp) { readingRef.current = false; askAgain(SAY_WHY[r.giveUp]); }
  });
  const camOff = useCallback(() => { cam.off(); setMode('tap'); }, [cam]);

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

  const revealKey = reveal ? { ...reveal, key: view.seals.length } : null;
  const camShown = mode === 'show' && cam.allowed && cam.status !== 'denied' && cam.status !== 'failed' && cam.status !== 'lost';
  const prompt = mode === 'show' && !camShown ? 'cam' : mode === 'say' && !voice.ready ? 'voice' : null;
  const slim = (mode === 'show' && camShown) || (mode === 'say' && voice.ready);
  const up = !!revealKey && round?.phase === 'result';
  const count = round?.countdown ?? null;
  const countEl = stage === 'round' && count !== null && (
    <span className={`count ${count === 'show' ? 'is-show' : ''}`} key={count} aria-hidden="true">
      {count === 'show' ? (mode === 'say' ? 'Say it!' : 'Show!') : count}
    </span>
  );

  // a match starts: on a narrow screen, bring the game to the top, so the score, the scene and the
  // buttons are on one screen
  const top = useRef(null);
  const matchStart = stage === 'round' && view.seals.length === 0;
  useEffect(() => {
    if (!matchStart || window.innerWidth > 900) return undefined;
    const go = (behavior) => {
      if (!top.current) return;
      const y = top.current.getBoundingClientRect().top + window.scrollY - 4;
      if (Math.abs(window.scrollY - y) > 8) window.scrollTo({ top: y, behavior });
    };
    // after the new layout; and once more, as Safari may move the page when the buttons change
    const f = requestAnimationFrame(() => go(reduced ? 'auto' : 'smooth'));
    const t = setTimeout(() => { if (top.current && top.current.getBoundingClientRect().top < -8) go('auto'); }, 700);
    return () => { cancelAnimationFrame(f); clearTimeout(t); };
  }, [matchStart, reduced]);

  return (
    <section className={`game game--${game} ${slim ? 'is-slim' : ''}`} aria-labelledby="game-title" ref={top}>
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
            <Players game={game} round={round} reveal={revealKey} camera={camShown} />
            {view.banner && (
              <div className="toss-banner" aria-hidden="true">
                <strong>{view.banner.won ? 'You won the toss' : 'The computer won the toss'}</strong>
                <span>{view.banner.youBat ? 'You bat first' : 'The computer bats first'}</span>
              </div>
            )}
            {stage === 'round' && round && (
              <div className="arena-top">
                <Envelope hash={round.sealHash} open={round.phase === 'result' && !!reveal} label={reveal ? cat.label(reveal.comp) : ''} />
                {!camShown && countEl}
              </div>
            )}
            {/* the camera takes the place of your drawn hand; the count is over it */}
            {camShown && (
              <div className="arena-cam">
                <CameraWindow cam={cam} label={setup.active || up ? null : seen?.label} sure={seen?.sure} reading={reading} onOff={camOff}>
                  <HandSetup setup={setup} />
                  {countEl}
                  {up && <span className="cam-you" aria-hidden="true">You <strong>{cat.label(revealKey.you)}</strong></span>}
                </CameraWindow>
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
                <button type="button" className="btn btn--primary" onClick={() => actions.call('odd')} autoFocus>Odd <kbd aria-hidden="true">O</kbd></button>
                <button type="button" className="btn btn--line" onClick={() => actions.call('even')}>Even <kbd aria-hidden="true">E</kbd></button>
              </div>
            </div>
          )}
          {stage === 'choose' && (
            <div className="card step">
              <h2 className="card-title">You won the toss. Bat or bowl?</h2>
              <div className="step-btns">
                <button type="button" className="btn btn--primary" onClick={() => actions.choose('bat')} autoFocus>Bat first <kbd aria-hidden="true">B</kbd></button>
                <button type="button" className="btn btn--line" onClick={() => actions.choose('bowl')}>Bowl first <kbd aria-hidden="true">F</kbd></button>
              </div>
            </div>
          )}

          {(stage === 'round' || prompt) && stage !== 'over' && (
            <div className="card input">
              {mode === 'say' && voice.ready && <ListenView voice={voice} game={game} reading={reading} onMove={onSay} onUnsure={askAgain} lang={lang} />}
              {stage === 'round' && <TapPad game={game} enabled={inRound} onMove={tap} slim={slim} picked={round?.phase === 'result' ? reveal?.you : null} />}
              {/* the buttons first: they always work; the camera's or the microphone's start below them */}
              {prompt === 'cam' && <CameraPrompt status={cam.status} onAllow={cam.allow} />}
              {prompt === 'voice' && <VoicePrompt voice={voice} game={game} lang={lang} setLang={setLang} />}
              {stage === 'round' && <p className="input-note">{inRound ? (round.kind === 'toss' ? 'Toss: show any number from 1 to 10.' : round.kind === 'ball' ? (rules.innings.at(-1).batter === 0 ? 'You bat: your number is your runs, unless the computer shows the same.' : 'You bowl: show the same number as the computer to get it out.') : 'Your sign.') : round?.phase === 'result' ? 'Next round in a moment.' : 'The computer is sealing its move…'}</p>}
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
