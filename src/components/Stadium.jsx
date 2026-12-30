// A small evening stadium in SVG: floodlights, crowd, field and pitch.
// After a ball: short along the ground for small numbers, to the rope for 4 to 6, lofted for 7 and 8,
// into the crowd for 9 and 10. On an out the stumps fly and the lights flicker.
// Everything moves with transform and opacity only, and only once per ball.
import { memo } from 'react';
import { seeded } from '../lib/random.js';

// the crowd, placed once: rows along the stand
const CROWD = (() => {
  const rng = seeded(12);
  const people = [];
  for (let row = 0; row < 4; row++) {
    const y = 132 + row * 13;
    for (let x = 14 + (row % 2) * 7; x < 630; x += 13 + rng() * 4) {
      const lift = Math.abs(x - 320) / 320; // the stand curves down at the sides
      people.push({ x, y: y + lift * lift * 26, c: Math.floor(rng() * 5), d: (rng() * 0.25).toFixed(2), row });
    }
  }
  return people;
})();

function flightOf(runs) {
  if (runs >= 9) return 'crowd';
  if (runs >= 7) return 'lofted';
  if (runs >= 4) return 'long';
  return 'short';
}

const Crowd = memo(function Crowd() {
  return (
    <g className="crowd">
      {CROWD.map((p, i) => (
        <g key={i} className={`fan fan-${p.c}`} style={{ '--d': `${p.d}s` }}>
          <circle cx={p.x} cy={p.y} r="4.2" />
          <rect x={p.x - 5} y={p.y + 3} width="10" height="9" rx="4" />
        </g>
      ))}
    </g>
  );
});

function Light({ x, y, k }) {
  return (
    <g className="light" style={{ '--k': k }}>
      <circle className="light-glow" cx={x} cy={y} r="42" />
      <path className="pole" d={`M${x} ${y + 6}V${y + 120}`} />
      <rect className="lamp" x={x - 16} y={y - 9} width="32" height="16" rx="3" />
      {[-10, -3, 4, 11].map((d) => <circle key={d} className="bulb" cx={x + d - 0.5} cy={y - 1} r="2.4" />)}
    </g>
  );
}

export default function Stadium({ reveal, flash }) {
  const ball = reveal && reveal.kind === 'ball' ? reveal : null;
  const flight = ball && !ball.out ? flightOf(ball.runs) : null;
  const key = flash ?? 0;
  return (
    <svg className={`stadium ${ball?.out ? 'is-out' : ''} ${flight === 'crowd' ? 'is-six' : ''}`} key={key} viewBox="0 0 640 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="sky-top" /><stop offset="1" className="sky-low" /></linearGradient>
        <radialGradient id="glow"><stop offset="0" className="glow-in" /><stop offset="1" className="glow-out" /></radialGradient>
        <clipPath id="field-clip"><ellipse cx="320" cy="330" rx="390" ry="150" /></clipPath>
      </defs>
      <rect width="640" height="320" fill="url(#sky)" />
      {[[60, 30], [150, 18], [250, 40], [390, 22], [500, 36], [585, 16], [330, 12]].map(([x, y]) => <circle key={x} className="star" cx={x} cy={y} r="1.2" />)}
      <g className="lights">
        <Light x={44} y={40} k={0} />
        <Light x={596} y={40} k={1} />
        <Light x={190} y={62} k={2} />
        <Light x={450} y={62} k={3} />
      </g>
      <path className="stand" d="M0 128Q320 104 640 128V230H0z" />
      <Crowd />
      <path className="stand-edge" d="M0 196Q320 176 640 196V214Q320 194 0 214z" />
      <g clipPath="url(#field-clip)">
        <ellipse className="field" cx="320" cy="330" rx="390" ry="150" />
        {Array.from({ length: 12 }, (_, i) => <rect key={i} className="stripe" x={i * 60 - 40} y="180" width="30" height="160" />)}
      </g>
      <ellipse className="rope" cx="320" cy="330" rx="372" ry="138" />
      <path className="pitch" d="M302 214h36l26 106h-88z" />
      <path className="crease-line" d="M296 236h48M282 296h76" />
      <g className="stumps stumps--far"><path d="M314 214v-12M320 214v-12M326 214v-12" /></g>
      <g className="stumps stumps--near">
        <path className="stump s1" d="M306 300v-30" />
        <path className="stump s2" d="M320 300v-30" />
        <path className="stump s3" d="M334 300v-30" />
        <path className="bail b1" d="M306 269h13" />
        <path className="bail b2" d="M321 269h13" />
      </g>
      {flight && (
        <g className={`flight flight--${flight}`} style={{ '--dir': (key % 2 ? 1 : -1) }}>
          <ellipse className="ball-shadow" cx="320" cy="292" rx="6" ry="2" />
          <g className="ball-lift"><circle className="ball" cx="320" cy="282" r="5" /></g>
        </g>
      )}
    </svg>
  );
}
