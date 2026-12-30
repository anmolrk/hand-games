// Each pair of signs has its own short scene, played once after the reveal:
//   the snake drinks the pond · the gun sinks with bubbles · a "pop" flag scares the snake away
//   the stone bounces and the scissors bend · the paper slides over and wraps the stone ·
//   the scissors cut the paper into a row of paper people
// The winner's thing is drawn on the winner's side (you on the left). Transform and opacity only.

const Snake = () => (
  <g className="obj snake">
    <path className="snake-body" d="M-46 22c14-16 30 10 44-6s20-26 34-10" />
    <g className="snake-head"><ellipse cx="38" cy="2" rx="12" ry="8.5" /><circle className="eye" cx="42" cy="-1" r="2" /><path className="tongue" d="M49 4l8 1-8 2" /></g>
  </g>
);
const Pond = () => (
  <g className="obj pond">
    <ellipse className="pond-water" cx="0" cy="26" rx="54" ry="15" />
    <path className="pond-shine" d="M-26 22q10-4 22 0M8 30q10-4 22 0" />
  </g>
);
const Gun = () => (
  <g className="obj gun">
    <path className="gun-body" d="M-34-10h52a6 6 0 0 1 6 6v8h-34l-6 26h-16l4-26h-6a6 6 0 0 1-6-6v-2a6 6 0 0 1 6-6z" />
    <rect className="gun-tip" x="22" y="-10" width="8" height="12" rx="2" />
    <g className="flag"><path className="flag-stick" d="M30-4h30" /><rect className="flag-cloth" x="46" y="-24" width="34" height="20" rx="3" /><text className="flag-text" x="63" y="-10">POP</text></g>
  </g>
);
const Stone = () => (
  <g className="obj stone"><path className="stone-rock" d="M-28 20c-6-18 6-36 26-36 18 0 30 12 30 28 0 14-10 22-28 22-14 0-24-4-28-14z" /><path className="stone-mark" d="M-10-6q8-6 18 0M-4 8q6 3 12 0" /></g>
);
const Paper = () => (
  <g className="obj paper">
    {/* each half carries its own lines, so they fold with it */}
    <g className="paper-left"><path d="M-30-26h30v52h-30z" /><path className="paper-lines" d="M-24-12h24M-24 0h24M-24 12h24" /></g>
    <g className="paper-right"><path d="M0-26h24l6 6v46h-30z" /><path className="paper-lines" d="M0-12h24M0 0h24M0 12h12" /></g>
  </g>
);
// paper wraps stone: two flaps close over the stone from both sides; its top still shows
const Wrap = () => (
  <g className="wrap">
    <g className="wrap-l"><path d="M-2-4C-20-6-37 4-34 20-31 31-17 38-2 38z" /><path className="paper-lines" d="M-6 0l-16 20M-4 4l-6 30" /></g>
    <g className="wrap-r"><path d="M-4-4C14-6 33 2 33 15 33 29 18 38-4 38z" /><path className="paper-lines" d="M0 0l16 18M-1 4l5 30" /></g>
  </g>
);
const Scissors = () => (
  <g className="obj scissors">
    <g className="blade blade-a"><path d="M-6 2l46-18 3 5-44 18z" /><circle className="ring" cx="-16" cy="12" r="9" /></g>
    <g className="blade blade-b"><path d="M-6-2l46 18 3-5-44-18z" /><circle className="ring" cx="-16" cy="-12" r="9" /></g>
    <circle className="pin" cx="4" cy="0" r="2.6" />
  </g>
);
const PaperPeople = () => (
  <g className="people">
    {[-60, -30, 0, 30, 60].map((x, i) => (
      <g key={x} className="person" style={{ '--i': i }} transform={`translate(${x} 0)`}>
        <circle cx="0" cy="-16" r="7" /><path d="M-13-6h26l-6 8 5 22h-8l-4-14-4 14h-8l5-22z" />
      </g>
    ))}
  </g>
);

// left and right places, the height of the band, and the size; D (in styles) is R - L in the things' own units
const L = 200;
const R = 440;
const Y = 150;
const S = 1.5;

const THING = { snake: Snake, water: Pond, gun: Gun, stone: Stone, paper: Paper, scissors: Scissors };

export default function SignScene({ game, reveal }) {
  if (!reveal) {
    return (
      <svg className="scene is-idle" viewBox="0 0 640 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <ellipse className="floor" cx="320" cy="196" rx="290" ry="22" />
      </svg>
    );
  }
  const { you, comp, outcome } = reveal;
  const draw = outcome === 0;
  const [win, lose] = outcome === -1 ? [comp, you] : [you, comp];
  const Win = THING[win];
  const Lose = THING[lose];
  // winner on the left in the scene's own frame; flipped when the computer (on the right) won
  const flip = outcome === -1;
  return (
    <svg className={`scene pair--${draw ? 'draw' : `${win}-${lose}`}`} key={reveal.key} viewBox="0 0 640 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <ellipse className="floor" cx="320" cy="196" rx="290" ry="22" />
      {/* the things stand in the band above the two hands; the winner's side is on the left in this frame */}
      <g transform={flip ? 'translate(640 0) scale(-1 1)' : undefined} className={flip ? 'is-flipped' : ''}>
        {draw ? (
          <>
            <g transform={`translate(${L} ${Y}) scale(${S})`}><g className="nudge"><Win /></g></g>
            <g transform={`translate(${R} ${Y}) scale(${-S} ${S})`}><g className="nudge"><Lose /></g></g>
          </>
        ) : (
          <>
            <g transform={`translate(${R} ${Y}) scale(${S})`}><g className="loser-at"><g className="loser"><Lose /></g>{win === 'scissors' && lose === 'paper' && <PaperPeople />}{win === 'paper' && lose === 'stone' && <Wrap />}</g></g>
            <g transform={`translate(${L} ${Y}) scale(${S})`}><g className="winner-at"><g className="winner"><Win /></g></g></g>
            {win === 'water' && <g className="bubbles" transform={`translate(${R} ${Y + 8}) scale(${S})`}>{[0, 1, 2, 3, 4].map((i) => <circle key={i} className="bubble-dot" style={{ '--i': i }} cx={(i - 2) * 9} cy="0" r={3 + (i % 3)} />)}</g>}
          </>
        )}
      </g>
    </svg>
  );
}
