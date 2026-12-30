# Hand Games

Hand Cricket, Snake Water Gun and Stone Paper Scissors against a computer that learns how you play. Show your hand to the camera, say your move, or tap it. The computer seals its move before yours can arrive, and after the match your browser checks every seal.

Live: https://hand-games.anmolraj.workers.dev

![Hand Cricket: a stadium with the two hands showing 4 and 9, the toss result and the bat-or-bowl choice](docs/screenshot.png)

## What it does

- **Three games.** Hand Cricket (toss, bat or bowl, one wicket each, a chase), Snake Water Gun and Stone Paper Scissors (first to 3, 5 or 10).
- **Show, Say or Tap.** Tap is the default; the last way of playing is remembered on the device. Show turns on the camera only after a tap on "Play with my hand", and the hand model runs on your device. Say turns on the microphone only after a tap on "Play with my voice", in English or Hindi. The page always shows what it saw or heard, and asks again instead of guessing.
- **Hands free.** With the camera, the picture takes the place of your drawn hand in the scene, and the count is over it. A short setup once per visit ("Show me an open hand", "Now a fist", or Skip). The choices have signs too: 1 finger odd, 2 even; then 1 bat, 2 bowl; first to 3, 5 or 10 shown the cricket way; thumbs up for the next match. By voice: odd, even, bat, bowl, play again, first to three/five/ten, also in Hindi (visham, sam, batting, bowling, phir se, dobara).
- **Wrong readings.** A sign the camera read shows big for 0.7 s, "You: 7" with "Not my sign" (or Backspace), before it counts; the computer's envelope is still closed. After two wrong or unsure readings in a row, the buttons are offered.
- **Nothing breaks.** A hidden tab, a locked phone, a camera pulled out or its permission taken away, a microphone error: the match pauses, says what happened, and offers Continue and Play by tap. The score stays.
- **A computer that reads you.** Eight small readers guess your next move. "What I expected" shows the forecast after each round, a meter shows how often it guessed right compared with pure luck, and "What I noticed" lists habits it found, backed by real counts.
- **Sealed moves.** The computer's move is sealed with SHA-256 before yours can arrive. "Check the seals" makes every code again after the match.
- **Memory on this device only.** What it learned is kept in localStorage, separately for each game. "Forget me" removes it.
- **Sounds** made with Web Audio, with a mute button that is remembered.
- Works from 360px wide (on a phone, the score in one line, the scene and the buttons fit one screen during a match), with touch, keyboard and screen readers. With reduced motion turned on, nothing moves, and animations stop while the tab is hidden.
- **Keys.** 1 to 9 and 0 for ten (the number pad too); S W G; 1 2 3. 1, 2 and 3 on the first screen choose the game. Enter is the main button, Esc goes back (it asks first in a match), Backspace is "Not my sign", M sound, C camera, V voice, T tap, ? the list. A number pressed while a result shows skips it and counts for the next ball, after that ball's seal.
- **Rhythm.** The toss and the first two balls count "3, 2, 1, show", then a two-beat "ready, show". A result stays about 1.1 s, an out or the end of an innings longer; any key or tap skips it.

### The cricket signs

One hand. Two things are read: is the thumb out, and how many of the other four fingers are out.

| Number | Sign |
| --- | --- |
| 1, 2, 3, 4 | that many fingers, any of them, thumb folded |
| 5 | the whole open hand |
| 6 | only the thumb |
| 7, 8, 9 | the thumb and any 1, 2 or 3 other fingers |
| 10 | a closed fist ("mutti"), counted only when held still after "show" |

A resting hand is often a fist, so a fist must be held longer than other signs before it counts. If two hands are visible, the nearer one is used.

## Run it

```sh
npm install
npm run dev       # http://localhost:5173
npm test          # Node tests, a few seconds
npm run test:e2e  # browser tests in Chrome and WebKit
npm run sim       # simulated players against the computer (the numbers below)
npm run build     # production build in dist/
npm run preview   # serve dist/ locally
```

Needs Node 20.19 or newer. The only runtime dependencies are React, React DOM and `@mediapipe/tasks-vision` 1.5.0. The browser tests use Playwright with the installed Google Chrome and Playwright's WebKit (`npx playwright install webkit` once).

The camera and the microphone need https or localhost. On a phone, test them on the live site: a phone on the same network reaches the dev server (`npm run dev -- --host`) only over http, so the camera stays off there. Tap works everywhere.

Add `?debug` to a game's address for a "Copy hand points" button while the camera is on (the 21 points as JSON).

