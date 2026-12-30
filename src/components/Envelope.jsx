// The computer's sealed move: a small envelope with a wax seal and the first characters of its code.
// It opens on "show". Before the seal exists, it says so.
export default function Envelope({ hash, open, label }) {
  const state = open ? 'open' : hash ? 'sealed' : 'waiting';
  const text = state === 'waiting' ? 'Choosing…' : state === 'sealed' ? 'Sealed' : label;
  return (
    <div className={`envelope is-${state}`} aria-live="off">
      <svg viewBox="0 0 64 44" aria-hidden="true" focusable="false">
        <rect className="env-back" x="2" y="8" width="60" height="34" rx="4" />
        <path className="env-card" d="M10 14h44v24H10z" />
        <path className="env-front" d="M2 18l30 16 30-16v20a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z" />
        <path className="env-flap" d="M2 12a4 4 0 0 1 4-4h52a4 4 0 0 1 4 4L32 30z" />
        <g className="env-wax"><circle cx="32" cy="28" r="7" /><path d="M29 28h6M32 25v6" /></g>
      </svg>
      <span className="env-text">
        <span className="env-state">{text}</span>
        {hash && <code className="env-code" title="The first characters of the seal's code">{hash.slice(0, 8)}</code>}
      </span>
    </div>
  );
}
