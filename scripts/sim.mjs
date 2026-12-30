// Simulated players against the computer, for the numbers in the README. Seeded, so the same every run.
//   node scripts/sim.mjs
import { seeded as mulberry32 } from '../src/lib/random.js';
import { createBrain } from '../src/reader/computer.js';
import { visitorBats, computerBats, threeSignMatch, PLAYERS } from '../test/helpers/sim.js';

const N = 400;
const pct = (x) => `${Math.round(100 * x)}%`;

console.log('Three signs, first to 5: how often the computer wins (match 1 / match 5, memory kept)');
for (const game of ['sps', 'swg']) {
  for (const [name, player] of Object.entries(PLAYERS)) {
    const rng = mulberry32(7);
    let first = 0, fifth = 0;
    for (let i = 0; i < N; i++) {
      let brain = createBrain();
      for (let m = 1; m <= 5; m++) {
        const r = threeSignMatch(game, 5, player, rng, { brain });
        brain = r.brain;
        if (r.winner === 'computer') { if (m === 1) first++; if (m === 5) fifth++; }
      }
    }
    console.log(`  ${game} ${name.padEnd(16)} ${pct(first / N).padStart(4)} / ${pct(fifth / N)}`);
  }
}

const ri = (lo, hi) => (rng) => lo + Math.floor(rng() * (hi - lo + 1));
const batters = {
  random: (h, rng) => ri(1, 10)(rng),
  'always 10': () => 10,
  '6 to 10': (h, rng) => ri(6, 10)(rng),
};
const bowlers = {
  random: (h, rng) => ri(1, 10)(rng),
  'always 10': () => 10,
  'copies last': (h, rng) => (h.length ? h[h.length - 1].opp + 1 : ri(1, 10)(rng)),
};
const mean = (f) => { const rng = mulberry32(11); let s = 0; for (let i = 0; i < N; i++) s += f(rng); return Math.round(s / N); };
console.log('\nCricket, one open innings: average runs');
console.log(`  rules strategy is worth about 48 runs to either side`);
for (const [name, b] of Object.entries(batters)) console.log(`  you bat, ${name.padEnd(12)} ${mean((rng) => visitorBats(b, rng).runs)}`);
for (const [name, b] of Object.entries(bowlers)) console.log(`  it bats, you bowl ${name.padEnd(12)} ${mean((rng) => computerBats(b, rng).runs)}`);
