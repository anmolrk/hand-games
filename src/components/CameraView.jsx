// "Show": the camera and the hand model. Loads only after a tap on "Play with my hand", with
// progress. The picture never leaves the device. The hand's points are drawn over the mirrored
// picture with what they read, so you can see what it sees. A sign counts only after "show", when it
// is the same for several looks in a row; if it isn't sure, it asks again.
import { useEffect, useRef, useState } from 'react';
import { handTracker, startCamera, stopStream, LOOK_MS } from '../input/handTracker.js';
import { readHand, nearestHand } from '../input/fingers.js';
import { readSign } from '../input/signs.js';
import { createSteady } from '../input/steady.js';
import { CATALOG } from '../game/catalog.js';

const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const GIVE_UP_MS = 4000;
const DEBUG = new URLSearchParams(location.search).has('debug');
const SPREAD_HINT = 'Is your thumb out or folded? Spread it away from your fingers for 5, or fold it over your palm for 4.';
export const steadyFor = (game) => createSteady({
  looks: 5,
  // a resting hand is often a fist: it needs more looks and a hand held still
  slow: game === 'cricket' ? { 10: 9 } : game === 'sps' ? { stone: 9 } : {},
  still: game === 'cricket' ? { 10: 0.035 } : game === 'sps' ? { stone: 0.035 } : {},
});

