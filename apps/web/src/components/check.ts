import type { Square } from '@sevenchess/board';
import { Chess } from 'chess.js';

/** The square of the king in check in this position, or null. */
export function checkSquare(fen: string): Square | null {
  let g: Chess;
  try {
    g = new Chess(fen);
  } catch {
    return null; // not a game position (e.g. an empty board while loading)
  }
  if (!g.inCheck()) return null;
  const turn = g.turn();
  for (const row of g.board())
    for (const p of row) if (p && p.type === 'k' && p.color === turn) return p.square;
  return null;
}
