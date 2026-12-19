export type Color = 'w' | 'b';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Side to move in a full FEN. */
export const sideToMove = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

export const opposite = (c: Color): Color => (c === 'w' ? 'b' : 'w');

/** Position identity for caches: placement, side, castling and en passant (no move counters). */
export const fenKey = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

/** Half-moves played since the game's first move, from the FEN counters (0 for the start position). */
export function plyOf(fen: string): number {
  const parts = fen.split(' ');
  const full = Number(parts[5] ?? 1) || 1;
  return (full - 1) * 2 + (parts[1] === 'b' ? 1 : 0);
}

/** Move number label before the move played at `ply`: «1.» for white, «1…» for black. */
export const moveNumberLabel = (ply: number): string =>
  ply % 2 === 0 ? `${ply / 2 + 1}.` : `${Math.floor(ply / 2) + 1}…`;
