import { REPO_URL, OLD_CRICKET_URL, OLD_SWG_URL } from '../site.js';
import { OPEN } from '../reader/equilibrium.js';

export default function HowItWorks({ embed }) {
  // inside the portfolio's frame, GitHub opens in a new tab
  const out = embed ? { target: '_blank', rel: 'noreferrer' } : {};
  return (
    <section className="section" id="how" aria-labelledby="how-title">
      <div className="section-head">
        <p className="eyebrow">How it works</p>
        <h2 id="how-title" className="section-title">It sees your hand, hears your word, and proves it played fair</h2>
      </div>
      <div className="how-grid">
        <article className="card how-card">
          <h3>Your hand, as 21 points</h3>
          <p>
            A hand model from MediaPipe runs in your browser and finds 21 points on each hand: the wrist and four
            joints of every finger. No picture leaves your device.
          </p>
          <p>
            Then a small trained model reads those points. For each finger it gives the chance that it is out,
            from how stretched and how curled it is; the thumb has its own model, from where its tip is next to the
            palm and the other fingers. All its measures are ratios and angles, so a tilted, turned or left hand
            reads the same. It was trained on photos of real hands.
          </p>
          <p>
            Several looks in a row decide together, so one bad look doesn't start the count again. A move counts
            when they are at least 70% sure of it. If they aren't, the game asks again instead of guessing.
          </p>
          <p>
            What it read shows big for a moment, with &quot;Not my sign&quot;, before it counts; the computer&apos;s
            envelope stays closed until then. In a dark room the picture is made smaller and brighter before the
            model reads it.
          </p>
        </article>
        <article className="card how-card">
          <h3>The computer reads you</h3>
          <p>
            Eight small readers each guess your next move from one thing: your moves in general, your last move, a
            win or a loss, your last move and how it went, your last two moves, your last move with the computer's,
            how often you repeat, and pure luck as a check. Readers that were right lately count more. All of it runs here and stays in this browser.
          </p>
          <p>
            It starts from the best mix the rules allow. In the sign games that is pure luck, each sign 1 in 3. In an
            open innings of cricket the bowler shows a number s with a chance of s / (s + {OPEN.value.toFixed(1)}). It
            moves away from that only as far as its guesses have proved better than luck. About 15 of 100 of its other moves are random, so it can't be read back.
          </p>
        </article>
        <article className="card how-card">
          <h3>The sealed move</h3>
          <p>
            Before your move can arrive, the computer picks its own and seals it: it shows you the SHA-256 code of
            its move together with a long random text (the code is listed in &quot;Check the seals&quot;). On &quot;show&quot; it opens the envelope. After the match, your browser
            makes every code again from the move and the text. If they match, the move was not changed after yours.
          </p>
          <p>The random text matters: without it, anyone could try the three signs and find the one that fits the code.</p>
        </article>
        <article className="card how-card">
          <h3>From the first version</h3>
          <p>
            The games started as two small Python programs for the terminal: <a href={OLD_CRICKET_URL} {...out}>Hand Cricket</a> and{' '}
            <a href={OLD_SWG_URL} {...out}>Snake Water Gun</a>. The rules come from there, with one fix: the chasing side now
            wins as soon as it reaches the target, and being out one run short is a tie.
          </p>
          <p><a href={REPO_URL} {...out}>Read the code on GitHub</a>.</p>
        </article>
      </div>
    </section>
  );
}
