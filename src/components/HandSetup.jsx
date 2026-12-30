// The setup's look, over the camera picture: the hand to show as an outline, a tick when seen, Skip.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createSetup, markSetupDone, setupDone, TICK_MS } from '../input/setup.js';
import { TIPS, useLooks } from '../input/useCamera.js';
import Hand, { FIST, OPEN } from './Hand.jsx';
import Icon from './Icon.jsx';

const TEXT = { open: 'Show me an open hand.', fist: 'Now a fist.' };

/** step: open | fist | done; ticked: the step just seen (for TICK_MS). Active only when the camera is on. */
export function useHandSetup(cam, wanted) {
  const [done, setDone] = useState(setupDone);
  const [step, setStep] = useState('open');
  const [ticked, setTicked] = useState(null);
  const s = useRef(null);
  const active = wanted && cam.ready && !done;
  useEffect(() => { if (active && !s.current) { s.current = createSetup(); setStep('open'); } }, [active]);
  const finish = useCallback(() => { markSetupDone(); setDone(true); setTicked(null); s.current = null; }, []);
  useLooks(cam, (look) => {
    if (!active || ticked || !s.current) return;
    const seen = s.current.push(look.hand);
    if (!seen) return;
    setTicked(seen);
    setTimeout(() => {
      setTicked(null);
      if (seen === 'fist') finish(); else setStep('fist');
    }, TICK_MS);
  });
  return { active, done, step, ticked, skip: finish, text: active ? TEXT[step] : '' };
}

export default function HandSetup({ setup, tip = null }) {
  if (!setup.active) return null;
  const { step, ticked } = setup;
  return (
    <div className="setup" role="group" aria-label="Setup">
      <div className={`setup-hand ${ticked ? 'is-ticked' : ''}`} aria-hidden="true">
        <Hand shape={step === 'open' ? OPEN : FIST} who="you" className="hand--outline" />
        {ticked && <span className="setup-tick"><Icon name="check" /></span>}
      </div>
      <p className="setup-text" role="status">{ticked ? (ticked === 'open' ? 'Good.' : 'Ready!') : tip ? TIPS[tip] : TEXT[step]}</p>
      <ol className="setup-steps" aria-label="Steps">
        <li className={step === 'fist' || ticked ? 'is-done' : ''}>Open hand</li>
        <li className={ticked === 'fist' ? 'is-done' : ''}>Fist</li>
      </ol>
      <button type="button" className="btn btn--sm setup-skip" onClick={setup.skip}>Skip</button>
    </div>
  );
}
