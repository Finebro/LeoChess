import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { Leopard, useFreshBeat } from './Leopard';
import { MOMENT_MS, type Moment } from './mascot';

type Key = Parameters<typeof t>[0];
/** What Leo says after a moment: praise, joy, comfort. A hello needs no words — he just waves. */
const WORDS: Partial<Record<Moment, readonly Key[]>> = {
  ok: ['coach.praise1', 'coach.praise2', 'coach.praise3', 'coach.praise4'],
  win: ['coach.win1', 'coach.win2', 'coach.win3'],
  sad: ['coach.comfort1', 'coach.comfort2', 'coach.comfort3', 'coach.comfort4'],
};

/** Leo with a speech bubble: what to do now, and a word of praise or comfort for a moment after something happens. */
export function Coach({ say, size = 150 }: { say: string; size?: number }) {
  const [note, setNote] = useState<{ text: string; kind: Moment } | null>(null);
  useFreshBeat((kind, n) => {
    const words = WORDS[kind];
    if (words) setNote({ text: t(words[n % words.length] as Key), kind });
  });
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), MOMENT_MS[note.kind] + 1400);
    return () => window.clearTimeout(timer);
  }, [note]);
  return (
    <div className="coach">
      <Leopard size={size} />
      <p
        className={note ? `bubble ${note.kind === 'sad' ? 'comfort' : 'praise'}` : 'bubble'}
        aria-live="polite"
        data-testid="coach-say"
      >
        {note?.text ?? say}
      </p>
    </div>
  );
}
