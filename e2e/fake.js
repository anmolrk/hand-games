// Browser tests with a fake camera and simulated hands (the test build only, see handTracker.js).
// The camera is a painted canvas (bright or dark), the "hand" is made-up points: this proves the
// game's flow, not that a real hand is read. Real hands: the ?debug hand test on the dev server.
import { makeHand, place } from '../test/helpers/hand.js';

export const FAKE_URL = 'http://localhost:4393/';

const F = ['index', 'middle', 'ring', 'pinky'];
const SHAPES = {
  1: ['wrapped', 1], 2: ['wrapped', 2], 3: ['wrapped', 3], 4: ['wrapped', 4], 10: ['wrapped', 0],
  5: ['out', 4], 6: ['out', 0], 7: ['out', 1], 8: ['out', 2], 9: ['out', 3],
  open: ['out', 4], fist: ['wrapped', 0], up: ['up', 0],
};

/** MediaPipe-style points for a sign: a cricket number, 'open', 'fist' or 'up'. size: the share of the picture. */
export function handOf(sign, { size = 3 } = {}) {
  const [thumb, n] = SHAPES[sign];
  const world = place(makeHand({ thumb, ...Object.fromEntries(F.map((f, i) => [f, i < n ? 'out' : 'in'])) }));
  const image = world.map((p) => ({ x: 0.5 + p.x * size, y: 0.75 - p.y * size, z: p.z }));
  return { world, image, side: 'Right' };
}

/**
 * Before the page loads: a fake camera and microphone, simulated hands (setHands), and a fake speech
 * recognition that hears window.__say. o: { dark, loadMs, firstLookMs, lookMs, deny: ['camera'|'microphone'] }
 */
export async function fakeDevices(page, o = {}) {
  await page.addInitScript((o) => {
    window.__hands = [];
    window.__fakeHands = () => window.__hands;
    window.__asked = [];
    if (o.loadMs != null) window.__fakeLoadMs = o.loadMs;
    if (o.firstLookMs != null) window.__fakeFirstLookMs = o.firstLookMs;
    if (o.lookMs != null) window.__fakeLookMs = o.lookMs;
    window.__camColor = o.dark ? '#090909' : '#8c8c8c';
    const fakeGet = async (c) => {
      const what = c.video ? 'camera' : 'microphone';
      window.__asked.push(what);
      if ((o.deny || []).includes(what)) throw new DOMException('Permission denied', 'NotAllowedError');
      if (!c.video) {
        const ac = new AudioContext();
        return ac.createMediaStreamDestination().stream;
      }
      const cv = document.createElement('canvas');
      cv.width = 640; cv.height = 480;
      const g = cv.getContext('2d');
      const paint = () => { g.fillStyle = window.__camColor; g.fillRect(0, 0, 640, 480); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect((performance.now() / 5) % 600, 0, 40, 480); };
      paint();
      setInterval(paint, 50);
      const s = cv.captureStream(20);
      window.__camStream = s;
      return s;
    };
    // the camera's permission, so a test can take it away: window.__camPerm.revoke()
    const perm = { state: 'granted', onchange: null, revoke() { this.state = 'denied'; this.onchange?.(); } };
    window.__camPerm = perm;
    if (navigator.permissions) {
      const q = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (d) => (d?.name === 'camera' ? Promise.resolve(perm) : q(d));
    }
    // WebKit keeps its own method on the instance: replace it on the prototype too
    if (window.MediaDevices) Object.defineProperty(MediaDevices.prototype, 'getUserMedia', { value: fakeGet, configurable: true, writable: true });
    if (navigator.mediaDevices) Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: fakeGet, configurable: true, writable: true });
    // speech: hears the next of window.__sayQueue, else window.__say, a moment after it starts
    class FakeRecognition {
      start() {
        window.__listening = true;
        this._t = setTimeout(() => {
          window.__listening = false;
          const text = window.__sayQueue?.length ? window.__sayQueue.shift() : window.__say;
          if (window.__sayError) { this.onerror?.({ error: window.__sayError }); this.onend?.(); return; }
          if (text) {
            const alt = { transcript: text, confidence: 0.9 };
            const result = Object.assign([alt], { isFinal: true });
            this.onresult?.({ results: [result] });
          } else this.onerror?.({ error: 'no-speech' });
          this.onend?.();
        }, 250);
      }
      stop() {}
      abort() { clearTimeout(this._t); window.__listening = false; this.onend?.(); }
    }
    window.SpeechRecognition = FakeRecognition;
    window.webkitSpeechRecognition = FakeRecognition;
  }, o);
}

/** Show these hands to the camera from now on (none: no hand in the picture). */
export const setHands = (page, ...hands) => page.evaluate((h) => { window.__hands = h; }, hands);
export const showSign = (page, sign, opts) => setHands(page, handOf(sign, opts));
