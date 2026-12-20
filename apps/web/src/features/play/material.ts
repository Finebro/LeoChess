import type { Color } from '@sevenchess/core';

/**
 * Captured pieces and the material balance, counted from the position alone (as in the old version):
 * what each side is missing against the initial set. A pawn that promoted is not counted as captured —
 * the extra queen (or other piece) stands for it.
 */
export type Taken = 'q' | 'r' | 'b' | 'n' | 'p';

const START: Record<Taken, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
const VALUE: Record<Taken, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
const ORDER: Taken[] = ['q', 'r', 'b', 'n', 'p'];

function count(fen: string): Record<Color, Record<Taken, number>> {
  const c: Record<Color, Record<Taken, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };
  for (const ch of fen.split(' ')[0] ?? '') {
    const l = ch.toLowerCase();
    if (l in START) c[ch === l ? 'b' : 'w'][l as Taken]++;
  }
  return c;
}

export interface Material {
  /** Pieces each side has captured (the opponent's missing pieces), the most valuable first. */
  taken: Record<Color, Taken[]>;
  /** Material advantage in pawns for each side (0 for the side that is behind or equal). */
  plus: Record<Color, number>;
}

export function material(fen: string): Material {
  const c = count(fen);
  const missing = (side: Color): Taken[] => {
    const have = c[side];
    const promoted = (['q', 'r', 'b', 'n'] as const).reduce((s, k) => s + Math.max(0, have[k] - START[k]), 0);
    const out: Taken[] = [];
    for (const k of ORDER) {
      const n = k === 'p' ? START.p - have.p - promoted : START[k] - have[k];
      for (let i = 0; i < n; i++) out.push(k);
    }
    return out;
  };
  const value = (side: Color): number => ORDER.reduce((s, k) => s + c[side][k] * VALUE[k], 0);
  const d = value('w') - value('b');
  return {
    taken: { w: missing('b'), b: missing('w') },
    plus: { w: Math.max(0, d), b: Math.max(0, -d) },
  };
}
