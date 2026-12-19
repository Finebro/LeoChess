import type { Line, Study, StudyVariation } from '@sevenchess/content';
import { type Color, replayUcis, type Score, toPawns, ucisToSan } from '@sevenchess/core';
import { Chess } from 'chess.js';
import { turnAt } from '../train/session';

/**
 * Solving a study (etude), as pure functions. The author's move goes on; a move the author analysed as wrong
 * («?») is a mistake with the author's refutation; a mate, or a draw when a draw is the goal, also reaches the
 * goal; any other move needs the engine (`needsEngine`) and `engineVerdict` decides. A move that reaches the goal
 * another way is not a mistake, but the learner is asked to find the author's path. Same rules as the old version.
 */
export type StudyLine = Line & { st: Study; fen0: string };

export interface StudySession {
  lineId: string;
  ply: number;
  mistakes: number;
  hints: number;
  /** 0 — none, 1 — in words, 2 — the piece, 3 — the piece and the square. */
  hintLevel: 0 | 1 | 2 | 3;
  done: boolean;
}

export const isStudy = (line: Line): line is StudyLine => !!line.st && !!line.fen0;

export const studyFens = (line: StudyLine): string[] => replayUcis(line.fen0, line.uci);

export const startStudy = (line: StudyLine): StudySession => ({
  lineId: line.id,
  ply: 0,
  mistakes: 0,
  hints: 0,
  hintLevel: 0,
  done: false,
});

export const learnersTurn = (line: StudyLine, s: StudySession): boolean =>
  !s.done && s.ply < line.uci.length && turnAt(line, s.ply) === line.side;

/** Author's variations shown instead of the move at index `ply` (the move that leads to position ply + 1). */
export const variationsAt = (line: StudyLine, ply: number): StudyVariation[] =>
  line.st.vars[String(ply + 1)] ?? [];

export type Verdict =
  /** The author's move: played. */
  | { kind: 'right' }
  /** Not the author's move, but it reaches the goal too; `how` says why. */
  | { kind: 'good'; san: string; how: 'mate' | 'draw' | 'engine'; author?: StudyVariation; score?: Score }
  /** A mistake. */
  | {
      kind: 'wrong';
      san: string;
      why: 'author' | 'stalemate' | 'drawn' | 'engine' | 'unknown';
      author?: StudyVariation;
      score?: Score;
      /** Black's best answer and the follow-up, in SAN (from the engine). */
      reply?: string[];
    }
  /** The engine has to look at `fen` (the position after the move). */
  | { kind: 'engine'; san: string; fen: string; author?: StudyVariation };

/** Judges the learner's move `uci` (with the promotion piece, if any) at the current ply. */
export function judge(line: StudyLine, s: StudySession, fen: string, uci: string): Verdict | null {
  if (!learnersTurn(line, s)) return null;
  if (uci === line.uci[s.ply]) return { kind: 'right' };
  const g = new Chess(fen);
  let san: string;
  try {
    san = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return null; // not a legal move: nothing happens
  }
  const author = variationsAt(line, s.ply).find((v) => v.u === uci);
  if (author && author.m.includes('?')) return { kind: 'wrong', san, why: 'author', author };
  if (g.isCheckmate()) return { kind: 'good', san, how: 'mate', author };
  if (g.isGameOver()) {
    if (line.st.goal === 'draw') return { kind: 'good', san, how: 'draw', author };
    return { kind: 'wrong', san, why: g.isStalemate() ? 'stalemate' : 'drawn', author };
  }
  return { kind: 'engine', san, fen: g.fen(), author };
}

