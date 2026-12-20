import type { ProgressEvent } from '@sevenchess/progress';
import { create } from 'zustand';

/** Short moves Leo makes: «окей», a jump for a win, sadness after a mistake, a wave hello. */
export type Moment = 'ok' | 'win' | 'sad' | 'hi';
/** How long each move lasts; the CSS animations use the same durations. */
export const MOMENT_MS: Record<Moment, number> = { ok: 2600, win: 2800, sad: 2400, hi: 2200 };
/** What Leo shows: a moment, else thinking (the computer picks a move), else quiet life. */
export type Mood = Moment | 'think' | 'idle';

interface Beat {
  kind: Moment;
  n: number;
  at: number;
}

interface MascotState {
  /** The latest moment, counted, so the same kind twice still plays twice. */
  beat: Beat | null;
  thinking: boolean;
  play(kind: Moment): void;
  setThinking(on: boolean): void;
}

/** Leo's mood is shared: whatever screen shows him reacts to the same events. */
export const useMascot = create<MascotState>((set) => ({
  beat: null,
  thinking: false,
  play: (kind) => set((s) => ({ beat: { kind, n: (s.beat?.n ?? 0) + 1, at: Date.now() } })),
  setThinking: (on) => set((s) => (s.thinking === on ? s : { thinking: on })),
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

/** Which move an event deserves: a won game or a reward — a jump; another success — «окей»; a loss — sadness. */
export function momentFor(e: ProgressEvent): Moment | null {
  if (e.type === 'reward.granted') return 'win';
  if (e.type === 'game.finished') {
    const { result, side } = e.payload;
    if (result === '1/2-1/2') return null;
    return result === (side === 'w' ? '1-0' : '0-1') ? 'win' : 'sad';
  }
  if (e.type === 'puzzle.attempted' && !e.payload.solved) return 'sad';
  return isSuccess(e) ? 'ok' : null;
}

const RANK: Record<Moment, number> = { win: 3, ok: 2, sad: 1, hi: 0 };

/** Fresh events from the progress service: a few at once is play; many at once is an import, not a reaction. */
export function reactTo(events: readonly ProgressEvent[]): void {
  if (events.length > 3) return;
  let best: Moment | null = null;
  for (const e of events) {
    const m = momentFor(e);
    if (m && (!best || RANK[m] > RANK[best])) best = m;
  }
  if (best) useMascot.getState().play(best);
}

/** A wrong move anywhere (the error sound) makes Leo sad for a moment. */
export function reactToSound(kind: string): void {
  if (kind === 'error') useMascot.getState().play('sad');
}

/** Moods for a beat: what is playing now, given the time a Leo appeared on screen. */
export function freshBeat(beat: Beat | null, since: number): Beat | null {
  // A Leo that appears just as something happened (the game ends and he comes back on screen) still reacts.
  return beat && beat.at >= since - 700 ? beat : null;
}
