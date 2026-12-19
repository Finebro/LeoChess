import type { Square } from '@sevenchess/board';
import type { Color } from '@sevenchess/core';
import type { Stats } from '@sevenchess/progress';
import { create } from 'zustand';
import { useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import {
  type CoordsMode,
  type CoordsRound,
  newRound,
  stars,
  type TapResult,
  TIME_MS,
  tap,
  timeUp,
} from './rules';

export type SidePref = Color | 'random';
export type Phase = 'setup' | 'countdown' | 'live' | 'over';

export interface CoordsPrefs {
  mode: CoordsMode;
  side: SidePref;
  /** Letters and digits on the board's edge. */
  labels: boolean;
  /** The starting position on the board instead of an empty one. */
  pieces: boolean;
}

export interface CoordsState {
  prefs: CoordsPrefs;
  phase: Phase;
  /** 3, 2, 1, then 0 = «Вперед!». */
  count: number;
  round: CoordsRound | null;
  startedAt: number;
  endsAt: number;
  finishedAt: number;
  last: { sq: Square; result: TapResult; at: number } | null;
  /** The record before this round, to tell a new one. */
  recordBefore: number | null;
  setPrefs(p: Partial<CoordsPrefs>): void;
  start(mode?: CoordsMode): void;
  tap(sq: Square): void;
  /** Called by the screen's clock; ends a «time» round when the time is up. */
  tick(now: number): void;
  leave(): void;
}

const PREFS = 'sevenchess.coords';
const loadPrefs = (): CoordsPrefs => {
  const d: CoordsPrefs = { mode: 'calm', side: 'w', labels: true, pieces: false };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<CoordsPrefs>) };
  } catch {
    return d;
  }
};

/** The record for a mode and side: most squares in 30 s, or the fastest calm round (ms). */
export const recordOf = (stats: Stats | undefined, mode: CoordsMode, side: Color): number | null =>
  stats?.coords.records[`${mode}|${side}`] ?? null;

const timers = new Set<number>();
const later = (fn: () => void, ms: number) => {
  const id = window.setTimeout(() => {
    timers.delete(id);
    fn();
  }, ms);
  timers.add(id);
};
const stopTimers = () => {
  for (const id of timers) window.clearTimeout(id);
  timers.clear();
};

export const useCoords = create<CoordsState>((set, get) => {
  const finish = (round: CoordsRound) => {
    const s = get();
    const now = performance.now();
    set({ round, phase: 'over', finishedAt: now });
    sound.play(stars(round) > 0 ? 'win' : 'end');
    const service = useProgress.getState().service;
    void service?.record('coords.played', {
      mode: round.mode,
      score: round.score,
      misses: round.misses,
      side: round.side,
      ms: Math.round(now - s.startedAt),
    });
  };

  return {
    prefs: loadPrefs(),
    phase: 'setup',
    count: 3,
    round: null,
    startedAt: 0,
    endsAt: 0,
    finishedAt: 0,
    last: null,
    recordBefore: null,
    setPrefs(p) {
      const prefs = { ...get().prefs, ...p };
      set({ prefs });
      try {
        localStorage.setItem(PREFS, JSON.stringify(prefs));
      } catch {
        /* ignore */
      }
    },
    start(mode) {
      stopTimers();
      if (mode) get().setPrefs({ mode });
      const { prefs } = get();
      const side: Color = prefs.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : prefs.side;
      set({
        phase: 'countdown',
        count: 3,
        round: newRound(prefs.mode, side),
        last: null,
        recordBefore: recordOf(useProgress.getState().snap?.stats, prefs.mode, side),
      });
      const step = (n: number) => {
        if (get().phase !== 'countdown') return;
        set({ count: n });
        sound.play(n > 0 ? 'move' : 'go');
        if (n > 0) later(() => step(n - 1), 650);
        else
          later(() => {
            if (get().phase !== 'countdown') return;
            const now = performance.now();
            set({ phase: 'live', startedAt: now, endsAt: now + TIME_MS });
          }, 450);
      };
      step(3);
    },
    tap(sq) {
      const { phase, round } = get();
      if (phase !== 'live' || !round) return;
      const r = tap(round, sq);
      if (r.result !== 'ignored') sound.play(r.result === 'hit' ? 'ok' : 'error');
      set({ last: { sq, result: r.result, at: performance.now() } });
      if (r.round.done) finish(r.round);
      else set({ round: r.round });
    },
    tick(now) {
      const { phase, round, endsAt } = get();
      if (phase === 'live' && round?.mode === 'time' && now >= endsAt) finish(timeUp(round));
    },
    leave() {
      stopTimers();
      set({ phase: 'setup', round: null, last: null });
    },
  };
});
