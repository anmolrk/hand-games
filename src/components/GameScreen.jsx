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
import { KeysHelp, LeaveDialog } from './Dialogs.jsx';
import HandSetup, { useHandSetup } from './HandSetup.jsx';
import Hand, { shapeOf } from './Hand.jsx';
import { CHOICES, createChoiceReader, parseChoice, signText } from '../game/choices.js';
import Icon from './Icon.jsx';

const OWN_KEYS = 'input, select, textarea, [contenteditable]';
const MODE_KEY = 'hand-games:mode';
function readMode(canShow, canSay) {
  let m = null;
  try { m = localStorage.getItem(MODE_KEY); } catch { /* private */ }
  return (m === 'show' && canShow) || (m === 'say' && canSay) ? m : 'tap';
}
// a pause: what happened, in one line; the score stays
const PAUSE = {
  hidden: 'Paused while you were away from the page. Your score is kept.',
  camera: 'The camera stopped: it was unplugged, or its permission was taken away. Your score is kept.',
  mic: 'The microphone stopped working. Your score is kept.',
  micDenied: 'The microphone is no longer allowed. Your score is kept.',
};
const CONFIRM_MS = 700; // how long a sign read by the camera shows before it counts
// on a computer: a tip under the buttons until three moves were made by key (on this device)
const KEY_MOVES = 'hand-games:keymoves';
const readKeyMoves = () => { try { return Number(localStorage.getItem(KEY_MOVES)) || 0; } catch { return 0; } };
const KEY_TIP = { cricket: 'Tip: press 1 to 9, and 0 for 10.', swg: 'Tip: press S, W or G.', sps: 'Tip: press 1, 2 or 3.' };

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
  // the last way of playing and the sound are kept on this device; the camera and the microphone
  // still start only after their clearly named tap
  const canSay = speechSupported();
  const canShow = cameraSupported();
  const [mode, setModeState] = useState(() => readMode(canShow, canSay));
  const setMode = useCallback((m) => { setModeState(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* private */ } }, []);
  const [lang, setLang] = useState('en');
  const [muted, setMutedState] = useState(isMuted);
  const cam = useCamera();
  const voice = useVoice();
  // once per visit, after the camera starts: an open hand, then a fist (or Skip)
  const setup = useHandSetup(cam, mode === 'show');
  const inputReady = mode === 'show' ? cam.ready && setup.done : mode === 'say' ? voice.ready : true;
  const waitText = mode === 'show' ? (setup.active ? `${setup.text} Or skip.` : WAIT_CAM[cam.status] ?? '') : mode === 'say' ? WAIT_VOICE[voice.status] ?? '' : '';
  const { view, actions, gateOpen } = useMatch(game, { mode, inputReady, waitText });
  const { stage, round, reveal, rules } = view;
  const inRound = stage === 'round' && round && round.phase === 'ready' && !!round.sealHash;
  const reading = !!round?.reading && inRound;

  useEffect(() => onMuted(setMutedState), []);

  const tap = useCallback((m) => { if (actions.offer(m, 'tap')) setPauseWhy(null); }, [actions]);
  const onSay = useCallback((m) => actions.offer(m, 'say'), [actions]);
  const askAgain = useCallback((why) => actions.askAgain(why), [actions]);

  // the camera: a hand is expected only while it reads
  cam.want.current = mode === 'show' && (reading || setup.active);
  const show = useRef(createShowReader(game));
  const liveRead = useRef(createLiveReader(game));
  const [seen, setSeen] = useState(null);
  const readingRef = useRef(false);
  useEffect(() => { readingRef.current = reading; if (reading) show.current.start(); }, [reading]);
  // a sign read by the camera shows big for CONFIRM_MS, with "Not my sign", before it counts; the
  // computer's envelope stays closed meanwhile. Two wrong or unsure readings in a row: the buttons.
  const [confirm, setConfirm] = useState(null); // the move read, while it can still be taken back
  const confirmTimer = useRef(null);
  const [misses, setMisses] = useState(0);
  const missed = useCallback(() => setMisses((n) => n + 1), []);
  const confirmRead = useCallback((move) => {
    clearTimeout(confirmTimer.current);
    setConfirm(move);
    // it counts; the big sign stays until the result is there (no flash of the count between)
    confirmTimer.current = setTimeout(() => {
      confirmTimer.current = null;
      if (actions.offer(move, 'show')) setMisses(0); else setConfirm(null);
    }, CONFIRM_MS);
  }, [actions]);
  const notMine = useCallback(() => {
    if (confirm === null || !confirmTimer.current) return false; // too late: it counted
    clearTimeout(confirmTimer.current);
    setConfirm(null);
    missed();
    askAgain('Sorry. Show it again.');
    return true;
  }, [askAgain, confirm, missed]);
  // the round ended some other way (a tap): no confirm left over
  useEffect(() => { if (!inRound && confirm !== null) { clearTimeout(confirmTimer.current); setConfirm(null); } }, [inRound, confirm]);
  useEffect(() => () => clearTimeout(confirmTimer.current), []);
  useEffect(() => { if (mode !== 'show') setMisses(0); }, [mode]);

  // nothing breaks: the tab hidden or the phone locked, the camera pulled out or its permission taken
  // away, a microphone error: pause, say what happened, offer Continue and Play by tap
  const [pauseWhy, setPauseWhy] = useState(null);
  const pause = useCallback((why) => {
    clearTimeout(confirmTimer.current); confirmTimer.current = null; setConfirm(null);
    setPauseWhy(why);
    actions.pause(PAUSE[why]);
  }, [actions]);
  const live = stage === 'round';
  useEffect(() => {
    const onVis = () => { if (document.hidden && live) pause('hidden'); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [live, pause]);
  useEffect(() => { if (live && mode === 'show' && cam.status === 'lost') pause('camera'); }, [live, mode, cam.status, pause]);
  const voiceWas = useRef(voice.status);
  useEffect(() => {
    const was = voiceWas.current;
    voiceWas.current = voice.status;
    if (live && mode === 'say' && was === 'on' && (voice.status === 'lost' || voice.status === 'denied')) pause(voice.status === 'denied' ? 'micDenied' : 'mic');
  }, [live, mode, voice.status, pause]);
  const goOn = useCallback(() => {
    if (pauseWhy === 'camera' && mode === 'show') cam.allow();
    if ((pauseWhy === 'mic' || pauseWhy === 'micDenied') && mode === 'say') voice.allow();
    setPauseWhy(null);
    actions.resume();
  }, [actions, cam, mode, pauseWhy, voice]);
  const byTap = useCallback(() => { setMode('tap'); setPauseWhy(null); actions.resume(); }, [actions, setMode]);

  // the choices around the balls, hands free: a sign, a word, a key or a tap
  const choiceStage = stage === 'call' || stage === 'choose' || stage === 'setup' || stage === 'over' ? stage : null;
  const [picked, setPicked] = useState(null);
  const choosing = useRef(false);
  useEffect(() => { choosing.current = false; setPicked(null); }, [choiceStage]);
  const pickChoice = useCallback((id, by = 'tap') => {
    if (choosing.current) return;
    choosing.current = true;
    setPicked(id);
    const act = () => {
      if (stage === 'call') actions.call(id);
      else if (stage === 'choose') actions.choose(id);
      else if (stage === 'setup') actions.startThreeSign(id);
      else if (stage === 'over') actions.again();
    };
    // read by the camera or the voice: a short moment to see what was read, then it counts
    if (by === 'tap') act(); else setTimeout(act, 350);
  }, [actions, stage]);
  const pickSaid = useCallback((id) => pickChoice(id, 'say'), [pickChoice]);
  const handsFree = mode === 'show' ? (cam.ready && setup.done ? 'show' : null) : mode === 'say' && voice.ready ? 'say' : null;
  const choiceRead = useRef(null);
  useEffect(() => { choiceRead.current = choiceStage && handsFree === 'show' ? createChoiceReader(choiceStage) : null; }, [choiceStage, handsFree]);
  const [listenAgain, setListenAgain] = useState(0);
  const choiceUnsure = useCallback(() => setTimeout(() => setListenAgain((n) => n + 1), 600), []);
  const choiceLabel = useCallback((id) => labelOfChoice(stage, id), [stage]);
  const choiceParse = useCallback((texts) => parseChoice(texts, stage), [stage]);

  useLooks(cam, (look) => {
    const now = liveRead.current.push(look);
    const next = now.value != null ? { label: cat.label(now.value), sure: now.sure } : look.hand ? { label: '?', sure: null } : null;
    setSeen((old) => (old?.label === next?.label && old?.sure === next?.sure ? old : next));
    if (choiceRead.current && !choosing.current) {
      const id = choiceRead.current.push(look);
      if (id !== null) pickChoice(id, 'show');
      return;
    }
    if (mode !== 'show' || !readingRef.current) return;
    const r = show.current.push(look);
    if (r.move != null) { readingRef.current = false; confirmRead(r.move); }
    else if (r.giveUp) { readingRef.current = false; missed(); askAgain(SAY_WHY[r.giveUp]); }
  });
  const camOff = useCallback(() => { cam.off(); setMode('tap'); }, [cam]);

  // the keyboard, everywhere in the game (never while typing in a field)
  const [keysOpen, setKeysOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [pressed, setPressed] = useState(null);
  const [keyMoves, setKeyMoves] = useState(readKeyMoves);
  const midMatch = stage === 'round' || stage === 'choose' || (view.seals.length > 0 && stage !== 'over');
  const back = useCallback(() => { if (midMatch) setLeaving(true); else onBack(); }, [midMatch, onBack]);
  const press = useCallback((move) => {
    setPressed(move);
    setTimeout(() => setPressed((p) => (p === move ? null : p)), 160);
    setKeyMoves((n) => { const k = n + 1; try { localStorage.setItem(KEY_MOVES, String(k)); } catch { /* private */ } return k; });
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.(OWN_KEYS)) return;
      if (document.querySelector('dialog[open]')) return; // the dialog has the keys
      // any key cuts a result short (a number then also counts for the next ball, below)
      if (!cat.keys[/^Numpad\d$/.test(e.code) ? e.code.slice(6) : e.key.toLowerCase()] && !['Shift', 'Tab', 'CapsLock'].includes(e.key) && actions.skip()) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return; }
      }
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === '?') { e.preventDefault(); setKeysOpen(true); return; }
      if (k === 'Escape') { e.preventDefault(); back(); return; }
      if (k === 'Backspace') { if (notMine()) e.preventDefault(); return; }
      if (k === 'm') { setMuted(!isMuted()); return; }
      if (k === 'c' && canShow) { setMode('show'); return; }
      if (k === 'v' && canSay) { setMode('say'); return; }
      if (k === 't') { setMode('tap'); return; }
      if (k === 'Enter') {
        // a focused button, link or switch does its own Enter
        if (e.target.closest?.('button, a, summary, [role="radio"]')) return;
        // the camera's or the microphone's start first (after C or V), then the step's main choice
        const main = [...document.querySelectorAll('.game .pause [data-main], .game .cam--off [data-main], .game [data-main]')].find((b) => b.offsetParent && !b.disabled);
        if (main) { e.preventDefault(); main.click(); return; }
        if (actions.skip()) e.preventDefault();
        return;
      }
      if (stage === 'call' && (k === 'o' || k === 'e')) { pickChoice(k === 'o' ? 'odd' : 'even'); return; }
      if (stage === 'choose' && (k === 'b' || k === 'f')) { pickChoice(k === 'b' ? 'bat' : 'bowl'); return; }
      // the number pad: its keys as digits, also with Num Lock off
      const key = /^Numpad\d$/.test(e.code) ? e.code.slice(6) : k;
      const choice = choiceStage && choiceStage !== 'over' && CHOICES[choiceStage].find((o) => o.key === key);
      if (choice) { e.preventDefault(); pickChoice(choice.id); return; }
      const move = cat.keys[key];
      if (move === undefined) return;
      e.preventDefault();
      if (gateOpen() ? actions.offer(move, 'tap') : actions.queue(move)) press(move);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, back, canSay, canShow, cat, gateOpen, stage, choiceStage, pickChoice, press, notMine]);

  // a tap anywhere in the game cuts a result short (the buttons still do their own thing)
  const onTapSkip = useCallback((e) => { if (!e.target.closest?.('dialog')) actions.skip(); }, [actions]);
  const closeKeys = useCallback(() => setKeysOpen(false), []);
  const stay = useCallback(() => setLeaving(false), []);
  const revealKey = reveal ? { ...reveal, key: view.seals.length } : null;
  // one hint at a time, only when it helps: "It is quite dark" only while the hand is not found or the
  // reading is not sure; during the setup its own line is the one message (dark takes its place)
  const readWell = !!seen && seen.label !== '?' && seen.sure >= 0.7;
  const tip = cam.tip === 'dark' && readWell ? null : cam.tip;
  const setupTip = cam.tip === 'dark' && !readWell ? 'dark' : null;
  const camShown = mode === 'show' && cam.allowed && cam.status !== 'denied' && cam.status !== 'failed' && cam.status !== 'lost';
  const prompt = mode === 'show' && !camShown ? 'cam' : mode === 'say' && !voice.ready ? 'voice' : null;
  const slim = (mode === 'show' && camShown) || (mode === 'say' && voice.ready);
  const up = !!revealKey && round?.phase === 'result';
  const count = round?.countdown ?? null;
  const countEl = stage === 'round' && count !== null && (
    <span className={`count ${count === 'show' ? 'is-show' : ''}`} key={count} aria-hidden="true">
      {count === 'show' ? (mode === 'say' ? 'Say it!' : 'Show!') : count === 'ready' ? 'Ready' : count}
    </span>
  );

  // a match starts: on a narrow screen, bring the game to the top, so the score, the scene and the
  // buttons are on one screen
  const top = useRef(null);
  const matchStart = stage === 'round' && view.seals.length === 0;
  // the same when the camera starts: its picture (and the setup) is up in the scene
  const toGame = useCallback(() => {
    if (window.innerWidth > 900) return undefined;
    const go = (behavior) => {
      if (!top.current) return;
      const y = top.current.getBoundingClientRect().top + window.scrollY - 4;
      if (Math.abs(window.scrollY - y) > 8) window.scrollTo({ top: y, behavior });
    };
    // after the new layout; and once more, as Safari may move the page when the buttons change
    const f = requestAnimationFrame(() => go(reduced ? 'auto' : 'smooth'));
    const t = setTimeout(() => { if (top.current && top.current.getBoundingClientRect().top < -8) go('auto'); }, 700);
    return () => { cancelAnimationFrame(f); clearTimeout(t); };
  }, [reduced]);
  useEffect(() => (matchStart ? toGame() : undefined), [matchStart, toGame]);
  useEffect(() => (camShown ? toGame() : undefined), [camShown, toGame]);

  return (
    <section className={`game game--${game} ${slim ? 'is-slim' : ''}`} aria-labelledby="game-title" ref={top} onPointerDown={onTapSkip}>
      <div className="game-bar">
        <button type="button" className="btn btn--sm btn--ghost" onClick={back}><Icon name="back" />All games</button>
        <h1 id="game-title" className="game-title">{cat.title}</h1>
        <ModeSwitch mode={mode} onChange={setMode} canSay={canSay} canShow={canShow} />
        <button type="button" className="icon-btn" aria-pressed={muted} aria-label={muted ? 'Sound off' : 'Sound on'} title={muted ? 'Sound off' : 'Sound on'} onClick={() => setMuted(!muted)}>
          <Icon name={muted ? 'muted' : 'sound'} />
        </button>
        <button type="button" className="icon-btn keys-btn" aria-label="Keys" title="Keys (?)" onClick={() => setKeysOpen(true)}><Icon name="keys" /></button>
      </div>
      <KeysHelp open={keysOpen} onClose={closeKeys} game={game} />
      <LeaveDialog open={leaving} onStay={stay} onLeave={onBack} />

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
                <Envelope hash={round.sealHash} open={round.phase === 'result' && !!reveal} />
                {!camShown && countEl}
              </div>
            )}
            {view.paused && (
              <div className="pause" role="group" aria-label="Paused">
                <p className="pause-line">{view.paused}</p>
                <div className="step-btns">
                  <button type="button" className="btn btn--primary" data-main onClick={goOn} autoFocus>Continue</button>
                  {mode !== 'tap' && <button type="button" className="btn btn--line" onClick={byTap}>Play by tap</button>}
                </div>
              </div>
            )}
            {/* the camera takes the place of your drawn hand; the count is over it */}
            {camShown && (
              <div className="arena-cam">
                <CameraWindow cam={cam} label={setup.active || up ? null : seen?.label} sure={seen?.sure} reading={reading} onOff={camOff} tip={setup.active ? null : tip}>
                  <HandSetup setup={setup} tip={setup.active ? setupTip : null} />
                  {confirm === null && countEl}
                  {up && <span className="cam-you" aria-hidden="true">You <strong>{cat.label(revealKey.you)}</strong></span>}
                  {confirm !== null && (
                    <div className="cam-confirm" role="status">
                      <strong className="cam-confirm-move">You: {cat.label(confirm)}</strong>
                      <button type="button" className="btn btn--sm cam-confirm-no" onClick={notMine} aria-keyshortcuts="Backspace">Not my sign <kbd aria-hidden="true">⌫</kbd></button>
                    </div>
                  )}
                </CameraWindow>
              </div>
            )}
          </div>
          {/* every state is also said here; at the end the result's heading shows it, so only screen readers get this line */}
          <p className={`status ${view.message ? '' : 'is-empty'} ${stage === 'over' ? 'sr-only' : ''}`} role="status" aria-live="polite">{view.message}</p>
        </div>

        <div className="side-col">
          {game === 'cricket' ? <CricketBoard rules={rules} lastBalls={view.lastBalls} /> : rules && <SignBoard rules={rules} />}

          {stage === 'setup' && (
            <div className="card step">
              <h2 className="card-title">First to how many points?</h2>
              <div className="step-btns">
                {FIRST_TO.map((n) => <Choice key={n} o={byId('setup', n)} label={`First to ${n}`} primary={n === 5} picked={picked} onPick={pickChoice} />)}
              </div>
              <HandsFreeNote how={handsFree} />
            </div>
          )}
          {stage === 'call' && (
            <div className="card step">
              <h2 className="card-title">The toss: odd or even?</h2>
              <p className="step-note">Then both show 1 to 10. The sum decides who wins the toss.</p>
              <div className="step-btns">
                <Choice o={byId('call', 'odd')} label="Odd" primary picked={picked} onPick={pickChoice} />
                <Choice o={byId('call', 'even')} label="Even" picked={picked} onPick={pickChoice} />
              </div>
              <HandsFreeNote how={handsFree} />
            </div>
          )}
          {stage === 'choose' && (
            <div className="card step">
              <h2 className="card-title">You won the toss. Bat or bowl?</h2>
              <div className="step-btns">
                <Choice o={byId('choose', 'bat')} label="Bat first" primary picked={picked} onPick={pickChoice} />
                <Choice o={byId('choose', 'bowl')} label="Bowl first" picked={picked} onPick={pickChoice} />
              </div>
              <HandsFreeNote how={handsFree} />
            </div>
          )}

          {(stage === 'round' || prompt || handsFree === 'say') && (
            <div className="card input">
              {mode === 'say' && voice.ready && (choiceStage
                ? <ListenView key={`choice-${choiceStage}`} voice={voice} game={game} reading={!picked} again={listenAgain} onMove={pickSaid} onUnsure={choiceUnsure} lang={lang} parse={choiceParse} label={choiceLabel} hint={sayHint(stage)} />
                : <ListenView voice={voice} game={game} reading={reading} onMove={onSay} onUnsure={askAgain} lang={lang} />)}
              {stage === 'round' && mode === 'show' && misses >= 2 && <p className="pad-invite" role="status">The camera finds your hand hard to read just now. Tap your number here: it counts just the same.</p>}
              {stage === 'round' && <TapPad game={game} enabled={inRound} onMove={tap} slim={slim} pressed={pressed} picked={round?.phase === 'result' ? reveal?.you : null} />}
              {stage === 'round' && keyMoves < 3 && <p className="key-tip">{KEY_TIP[game]}</p>}
              {/* the buttons first: they always work; the camera's or the microphone's start below them */}
              {prompt === 'cam' && <CameraPrompt status={cam.status} onAllow={cam.allow} />}
              {prompt === 'voice' && <VoicePrompt voice={voice} game={game} lang={lang} setLang={setLang} />}
              {stage === 'round' && <p className="input-note">{inRound ? (round.kind === 'toss' ? 'Toss: show any number from 1 to 10.' : round.kind === 'ball' ? (rules.innings.at(-1).batter === 0 ? 'You bat: your number is your runs, unless the computer shows the same.' : 'You bowl: show the same number as the computer to get it out.') : 'Your sign.') : round?.phase === 'result' ? 'Next round in a moment.' : 'The computer is sealing its move…'}</p>}
            </div>
          )}

          {stage === 'over' && <MatchEnd game={game} view={view} onAgain={() => pickChoice('again')} hint={<SignHint sign={6} />} />}
          <Expected game={game} reveal={reveal} reads={view.reads} />
          <div className="tools">
            <SignGuide game={game} />
            <details className="more">
              <summary aria-label="More"><Icon name="more" /><span>More</span></summary>
              <div className="more-menu">
                <p className="tools-note">What the computer learns about how you play stays in this browser, separately for each game. Forget me removes it.</p>
                <button type="button" className="btn btn--sm btn--line" onClick={actions.forget}><Icon name="reset" />Forget me</button>
              </div>
            </details>
          </div>
        </div>
      </div>
    </section>
  );
}

