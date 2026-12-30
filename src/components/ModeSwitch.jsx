// One clear switch: Show (camera), Say (microphone), Tap. Tap is the start setting and always works.
import Icon from './Icon.jsx';

const MODES = [
  { id: 'show', label: 'Show', icon: 'camera', hint: 'Camera' },
  { id: 'say', label: 'Say', icon: 'mic', hint: 'Microphone' },
  { id: 'tap', label: 'Tap', icon: 'tap', hint: 'Buttons and keys' },
];

export default function ModeSwitch({ mode, onChange, canSay, canShow }) {
  const list = MODES.filter((m) => (m.id !== 'say' || canSay) && (m.id !== 'show' || canShow));
  const onKey = (e) => {
    const i = list.findIndex((m) => m.id === mode);
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = list[(i + step + list.length) % list.length];
    onChange(next.id);
    e.currentTarget.querySelector(`[data-mode="${next.id}"]`)?.focus();
  };
  return (
    <div className="modes" role="radiogroup" aria-label="How you play" onKeyDown={onKey}>
      {list.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          data-mode={m.id}
          aria-checked={mode === m.id}
          tabIndex={mode === m.id ? 0 : -1}
          className={`mode ${mode === m.id ? 'is-on' : ''}`}
          onClick={() => onChange(m.id)}
          title={m.hint}
        >
          <Icon name={m.icon} />
          <span>{m.label}</span>
        </button>
      ))}
    </div>
  );
}
