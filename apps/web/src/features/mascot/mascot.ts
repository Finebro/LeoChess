import type { ProgressEvent } from '@sevenchess/progress';
import { create } from 'zustand';

/** Leo's mood is shared: whatever screen shows him reacts to the same successes. */
export const useMascot = create<{ cheers: number; cheer(): void }>((set) => ({
  cheers: 0,
  cheer: () => set((s) => ({ cheers: s.cheers + 1 })),
}));

/** A success worth an «окей» from Leo: something finished well, not a purchase or a setting. */
export function isSuccess(e: ProgressEvent): boolean {
  switch (e.type) {
    case 'line.trained':
    case 'middlegame.done':
    case 'study.solved':
    case 'coords.played':
    case 'reward.granted':
      return true;
    case 'puzzle.attempted':
      return e.payload.solved;
    case 'game.finished':
      return e.payload.result === (e.payload.side === 'w' ? '1-0' : '0-1');
    default:
      return false;
  }
}

/** Fresh events from the progress service: a few at once is play; many at once is an import, not a cheer. */
export function reactTo(events: readonly ProgressEvent[]): void {
  if (events.length <= 3 && events.some(isSuccess)) useMascot.getState().cheer();
}