const byId = (stage, id) => CHOICES[stage].find((o) => o.id === id);
function labelOfChoice(stage, id) {
  if (stage === 'setup') return `First to ${id}`;
  return { odd: 'Odd', even: 'Even', bat: 'Bat first', bowl: 'Bowl first', again: 'Play again' }[id] ?? String(id);
}
const sayHint = (stage) => ({ call: 'Say "odd" or "even".', choose: 'Say "bat" or "bowl".', setup: 'Say "three", "five" or "ten".', over: 'Say "play again".' })[stage];

/** The sign for a choice, written next to it: a small drawn hand and its name. */
export function SignHint({ sign }) {
  return (
    <span className="pick-sign">
      <span className="pick-hand" aria-hidden="true"><Hand shape={shapeOf('cricket', sign)} who="you" /></span>
      <span>{signText(sign)}</span>
    </span>
  );
}

function Choice({ o, label, primary = false, picked, onPick }) {
  return (
    <button type="button" className={`btn pick ${primary ? 'btn--primary' : 'btn--line'} ${picked === o.id ? 'is-picked' : ''}`} onClick={() => onPick(o.id)} autoFocus={primary} data-main={primary || undefined} aria-keyshortcuts={o.key}>
      <span className="pick-label">{label}</span>
      <SignHint sign={o.sign} />
      <kbd aria-hidden="true">{o.key}</kbd>
    </button>
  );
}

function HandsFreeNote({ how }) {
  if (!how) return null;
  return <p className="step-note step-hands">{how === 'show' ? 'Show the sign to the camera, or tap.' : 'Say it, or tap.'}</p>;
}
