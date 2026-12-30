// The page's side of the hand model: loads it once (in a worker if that works, otherwise on the
// page) and finds hands in the camera picture, at most about 15 looks per second. A dark picture is
// helped first (lowLight.js), and its brightness is kept in `light`.
//
// Browser tests only (the "e2e" build, never the site): when the page sets window.__fakeHands, the
// model is not loaded and detect() returns window.__fakeHands() — simulated hand points, no real hand.
import { createLowLight } from './lowLight.js';

const FAKE = import.meta.env?.MODE === 'e2e';
const BASE = `${import.meta.env?.BASE_URL ?? '/'}mediapipe/`;
export const LOOK_MS = 66; // about 15 looks per second
if (FAKE && typeof window !== 'undefined') window.__createLowLight = createLowLight; // for the dark-picture test

let shared = null;

/** The one tracker of this page. */
export function handTracker() {
  if (!shared) shared = createTracker();
  return shared;
}

function createTracker() {
  let status = 'idle'; // idle | loading | ready | failed
  let loading = null;
  let worker = null;
  let engine = null; // main-thread fallback
  let where = null; // 'worker' | 'page'
  let nextId = 1;
  let light = null; // brightness of the last picture, 0 to 255
  let fake = null;
  const lowLight = createLowLight();
  const waiting = new Map();

  function viaWorker(onProgress) {
    return new Promise((resolve, reject) => {
      let w;
      try {
        w = new Worker(new URL('./hand.worker.js', import.meta.url), { type: 'module' });
      } catch (err) {
        reject(err);
        return;
      }
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'progress') onProgress(m.done, m.total);
        else if (m.type === 'ready') { worker = w; resolve(m.delegate); }
        else if (m.type === 'hands') { waiting.get(m.id)?.resolve(m.hands); waiting.delete(m.id); }
        else if (m.type === 'error') {
          if (m.during === 'load') { w.terminate(); reject(new Error(m.message)); }
          else for (const [id, p] of waiting) { p.resolve([]); waiting.delete(id); }
        }
      };
      w.onerror = (e) => { e.preventDefault?.(); w.terminate(); reject(new Error(e.message || 'worker failed')); };
      w.postMessage({ type: 'load', base: new URL(BASE, location.href).href });
    });
  }

  async function onPage(onProgress) {
    const { loadHandEngine } = await import('./handEngine.js');
    engine = await loadHandEngine(new URL(BASE, location.href).href, onProgress);
    return engine.delegate;
  }

  return {
    get status() { return status; },
    get where() { return where; },
    get light() { return light; },
    /** Load the model; onProgress(done, total) in bytes. Safe to call again. */
    load(onProgress = () => {}) {
      if (loading) return loading;
      status = 'loading';
      loading = (async () => {
        if (FAKE && typeof window !== 'undefined' && window.__fakeHands) {
          fake = { looks: 0 };
          onProgress(1, 2);
          await new Promise((r) => setTimeout(r, window.__fakeLoadMs ?? 50));
          onProgress(2, 2);
          where = 'fake';
          status = 'ready';
          return;
        }
        try {
          await viaWorker(onProgress);
          where = 'worker';
        } catch {
          await onPage(onProgress);
          where = 'page';
        }
        status = 'ready';
      })().catch((err) => {
        status = 'failed';
        loading = null;
        throw err;
      });
      return loading;
    },
    /** Hands in one camera frame: [{ image, world, side, score }]. */
    async detect(video) {
      if (status !== 'ready' || !video.videoWidth) return [];
      const time = performance.now();
      const helped = lowLight.help(video, video.videoWidth, video.videoHeight);
      light = helped.light;
      if (fake) {
        // the first look of a real model is slow; tests can make every look slow too
        const ms = fake.looks++ === 0 ? window.__fakeFirstLookMs ?? 0 : window.__fakeLookMs ?? 0;
        await new Promise((r) => setTimeout(r, ms));
        return window.__fakeHands?.() || [];
      }
      if (worker) {
        const frame = await createImageBitmap(helped.frame);
        const id = nextId++;
        return new Promise((resolve) => {
          waiting.set(id, { resolve });
          worker.postMessage({ type: 'frame', id, frame, time }, [frame]);
        });
      }
      return engine.detect(helped.frame, time);
    },
  };
}

/** Start the front camera. Returns the stream; stop it with stopStream. */
export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    audio: false,
  });
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play().catch(() => {});
  return stream;
}

export function stopStream(stream) {
  stream?.getTracks().forEach((t) => t.stop());
}

export const cameraSupported = () => !!navigator.mediaDevices?.getUserMedia;
