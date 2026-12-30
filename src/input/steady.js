// A sign counts when it is the same for several looks in a row. A fist (10 in cricket) needs more
// looks and a hand held still, because a resting hand is often a fist.
//   const s = createSteady({ looks: 5, slow: { 10: 9 }, still: { 10: 0.04 } })
//   s.push(value, wrist) → { value, count, steady }    steady: the counted move, or null
// wrist: the wrist point in the picture (0..1), to see if the hand is held still.

export function createSteady({ looks = 5, slow = {}, still = {} } = {}) {
  let value = null;
  let count = 0;
  let path = [];
  return {
    push(v, wrist = null) {
      if (v === null || v !== value) {
        value = v;
        count = v === null ? 0 : 1;
        path = wrist ? [wrist] : [];
      } else {
        count += 1;
        if (wrist) path.push(wrist);
      }
      const need = slow[value] ?? looks;
      let ok = value !== null && count >= need;
      if (ok && still[value] !== undefined) {
        const recent = path.slice(-need);
        const xs = recent.map((p) => p.x);
        const ys = recent.map((p) => p.y);
        const moved = recent.length ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : Infinity;
        ok = moved <= still[value];
      }
      return { value, count, steady: ok ? value : null };
    },
    reset() {
      value = null;
      count = 0;
      path = [];
    },
  };
}
