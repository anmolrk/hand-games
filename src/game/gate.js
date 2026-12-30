// The move gate: the one door your move comes through, from a tap, your voice or your hand.
// It is open only while a round waits for your move, which is after the opponent has sealed.
// The first move through counts; later ones are ignored. Pure, no React.

export function createGate() {
  let waiting = null; // { options, resolve, reject }
  return {
    get open() { return !!waiting; },
    get options() { return waiting?.options ?? null; },
    /** Wait for a move from these options. */
    wait(options) {
      if (waiting) waiting.reject(new Error('replaced'));
      return new Promise((resolve, reject) => { waiting = { options, resolve, reject }; });
    },
    /** Offer a move. Returns true if it was taken. */
    offer(move, source) {
      if (!waiting || !waiting.options.includes(move)) return false;
      const w = waiting;
      waiting = null;
      w.resolve({ move, source });
      return true;
    },
    cancel() {
      if (waiting) { const w = waiting; waiting = null; w.reject(new Error('cancelled')); }
    },
  };
}
