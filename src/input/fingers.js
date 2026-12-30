// Small helpers for MediaPipe's 21 hand points: the bend at a joint, which points make each finger,
// and which of two hands is nearer. The reading itself is the trained model in handModel.js.
//
// points: 21 × { x, y, z }. Best are MediaPipe's world landmarks (metres, around the hand's centre):
// their angles and distances are true in 3D.
//   0 wrist · thumb 1 2 3 4 · index 5 6 7 8 · middle 9 10 11 12 · ring 13 14 15 16 · pinky 17 18 19 20

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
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
