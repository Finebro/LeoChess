import type { Color } from '@sevenchess/core';
import { Chess } from 'chess.js';

/** A puzzle as the Lichess API sends it (`/api/puzzle/next`, `/api/puzzle/daily`). */
export interface LichessPuzzle {
  game: { pgn: string };
  puzzle: { id: string; rating: number; solution: string[]; themes?: string[] };
}

/**
 * A puzzle ready to solve. The position is the game before its last PGN move; that move (the opponent's) is shown
 * first, then the learner finds `solution[0]`, the opponent answers `solution[1]`, and so on.
 */
export interface Puzzle {
  id: string;
  rating: number;
  themes: string[];
  /** Before the opponent's move that sets the puzzle. */
  fen0: string;
  /** That move (uci). */
  lastMove: string;
  /** After it: where the learner starts. */
  fen: string;
  solution: string[];
  side: Color;
  /** Half-moves played before the learner's first move (for move numbers). */
  ply: number;
}

const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '');

export function fromLichess(d: LichessPuzzle): Puzzle {
  if (!d?.game?.pgn || !d.puzzle?.solution?.length) throw new Error('bad puzzle data');
  const moves = d.game.pgn.split(/\s+/).filter(Boolean);
  const g = new Chess();
  for (const m of moves.slice(0, -1)) g.move(m); // throws on a broken game
  const fen0 = g.fen();
  const last = g.move(moves.at(-1) as string);
  return {
    id: d.puzzle.id,
    rating: d.puzzle.rating,
    themes: d.puzzle.themes ?? [],
    fen0,
    lastMove: uciOf(last),
    fen: g.fen(),
    solution: d.puzzle.solution,
    side: last.color === 'w' ? 'b' : 'w',
    ply: moves.length,
  };
}

export interface Solving {
  /** Positions after each move from `puzzle.fen` (the first is `puzzle.fen`). */
  fens: string[];
  ucis: string[];
  sans: string[];
  /** A wrong move was tried, or the solution was shown. */
  failed: boolean;
  hinted: boolean;
  hintLevel: 0 | 1 | 2;
  done: boolean;
  /** The learner reached the end (by the solution or any mate), not by «show the solution». */
  solved: boolean;
}

export const startSolving = (p: Puzzle): Solving => ({
  fens: [p.fen],
  ucis: [],
  sans: [],
  failed: false,
  hinted: false,
  hintLevel: 0,
  done: false,
  solved: false,
});

export const current = (s: Solving): string => s.fens.at(-1) as string;
export const learnersTurn = (p: Puzzle, s: Solving): boolean =>
  !s.done && s.ucis.length % 2 === 0 && s.ucis.length < p.solution.length;

const play = (s: Solving, uci: string): { s: Solving; mate: boolean } | null => {
  const g = new Chess(current(s));
  try {
    const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
    return {
      s: {
        ...s,
        fens: [...s.fens, g.fen()],
        ucis: [...s.ucis, uciOf(m)],
        sans: [...s.sans, m.san],
        hintLevel: 0,
      },
      mate: g.isCheckmate(),
    };
  } catch {
    return null;
  }
};

export type TryResult = 'right' | 'wrong' | 'ignored';

/**
 * The learner's move. Right if it is the solution's move (same promotion piece), or any move that mates — as on
 * Lichess. A wrong move is not played: the learner thinks again.
 */
export function tryMove(p: Puzzle, s: Solving, uci: string): { s: Solving; result: TryResult } {
  if (!learnersTurn(p, s)) return { s, result: 'ignored' };
  const expected = p.solution[s.ucis.length] as string;
  // Without a picker for the promotion piece, a move to the right square takes the solution's piece.
  const move = uci.length === 4 && expected.startsWith(uci) ? expected : uci;
  const r = play(s, move);
  if (!r) return { s, result: 'ignored' };
  if (r.s.ucis.at(-1) !== expected && !r.mate) return { s: { ...s, failed: true }, result: 'wrong' };
  const done = r.mate || r.s.ucis.length >= p.solution.length;
  return { s: { ...r.s, done, solved: done }, result: 'right' };
}

/** The opponent's answer from the solution. */
export function reply(p: Puzzle, s: Solving): Solving {
  if (s.done || s.ucis.length % 2 === 0 || s.ucis.length >= p.solution.length) return s;
  const r = play(s, p.solution[s.ucis.length] as string);
  return r ? r.s : s;
}

/** «Show the solution»: plays the next move of the solution (either side); the puzzle counts as failed. */
export function revealStep(p: Puzzle, s: Solving): Solving {
  if (s.done) return s;
  const r = play({ ...s, failed: true }, p.solution[s.ucis.length] as string);
  if (!r) return { ...s, done: true, failed: true };
  return { ...r.s, done: r.s.ucis.length >= p.solution.length };
}

export function hint(p: Puzzle, s: Solving): Solving {
  if (!learnersTurn(p, s) || s.hintLevel === 2) return s;
  return { ...s, hinted: true, hintLevel: s.hintLevel === 0 ? 1 : 2 };
}

export function hintSquares(p: Puzzle, s: Solving): string[] {
  const u = p.solution[s.ucis.length];
  if (!u || !s.hintLevel) return [];
  return s.hintLevel === 1 ? [u.slice(0, 2)] : [u.slice(0, 2), u.slice(2, 4)];
}

/** Solved at the first try, without hints: only this counts as clean (and for the puzzle rating). */
export const clean = (s: Solving): boolean => s.solved && !s.failed && !s.hinted;
