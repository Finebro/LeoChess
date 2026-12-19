import type { Line } from '@sevenchess/content';
import type { Color } from '@sevenchess/core';

/**
 * Training one line, as pure functions over a small state (no timers, no DOM): the learner plays the moves of
 * their side, the opponent's moves come from the line. A wrong move is a mistake; the hint shows first the piece,
 * then the square. Same rules as the single-file version, so old and new progress mean the same.
 */
export interface TrainSession {
  lineId: string;
  side: Color;
  /** Moves played so far (index of the next move in `line.uci`). */
  ply: number;
  mistakes: number;
  /** Moves for which a hint was used. */
  hints: number;
  /** 0 — none, 1 — the piece is shown, 2 — the piece and the square. */
  hintLevel: 0 | 1 | 2;
  done: boolean;
}

/** Side to move before ply `ply` of the line (lines from their own position start with that side). */
export function turnAt(line: Line, ply: number): Color {
  const first: Color = line.fen0?.split(' ')[1] === 'b' ? 'b' : 'w';
  return ply % 2 === 0 ? first : first === 'w' ? 'b' : 'w';
}

/** Lines that can be trained this way; studies have their own solving rules (engine-checked alternatives). */
export const trainable = (line: Line): boolean => !line.st && line.uci.length > 0;

export const startSession = (line: Line): TrainSession => ({
  lineId: line.id,
  side: line.side,
  ply: 0,
  mistakes: 0,
  hints: 0,
  hintLevel: 0,
  done: false,
});

export const learnersTurn = (line: Line, s: TrainSession): boolean =>
  !s.done && s.ply < line.uci.length && turnAt(line, s.ply) === s.side;

export type TryResult = 'right' | 'wrong' | 'ignored';

/** The learner plays `uci` (from+to; the promotion piece is taken from the line). */
export function tryMove(
  line: Line,
  s: TrainSession,
  uci: string,
): { session: TrainSession; result: TryResult } {
  if (!learnersTurn(line, s)) return { session: s, result: 'ignored' };
  const expected = line.uci[s.ply] as string;
  if (uci.slice(0, 4) === expected.slice(0, 4)) return { session: advance(line, s), result: 'right' };
  return { session: { ...s, mistakes: s.mistakes + 1 }, result: 'wrong' };
}

/** The opponent's move from the line. */
export function opponentMove(line: Line, s: TrainSession): TrainSession {
  if (s.done || s.ply >= line.uci.length || turnAt(line, s.ply) === s.side) return s;
  return advance(line, s);
}

export function hint(line: Line, s: TrainSession): TrainSession {
  if (!learnersTurn(line, s) || s.hintLevel === 2) return s;
  return { ...s, hintLevel: s.hintLevel === 0 ? 1 : 2, hints: s.hintLevel === 0 ? s.hints + 1 : s.hints };
}

/** The expected move, as far as the hint reveals it. */
export function hintSquares(line: Line, s: TrainSession): string[] {
  const u = line.uci[s.ply];
  if (!u || !s.hintLevel) return [];
  return s.hintLevel === 1 ? [u.slice(0, 2)] : [u.slice(0, 2), u.slice(2, 4)];
}

const advance = (line: Line, s: TrainSession): TrainSession => {
  const ply = s.ply + 1;
  return { ...s, ply, hintLevel: 0, done: ply >= line.uci.length };
};
