import {
  type Color,
  classifyMove,
  gameAccuracy,
  type MoveLabel,
  moveAccuracy,
  type Score,
  sideToMove,
  winChanceLoss,
} from '@sevenchess/core';
import { Chess } from 'chess.js';
import type { Analyzer, Evaluation } from './analyzer';

/** Score of a finished position (mate or draw) without asking the engine; null if the game goes on. */
export function terminalScore(fen: string): Score | null {
  const g = new Chess(fen);
  if (g.isCheckmate()) return { mated: g.turn() };
  if (g.isDraw() || g.isStalemate()) return { cp: 0 };
  return null;
}

export interface PlyReview {
  /** Ply from 1. */
  ply: number;
  uci: string;
  mover: Color;
  label: MoveLabel;
  /** Lost winning chances (0…2, Lichess scale). */
  loss: number;
  accuracy: number;
  /** The engine's choice in the position before the move. */
  best?: string;
}

export interface GameReview {
  plies: (PlyReview | null)[];
  accuracy: { w: number | null; b: number | null };
  /** How many moves of each label each side made. */
  counts: { w: Partial<Record<MoveLabel, number>>; b: Partial<Record<MoveLabel, number>> };
}

/**
 * Labels every move like chess.com/Lichess from scores of the positions:
 * `scores[i]` belongs to `fens[i]` (before ply i + 1), so there is one more position than moves.
 * A ply without both scores stays null (not judged). `isBook` marks moves of the studied lines.
 */
export function reviewMoves(
  fens: readonly string[],
  ucis: readonly string[],
  evals: readonly (Pick<Evaluation, 'score' | 'pv'> | undefined)[],
  isBook?: (fen: string, uci: string) => boolean,
): GameReview {
  const counts: GameReview['counts'] = { w: {}, b: {} };
  const acc: Record<Color, number[]> = { w: [], b: [] };
  const plies = ucis.map((uci, i): PlyReview | null => {
    const fen = fens[i];
    const before = evals[i];
    const after = evals[i + 1];
    if (!fen || !before || !after) return null;
    const mover = sideToMove(fen);
    const book = isBook?.(fen, uci) ?? false;
    const best = before.pv[0];
    const label = classifyMove({
      before: before.score,
      after: after.score,
      mover,
      played: uci,
      book,
      ...(best ? { engineBest: best } : {}),
    });
    const accuracy = moveAccuracy(before.score, after.score, mover);
    acc[mover].push(accuracy);
    counts[mover][label] = (counts[mover][label] ?? 0) + 1;
    const r: PlyReview = {
      ply: i + 1,
      uci,
      mover,
      label,
      loss: winChanceLoss(before.score, after.score, mover),
      accuracy,
    };
    if (best) r.best = best;
    return r;
  });
  return {
    plies,
    accuracy: {
      w: acc.w.length ? gameAccuracy(acc.w) : null,
      b: acc.b.length ? gameAccuracy(acc.b) : null,
    },
    counts,
  };
}

/** Analyses every position of a game (deep enough to judge) and reviews it. */
export async function reviewGame(
  analyzer: Analyzer,
  fens: readonly string[],
  ucis: readonly string[],
  isBook?: (fen: string, uci: string) => boolean,
  onProgress?: (done: number, total: number) => void,
): Promise<GameReview> {
  const evals: (Pick<Evaluation, 'score' | 'pv'> | undefined)[] = [];
  for (const [i, fen] of fens.entries()) {
    const end = terminalScore(fen);
    evals.push(end ? { score: end, pv: [] } : await analyzer.evaluate(fen));
    onProgress?.(i + 1, fens.length);
  }
  return reviewMoves(fens, ucis, evals, isBook);
}