**Hand test** (dev server only): open `http://localhost:5173/?debug`. It asks for every number from 1 to 10, three times with each hand, reads each one the way the game does, and counts right, wrong and not sure. "Save hand points" downloads the 21 points of every look as a JSON file (no pictures). Put the file in [test/fixtures/hands/](test/fixtures/hands/) and `npm test` replays it: any wrong number fails the test.

### Theme and embedding

```
https://hand-games.anmolraj.workers.dev/#theme=dark&bg=ocean&embed=1
```

- `theme`: `light` or `dark`. Without it, the system setting is used.
- `bg`: `warm` (default), `green`, `ocean` or `dusk`, the four portfolio palettes.
- `embed=1` hides the page's own header and footer.

`?play=cricket`, `?play=swg` or `?play=sps` opens a game directly. All colours live in [src/styles/colors.css](src/styles/colors.css).

## How it works

**The hand.** MediaPipe's hand landmarker finds 21 points on each hand ([src/input/handEngine.js](src/input/handEngine.js)). It runs in a worker when the browser allows it, about 15 times a second, and its files are served from this site ([public/mediapipe/](public/mediapipe/)), not from a CDN. No picture leaves the device. A small trained model reads those points ([src/input/handModel.js](src/input/handModel.js)): two logistic regressions, one shared by the four fingers and one for the thumb. Each finger's chance of being out comes from three measures: how far its tip is from the wrist compared with its middle joint, how stretched it is, and how curled. The thumb's chance comes from twelve: its bend, and where its tip is next to the palm, the knuckles and the other fingers. All measures are ratios or angles, so size, side and turning don't matter. From these chances it works out the chance of every move: in cricket, the thumb times the chance of 0 to 4 fingers out. The model was trained on 404 photos of real hands (Google's MediaPipe sample set: 356 stone, paper and scissors, 48 other signs), the thumb also on 240 simulated hands. On photos it had not seen (10-fold cross-validation) it read 83% right, 14% not sure and 3% wrong.

The last 8 looks vote together: their chances are averaged, and a move counts when at least 5 of them saw a hand and the average is 70% or more. One bad look doesn't start the count again. A fist (10, or stone) needs 9 looks with a hand held still, because a resting hand is often a fist. When an open hand leaves the thumb in doubt between 4 and 5, the game asks you to spread or fold it.

**Starting the camera.** No count starts before the camera, the model and its first look (the slowest) are ready. A reading gives up only after 4 seconds and at least 20 looks, both counted from the first real look, so a slow laptop loses no time. In a dark room ([src/input/lowLight.js](src/input/lowLight.js)) the picture is made smaller, which averages the grain away, and brightened by adding it to itself, before the model reads it. One hint at a time, only when it helps: dark for 2 seconds, a hand too small (wrist to middle knuckle under 12% of the picture's height), or no hand.

**The voice.** The microphone is asked for once, after the tap, so its question comes before any count. The Web Speech API listens once per round ([src/input/listen.js](src/input/listen.js)), on the device when the browser offers that. [src/input/speech.js](src/input/speech.js) knows the numbers and signs in English and Hindi, with the usual mishearings ("for" for four, "to" for two, "saanp" and "sanp"). Two different moves, or none, ask again.

**The rules.** Pure functions in [src/rules/](src/rules/). In cricket the target is the first score plus 1. The chaser wins as soon as it reaches the target, and being out exactly one run short is a tie.

**The readers.** [src/reader/readers.js](src/reader/readers.js): eight readers each give a chance for every next move. Six count what you did in one situation (in general, after your last move, after a win or a loss, after your last move and how it went, after your last two moves, after your last move and the computer's). One says every move is equally likely, and one learns how often you repeat your last move. Counts fade by 0.95 each round, so old habits matter less. Each reader's score fades by 0.9 and adds the log of the chance it gave your real move. The weights are a softmax of the scores.

**The computer's move.** [src/reader/computer.js](src/reader/computer.js), [src/reader/equilibrium.js](src/reader/equilibrium.js). It starts from the best strategy the rules give, which no player can beat on average:

- Three signs: pure luck, each sign 1 in 3.
- Cricket, one open innings: find V with the sum of s / (s + V) over s = 1..10 equal to 1 (V ≈ 48.1). The bowler plays s with chance s / (s + V), and the batter plays s in proportion to 1 / (s + V). Either way the innings is worth about 48 runs.
- Cricket, a chase: the same kind of small game for each ball, solved backwards from the target, with a tie worth half.

It moves from that start towards the best answer to the forecast only as far as the forecast has proved better than luck lately (the "edge", in nats). Full trust takes 2 nats in cricket and 0.5 in the sign games. On top of that, 15 of 100 of its answer moves are random.

**The seals.** [src/seal/seal.js](src/seal/seal.js): the computer's move and 32 random bytes go into SHA-256 before your move is accepted ([src/round/machine.js](src/round/machine.js) refuses your move until the seal exists). After the reveal, the browser makes the code again and compares.

**The match record.** Every match is kept as a short record ([src/rules/record.js](src/rules/record.js)): an id, the day (no time), the game, the input mode and the moves as a few letters. Nothing is sent anywhere yet. It is the format a later version will save, with consent.

## How well it plays

From `npm run sim` (seeded, 400 players each). Three signs, first to 5: how often the computer wins the first match, and the fifth with its memory kept.

| Simulated player | Stone Paper Scissors | Snake Water Gun |
| --- | --- | --- |
| random | 52% / 45% | 51% / 48% |
| never plays the same sign twice | 78% / 100% | 75% / 100% |
| win: stay, loss: change (60% of the time) | 47% / 59% | 47% / 57% |
| win: stay, loss: play what beats its last sign (60%) | 55% / 73% | 47% / 71% |

Against a random player nothing can win more than half, and it doesn't. Against a pattern it starts near luck and gets better as the pattern proves itself. It needs a few matches for the partly random patterns. Before it started from luck, it won 83% against the last player by the fifth match, but only 37% in the first, because it could be read back. The current balance keeps every first match at luck or better.

Cricket, one open innings, average runs:

| | Average |
| --- | --- |
| you bat at random | 47 |
| you always bat 10 | 21 |
| you bat 6 to 10 | 49 |
| it bats, you bowl at random | 50 |
| it bats, you always bowl 10 | 462 |
| it bats, you bowl its last number | 47 |

## Tests

- `npm test`: rules, records, seals, readers and the strategy, the round machine, the hand model and its vote on a simulated hand with noise, speech parsing, and the move gate.
- `npm run test:e2e`: full matches by mouse and by keyboard, memory and "Forget me", that the seal comes before your move, themes and embed, 360px, that the camera stays off until the tap, and the page inside an iframe with the portfolio Lab's sandbox. Fails on any console error.
- [e2e/ux.spec.js](e2e/ux.spec.js) runs on a test build (`npm run build:e2e`, `vite build --mode e2e`) with a fake camera (a painted canvas, bright or dark) and simulated hand points instead of the hand model, and a fake speech recognition: the first count, the give-up rule, the dark picture, the hints, the setup, the hands-free choices, the keys, the rhythm, "Not my sign", pauses, and that a match fits a phone at 390x664 and 360x640. These prove the game's flow, not that real hands are read: that needs a real camera (the hand test, `?debug` on the dev server). The test hooks are only in the test build.

Real hands are tested through the files in test/fixtures/hands/ (from the hand test). Three rules the simulated hands check are not kept by the model yet and run as `todo` tests: a straight thumb close to the index finger, a half-bent thumb, and a half-bent finger should all be "not sure". Real speech is not tested automatically.

## From Python to the browser

The games started as two small Python programs for the terminal: [hand-cricket](https://github.com/anmolrk/hand-cricket) and [Snake-Water-Gun](https://github.com/anmolrk/Snake-Water-Gun). The computer picked at random, and you typed your move. In the old cricket game the chaser had to go one run past the target to win, and some chases ended without any winner.

This version keeps the rules and fixes the chase: the target is the first score plus 1, and out one short is a tie. It adds the hand, the voice, a computer that learns, and seals so you don't have to trust it.

## Deploy

The site is static. Cloudflare Workers serves `dist/` as set in [wrangler.jsonc](wrangler.jsonc): build command `npm run build`, deploy command `npx wrangler deploy`. No X-Frame-Options or frame-ancestors header is sent, so the portfolio's Lab can frame it. The build copies MediaPipe's wasm files from `node_modules` into `public/mediapipe/wasm/` ([scripts/copy-mediapipe.mjs](scripts/copy-mediapipe.mjs)) and checks that every file is under Cloudflare's 25 MiB limit.

## Next

- Voice: in Stone Paper Scissors, "scissor" is sometimes heard as "Caesar" and "paper" as "people". Accept these sound-alikes.
- Full-screen game mode.

## Credits

- [MediaPipe](https://github.com/google-ai-edge/mediapipe) tasks-vision 1.5.0 and the hand landmarker model, Apache 2.0: [public/mediapipe/LICENSE](public/mediapipe/LICENSE), [public/mediapipe/SOURCE.json](public/mediapipe/SOURCE.json).
- Poppins and JetBrains Mono fonts, SIL Open Font License: [src/assets/fonts/](src/assets/fonts/).
