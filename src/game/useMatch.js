// One match against the computer, for any of the three games. The page shows `view` and calls the
// actions; the rules, the readers, the seals and the round machine do the work.
//
// Every round: the computer thinks from FINISHED rounds and seals its move; only then does the gate
// open for your move (tap at once, or after "3, 2, 1, show" for the camera and the voice); then both
// open, the seals are checked, the rules score it, and the computer learns your move.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATALOG } from './catalog.js';
import { createGate } from './gate.js';
import { callToss, chooseRole, createCricket, nextRoundCricket, playBall, playToss, runsNeeded } from '../rules/cricket.js';
import { createThreeSign, nextRoundThreeSign, playThreeSign, outcome } from '../rules/threeSign.js';
import { makeRecord, newMatchId } from '../rules/record.js';
import { playRound } from '../round/play.js';
import { computerOpponent } from '../round/opponent.js';
import { learnRound, resultCode } from '../reader/computer.js';
import { READERS } from '../reader/readers.js';
import { loadBrain, saveGame, forgetAll } from '../reader/memory.js';
import { noticeCricket, noticeThreeSign, NO_HABIT } from '../reader/notice.js';
import { play } from '../audio/sound.js';

export const MODEL_VERSION = 'm0';
// finished match records, kept for stage 2 (saving, only with a yes); nothing is sent now
export const matchRecords = [];

// the rhythm: the first two balls of a match count "3, 2, 1, show"; after that a short two-beat
// "ready, show" (about 0.9 s). A result stays about 1.1 s, an out or the end of an innings longer.
const BEAT = 650; // one beat of "3, 2, 1, show"
const SHORT_BEAT = 450; // one beat of "ready, show"
export const LONG_COUNTS = 2;
export const RESULT_MS = 1100;
export const BIG_RESULT_MS = 2300; // an out, the end of an innings or of the match
export const countSteps = (n) => (n < LONG_COUNTS ? [3, 2, 1, 'show'] : ['ready', 'show']);

function situationOf(game, rules, info) {
  if (game !== 'cricket') return { game, kind: 'sign' };
  if (info.kind === 'toss') return { game, kind: 'toss' };
  const need = runsNeeded(rules);
  return { game, kind: info.batter === 0 ? 'bat' : 'bowl', need };
}

function emptyView(game) {
  return {
    game,
    stage: game === 'cricket' ? 'call' : 'setup', // setup | call | choose | round | over
    rules: game === 'cricket' ? createCricket() : null,
    round: null, // { index, kind, phase, sealHash, countdown, reading, ask }
    reveal: null, // the last finished round
    seals: [],
    reads: { hits: 0, n: 0 },
    message: '',
    notes: null,
    record: null,
    lastBalls: [],
    banner: null, // after the toss, for TOSS_MS: { won, youBat }
    paused: null, // the tab was hidden, the camera or the microphone stopped: the line that says so
  };
}

// after the toss: who won and who bats, held for 2 seconds before the first ball
export const TOSS_MS = 2000;
export function tossBanner(rules) {
  const won = rules.tossWinner === 0;
  const youBat = rules.innings[0].batter === 0;
  const choice = rules.choice;
  const who = won ? 'You won the toss and chose' : 'The computer won the toss and chose';
  return { won, youBat, text: `${who} to ${choice}. ${youBat ? 'You bat' : 'The computer bats'} first.` };
}

