// The camera for the whole match: one stream, one look loop, shared by the setup, the choices and
// the balls. It starts only after allow() (the tap on "Play with my hand"), and never by itself.
//
//   status: off → loading (the model) → starting (the camera) → warming (one first look, the slowest)
//           → on. Or denied | failed, or lost when the camera stops in the middle (pulled out, or
//           the permission taken away).
//   useLooks(cam, fn): fn(look) for every look, look = { hand, hands, light, small, at }
//   tip: one short hint at a time, only when it helps: 'dark' | 'nohand' | 'closer' | null
import { useCallback, useEffect, useRef, useState } from 'react';
import { handTracker, startCamera, stopStream, LOOK_MS } from './handTracker.js';
import { nearestHand } from './fingers.js';

export const DARK_LIGHT = 25; // below this brightness for 2 seconds: "It is quite dark."
export const SMALL_HAND = 0.12; // wrist to middle knuckle, as a share of the picture's height
const DARK_MS = 2000;
const NO_HAND_MS = 1500;
const SMALL_MS = 1000;

export const TIPS = {
  dark: 'It is quite dark. Turn on a light or turn towards your screen.',
  closer: 'Come a little closer.',
  nohand: 'Hold your hand up in the picture.',
};

/** The hand's size in the picture: wrist to middle knuckle, as a share of the picture's height. */
export function handHeight(hand, aspect) {
  const a = hand.image[0];
  const b = hand.image[9];
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

/** Which tip to show, from how long each problem has lasted. Pure, for the tests. */
export function pickTip({ darkFor, noHandFor, smallFor, wantHand }) {
  if (darkFor >= DARK_MS) return 'dark';
  if (!wantHand) return null;
  if (noHandFor >= NO_HAND_MS) return 'nohand';
  if (smallFor >= SMALL_MS) return 'closer';
  return null;
}

export function useCamera() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const stream = useRef(null);
  const listeners = useRef(new Set());
  const [status, setStatus] = useState('off');
  const [starts, setStarts] = useState(0);
  const [progress, setProgress] = useState(0);
  const [allowed, setAllowed] = useState(false);
  const [tip, setTip] = useState(null);
  const wantRef = useRef(false); // set by the page: true while a hand is expected (for the hints)
  const run = useRef(0); // a new start (or off) ends the old one

  // also "start again" after the camera was lost
  const allow = useCallback(() => { run.current++; setAllowed(true); setStarts((n) => n + 1); setStatus('loading'); }, []);
  const off = useCallback(() => {
    run.current++;
    stopStream(stream.current);
    stream.current = null;
    setAllowed(false);
    setStatus('off');
    setTip(null);
  }, []);

  // load the model, start the camera, take one first look
  useEffect(() => {
    if (!allowed) return undefined;
    const my = run.current;
    let gone = false;
    const still = () => !gone && run.current === my;
    (async () => {
      try {
        if (handTracker().status !== 'ready') {
          setStatus('loading');
          await handTracker().load((done, total) => still() && setProgress(done / total));
        }
        if (!still()) return;
        setStatus('starting');
        // the video element is in the page once the camera is allowed
        for (let i = 0; i < 50 && !videoRef.current; i++) await new Promise((r) => setTimeout(r, 20));
        const s = await startCamera(videoRef.current);
        if (!still()) { stopStream(s); return; }
        stream.current = s;
        const lost = () => { if (still()) { setStatus('lost'); stopStream(stream.current); stream.current = null; } };
        s.getVideoTracks().forEach((t) => t.addEventListener('ended', lost));
        navigator.permissions?.query?.({ name: 'camera' }).then((p) => { p.onchange = () => { if (p.state === 'denied') lost(); }; }).catch(() => {});
        setStatus('warming');
        // the first look is the slowest: do it now, before the game counts on the camera
        for (let i = 0; i < 100 && !videoRef.current?.videoWidth; i++) await new Promise((r) => setTimeout(r, 30));
        await handTracker().detect(videoRef.current);
        if (still()) setStatus('on');
      } catch (err) {
        if (!still()) return;
        setStatus(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'denied' : 'failed');
      }
    })();
    return () => { gone = true; };
  }, [allowed, starts]);

  // stop the camera when the page goes away
  useEffect(() => () => { run.current++; stopStream(stream.current); }, []);

  // the looks: about 15 per second, never two at once, paused while the tab is hidden
  useEffect(() => {
    if (status !== 'on') return undefined;
    let stop = false;
    let timer = null;
    const css = getComputedStyle(document.documentElement);
    const lineColor = css.getPropertyValue('--hand-line').trim() || '#fff';
    const dotColor = css.getPropertyValue('--hand-dot').trim() || '#fdb827';
    const since = { dark: null, noHand: null, small: null };
    const look = async () => {
      if (stop) return;
      const t0 = performance.now();
      const v = videoRef.current;
      if (!document.hidden && v?.videoWidth) {
        const hands = await handTracker().detect(v);
        if (stop) return;
        const aspect = v.videoWidth / v.videoHeight;
        const hand = nearestHand(hands, aspect);
        const light = handTracker().light;
        const small = !!hand && handHeight(hand, aspect) < SMALL_HAND;
        const at = performance.now();
        since.dark = light !== null && light < DARK_LIGHT ? since.dark ?? at : null;
        since.noHand = hand ? null : since.noHand ?? at;
        since.small = small ? since.small ?? at : null;
        const t = pickTip({ darkFor: since.dark ? at - since.dark : 0, noHandFor: since.noHand ? at - since.noHand : 0, smallFor: since.small ? at - since.small : 0, wantHand: wantRef.current });
        setTip((old) => (old === t ? old : t));
        if (canvasRef.current) draw(canvasRef.current, v, hands, hand, lineColor, dotColor);
        const l = { hand, hands, light, small, at };
        listeners.current.forEach((f) => f(l));
      }
      timer = setTimeout(look, Math.max(0, LOOK_MS - (performance.now() - t0)));
    };
    look();
    return () => { stop = true; clearTimeout(timer); };
  }, [status]);

  return { status, progress, allowed, allow, off, videoRef, canvasRef, listeners, tip, want: wantRef, ready: status === 'on' };
}

/** Call fn(look) for every look of the camera, always the newest fn. */
export function useLooks(cam, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const f = (l) => ref.current(l);
    cam.listeners.current.add(f);
    return () => cam.listeners.current.delete(f);
  }, [cam.listeners]);
}

const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

/** The hand's points over the mirrored picture (drawn with object-fit: cover). */
export function draw(cv, v, hands, chosen, line, dot) {
  const ctx = cv.getContext('2d');
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const scale = Math.max(w / v.videoWidth, h / v.videoHeight);
  const dw = v.videoWidth * scale;
  const dh = v.videoHeight * scale;
  const ox = (w - dw) / 2;
  const oy = (h - dh) / 2;
  const at = (p) => [w - (ox + p.x * dw), oy + p.y * dh];
  for (const hand of hands) {
    ctx.globalAlpha = hand !== chosen ? 0.35 : 1;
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
