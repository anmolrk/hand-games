// The hand test, on the dev server only (?debug): every cricket number 1 to 10, three times with each
// hand. Each prompt gives 2 seconds to get ready, then reads like the game (same steady counting, up to
// 4 seconds). It counts right, wrong and not sure, and saves the hand points as a file for the tests.
// No picture is kept or sent: only the 21 points of each look.
import { useEffect, useRef, useState } from 'react';
import { handTracker, startCamera, stopStream, LOOK_MS } from '../input/handTracker.js';
import { nearestHand } from '../input/fingers.js';
import { makePlan, toFrame, readFrame, verdict, summarize, MAX_FRAMES, HAND_TEST_VERSION } from '../input/handTest.js';
import { createSteady } from '../input/steady.js';
import Hand, { shapeOf } from './Hand.jsx';
import { draw } from './CameraView.jsx';

const READY_MS = 2000;
const GIVE_UP_MS = 4000;
const SHOW_MS = 1100;
const steadyCricket = () => createSteady({ looks: 5, slow: { 10: 9 }, still: { 10: 0.035 } });

export default function HandTest() {
  const video = useRef(null);
  const canvas = useRef(null);
  const stream = useRef(null);
  const [status, setStatus] = useState('off'); // off | loading | starting | on | failed
  const [progress, setProgress] = useState(0);
  const [plan] = useState(() => makePlan());
  const [trials, setTrials] = useState([]); // finished trials
  const [phase, setPhase] = useState('ready'); // ready | reading | shown | paused | done
  const [now, setNow] = useState(null); // what the current look reads
  const [last, setLast] = useState(null); // the last finished trial
  const st = useRef({ phase: 'ready', frames: [], steady: steadyCricket(), since: 0 });
  const index = trials.length;
  const current = plan[index] ?? null;

  const begin = async () => {
    try {
      setStatus('loading');
      await handTracker().load((d, t) => setProgress(d / t));
      setStatus('starting');
      stream.current = await startCamera(video.current);
      setStatus('on');
    } catch {
      setStatus('failed');
    }
  };
  useEffect(() => () => stopStream(stream.current), []);

  // the steps of one prompt: ready (2 s) → reading (until steady, at most 4 s) → shown (1 s) → next
  const go = (p) => { st.current.phase = p; setPhase(p); };
  useEffect(() => {
    if (status !== 'on' || !current) return undefined;
    if (phase === 'ready') {
      const t = setTimeout(() => {
        st.current = { ...st.current, frames: [], steady: steadyCricket(), since: performance.now() };
        go('reading');
      }, READY_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'shown') {
      const t = setTimeout(() => go(index >= plan.length ? 'done' : 'ready'), SHOW_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [status, phase, index, current, plan.length]);

  const finish = (got) => {
    const trial = { ...plan[trials.length], got, frames: st.current.frames };
    setLast(trial);
    setTrials((ts) => [...ts, trial]);
    go('shown');
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // the looks
  useEffect(() => {
    if (status !== 'on') return undefined;
    let stop = false;
    let timer = null;
    const ctx = canvas.current.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const line = css.getPropertyValue('--hand-line').trim() || '#fff';
    const dot = css.getPropertyValue('--hand-dot').trim() || '#fdb827';
    const look = async () => {
      if (stop) return;
      const t0 = performance.now();
      const v = video.current;
      if (!document.hidden && v?.videoWidth) {
        const hands = await handTracker().detect(v);
        if (stop) return;
        const hand = nearestHand(hands, v.videoWidth / v.videoHeight);
        const frame = hand ? toFrame(hand) : null;
        const value = frame ? readFrame(frame) : null;
        setNow(hand ? value : undefined);
        draw(ctx, canvas.current, v, hands, hand, line, dot);
        const s = st.current;
        if (s.phase === 'reading') {
          if (frame && s.frames.length < MAX_FRAMES) s.frames.push(frame);
          const r = s.steady.push(value, hand ? hand.image[0] : null);
          if (r.steady !== null) finishRef.current(r.steady);
          else if (performance.now() - s.since > GIVE_UP_MS) finishRef.current(null);
        }
      }
      timer = setTimeout(look, Math.max(0, LOOK_MS - (performance.now() - t0)));
    };
    look();
    return () => { stop = true; clearTimeout(timer); };
  }, [status]);

  const pause = () => go(phase === 'paused' ? 'ready' : 'paused');
  const redo = () => { setTrials((ts) => ts.slice(0, -1)); setLast(null); go('ready'); };
  useEffect(() => {
    const key = (e) => { if (e.code === 'Space' && status === 'on' && phase !== 'done') { e.preventDefault(); pause(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const save = () => {
    const day = new Date().toISOString().slice(0, 10);
    const data = { v: HAND_TEST_VERSION, kind: 'hand-points', day, trials };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `hand-points-${day}-${trials.length}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const sum = summarize(trials);
  return (
    <section className="htest" aria-labelledby="htest-title">
      <h1 id="htest-title">Hand test</h1>
      <p className="htest-lead">
        Every number from 1 to 10, three times with your right hand, then three times with your left. Get ready for 2
        seconds, then hold the sign until it is read. Space pauses. Only the 21 points of each look are kept, in this
        tab, until you save them.
      </p>
      <div className="htest-grid">
        <div className="cam">
          <div className={`cam-view ${phase === 'reading' ? 'is-reading' : ''}`}>
            <video ref={video} className="cam-video" playsInline muted aria-hidden="true" />
            <canvas ref={canvas} className="cam-points" aria-hidden="true" />
            {status === 'on' && now !== undefined && <span className="cam-read" aria-hidden="true">{now ?? '?'}</span>}
            {status === 'loading' && <div className="cam-load"><span>Loading the hand model</span><progress max="1" value={progress} /></div>}
            {status === 'starting' && <div className="cam-load"><span>Starting the camera…</span></div>}
          </div>
          {status === 'off' && <button type="button" className="btn btn--primary" onClick={begin}>Start the camera</button>}
          {status === 'failed' && <p className="msg msg--error" role="alert">The camera or the hand model could not start.</p>}
        </div>
        <div className="card htest-side">
          {current && phase !== 'done' ? (
            <>
              <p className="htest-count mono">{index + 1} of {plan.length}</p>
              <div className="htest-ask">
                <span className="htest-hand"><Hand shape={shapeOf('cricket', current.want)} who="you" mirror={current.hand === 'left'} /></span>
                <p>Show <strong className="htest-num">{current.want}</strong> with your <strong>{current.hand}</strong> hand</p>
              </div>
              <p className="htest-phase" aria-live="polite">
                {status !== 'on' ? 'Start the camera first.' : phase === 'reading' ? 'Reading…' : phase === 'paused' ? 'Paused.' : 'Get ready…'}
              </p>
              {last && <p className={`htest-last is-${verdict(last.want, last.got)}`} aria-live="polite">{resultLine(last)}</p>}
              <div className="end-actions">
                <button type="button" className="btn btn--sm" onClick={pause} disabled={status !== 'on'}>{phase === 'paused' ? 'Go on' : 'Pause'}</button>
                <button type="button" className="btn btn--sm btn--ghost" onClick={redo} disabled={!trials.length}>Redo the last one</button>
              </div>
            </>
          ) : (
            <>
              <p className="htest-phase">All {plan.length} done. Save the hand points and put the file in test/fixtures/hands/.</p>
              {last && <p className={`htest-last is-${verdict(last.want, last.got)}`}>{resultLine(last)}</p>}
            </>
          )}
          <Tally sum={sum} />
          <button type="button" className="btn btn--primary" onClick={save} disabled={!trials.length}>Save hand points ({trials.length})</button>
        </div>
      </div>
    </section>
  );
}

const resultLine = (t) => {
  const v = verdict(t.want, t.got);
  const was = `Last one, ${t.want} (${t.hand}):`;
  if (v === 'right') return `${was} read ${t.got}, right.`;
  if (v === 'wrong') return `${was} read ${t.got}, wrong.`;
  return t.frames.length ? `${was} not sure.` : `${was} no hand seen.`;
};

function Tally({ sum }) {
  if (!sum.n) return null;
  const row = (label, c) => (
    <tr key={label}><th scope="row">{label}</th><td>{c.right}</td><td>{c.wrong}</td><td>{c.unsure}</td><td>{c.n}</td></tr>
  );
  return (
    <div className="seals-scroll">
      <table className="seals-table">
        <thead><tr><th scope="col" /><th scope="col">Right</th><th scope="col">Wrong</th><th scope="col">Not sure</th><th scope="col">Of</th></tr></thead>
        <tbody>
          {row('All', sum)}
          {row('Right hand', sum.byHand.right)}
          {row('Left hand', sum.byHand.left)}
          {Object.keys(sum.byNumber).sort((a, b) => a - b).map((n) => row(n, sum.byNumber[n]))}
        </tbody>
      </table>
      {sum.mistakes.length > 0 && <p className="htest-miss">Wrong: {sum.mistakes.map((m) => `${m.want}→${m.got} (${m.hand})`).join(', ')}</p>}
    </div>
  );
}
