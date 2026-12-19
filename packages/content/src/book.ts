import { fenKey, replayUcis, START_FEN } from '@sevenchess/core';
import { isDubious, sectionKind } from './tags';
import type { Library, Line } from './types';

/**
 * Opening book built from the opening sections: which moves the theory plays in a position.
 * Used by the computer (play by the book while the game follows it) and by move classification
 * (a move in the book is labelled «book»). Library games and studies are not theory and stay out.
 */
export interface OpeningBook {
  /** Book moves (uci) in a position, most common first. */
  moves(fen: string): string[];
  has(fen: string, uci: string): boolean;
  /** Lines (ids) that pass through the position. */
  lines(fen: string): string[];
  readonly size: number;
}

interface Entry {
  counts: Map<string, number>;
  lines: Set<string>;
}

/** Moves of a line for the book: the line, then its middlegame when it continues the same game. */
function bookMoves(line: Line): { uci: string[]; san: string[] } {
  if (!line.mg || line.mg.custom) return { uci: line.uci, san: line.san };
  return { uci: [...line.uci, ...line.mg.uci], san: [...line.san, ...line.mg.san] };
}

export function buildBook(lib: Library): OpeningBook {
  const map = new Map<string, Entry>();
  for (const s of lib) {
    if (sectionKind(s) !== 'opening') continue;
    for (const line of s.lines) {
      if (line.fen0) continue;
      const { uci, san } = bookMoves(line);
      let fens: string[];
      try {
        fens = replayUcis(START_FEN, uci);
      } catch (e) {
        throw new Error(`book: line ${line.id}: ${(e as Error).message}`);
      }
      uci.forEach((u, i) => {
        const key = fenKey(fens[i] as string);
        let e = map.get(key);
        if (!e) {
          e = { counts: new Map(), lines: new Set() };
          map.set(key, e);
        }
        e.lines.add(line.id);
        if (!isDubious(san[i] ?? '')) e.counts.set(u, (e.counts.get(u) ?? 0) + 1);
      });
    }
  }
  const get = (fen: string) => map.get(fenKey(fen));
  return {
    moves: (fen) => [...(get(fen)?.counts ?? [])].sort((a, b) => b[1] - a[1]).map(([u]) => u),
    has: (fen, uci) => get(fen)?.counts.has(uci) ?? false,
    lines: (fen) => [...(get(fen)?.lines ?? [])],
    size: map.size,
  };
}
