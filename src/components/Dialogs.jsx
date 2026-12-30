// Two small dialogs: the list of keys ("?"), and "Leave this match?" (Esc or All games mid-match).
// Native <dialog>: Esc closes it, the focus stays inside, and the page behind is inert.
import { useEffect, useRef } from 'react';

function useDialog(open, onClose) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = ref.current;
    const close = () => onClose();
    d?.addEventListener('close', close);
    return () => d?.removeEventListener('close', close);
  }, [onClose]);
  return ref;
}

export function KeysHelp({ open, onClose, game }) {
  const ref = useDialog(open, onClose);
  const moves = game === 'cricket' ? '1 to 9, and 0 for 10 (the number pad too)' : game === 'swg' ? 'S, W, G' : '1, 2, 3';
  const rows = [
    [moves, 'your move'],
    ['1, 2 (3, 5, 0)', 'the choices: odd or even, bat or bowl, first to'],
    ['Enter', 'the main button'],
    ['Backspace', '"Not my sign": play the ball again'],
    ['Esc', 'back to all games (asks first in a match)'],
    ['M', 'sound on or off'],
    ['C, V, T', 'camera, voice, tap'],
    ['?', 'this list'],
  ];
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="keys-title">
      <h2 id="keys-title" className="card-title">Keys</h2>
      <p className="dialog-note">On the first screen, 1, 2 and 3 choose the game. A number pressed while a result shows counts for the next ball.</p>
      <dl className="keys">
        {rows.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}
      </dl>
      <form method="dialog"><button type="submit" className="btn btn--primary" autoFocus>Close</button></form>
    </dialog>
  );
}

export function LeaveDialog({ open, onStay, onLeave }) {
  const ref = useDialog(open, onStay);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="leave-title">
      <h2 id="leave-title" className="card-title">Leave this match?</h2>
      <p className="dialog-note">The score of this match will be lost. What the computer learned about you stays.</p>
      <div className="step-btns">
        <button type="button" className="btn btn--primary" autoFocus onClick={onStay}>Stay</button>
        <button type="button" className="btn btn--line" onClick={onLeave}>Leave</button>
      </div>
    </dialog>
  );
}
