import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** True when the visitor asked for less motion: the same states are shown, without the movement. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.(QUERY).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(QUERY);
    const fn = () => setReduced(m.matches);
    m?.addEventListener?.('change', fn);
    return () => m?.removeEventListener?.('change', fn);
  }, []);
  return reduced;
}
