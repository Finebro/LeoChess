import { SQUARES, type Square } from './geometry';

/** 'wk', 'bp'… — colour + piece letter, also the CSS class of the piece picture. */
export type PieceCode = `${'w' | 'b'}${'k' | 'q' | 'r' | 'b' | 'n' | 'p'}`;
export type Placement = Partial<Record<Square, PieceCode>>;

/** FEN (full, or piece placement only) → pieces by square. */
export function parsePlacement(fen: string): Placement {
  const rows = (fen.split(' ')[0] ?? '').split('/');
  if (rows.length !== 8) throw new Error(`not a FEN placement: ${fen}`);
  const out: Placement = {};
  rows.forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else {
        const sq = SQUARES[(7 - i) * 8 + f];
        if (!sq || !/[kqrbnp]/i.test(ch)) throw new Error(`not a FEN placement: ${fen}`);
        out[sq] = `${ch === ch.toUpperCase() ? 'w' : 'b'}${ch.toLowerCase()}` as PieceCode;
        f++;
      }
    }
  });
  return out;
}

export interface PlacementDiff {
  /** Pieces that slid from one square to another (paired by kind and shortest distance). */
  moved: { from: Square; to: Square; code: PieceCode }[];
  added: { sq: Square; code: PieceCode }[];
  removed: { sq: Square; code: PieceCode }[];
}

/** What changed between two placements — drives animation and the move sound. */
export function diffPlacement(prev: Placement, next: Placement): PlacementDiff {
  const gone: { sq: Square; code: PieceCode; used?: boolean }[] = [];
  for (const sq of SQUARES) {
    const p = prev[sq];
    if (p && next[sq] !== p) gone.push({ sq, code: p });
  }
  const moved: PlacementDiff['moved'] = [];
  const added: PlacementDiff['added'] = [];
  const dist = (a: Square, b: Square) =>
    Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(Number(a[1]) - Number(b[1]));
  for (const sq of SQUARES) {
    const code = next[sq];
    if (!code || prev[sq] === code) continue;
    let best: (typeof gone)[number] | undefined;
    for (const g of gone)
      if (!g.used && g.code === code && (!best || dist(g.sq, sq) < dist(best.sq, sq))) best = g;
    if (best) {
      best.used = true;
      moved.push({ from: best.sq, to: sq, code });
    } else added.push({ sq, code });
  }
  return { moved, added, removed: gone.filter((g) => !g.used).map(({ sq, code }) => ({ sq, code })) };
}

export type MoveSound = 'move' | 'capture' | 'castle';

/** One move on the board → its sound; a jump to another position → null (silence). */
export function soundOf(d: PlacementDiff, hadPieces: boolean): MoveSound | null {
  const changed = d.moved.length + d.added.length;
  if (!hadPieces || changed === 0 || changed > 2 || d.removed.length > 2) return null;
  if (d.moved.length === 2) return 'castle';
  return d.removed.length > d.added.length ? 'capture' : 'move';
}
