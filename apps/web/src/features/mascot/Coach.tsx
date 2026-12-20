import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { Leopard, OK_MS } from './Leopard';
import { useMascot } from './mascot';

const PRAISE = ['coach.praise1', 'coach.praise2', 'coach.praise3', 'coach.praise4'] as const;

/** Leo with a speech bubble: what to do now, and praise for a moment after a success. */
export function Coach({ say, size = 150 }: { say: string; size?: number }) {
  const cheers = useMascot((s) => s.cheers);
  const seen = useRef(cheers);
  const [praise, setPraise] = useState<string | null>(null);
  useEffect(() => {
    if (cheers === seen.current) return;
    seen.current = cheers;
    setPraise(t(PRAISE[cheers % PRAISE.length] as (typeof PRAISE)[number]));
    const timer = window.setTimeout(() => setPraise(null), OK_MS + 1400);
    return () => window.clearTimeout(timer);
  }, [cheers]);
  return (
    <div className="coach">
      <Leopard size={size} />
      <p className={praise ? 'bubble praise' : 'bubble'} aria-live="polite" data-testid="coach-say">
        {praise ?? say}
      </p>
    </div>
  );
}
