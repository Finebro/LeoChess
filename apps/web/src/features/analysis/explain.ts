import {
  applyUci,
  type Color,
  classifyMove,
  formatScore,
  type MoveLabel,
  opposite,
  type Score,
  sideToMove,
  ucisToSan,
} from '@sevenchess/core';
import { Chess, type PieceSymbol } from 'chess.js';

/**
 * A plain-language reason for a move in analysis, built from the engine's lines (as in the old version):
 * a missed mate, walking into a mate, a piece left hanging, a lost or missed pawn/piece, or just a worse score.
 * Pure: the screen turns the result into words.
 */
export interface EvalLike {
  score: Score;
  pv: string[];
}

export type Piece = Exclude<PieceSymbol, 'k'>;

export type Reason =
  | { kind: 'missedMate'; line: string }
  | { kind: 'getsMated'; line: string }
  | { kind: 'hangs'; piece: Piece; square: string; line: string }
  | { kind: 'losesPiece'; piece: Piece; line: string }
  | { kind: 'losesPawn'; line: string }
  | { kind: 'missedPiece'; piece: Piece; line: string }
  | { kind: 'missedPawn'; line: string }
  | { kind: 'inaccuracy'; best: string; before: string; after: string }
  | { kind: 'worse'; before: string; after: string; reply: string };

export type Explanation =
  | { kind: 'mate' }
  | { kind: 'best' }
  /** Not the engine's choice, but close to it. */
  | { kind: 'fine'; best: string }
  | { kind: 'weak'; label: MoveLabel; reason: Reason; best: string };

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function material(fen: string): number {
  let s = 0;
  for (const ch of fen.split(' ')[0] ?? '') {
    const l = ch.toLowerCase() as PieceSymbol;
    if (VALUE[l] !== undefined) s += ch === l ? -VALUE[l] : VALUE[l];
  }
  return s;
}

interface LineRun {
  /** Material change for `side` after the line. */
  swing: number;
  lost: Piece[];
  won: Piece[];
  first: { captured?: Piece; to: string } | null;
}

/** Plays up to `maxPly` moves of an engine line (an even number, so both sides moved) and counts material. */
function runLine(fen: string, pv: readonly string[], side: Color, maxPly = 6): LineRun {
  const g = new Chess(fen);
  const m0 = material(fen);
  const lost: Piece[] = [];
  const won: Piece[] = [];
  let first: LineRun['first'] = null;
  let n = Math.min(maxPly, pv.length);
  if (n > 1 && n % 2) n--;
  for (let i = 0; i < n; i++) {
    const m = applyUci(g, pv[i] as string);
    if (!m) break;
    const cap = m.captured as Piece | undefined;
    if (i === 0) first = cap ? { captured: cap, to: m.to } : { to: m.to };
    if (cap) (m.color === side ? won : lost).push(cap);
  }
  const d = (material(g.fen()) - m0) * (side === 'w' ? 1 : -1);
  return { swing: d, lost, won, first };
}

const top = (arr: Piece[]): Piece => arr.slice().sort((a, b) => VALUE[b] - VALUE[a])[0] as Piece;
const mates = (s: Score, side: Color): boolean =>
  'mate' in s && s.mate !== 0 && s.mate > 0 === (side === 'w');
const san = (fen: string, pv: readonly string[], n: number): string => {
  const moves = ucisToSan(fen, pv.slice(0, n));
  const full = Number(fen.split(' ')[5] ?? 1) || 1;
  let white = sideToMove(fen) === 'w';
  let num = full;
  return moves
    .map((m, i) => {
      const s = white ? `${num}.${m}` : i === 0 ? `${num}…${m}` : m;
      if (!white) num++;
      white = !white;
      return s;
    })
    .join(' ');
};

/**
 * Explains the move `uci` from `before` (fen) given deep-enough scores of the position before (`evBefore`)
 * and after it (`evAfter`).
 */
export function explainMove(before: string, uci: string, evBefore: EvalLike, evAfter: EvalLike): Explanation {
  const g = new Chess(before);
  if (!applyUci(g, uci)) return { kind: 'best' };
  const after = g.fen();
  if (g.isCheckmate()) return { kind: 'mate' };
  const bestUci = evBefore.pv[0];
  if (bestUci === uci) return { kind: 'best' };
  const side = sideToMove(before);
  const best = san(before, evBefore.pv, 1);
  const bestLine = san(before, evBefore.pv, 5);
  const reply = san(after, evAfter.pv, 4);
  const label = classifyMove({
    before: evBefore.score,
    after: evAfter.score,
    mover: side,
    played: uci,
    ...(bestUci ? { engineBest: bestUci } : {}),
  });
  const marked = label === 'inaccuracy' || label === 'mistake' || label === 'blunder';
  let reason: Reason | null = null;
  if (mates(evBefore.score, side) && !mates(evAfter.score, side))
    reason = { kind: 'missedMate', line: bestLine };
  else if (mates(evAfter.score, opposite(side))) reason = { kind: 'getsMated', line: reply };
  else {
    const r = runLine(after, evAfter.pv, side);
    if (r.swing <= -2.5 && r.lost.length) {
      const cap = r.first?.captured;
      reason =
        cap && VALUE[cap] >= 3 && r.first
          ? { kind: 'hangs', piece: cap, square: r.first.to, line: reply }
          : { kind: 'losesPiece', piece: top(r.lost), line: reply };
    } else if (r.swing <= -0.9 && r.lost.length) reason = { kind: 'losesPawn', line: reply };
    else {
      const b = runLine(before, evBefore.pv, side);
      if (b.swing >= 2.5 && b.won.length) reason = { kind: 'missedPiece', piece: top(b.won), line: bestLine };
      else if (b.swing >= 0.9 && b.won.length) reason = { kind: 'missedPawn', line: bestLine };
    }
  }
  if (!marked && !reason) return { kind: 'fine', best };
  const was = formatScore(evBefore.score);
  const now = formatScore(evAfter.score);
  if (!reason)
    reason =
      label === 'inaccuracy'
        ? { kind: 'inaccuracy', best, before: was, after: now }
        : { kind: 'worse', before: was, after: now, reply };
  return { kind: 'weak', label: marked ? label : 'inaccuracy', reason, best };
}

/** «?!», «?», «??» for marked labels, '' otherwise. */
export const markOf = (label: MoveLabel): string =>
  label === 'inaccuracy' ? '?!' : label === 'mistake' ? '?' : label === 'blunder' ? '??' : '';