export function useMatch(game, { mode, inputReady = true, waitText = '' }) {
  const cat = CATALOG[game];
  const [view, setView] = useState(() => emptyView(game));
  const v = useRef(view);
  const brain = useRef(null);
  const gate = useRef(createGate());
  const token = useRef(0);
  const timers = useRef(new Set());
  const modeRef = useRef(mode);
  const history = useRef([]);
  const inputs = useRef({ show: 0, say: 0, tap: 0 });
  const yours = useRef({ bat: [], bowl: [], signs: [] });
  modeRef.current = mode;
  // no countdown before the camera or the microphone is ready
  const readyRef = useRef(inputReady);
  readyRef.current = inputReady;
  const waitRef = useRef(waitText);
  waitRef.current = waitText;
  const waitingCount = useRef(null); // the round (token) whose countdown waits for the input
  const counting = useRef(false);
  // the result's pause, which a key or a tap may cut short: { timer, fn, toRound }
  const pending = useRef(null);
  // a quick player's number, pressed during the result: used for the next ball, after its seal
  const queued = useRef(null);
  const counted = useRef(new Set()); // the rounds of this match that had a count
  const paused = useRef(false);
  const held = useRef(null); // the result's pause, held while paused: its fn

  const set = useCallback((patch) => {
    v.current = { ...v.current, ...(typeof patch === 'function' ? patch(v.current) : patch) };
    setView(v.current);
  }, []);
  const later = useCallback((ms, f) => {
    const t = setTimeout(() => { timers.current.delete(t); f(); }, ms);
    timers.current.add(t);
  }, []);
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current.clear(); pending.current = null; queued.current = null; counting.current = false; };
  // the pause after a result: skip() runs fn at once. toRound: fn starts the next round.
  const afterResult = useCallback((ms, fn, toRound) => {
    const p = { fn, toRound, timer: null };
    p.timer = setTimeout(() => {
      timers.current.delete(p.timer);
      if (pending.current === p) pending.current = null;
      if (paused.current) held.current = fn; else fn(); // paused: it waits for Continue
    }, ms);
    timers.current.add(p.timer);
    pending.current = p;
  }, []);
  const skip = useCallback(() => {
    const p = pending.current;
    if (!p || paused.current) return false;
    pending.current = null;
    clearTimeout(p.timer);
    timers.current.delete(p.timer);
    p.fn();
    return true;
  }, []);

  if (!brain.current) brain.current = loadBrain();

  useEffect(() => () => { token.current++; clearTimers(); gate.current.cancel(); }, []);

  const setRound = (patch) => set((s) => ({ round: s.round ? { ...s.round, ...patch } : s.round }));

  // "3, 2, 1, show" for the camera and the voice; the gate is already open, so a tap always works
  const countdown = useCallback((my) => {
    if (modeRef.current === 'tap' || counting.current || paused.current) return; // one count at a time
    if (!readyRef.current) {
      waitingCount.current = my;
      if (waitRef.current) set({ message: waitRef.current });
      return;
    }
    waitingCount.current = null;
    counting.current = true;
    const key = `${v.current.rules?.innings?.length ?? 0}:${v.current.round?.index}`;
    // the toss always counts long; then the first two balls; a count again in the same ball is short
    const toss = v.current.round?.kind === 'toss';
    const balls = [...counted.current].filter((k) => !k.endsWith(':toss')).length;
    const again = counted.current.has(key) || counted.current.has(`${key}:toss`);
    const n = again ? LONG_COUNTS : toss ? 0 : balls;
    counted.current.add(toss ? `${key}:toss` : key);
    trace('count', `${key}=${n}`);
    const steps = countSteps(n);
    const beat = steps.length > 2 ? BEAT : SHORT_BEAT;
    // the same rhythm with reduced motion: it is time, not movement
    steps.forEach((c, i) => later(i * beat, () => {
      if (token.current !== my || !gate.current.open || paused.current) { counting.current = false; return; }
      play(c === 'show' ? 'show' : 'tick');
      setRound({ countdown: c, reading: c === 'show' }); // the ask stays until the round ends
      if (c !== 'show') buzz(15);
      // after "I could not read it": that reason stays, so it can be read
      const ask = v.current.round?.ask;
      if (c === 'show') { counting.current = false; set({ message: ask || (modeRef.current === 'say' ? 'Say it now.' : 'Show your hand now.') }); }
    }));
  }, [later, set]);

  // the input became ready, or the mode changed while a round waits for your move: count now
  useEffect(() => {
    const my = token.current;
    if (!gate.current.open || counting.current || v.current.round?.reading) return;
    if (mode === 'tap') { waitingCount.current = null; return; }
    if (inputReady) countdown(my);
    else { waitingCount.current = my; set({ message: waitText }); }
  }, [inputReady, mode, countdown, set, waitText]);

  const finish = useCallback((rules) => {
    const youWon = game === 'cricket' ? rules.result.winner === 0 : rules.winner === 0;
    const tie = game === 'cricket' && rules.result.winner === null;
    play(tie ? 'draw' : youWon ? 'win' : 'lose');
    const notes = game === 'cricket' ? noticeCricket(yours.current) : noticeThreeSign(game, yours.current.signs);
    const counts = inputs.current;
    const input = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    const record = makeRecord(rules, { id: newMatchId(), input, opponent: 'computer', model: MODEL_VERSION });
    matchRecords.push(record);
    set({ stage: 'over', round: null, notes: notes.length ? notes.map((n) => n.text) : [NO_HABIT], record, message: resultText(game, rules) });
  }, [game, set]);

  const runRound = useCallback(async () => {
    const my = token.current;
    const s0 = v.current;
    const rules = s0.rules;
    const info = game === 'cricket' ? nextRoundCricket(rules) : nextRoundThreeSign(rules);
    if (!info) return;
    const situation = situationOf(game, rules, info);
    const opponent = computerOpponent({ game, getBrain: () => brain.current });
    set({ stage: 'round', round: { index: info.round, kind: info.kind, phase: 'ready', sealHash: null, countdown: null, reading: false, ask: null } }); // the last result's line stays until the next "show"

    let out;
    let source = 'tap';
    try {
      out = await playRound({
        game, round: info.round, kind: info.kind, options: info.options, opponent,
        situation, history: situation.kind === 'toss' ? [] : [...history.current], toMove: cat.fromIndex,
        getMove: async () => {
          if (token.current !== my) throw new Error('gone');
          play('seal');
          trace('sealed', info.round);
          const waiting = gate.current.wait(info.options);
          // a number pressed during the last result: used now, after this round's seal
          if (queued.current !== null && info.options.includes(queued.current)) {
            const q = queued.current;
            queued.current = null;
            gate.current.offer(q, 'tap');
          } else queued.current = null;
          if (!gate.current.open) { /* already taken */ } else if (modeRef.current !== 'tap') countdown(my);
          else if (info.kind === 'toss') set({ message: 'Pick a number for the toss.' }); // else the last result stays
          const r = await waiting;
          trace('move', info.round);
          source = r.source;
          return r.move;
        },
        onState: (st) => { if (token.current === my) setRound({ phase: st.phase, sealHash: st.seals[1] }); },
      });
    } catch {
      return; // left the match, or a new one started
    }
    if (token.current !== my) return;
    const st = out.state;
    if (st.phase === 'failed') {
      set({ message: 'A seal did not fit its move, so this round is played again.' });
      later(1200, runRound);
      return;
    }
    inputs.current[source] += 1;
    const [you, comp] = st.moves;
    const seal = { round: info.round, kind: info.kind, computer: out.seals[1], you: out.seals[0] };

    // the rules
    let next;
    let reveal = { kind: info.kind, you, comp, source };
    if (game === 'cricket') {
      if (info.kind === 'toss') {
        next = playToss(rules, you, comp);
        reveal = { ...reveal, sum: you + comp, won: next.tossWinner === 0 };
      } else {
        const before = rules.innings.length;
        next = playBall(rules, you, comp);
        const inn = next.innings[before - 1];
        const ball = inn.balls[inn.balls.length - 1];
        reveal = { ...reveal, batter: info.batter, out: ball.out, runs: ball.out ? 0 : ball.bat, inningsOver: next.innings.length > before || next.phase === 'over' };
        set((s) => ({ lastBalls: [...s.lastBalls.filter((b) => b.innings === before), { innings: before, runs: reveal.runs, out: ball.out }].slice(-6) }));
      }
    } else {
      next = playThreeSign(rules, you, comp);
      reveal = { ...reveal, outcome: outcome(game, you, comp) };
    }

    // what the computer expected, and learning your move
    if (situation.kind !== 'toss' && out.forecast) {
      const yi = cat.toIndex(you);
      const mix = out.forecast.mix;
      // a guess counts only when your move was its one clear favourite
      const top = Math.max(...mix);
      const tops = mix.filter((x) => x >= top - 1e-9).length;
      const hit = tops === 1 && mix[yi] >= top - 1e-9 ? 1 : 0;
      const learned = learnRound(brain.current, situation, history.current, yi);
      brain.current = learned.brain;
      saveGame(brain.current, game);
      const comI = cat.toIndex(comp);
      history.current = [...history.current, { me: yi, opp: comI, res: resultCode(situation, yi, comI) }];
      if (situation.kind === 'sign') yours.current.signs.push({ me: you, opp: comp });
      else yours.current[situation.kind].push(you);
      reveal = { ...reveal, forecast: mix, yourIndex: yi, reader: READERS[learned.right]?.label ?? null, trust: out.trust };
      set((s) => ({ reads: { hits: s.reads.hits + hit, n: s.reads.n + 1, K: mix.length } }));
    }
    if (game === 'cricket' && next.innings.length !== rules.innings.length) history.current = [];

    play('open');
    soundOf(game, reveal);
    set((s) => ({ rules: next, reveal, seals: [...s.seals, seal], round: { ...s.round, phase: 'result', reading: false, countdown: null }, message: roundText(game, reveal, next) }));

    const big = reveal.out || reveal.inningsOver || (game !== 'cricket' && next.winner !== null);
    const pause = big ? BIG_RESULT_MS : RESULT_MS;
    if (reveal.out) buzz([40, 60, 120]);
    if (game === 'cricket' && next.phase === 'over') return afterResult(pause, () => finish(next), false);
    if (game !== 'cricket' && next.winner !== null) return afterResult(pause, () => finish(next), false);
    if (game === 'cricket' && next.phase === 'choose') {
      if (next.tossWinner === 0) return afterResult(pause, () => set({ stage: 'choose', round: null }), false);
      const choice = Math.random() < 0.5 ? 'bat' : 'bowl';
      return afterResult(pause, () => {
        const rules = chooseRole(next, choice);
        const banner = tossBanner(rules);
        set({ rules, banner, message: banner.text });
        later(TOSS_MS, () => { set({ banner: null }); runRound(); });
      }, false);
    }
    afterResult(pause, runRound, true);
  }, [afterResult, cat, countdown, finish, game, later, set]);

  const live = {
    /** Your move from any input. Returns true if it counted. */
    offer: (move, source) => {
      const ok = gate.current.offer(move, source);
      // a move during a pause (a tap on a number): the game goes on
      if (ok && paused.current) { paused.current = false; held.current = null; set({ paused: null }); }
      return ok;
    },
    /**
     * A key pressed while the round is not open for it (its result shows, or the computer is still
     * sealing): it counts for the next ball, after that ball's seal. Returns true if kept.
     */
    queue: (move) => {
      const s = v.current;
      if (s.stage !== 'round' || !s.round) return false;
      if (s.round.phase === 'result') {
        if (!pending.current?.toRound) return false; // an innings or the match ends: no next ball yet
        queued.current = move;
        skip();
        return true;
      }
      if (!gate.current.open) { queued.current = move; return true; } // still sealing: right after the seal
      return false;
    },
    /** Cut the result's pause short (any key or tap). */
    skip: () => skip(),
    /**
     * Pause: the tab was hidden, or the camera or the microphone stopped. The count and the reading
     * stop; the round, its seal and the score stay. why: the one line that says what happened.
     */
    pause: (why) => {
      if (paused.current) { set({ paused: why, message: why }); return; }
      paused.current = true;
      counting.current = false;
      if (pending.current) { clearTimeout(pending.current.timer); timers.current.delete(pending.current.timer); held.current = pending.current.fn; pending.current = null; }
      setRound({ countdown: null, reading: false });
      set({ paused: why, message: why });
    },
    /** Go on after a pause: the held result goes on, a waiting round counts again. */
    resume: () => {
      if (!paused.current) return;
      paused.current = false;
      set({ paused: null, message: '' });
      const fn = held.current;
      held.current = null;
      if (fn) { later(400, fn); return; }
      if (gate.current.open) countdown(token.current);
    },
    /** The camera or the voice was not sure: say why, count down again. Same round, same seal. */
    askAgain: (why) => {
      if (!gate.current.open) return;
      trace('ask', v.current.round?.index);
      setRound({ ask: why, reading: false, countdown: null });
      set({ message: why });
      countdown(token.current);
    },
    startThreeSign: (firstTo) => {
      set({ ...emptyView(game), rules: createThreeSign(game, firstTo), stage: 'round' });
      later(200, runRound);
    },
    call: (parity) => {
      set({ rules: callToss(v.current.rules, parity), message: `You called ${parity}.` });
      later(150, runRound);
    },
    choose: (role) => {
      const rules = chooseRole(v.current.rules, role);
      const banner = tossBanner(rules);
      set({ rules, banner, stage: 'round', message: banner.text });
      later(TOSS_MS, () => { set({ banner: null }); runRound(); });
    },
    again: () => {
      token.current++;
      clearTimers();
      counted.current = new Set();
      paused.current = false;
      held.current = null;
      gate.current.cancel();
      history.current = [];
      inputs.current = { show: 0, say: 0, tap: 0 };
      yours.current = { bat: [], bowl: [], signs: [] };
      set(emptyView(game));
    },
    forget: () => {
      forgetAll();
      brain.current = loadBrain();
      set({ message: 'Done. The computer forgot everything it learned about you on this device.' });
    },
  };
  // stable functions for the page, always calling the newest version
  const liveRef = useRef(live);
  liveRef.current = live;
  const actions = useMemo(() => Object.fromEntries(Object.keys(liveRef.current).map((k) => [k, (...a) => liveRef.current[k](...a)])), []);
  const gateOpen = useCallback(() => gate.current.open, []);
  return { view, actions, gateOpen };
}

