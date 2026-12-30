// The best strategy the rules of Hand Cricket give, before the computer knows anything about you.
// Both sides mix their numbers so the other side can't gain by any choice.
//
// One open innings (no target): find V, the runs the innings is worth, so that
//   sum over s = 1..10 of s / (s + V) = 1          (V is about 48.1)
// The bowler plays s with chance s / (s + V): then every number is worth exactly V to the batter,
// because (1 - s/(s+V)) × (s + V) = V. The batter plays s with a chance in proportion to 1 / (s + V):
// then every number the bowler picks gives the batter the same.
//
// A chase, r runs needed: each ball is a small game. If the batter plays s and the bowler a different
// number, the batter's chance of winning becomes g(s) = f(r - s) (1 once r - s ≤ 0). The same number
// is out: worth o = 0, or 1/2 when r = 1 (out one short is a tie). This game has the same shape, so
// with v = f(r):  bowler p(s) = (g(s) - v) / (g(s) - o),  batter x(s) ∝ 1 / (g(s) - o),
// over the numbers with g(s) > v, and v makes the bowler's chances add up to 1.
// f is calculated backwards from the target: f(1), f(2), ... f(r).

export const NUMS = 10;

/** Solve sum of (g_s - v) / (g_s - o) over g_s > v = 1 for v; returns { value, bat, bowl }. */
export function solveBall(g, o) {
  const f = (v) => g.reduce((sum, gs) => sum + (gs > v ? (gs - v) / (gs - o) : 0), 0);
  let lo = o;
  let hi = Math.max(...g);
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 1) lo = mid;
    else hi = mid;
  }
  const v = (lo + hi) / 2;
  const bowl = g.map((gs) => (gs > v ? (gs - v) / (gs - o) : 0));
  const inv = g.map((gs) => (gs > v ? 1 / (gs - o) : 0));
  const t = inv.reduce((a, b) => a + b, 0);
  const bs = bowl.reduce((a, b) => a + b, 0);
  return { value: v, bat: inv.map((x) => x / t), bowl: bowl.map((x) => x / bs) };
}

// ── open innings ──
function solveOpen() {
  let lo = 0;
  let hi = 1000;
  for (let it = 0; it < 100; it++) {
    const V = (lo + hi) / 2;
    let sum = 0;
    for (let s = 1; s <= NUMS; s++) sum += s / (s + V);
    if (sum > 1) lo = V;
    else hi = V;
  }
  const V = (lo + hi) / 2;
  const bowl = Array.from({ length: NUMS }, (_, i) => (i + 1) / (i + 1 + V));
  const inv = Array.from({ length: NUMS }, (_, i) => 1 / (i + 1 + V));
  const t = inv.reduce((a, b) => a + b, 0);
  return { value: V, bat: inv.map((x) => x / t), bowl };
}
export const OPEN = solveOpen();

// ── chase: f[r] is the batter's chance of winning with r runs needed, filled in as needed ──
const chase = [{ value: 1, bat: null, bowl: null }]; // chase[0]: already reached
export function chaseBall(r) {
  if (!Number.isInteger(r) || r < 1) throw new Error('Runs needed must be 1 or more');
  for (let k = chase.length; k <= r; k++) {
    const g = Array.from({ length: NUMS }, (_, i) => (k - (i + 1) <= 0 ? 1 : chase[k - (i + 1)].value));
    chase[k] = solveBall(g, k === 1 ? 0.5 : 0);
  }
  return chase[r];
}

/** The rules' strategy for one ball. need: runs the batter needs, or null in the first innings. */
export const ruleStrategy = (need) => (need === null || need === undefined ? OPEN : chaseBall(need));
