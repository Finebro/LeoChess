import { type Color, parseUciScore, type Score } from '@sevenchess/core';

export interface InfoLine {
  depth: number;
  multipv: number;
  /** From White's point of view. */
  score: Score;
  /** From the side to move's point of view, mate as ±(20000 − moves) — for comparing candidates. */
  raw: number;
  pv: string[];
}

/** A final `info … score … pv …` line; bounds (aspiration windows) and lines without pv are skipped. */
export function parseInfo(line: string, toMove: Color): InfoLine | null {
  if (!line.startsWith('info') || !line.includes(' pv ') || / (upper|lower)bound/.test(line)) return null;
  const score = parseUciScore(line, toMove);
  const m = / score (cp|mate) (-?\d+)/.exec(line);
  if (!score || !m) return null;
  const v = Number(m[2]);
  const raw = m[1] === 'cp' ? v : v > 0 ? 20000 - v : -20000 - v;
  const depth = Number(/ depth (\d+)/.exec(line)?.[1] ?? 0);
  const multipv = Number(/ multipv (\d+)/.exec(line)?.[1] ?? 1);
  const pv = (line.split(' pv ')[1] ?? '').trim().split(/\s+/).filter(Boolean);
  return { depth, multipv, score, raw, pv };
}

/** `bestmove e2e4 ponder …` → 'e2e4'; null for '(none)' or anything else. */
export function parseBestMove(line: string): string | null | undefined {
  if (!line.startsWith('bestmove')) return undefined;
  const u = line.split(/\s+/)[1];
  return u && u !== '(none)' ? u : null;
}
