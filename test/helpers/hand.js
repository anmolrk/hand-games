// Made-up hands for the finger tests: a small kinematic model with MediaPipe's 21 points, in metres,
// palm in the x-y plane, fingers along +y, the palm side facing +z (a right hand, palm to the camera).
// Fingers curl towards the palm (+z). Then the whole hand is turned, tilted, mirrored (a left hand)
// and given noise. Real stored points from a camera are in test/fixtures/ when there are some.

const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const add = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];

const BASES = { index: [0.026, 0.084, 0], middle: [0.004, 0.09, 0], ring: [-0.016, 0.085, 0], pinky: [-0.034, 0.074, 0] };
const SPREAD = { index: 6, middle: 0, ring: -6, pinky: -13 }; // degrees, in the palm plane
const BONES = { index: [0.04, 0.024, 0.021], middle: [0.044, 0.028, 0.023], ring: [0.041, 0.026, 0.022], pinky: [0.032, 0.019, 0.018] };
// curl at MCP, PIP, DIP in degrees
export const FINGER_POSES = { out: [4, 6, 4], in: [72, 98, 62], half: [30, 48, 30], loose: [12, 18, 12], tight: [85, 110, 70] };

// thumb: CMC position, then three bone directions (CMC→MCP, MCP→IP, IP→tip)
const THUMB_CMC = [0.022, 0.022, 0.006];
const THUMB_BONES = [0.04, 0.033, 0.028];
export const THUMB_POSES = {
  out: [[0.8, 0.55, 0.15], [0.8, 0.6, 0.05], [0.75, 0.66, 0]], // spread out to the side
  up: [[0.5, 0.85, 0.2], [0.42, 0.9, 0.08], [0.38, 0.92, 0]], // thumbs up, on a fist
  wide: [[0.95, 0.3, 0.1], [0.97, 0.2, 0], [0.98, 0.15, -0.05]], // gun: straight out sideways
  wrapped: [[0.3, 0.7, 0.65], [-0.4, 0.5, 0.75], [-0.85, 0.2, 0.45]], // over a fist
  across: [[0.2, 0.8, 0.55], [-0.6, 0.6, 0.5], [-0.9, 0.3, 0.3]], // folded over the palm
  along: [[0.25, 0.95, 0.15], [0.1, 0.99, 0.1], [0.05, 1, 0.05]], // straight, but laid along the index
  half: [[0.6, 0.7, 0.3], [0.3, 0.75, 0.6], [-0.1, 0.55, 0.83]], // half bent: not sure
  flat: [[0.72, 0.69, 0.05], [0.86, 0.5, -0.02], [0.92, 0.36, -0.06]], // a flat, spread hand, tip bent back a little
  soft: [[0.75, 0.62, 0.1], [0.66, 0.54, 0.51], [0.48, 0.44, 0.76]], // relaxed, bent about 34°: not sure alone, out beside an open hand
  loose: [[0.45, 0.88, 0.12], [0.32, 0.94, 0.08], [0.26, 0.96, 0.05]], // straight, near the index finger: not sure
};

export function makeHand({ thumb = 'out', index = 'out', middle = 'out', ring = 'out', pinky = 'out' } = {}) {
  const pts = new Array(21);
  pts[0] = [0, 0, 0];
  let p = THUMB_CMC;
  pts[1] = p;
  THUMB_POSES[thumb].forEach((d, i) => { p = add(p, norm(d), THUMB_BONES[i]); pts[2 + i] = p; });
  const fingers = { index, middle, ring, pinky };
  const first = { index: 5, middle: 9, ring: 13, pinky: 17 };
  for (const [name, pose] of Object.entries(fingers)) {
    const psi = (SPREAD[name] * Math.PI) / 180;
    const d0 = [Math.sin(psi), Math.cos(psi), 0];
    let q = BASES[name];
    pts[first[name]] = q;
    let phi = 0;
    FINGER_POSES[pose].forEach((angle, i) => {
      phi += (angle * Math.PI) / 180;
      const d = [d0[0] * Math.cos(phi), d0[1] * Math.cos(phi), Math.sin(phi)];
      q = add(q, d, BONES[name][i]);
      pts[first[name] + 1 + i] = q;
    });
  }
  return pts;
}

function rotate(p, rx, ry, rz) {
  let [x, y, z] = p;
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  return [x, y, z];
}

/** Turn, tilt and mirror a hand, add noise; returns MediaPipe-style { x, y, z } points. */
export function place(pts, { rx = 0, ry = 0, rz = 0, mirror = false, noise = 0, scale = 1, rng = Math.random } = {}) {
  const gauss = () => Math.sqrt(-2 * Math.log(rng() || 1e-9)) * Math.cos(2 * Math.PI * rng());
  return pts.map((p) => {
    let q = rotate(p, rx, ry, rz).map((v) => v * scale);
    if (mirror) q = [-q[0], q[1], q[2]];
    return { x: q[0] + noise * gauss(), y: q[1] + noise * gauss(), z: q[2] + noise * gauss() };
  });
}
