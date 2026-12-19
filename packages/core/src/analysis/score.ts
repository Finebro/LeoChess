import type { Color } from '../chess/fen';

/** An engine score from White's point of view: centipawns, mate in N (positive: White mates), or a finished mate. */
export type Score = { cp: number } | { mate: number } | { mated: Color };

/** Parses the score of a UCI «info» line, given who was to move in the searched position. */
export function parseUciScore(info: string, toMove: Color): Score | null {
  const m = / score (cp|mate) (-?\d+)/.exec(info);
  if (!m) return null;
  const sign = toMove === 'w' ? 1 : -1;
  const v = Number(m[2]) * sign;
  if (m[1] === 'cp') return { cp: v };
  if (v === 0) return { mated: toMove };
  return { mate: v };
}

/** Score in pawns for White; mates map to ±(100 − distance) so a faster mate is a bigger number. */
export function toPawns(s: Score): number {
  if ('cp' in s) return s.cp / 100;
  if ('mated' in s) return s.mated === 'w' ? -100 : 100;
  return s.mate > 0 ? 100 - s.mate : -100 - s.mate;
}

/** Winning chances for White in [-1, 1] (the Lichess curve). */
export const winChances = (s: Score): number => {
  const p = toPawns(s);
  return 2 / (1 + Math.exp(-0.368208 * p)) - 1;
};

/** Win percentage for one side, 0–100. */
export const winPercent = (s: Score, side: Color): number => {
  const w = 50 + 50 * winChances(s);
  return side === 'w' ? w : 100 - w;
};

/** «+1.2», «−0.4», «#3», «#−2», «1–0». */
export function formatScore(s: Score): string {
  if ('mated' in s) return s.mated === 'w' ? '0–1' : '1–0';
  if ('mate' in s) return `#${s.mate > 0 ? '' : '−'}${Math.abs(s.mate)}`;
  const v = s.cp / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
}
