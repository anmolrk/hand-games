// Copies the two wasm files the hand model needs from node_modules into public/mediapipe/wasm/,
// so the site serves them itself. The module build is used because it also runs in a module worker.
// The model (public/mediapipe/hand_landmarker.task) is kept in the repo.
import { copyFileSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const to = join(root, 'public/mediapipe/wasm');
const FILES = ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'];
const LIMIT = 25 * 1024 * 1024; // Cloudflare's limit for one static file

mkdirSync(to, { recursive: true });
for (const f of FILES) {
  copyFileSync(join(from, f), join(to, f));
  const size = statSync(join(to, f)).size;
  if (size > LIMIT) throw new Error(`${f} is ${size} bytes, over Cloudflare's 25 MiB limit`);
}
copyFileSync(join(root, 'node_modules/@mediapipe/tasks-vision/LICENSE'), join(to, 'LICENSE'));

// sizes, so the page can show download progress even when the server compresses the files
const sizes = Object.fromEntries(FILES.map((f) => [`wasm/${f}`, statSync(join(to, f)).size]));
sizes['hand_landmarker.task'] = statSync(join(root, 'public/mediapipe/hand_landmarker.task')).size;
writeFileSync(join(to, 'sizes.json'), JSON.stringify(sizes));
