// The hand model, the same code in a worker or (if a worker can't run it) on the page.
// Downloads the wasm files and the model from this site only, with progress, then finds hands.
// No picture ever leaves the device: frames go to this code and nowhere else.

import { HandLandmarker } from '@mediapipe/tasks-vision';

async function fetchWithProgress(url, expected, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onBytes(buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.byteLength;
    onBytes(value.byteLength);
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out.buffer;
}

/**
 * Load everything. base: the address of /mediapipe/. onProgress(done, total) in bytes.
 * Returns { detect(frame, time) → hands, close(), delegate }.
 */
export async function loadHandEngine(base, onProgress = () => {}) {
  const sizes = await (await fetch(`${base}wasm/sizes.json`)).json();
  const total = Object.values(sizes).reduce((a, b) => a + b, 0);
  let done = 0;
  const tick = (n) => { done += n; onProgress(Math.min(done, total), total); };
  const [js, wasm, model] = await Promise.all([
    fetchWithProgress(`${base}wasm/vision_wasm_module_internal.js`, sizes['wasm/vision_wasm_module_internal.js'], tick),
    fetchWithProgress(`${base}wasm/vision_wasm_module_internal.wasm`, sizes['wasm/vision_wasm_module_internal.wasm'], tick),
    fetchWithProgress(`${base}hand_landmarker.task`, sizes['hand_landmarker.task'], tick),
  ]);
  const fileset = {
    wasmLoaderPath: URL.createObjectURL(new Blob([js], { type: 'text/javascript' })),
    wasmBinaryPath: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
  };
  const options = (delegate) => ({
    baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.5,
    ...(delegate === 'GPU' && typeof OffscreenCanvas !== 'undefined' ? { canvas: new OffscreenCanvas(1, 1) } : {}),
  });
  let landmarker;
  let delegate = 'GPU';
  try {
    landmarker = await HandLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    delegate = 'CPU';
    landmarker = await HandLandmarker.createFromOptions(fileset, options('CPU'));
  }
  let last = 0;
  return {
    delegate,
    detect(frame, time) {
      const t = Math.max(time, last + 1); // VIDEO mode needs rising times
      last = t;
      const r = landmarker.detectForVideo(frame, t);
      return (r.landmarks || []).map((image, i) => ({
        image: image.map(({ x, y, z }) => ({ x, y, z })),
        world: (r.worldLandmarks?.[i] || []).map(({ x, y, z }) => ({ x, y, z })),
        side: r.handedness?.[i]?.[0]?.categoryName ?? null,
        score: r.handedness?.[i]?.[0]?.score ?? null,
      }));
    },
    close() { landmarker.close(); },
  };
}
