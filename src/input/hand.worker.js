// The hand model off the page's main thread. Messages:
//   in:  { type: 'load', base }  { type: 'frame', id, frame: ImageBitmap, time }
//   out: { type: 'progress', done, total }  { type: 'ready', delegate }  { type: 'hands', id, hands }  { type: 'error', message }
import { loadHandEngine } from './handEngine.js';

let engine = null;

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      engine = await loadHandEngine(m.base, (done, total) => self.postMessage({ type: 'progress', done, total }));
      self.postMessage({ type: 'ready', delegate: engine.delegate });
    } else if (m.type === 'frame') {
      const hands = engine ? engine.detect(m.frame, m.time) : [];
      m.frame.close?.();
      self.postMessage({ type: 'hands', id: m.id, hands });
    }
  } catch (err) {
    m.frame?.close?.();
    self.postMessage({ type: 'error', message: String(err?.message || err), during: m.type });
  }
};
