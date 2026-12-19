import type { Color } from '../chess/fen';
import { type Score, winChances, winPercent } from './score';

/** Move labels from best to worst, as players know them from chess sites. */
export const MOVE_LABELS = ['book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as const;
export type MoveLabel = (typeof MOVE_LABELS)[number];

/**
 * Upper bounds of the winning-chances drop (scale −1…1, the same scale Lichess uses for ?!, ? and ??).
 * A drop below `excellent` is «excellent», below `good` is «good», and so on; `mistake` and above is a blunder.
 */
export const LOSS_THRESHOLDS = { excellent: 0.04, good: 0.1, inaccuracy: 0.2, mistake: 0.3 } as const;

/** How much the move lowered the mover's winning chances (0 if it did not). */
export function winChanceLoss(before: Score, after: Score, mover: Color): number {
  const d = (winChances(before) - winChances(after)) * (mover === 'w' ? 1 : -1);
  return Math.max(0, d);
}

export interface ClassifyInput {
  /** Score of the position before the move (deep enough to trust). */
  before: Score;
  /** Score of the position after the move. */
  after: Score;
  mover: Color;
  /** The played move and the engine's first choice, both UCI. */
  played: string;
  engineBest?: string;
  /** The move is in the opening lines the player studies. */
  book?: boolean;
}

export function classifyMove(i: ClassifyInput): MoveLabel {
  if (i.book) return 'book';
  if (i.engineBest && i.played === i.engineBest) return 'best';
  const loss = winChanceLoss(i.before, i.after, i.mover);
  if (loss < LOSS_THRESHOLDS.excellent) return 'excellent';
  if (loss < LOSS_THRESHOLDS.good) return 'good';
  if (loss < LOSS_THRESHOLDS.inaccuracy) return 'inaccuracy';
  if (loss < LOSS_THRESHOLDS.mistake) return 'mistake';
  return 'blunder';
}

/** Accuracy of one move, 0–100 (the Lichess formula from the win-percentage drop). */
export function moveAccuracy(before: Score, after: Score, mover: Color): number {
  const drop = Math.max(0, winPercent(before, mover) - winPercent(after, mover));
  const a = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return Math.min(100, Math.max(0, a));
}

/** Game accuracy: the mean of the move accuracies (100 for no moves). */
export const gameAccuracy = (accuracies: readonly number[]): number =>
  accuracies.length ? accuracies.reduce((a, b) => a + b, 0) / accuracies.length : 100;
