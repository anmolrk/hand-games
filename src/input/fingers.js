// Reads a hand from its 21 points (MediaPipe hand landmarks), by the angles of the joints, so a
// tilted, turned or mirrored hand reads the same. Not by "tip above knuckle".
//
// points: 21 × { x, y, z }. Best are MediaPipe's world landmarks (metres, around the hand's centre):
// their angles and distances are true in 3D.
//   0 wrist · thumb 1 2 3 4 · index 5 6 7 8 · middle 9 10 11 12 · ring 13 14 15 16 · pinky 17 18 19 20
//
// Each finger is out (true), folded (false) or not sure (null). Not sure is never guessed.

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dist = (a, b) => len(sub(a, b));
const deg = (r) => (r * 180) / Math.PI;

/** The bend at joint j, in degrees: 0 when prev → j → next is a straight line. */
export function bend(points, prev, j, next) {
  const u = sub(points[j], points[prev]);
  const v = sub(points[next], points[j]);
  const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len(u) * len(v) || 1);
  return deg(Math.acos(Math.max(-1, Math.min(1, c))));
}

// the four fingers: MCP, PIP, DIP, tip
export const FINGERS = { index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };

// limits, in degrees: a finger is out when its middle joints are nearly straight, folded when they bend a lot
export const LIMITS = {
  fingerOutPip: 42, fingerOutDip: 55, fingerOutMcp: 50,
  fingerInPip: 65, fingerInSum: 110,
  thumbOutBend: 32, thumbInBend: 42,
  thumbOutIndex: 0.4, thumbInIndex: 0.3, thumbOutCentre: 0.85,
};

export function fingerState(points, name) {
  const [m, p, d, t] = FINGERS[name];
  const mcp = bend(points, 0, m, p);
  const pip = bend(points, m, p, d);
  const dip = bend(points, p, d, t);
  if (pip < LIMITS.fingerOutPip && dip < LIMITS.fingerOutDip && mcp < LIMITS.fingerOutMcp) return true;
  if (pip > LIMITS.fingerInPip || mcp + pip > LIMITS.fingerInSum) return false;
  return null;
}

/**
 * The thumb, the hard one. Three measurements, in palm lengths (wrist to middle knuckle) and degrees:
 *   bend:     how far the thumb turns from its base bone (1→2) to its tip (2→4): straight is near 0
 *   toIndex:  the gap from the tip to the nearest point of the index finger (5, 6, 7, 8)
 *   toCentre: the gap from the tip to the middle of the palm (0, 5, 9, 13, 17)
 * Out: straight, clear of the index finger, and away from the palm. Folded: bent a lot, or laid
 * against the index finger (a straight thumb along the index is still "in"). In between: not sure.
 */
export function thumbMeasure(points) {
  const palm = dist(points[0], points[9]) || 1;
  const c = [0, 5, 9, 13, 17].reduce((a, i) => ({ x: a.x + points[i].x / 5, y: a.y + points[i].y / 5, z: a.z + (points[i].z ?? 0) / 5 }), { x: 0, y: 0, z: 0 });
  return {
    bend: bend(points, 1, 2, 4),
    toIndex: Math.min(...[5, 6, 7, 8].map((i) => dist(points[4], points[i]))) / palm,
    toCentre: dist(points[4], c) / palm,
  };
}

export function thumbState(points) {
  const m = thumbMeasure(points);
  if (m.bend > LIMITS.thumbInBend || m.toIndex < LIMITS.thumbInIndex) return false;
  if (m.bend < LIMITS.thumbOutBend && m.toIndex > LIMITS.thumbOutIndex && m.toCentre > LIMITS.thumbOutCentre) return true;
  return null;
}

/** { thumb, index, middle, ring, pinky }, each true | false | null, and the measurements. */
export function readHand(points) {
  if (!Array.isArray(points) || points.length !== 21) return null;
  const out = { thumb: thumbState(points) };
  for (const name of Object.keys(FINGERS)) out[name] = fingerState(points, name);
  return out;
}

/** How many of the four fingers are out, or null if one of them is not sure. */
export function fourFingers(hand) {
  const fs = [hand.index, hand.middle, hand.ring, hand.pinky];
  if (fs.some((f) => f === null)) return null;
  return fs.filter(Boolean).length;
}

/** The size of a hand in the picture (wrist to middle knuckle), to find the nearer of two hands. */
export function handSize(imagePoints, aspect = 1) {
  const a = imagePoints[0];
  const b = imagePoints[9];
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

/** Of the hands MediaPipe found ({ image, world }), the nearer one: the largest in the picture. */
export function nearestHand(hands, aspect = 1) {
  if (!hands?.length) return null;
  return hands.reduce((a, b) => (handSize(b.image, aspect) > handSize(a.image, aspect) ? b : a));
}
