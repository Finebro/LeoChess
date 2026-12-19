import type { Color } from '@sevenchess/core';

export type File = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';
export type Rank = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';
export type Square = `${File}${Rank}`;

export const FILES: readonly File[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS: readonly Rank[] = ['1', '2', '3', '4', '5', '6', '7', '8'];

/** All 64 squares, a1…h8. */
export const SQUARES: readonly Square[] = RANKS.flatMap((r) => FILES.map((f) => `${f}${r}` as Square));

export const isSquare = (s: string): s is Square => /^[a-h][1-8]$/.test(s);

/** Column (0 = left) and row (0 = top) of a square on the screen for the side at the bottom. */
export function squareXY(sq: Square, bottom: Color): { x: number; y: number } {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  return bottom === 'w' ? { x: f, y: 7 - r } : { x: 7 - f, y: r };
}

/** Square under a screen cell, or null outside the board. */
export function squareAt(x: number, y: number, bottom: Color): Square | null {
  if (!(x >= 0 && y >= 0 && x < 8 && y < 8)) return null;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const f = bottom === 'w' ? xi : 7 - xi;
  const r = bottom === 'w' ? 7 - yi : yi;
  return `${FILES[f]}${RANKS[r]}` as Square;
}

export const isLight = (sq: Square): boolean => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0;

/** Manhattan distance in squares (for pairing a vanished piece with its new square). */
export const distance = (a: Square, b: Square): number =>
  Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(Number(a[1]) - Number(b[1]));
