import type { Line, Middlegame } from '@sevenchess/content';
import { replayUcis, START_FEN } from '@sevenchess/core';

/**
 * Middlegame training of a line, as pure functions (no timers, no DOM). The middlegame is a short plan:
 * 't' — a task for the learner (with a question and accepted alternatives), 'o' — the opponent's answer,
 * 'a' — the learner's move played automatically. A move that is neither the main move nor an alternative is a
 * mistake; an alternative counts as right, and the main line goes on. Same rules as the single-file version.
 */
export interface MgSession {
  lineId: string;
  /** Moves of the middlegame played so far. */
  ply: number;
  mistakes: number;
  hints: number;
  hintLevel: 0 | 1 | 2;
  done: boolean;
}

/** Full FENs of the middlegame: before its first move, then after each move. */
export function mgFens(line: Line): string[] {
  const mg = line.mg;
  if (!mg) return [];
  const start = mg.custom ? customStart(mg) : (replayUcis(line.fen0 ?? START_FEN, line.uci).at(-1) as string);
  return replayUcis(start, mg.uci);
}

/** A middlegame from its own position: only the placement is stored, castling is read from the pieces. */
function customStart(mg: Middlegame): string {
  const placement = mg.fen[0] as string;
  const rows = placement.split('/');
  const at = (sq: string) => {
    const row = rows[8 - Number(sq[1])] ?? '';
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) file += Number(ch);
      else {
        if (file === sq.charCodeAt(0) - 97) return ch;
        file++;
      }
    }
    return '';
  };
  let castling = '';
  if (at('e1') === 'K') castling += (at('h1') === 'R' ? 'K' : '') + (at('a1') === 'R' ? 'Q' : '');
  if (at('e8') === 'k') castling += (at('h8') === 'r' ? 'k' : '') + (at('a8') === 'r' ? 'q' : '');
  return `${placement} ${mg.t0} ${castling || '-'} - 0 ${mg.n0}`;
}

export const hasMiddlegame = (line: Line): boolean => !!line.mg && line.mg.uci.length > 0;

export const startMg = (line: Line): MgSession => ({
  lineId: line.id,
  ply: 0,
  mistakes: 0,
  hints: 0,
  hintLevel: 0,
  done: !line.mg?.uci.length,
});

export const learnersTurn = (mg: Middlegame, s: MgSession): boolean => !s.done && mg.kind[s.ply] === 't';

/** Number of tasks, and which task the learner is on (1-based). */
export const taskTotal = (mg: Middlegame): number => mg.kind.filter((k) => k === 't').length;
export const taskIndex = (mg: Middlegame, s: MgSession): number =>
  mg.kind.slice(0, s.ply + 1).filter((k) => k === 't').length;

export type MgResult = 'right' | 'alt' | 'wrong' | 'ignored';

const advance = (mg: Middlegame, s: MgSession): MgSession => {
  const ply = s.ply + 1;
  return { ...s, ply, hintLevel: 0, done: ply >= mg.uci.length };
};

/** The learner plays `uci` (from+to is compared; the promotion piece comes from the plan). */
export function tryMove(mg: Middlegame, s: MgSession, uci: string): { s: MgSession; result: MgResult } {
  if (!learnersTurn(mg, s)) return { s, result: 'ignored' };
  const move = uci.slice(0, 4);
  if (move === (mg.uci[s.ply] as string).slice(0, 4)) return { s: advance(mg, s), result: 'right' };
  if ((mg.alts[s.ply] ?? []).some((a) => a.slice(0, 4) === move)) return { s: advance(mg, s), result: 'alt' };
  return { s: { ...s, mistakes: s.mistakes + 1 }, result: 'wrong' };
}

/** The opponent's answer or the learner's automatic move. */
export function autoMove(mg: Middlegame, s: MgSession): MgSession {
  if (s.done || mg.kind[s.ply] === 't' || s.ply >= mg.uci.length) return s;
  return advance(mg, s);
}

/** First the piece, then the square too; a hint used on a task is counted once. */
export function hint(mg: Middlegame, s: MgSession): MgSession {
  if (!learnersTurn(mg, s) || s.hintLevel === 2) return s;
  return { ...s, hintLevel: (s.hintLevel + 1) as 1 | 2, hints: s.hintLevel === 0 ? s.hints + 1 : s.hints };
}

export function hintSquares(mg: Middlegame, s: MgSession): string[] {
  if (!learnersTurn(mg, s) || !s.hintLevel) return [];
  const u = mg.uci[s.ply] as string;
  return s.hintLevel === 1 ? [u.slice(0, 2)] : [u.slice(0, 2), u.slice(2, 4)];
}

/** Move label like «17.Rc1» or «17…Qb7» for the ply of the middlegame. */
export function moveLabel(mg: Middlegame, ply: number): string {
  const blackFirst = mg.t0 === 'b';
  const half = ply + (blackFirst ? 1 : 0);
  const n = mg.n0 + Math.floor(half / 2);
  return half % 2 === 0 ? `${n}.` : `${n}…`;
}