/** The engine's word on a move: win — at least +2 for the learner, draw — at least −1. No score: a mistake. */
export function engineVerdict(
  line: StudyLine,
  v: Extract<Verdict, { kind: 'engine' }>,
  ev: { score: Score; pv: string[] } | undefined,
): Verdict {
  if (!ev) return { kind: 'wrong', san: v.san, why: 'unknown', author: v.author };
  const pawns = toPawns(ev.score) * (line.side === 'w' ? 1 : -1);
  const ok = line.st.goal === 'win' ? pawns >= 2 : pawns >= -1;
  if (ok) return { kind: 'good', san: v.san, how: 'engine', author: v.author, score: ev.score };
  const reply = ucisToSan(v.fen, ev.pv.slice(0, 3));
  return { kind: 'wrong', san: v.san, why: 'engine', author: v.author, score: ev.score, reply };
}

/** After the verdict: the author's move goes on, a mistake is counted, a good other move changes nothing. */
export function applyVerdict(line: StudyLine, s: StudySession, v: Verdict): StudySession {
  if (v.kind === 'right') return advance(line, s);
  if (v.kind === 'wrong') return { ...s, mistakes: s.mistakes + 1 };
  return s;
}

const advance = (line: StudyLine, s: StudySession): StudySession => {
  const ply = s.ply + 1;
  return { ...s, ply, hintLevel: 0, done: ply >= line.uci.length };
};

/** The opponent's move from the solution. */
export function opponentMove(line: StudyLine, s: StudySession): StudySession {
  if (s.done || s.ply >= line.uci.length || turnAt(line, s.ply) === line.side) return s;
  return advance(line, s);
}

/** Hints: in words, then the piece, then the square; one hint per move is counted. */
export function hint(line: StudyLine, s: StudySession): StudySession {
  if (!learnersTurn(line, s) || s.hintLevel === 3) return s;
  return {
    ...s,
    hintLevel: (s.hintLevel + 1) as 1 | 2 | 3,
    hints: s.hintLevel === 0 ? s.hints + 1 : s.hints,
  };
}

export function hintSquares(line: StudyLine, s: StudySession): string[] {
  if (!learnersTurn(line, s) || s.hintLevel < 2) return [];
  const u = line.uci[s.ply] as string;
  return s.hintLevel === 2 ? [u.slice(0, 2)] : [u.slice(0, 2), u.slice(2, 4)];
}

export type Piece = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P' | 'castle';
export type MoveKind = 'mate' | 'promoteQ' | 'promoteOther' | 'captureCheck' | 'capture' | 'check' | 'quiet';

/** The hint in words: which piece moves and what kind of move it is — never the square. */
export function idea(san: string): { piece: Piece; kind: MoveKind; surprising: boolean } {
  const s = san.replace(/[!?]+$/, '');
  const mark = san.slice(s.length);
  const piece: Piece = s.startsWith('O-O') ? 'castle' : ((/^[KQRBN]/.test(s) ? s[0] : 'P') as Piece);
  const kind: MoveKind = s.includes('#')
    ? 'mate'
    : s.includes('=')
      ? /=Q/.test(s)
        ? 'promoteQ'
        : 'promoteOther'
      : s.includes('x') && s.includes('+')
        ? 'captureCheck'
        : s.includes('x')
          ? 'capture'
          : s.includes('+')
            ? 'check'
            : 'quiet';
  return { piece, kind, surprising: mark.includes('!!') };
}

/** Text of an author's variation split into words and moves: «⟨3.Kg7?⟩ ⟨Re8⟩ wins» → parts. */
export type TextPart = { text: string } | { move: string; color: Color };
export function variationParts(t: string): TextPart[] {
  const out: TextPart[] = [];
  const re = /⟨(?:(\d+)(\.|…))?([^⟩]+)⟩/g;
  let at = 0;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    if (m.index > at) out.push({ text: t.slice(at, m.index) });
    out.push({ move: `${m[1] ? m[1] + m[2] : ''}${m[3]}`, color: m[2] === '…' ? 'b' : 'w' });
    at = m.index + m[0].length;
  }
  if (at < t.length) out.push({ text: t.slice(at) });
  return out;
}