// a short vibration on phones, for the count and an out (where the browser allows it)
function buzz(pattern) { try { navigator.vibrate?.(pattern); } catch { /* not allowed here */ } }

// the order of seals and moves, for the browser tests only (the test build)
const TRACE = import.meta.env?.MODE === 'e2e';
function trace(what, round) {
  if (!TRACE) return;
  (window.__trace ||= []).push(`${what}:${round}`);
  (window.__traceAt ||= []).push(performance.now());
}

function soundOf(game, r) {
  if (game === 'cricket') {
    if (r.kind === 'toss') return;
    if (r.out) return play('out');
    play('bat');
    play('crowd', r.runs >= 9 ? 2 : r.runs >= 6 ? 1 : 0.3);
    return;
  }
  play(r.outcome === 1 ? 'point' : r.outcome === -1 ? 'miss' : 'draw');
}

export function roundText(game, r, rules) {
  const cat = CATALOG[game];
  if (game !== 'cricket') {
    const head = `You: ${cat.label(r.you)}. Computer: ${cat.label(r.comp)}.`;
    if (r.outcome === 0) return `${head} A draw.`;
    const winner = r.outcome === 1 ? r.you : r.comp;
    return `${head} ${cat.lines[winner]} ${r.outcome === 1 ? 'Your point' : 'Point to the computer'}. ${rules.score[0]} to ${rules.score[1]}.`;
  }
  if (r.kind === 'toss') return `You showed ${r.you}, the computer ${r.comp}. ${r.you + r.comp} is ${(r.you + r.comp) % 2 ? 'odd' : 'even'}: ${r.won ? 'you win the toss' : 'the computer wins the toss'}.`;
  const who = r.batter === 0 ? 'You' : 'The computer';
  if (r.out) return `You ${r.you}, computer ${r.comp}. Out! ${r.batter === 0 ? 'You are' : 'The computer is'} out.`;
  return `You ${r.you}, computer ${r.comp}. ${who} scored ${r.runs}.`;
}

export function resultText(game, rules) {
  if (game !== 'cricket') return rules.winner === 0 ? `You win, ${rules.score[0]} to ${rules.score[1]}.` : `The computer wins, ${rules.score[1]} to ${rules.score[0]}.`;
  const { winner, how, margin } = rules.result;
  if (how === 'tie') return 'A tie: out exactly one run short of the target.';
  const you = winner === 0;
  if (how === 'chased') return you ? 'You reached the target. You win!' : 'The computer reached the target. It wins.';
  return you ? `You win by ${margin} ${margin === 1 ? 'run' : 'runs'}.` : `The computer wins by ${margin} ${margin === 1 ? 'run' : 'runs'}.`;
}
