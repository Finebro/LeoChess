import { Chess, type Move, type Square } from 'chess.js';
import type { Color } from './fen';

export type Promotion = 'q' | 'r' | 'b' | 'n';
export interface UciMove {
  from: Square;
  to: Square;
  promotion?: Promotion;
}

const SQ = /^[a-h][1-8]$/;

/** «e7e8q» → { from: 'e7', to: 'e8', promotion: 'q' }; null if it is not UCI-shaped. */
export function parseUci(uci: string): UciMove | null {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const p = uci[4];
  if (!SQ.test(from) || !SQ.test(to) || uci.length > 5) return null;
  if (p !== undefined && !'qrbn'.includes(p)) return null;
  return p
    ? { from: from as Square, to: to as Square, promotion: p as Promotion }
    : { from: from as Square, to: to as Square };
}

export const toUci = (m: Pick<Move, 'from' | 'to' | 'promotion'>): string =>
  m.from + m.to + (m.promotion ?? '');

/** Plays a UCI move on the game; returns the move or null if it is illegal (chess.js 1.x throws). */
export function applyUci(game: Chess, uci: string): Move | null {
  const m = parseUci(uci);
  if (!m) return null;
  try {
    return game.move(m);
  } catch {
    return null;
  }
}

/** UCI moves from a position → SAN, stopping at the first illegal move. */
export function ucisToSan(fen: string, ucis: readonly string[]): string[] {
  const g = new Chess(fen);
  const out: string[] = [];
  for (const u of ucis) {
    const m = applyUci(g, u);
    if (!m) break;
    out.push(m.san);
  }
  return out;
}

/**
 * Plays UCI moves from a position and returns the full FEN before the first move and after each one.
 * Throws on an illegal move (content must be correct; the message names the ply).
 */
export function replayUcis(fen: string, ucis: readonly string[]): string[] {
  const g = new Chess(fen);
  const out = [g.fen()];
  ucis.forEach((u, i) => {
    if (!applyUci(g, u)) throw new Error(`illegal move ${u} at ply ${i + 1}`);
    out.push(g.fen());
  });
  return out;
}

/** Every legal move of the position in UCI. */
export const legalUcis = (fen: string): string[] => new Chess(fen).moves({ verbose: true }).map(toUci);

export type GameStatus =
  | { over: false }
  | {
      over: true;
      result: '1-0' | '0-1' | '1/2-1/2';
      reason: 'checkmate' | 'stalemate' | 'insufficient' | 'repetition' | 'fifty';
    };

/** Whether the game in this position is over, and how. Repetition needs the game's history, so pass the game. */
export function gameStatus(game: Chess): GameStatus {
  if (game.isCheckmate())
    return { over: true, result: game.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate' };
  if (game.isStalemate()) return { over: true, result: '1/2-1/2', reason: 'stalemate' };
  if (game.isInsufficientMaterial()) return { over: true, result: '1/2-1/2', reason: 'insufficient' };
  if (game.isThreefoldRepetition()) return { over: true, result: '1/2-1/2', reason: 'repetition' };
  if (game.isDrawByFiftyMoves()) return { over: true, result: '1/2-1/2', reason: 'fifty' };
  return { over: false };
}

/** Result from one side's point of view: 1 win, 0.5 draw, 0 loss. */
export const scoreFor = (result: '1-0' | '0-1' | '1/2-1/2', side: Color): 0 | 0.5 | 1 =>
  result === '1/2-1/2' ? 0.5 : (result === '1-0') === (side === 'w') ? 1 : 0;
