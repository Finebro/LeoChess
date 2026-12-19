import type { Square } from '@sevenchess/board';
import type { Color } from '@sevenchess/core';

/**
 * «Знайди поле»: the name of a square is shown, the learner taps it. Two modes, as in the old version:
 * `time` — as many squares as possible in 30 s; `calm` — 20 squares, with hints after mistakes.
 * Pure functions over a small state; timers live in the screen.
 */
export type CoordsMode = 'time' | 'calm';

export const TIME_MS = 30_000;
export const CALM_COUNT = 20;
/** Squares found in 30 s for 1, 2 and 3 stars. */
export const TIME_STARS = [5, 12, 20] as const;
/** Cheers for a streak of exactly this many squares. */
export const STREAK_AT = [5, 10, 15, 20, 30] as const;

export interface CoordsRound {
  mode: CoordsMode;
  side: Color;
  target: Square;
  /** Squares found (both modes). */
  score: number;
  misses: number;
  streak: number;
  bestStreak: number;
  /** Misses on the current target: 2 lights its file, 3 the square itself («calm» only). */
  targetMisses: number;
  /** The last targets, so a square does not come back too soon. */
  recent: Square[];
  done: boolean;
}

const FILES = 'abcdefgh';
export type Random = () => number;

export function randomSquare(recent: readonly Square[], rnd: Random = Math.random): Square {
  for (;;) {
    const sq = `${FILES[Math.floor(rnd() * 8)]}${Math.floor(rnd() * 8) + 1}` as Square;
    if (!recent.includes(sq)) return sq;
  }
}

export function newRound(mode: CoordsMode, side: Color, rnd: Random = Math.random): CoordsRound {
  const target = randomSquare([], rnd);
  return {
    mode,
    side,
    target,
    score: 0,
    misses: 0,
    streak: 0,
    bestStreak: 0,
    targetMisses: 0,
    recent: [target],
    done: false,
  };
}

export type TapResult = 'hit' | 'miss' | 'ignored';

export function tap(
  r: CoordsRound,
  sq: Square,
  rnd: Random = Math.random,
): { round: CoordsRound; result: TapResult } {
  if (r.done) return { round: r, result: 'ignored' };
  if (sq !== r.target)
    return {
      round: { ...r, misses: r.misses + 1, streak: 0, targetMisses: r.targetMisses + 1 },
      result: 'miss',
    };
  const score = r.score + 1;
  const streak = r.streak + 1;
  const done = r.mode === 'calm' && score >= CALM_COUNT;
  const target = done ? r.target : randomSquare(r.recent, rnd);
  return {
    round: {
      ...r,
      score,
      streak,
      bestStreak: Math.max(r.bestStreak, streak),
      targetMisses: 0,
      target,
      recent: done ? r.recent : [...r.recent, target].slice(-8),
      done,
    },
    result: 'hit',
  };
}

/** Time is up («time» mode). */
export const timeUp = (r: CoordsRound): CoordsRound => ({ ...r, done: true });

/** The squares to light as a hint: none, the target's file, or the target itself («calm» only). */
export function hintSquares(r: CoordsRound): { file: string | null; square: Square | null } {
  if (r.mode !== 'calm' || r.done || r.targetMisses < 2) return { file: null, square: null };
  return r.targetMisses >= 3
    ? { file: r.target[0] as string, square: r.target }
    : { file: r.target[0] as string, square: null };
}

export function stars(r: CoordsRound): 0 | 1 | 2 | 3 {
  if (r.mode === 'time') return TIME_STARS.filter((x) => r.score >= x).length as 0 | 1 | 2 | 3;
  return r.misses === 0 ? 3 : r.misses <= 3 ? 2 : 1;
}

/** Squares still needed for the next star («time» mode), 0 if all stars are there. */
export function toNextStar(r: CoordsRound): number {
  const s = stars(r);
  return r.mode === 'time' && s < 3 ? (TIME_STARS as readonly number[])[s]! - r.score : 0;
}

/**
 * How to find the target from the tapped square, counted from the learner's side: the file from the left,
 * the rank from the bottom. Returns the parts to word in the screen's language.
 */
export function why(
  r: CoordsRound,
  tapped: Square,
): { fileOk: boolean; rankOk: boolean; fileFromLeft: number; rankFromBottom: number } {
  const f = FILES.indexOf(r.target[0] as string);
  const rank = Number(r.target[1]) - 1;
  return {
    fileOk: tapped[0] === r.target[0],
    rankOk: tapped[1] === r.target[1],
    fileFromLeft: (r.side === 'w' ? f : 7 - f) + 1,
    rankFromBottom: (r.side === 'w' ? rank : 7 - rank) + 1,
  };
}

/** Squares of a file, for lighting it. */
export const fileSquares = (file: string): Square[] =>
  Array.from({ length: 8 }, (_, i) => `${file}${i + 1}` as Square);
