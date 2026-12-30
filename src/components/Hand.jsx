// One set of drawn hands for every sign in every game, used everywhere: a palm, four fingers and a
// thumb. A finger is out or folded, the thumb is out, up or in. Changes of sign move the fingers
// (transform only), so a new sign is a small, real motion.
//   <Hand shape={shapeOf('cricket', 7)} who="you" />

const FINGERS = [
  // x of the finger's middle, width, length when out
  { x: 38, w: 15.5, len: 54 },
  { x: 54, w: 16.5, len: 61 },
  { x: 70, w: 15.5, len: 56 },
  { x: 85, w: 13.5, len: 44 },
];

/** The hand shape of a move: { thumb: 'out' | 'up' | 'in', fingers: [index, middle, ring, pinky] }. */
export function shapeOf(game, move) {
  const f = (n) => [0, 1, 2, 3].map((i) => i < n);
  if (game === 'cricket') {
    if (move === 10) return { thumb: 'in', fingers: f(0) };
    if (move <= 4) return { thumb: 'in', fingers: f(move) };
    if (move === 5) return { thumb: 'out', fingers: f(4) };
    if (move === 6) return { thumb: 'up', fingers: f(0) };
    return { thumb: 'out', fingers: f(move - 6) };
  }
  switch (move) {
    case 'snake':
    case 'scissors': return { thumb: 'in', fingers: [true, true, false, false] };
    case 'water':
    case 'paper': return { thumb: 'out', fingers: f(4) };
    case 'gun': return { thumb: 'up', fingers: [true, false, false, false] };
    case 'stone': return { thumb: 'in', fingers: f(0) };
    default: return null;
  }
}

export const FIST = { thumb: 'in', fingers: [false, false, false, false] };
export const OPEN = { thumb: 'out', fingers: [true, true, true, true] };

/** who: you (a warm hand) or cpu (the computer, a cool one); mirror draws it facing the other way. */
export default function Hand({ shape = FIST, who = 'you', mirror = false, className = '', title }) {
  const s = shape || FIST;
  return (
    <svg className={`hand hand--${who} ${mirror ? 'is-mirror' : ''} ${className}`} viewBox="0 0 120 150" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'} focusable="false">
      <g className="hand-in">
        {/* the fingers, behind the palm's top edge */}
        {FINGERS.map((g, i) => (
          <g key={i} className={`finger ${s.fingers[i] ? 'is-out' : ''}`} style={{ '--len': g.len }}>
            <rect x={g.x - g.w / 2} y={74 - g.len} width={g.w} height={g.len + 12} rx={g.w / 2} className="skin" />
            <path d={`M${g.x - g.w / 2 + 3} ${74 - g.len * 0.45}h${g.w - 6}`} className="crease" />
            <path d={`M${g.x - g.w / 2 + 3} ${74 - g.len * 0.75}h${g.w - 6}`} className="crease" />
            <rect x={g.x - g.w / 2 + 3} y={74 - g.len + 3} width={g.w - 6} height={Math.min(10, g.len * 0.2)} rx={(g.w - 6) / 2} className="nail" />
          </g>
        ))}
        {/* the palm */}
        <path className="skin" d="M42 150v-16h40v16z" />
        <path className="skin" d="M28 78c0-7 4-11 10-11h48c6 0 10 4 10 11v24c0 20-12 34-32 34h-6c-17 0-30-12-30-30z" />
        {/* folded fingers show their knuckles over the palm's top */}
        {FINGERS.map((g, i) => (
          <rect key={i} className={`knuckle ${s.fingers[i] ? '' : 'is-on'}`} x={g.x - g.w / 2} y={64} width={g.w} height={19} rx={g.w / 2.2} />
        ))}
        <path className="crease" d="M40 100c10 6 26 7 42 1" />
        {/* the thumb: out to the side, straight up, or folded over the palm */}
        <g className={`thumb thumb--${s.thumb}`}>
          <rect x="15" y="66" width="17" height="46" rx="8.5" className="skin" />
          <rect x="18" y="69" width="11" height="10" rx="5" className="nail" />
        </g>
      </g>
    </svg>
  );
}