export default function CameraView({ game, wanted, reading, onMove, onUnsure, onOff }) {
  const cat = CATALOG[game];
  const video = useRef(null);
  const canvas = useRef(null);
  const stream = useRef(null);
  const [status, setStatus] = useState(handTracker().status === 'ready' ? 'ready' : 'off'); // off | loading | ready | starting | on | denied | failed
  const [progress, setProgress] = useState(0);
  const [seen, setSeen] = useState(null); // what the hand reads now
  const [allowed, setAllowed] = useState(false); // the visitor tapped "Play with my hand"
  const readingRef = useRef(reading);
  const steady = useRef(steadyFor(game));
  const readSince = useRef(0);
  const lastHands = useRef(null);
  const cb = useRef({ onMove, onUnsure });
  cb.current = { onMove, onUnsure };
  readingRef.current = reading;

  // a new "show": start counting looks from zero
  useEffect(() => {
    steady.current.reset();
    readSince.current = reading ? performance.now() : 0;
  }, [reading]);

  // load the model, then the camera, only after the tap; stop the camera when it isn't needed
  useEffect(() => {
    if (!allowed || !wanted) return undefined;
    let gone = false;
    (async () => {
      try {
        if (handTracker().status !== 'ready') {
          setStatus('loading');
          await handTracker().load((done, total) => !gone && setProgress(done / total));
        }
        if (gone) return;
        setStatus('starting');
        stream.current = await startCamera(video.current);
        if (gone) { stopStream(stream.current); return; }
        setStatus('on');
      } catch (err) {
        if (gone) return;
        setStatus(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'denied' : 'failed');
      }
    })();
    return () => {
      gone = true;
      stopStream(stream.current);
      stream.current = null;
      setStatus((s) => (s === 'on' || s === 'starting' ? 'ready' : s));
    };
  }, [allowed, wanted]);

  // the looks: about 15 per second, never two at once, paused while the tab is hidden
  useEffect(() => {
    if (status !== 'on') return undefined;
    let stop = false;
    let timer = null;
    const ctx = canvas.current.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const lineColor = css.getPropertyValue('--hand-line').trim() || '#fff';
    const dotColor = css.getPropertyValue('--hand-dot').trim() || '#fdb827';
    const look = async () => {
      if (stop) return;
      const t0 = performance.now();
      if (!document.hidden && video.current?.videoWidth) {
        const v = video.current;
        const hands = await handTracker().detect(v);
        if (stop) return;
        const aspect = v.videoWidth / v.videoHeight;
        const hand = nearestHand(hands, aspect);
        lastHands.current = hand;
        const shape = hand ? readHand(hand.world.length === 21 ? hand.world : hand.image) : null;
        const value = shape ? readSign(game, shape) : null;
        const hint = value === null && game === 'cricket' ? shape?.hint ?? null : null;
        setSeen({ hand: !!hand, value, hint });
        draw(ctx, canvas.current, v, hands, hand, lineColor, dotColor);
        if (readingRef.current) {
          const r = steady.current.push(value, hand ? hand.image[0] : null);
          if (r.steady !== null) {
            readingRef.current = false;
            cb.current.onMove(r.steady);
          } else if (performance.now() - readSince.current > GIVE_UP_MS) {
            readingRef.current = false;
            cb.current.onUnsure(!hand ? 'I can\'t see a hand. Hold it up in the picture and show again.' : hint === 'spread' ? SPREAD_HINT : 'I could not read your hand for sure. Show it again, a little closer.');
          }
        }
      }
      timer = setTimeout(look, Math.max(0, LOOK_MS - (performance.now() - t0)));
    };
    look();
    return () => { stop = true; clearTimeout(timer); };
  }, [status, game]);

  if (!allowed || status === 'off') {
    return (
      <div className="cam cam--off">
        <p className="cam-line">The picture stays on this device. Only the 21 points of your hand are read, here in your browser.</p>
        <button type="button" className="btn btn--primary" onClick={() => setAllowed(true)}>Play with my hand</button>
        <p className="cam-small">About 12 MB to download once. Tap always works too.</p>
      </div>
    );
  }
  const label = seen?.value != null ? cat.label(seen.value) : seen?.hand ? '?' : '';
  return (
    <div className={`cam cam--${status} ${reading ? 'is-reading' : ''}`}>
      <div className="cam-view">
        <video ref={video} className="cam-video" playsInline muted aria-hidden="true" />
        <canvas ref={canvas} className="cam-points" aria-hidden="true" />
        {status === 'on' && label && <span className="cam-read" aria-hidden="true">{label}</span>}
        {status === 'loading' && (
          <div className="cam-load">
            <span>Loading the hand model</span>
            <progress max="1" value={progress} aria-label="Loading the hand model" />
            <span className="mono">{Math.round(progress * 100)}%</span>
          </div>
        )}
        {status === 'starting' && <div className="cam-load"><span>Starting the camera…</span></div>}
      </div>
      {status === 'denied' && <p className="msg msg--error" role="alert">The camera is not allowed. You can allow it in the browser's settings, or play by tap.</p>}
      {status === 'failed' && <p className="msg msg--error" role="alert">The camera or the hand model could not start. Tap still works.</p>}
      <div className="cam-foot">
        <span className="cam-state" aria-live="polite">{status === 'on' ? (reading ? (seen?.hint === 'spread' ? SPREAD_HINT : 'Reading your hand…') : 'Camera on. Wait for "show".') : ''}</span>
        {DEBUG && <button type="button" className="btn btn--sm btn--ghost" onClick={() => navigator.clipboard?.writeText(JSON.stringify(lastHands.current))}>Copy hand points</button>}
        <button type="button" className="btn btn--sm btn--ghost" onClick={() => { setAllowed(false); setStatus(handTracker().status === 'ready' ? 'ready' : 'off'); onOff(); }}>Camera off</button>
      </div>
    </div>
  );
}

export function draw(ctx, cv, v, hands, chosen, line, dot) {
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  // the video is drawn with object-fit: cover, mirrored; place the points the same way
  const scale = Math.max(w / v.videoWidth, h / v.videoHeight);
  const dw = v.videoWidth * scale;
  const dh = v.videoHeight * scale;
  const ox = (w - dw) / 2;
  const oy = (h - dh) / 2;
  const at = (p) => [w - (ox + p.x * dw), oy + p.y * dh];
  for (const hand of hands) {
    const faint = hand !== chosen;
    ctx.globalAlpha = faint ? 0.35 : 1;
    ctx.strokeStyle = line;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const [a, b] of BONES) {
      const [x1, y1] = at(hand.image[a]);
      const [x2, y2] = at(hand.image[b]);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    ctx.fillStyle = dot;
    for (const p of hand.image) {
      const [x, y] = at(p);
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
