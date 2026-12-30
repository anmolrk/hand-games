// One round, the same for every game and every opponent:
//
//   ready ──both seals──▶ sealed ──both openings──▶ open ──check──▶ result (or failed)
//
// Side 0 is you (this device), side 1 the opponent (the computer, or a friend in stage 2).
// With the computer, its seal must exist before your move can be taken: a seal from side 0 is
// refused until side 1 has sealed (opponentFirst). Once both are sealed nothing can change: a second
// seal is refused, and openings are taken only now. A round's result comes only from openings that
// were checked against their seals.
// Pure: roundReducer(state, event) returns a new state and never throws on a bad event; it keeps
// the old state and notes the refusal instead, so the page can't break a round by a late click.

export const PHASES = ['ready', 'sealed', 'open', 'result', 'failed'];

export function newRound({ index, kind, options, opponentFirst = true }) {
  return {
    index, kind, options, opponentFirst,
    phase: 'ready',
    seals: [null, null],
    openings: [null, null],
    moves: null,
    failed: null, // [bool, bool]: whose opening did not fit
    refused: null, // the last refused event, for tests and debugging
    log: [], // the order things happened in, e.g. ['seal 1', 'seal 0', 'open 1', 'open 0', 'checked']
  };
}

const refuse = (s, e, why) => ({ ...s, refused: { type: e.type, side: e.side, why } });

export function roundReducer(s, e) {
  switch (e.type) {
    case 'seal': {
      if (s.phase !== 'ready') return refuse(s, e, 'sealing is over');
      if (s.seals[e.side]) return refuse(s, e, 'already sealed');
      if (e.side === 0 && s.opponentFirst && !s.seals[1]) return refuse(s, e, 'the opponent has not sealed yet');
      if (typeof e.hash !== 'string' || !/^[0-9a-f]{64}$/.test(e.hash)) return refuse(s, e, 'not a seal');
      const seals = [...s.seals];
      seals[e.side] = e.hash;
      const both = seals[0] && seals[1];
      return { ...s, seals, phase: both ? 'sealed' : 'ready', refused: null, log: [...s.log, `seal ${e.side}`] };
    }
    case 'open': {
      if (s.phase !== 'sealed') return refuse(s, e, 'openings only after both seals');
      if (s.openings[e.side]) return refuse(s, e, 'already opened');
      const openings = [...s.openings];
      openings[e.side] = e.opening;
      const both = openings[0] && openings[1];
      return { ...s, openings, phase: both ? 'open' : 'sealed', refused: null, log: [...s.log, `open ${e.side}`] };
    }
    case 'checked': {
      if (s.phase !== 'open') return refuse(s, e, 'nothing to check');
      const [a, b] = e.ok;
      if (a && b) return { ...s, phase: 'result', moves: [s.openings[0].move, s.openings[1].move], log: [...s.log, 'checked'] };
      return { ...s, phase: 'failed', failed: [!a, !b], log: [...s.log, 'checked'] };
    }
    default:
      return refuse(s, e, 'unknown event');
  }
}

/** Can your move be taken now? Only while sealing, and with the computer only after its seal. */
export const canTakeMove = (s) => s.phase === 'ready' && !s.seals[0] && (!s.opponentFirst || !!s.seals[1]);
