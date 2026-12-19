import type { Color } from '@sevenchess/core';
import { type Square, squareXY } from './geometry';

export type ArrowBrush = 'best' | 'good' | 'bad' | 'info';

export interface Arrow {
  from: Square;
  to: Square;
  brush: ArrowBrush;
}

/**
 * SVG path of an arrow shaft in board units (viewBox 0 0 8 8, square centres at .5):
 * straight, or bent at a right angle for a knight jump so it reads as a knight's move.
 * The shaft stops short of the target so the head (a marker) lands inside the square.
 */
export function arrowPath(a: Pick<Arrow, 'from' | 'to'>, bottom: Color): string {
  const p = squareXY(a.from, bottom);
  const q = squareXY(a.to, bottom);
  const x1 = p.x + 0.5;
  const y1 = p.y + 0.5;
  const x2 = q.x + 0.5;
  const y2 = q.y + 0.5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const shorten = 0.32;
  const fmt = (n: number) => String(Math.round(n * 1000) / 1000);
  const knight = (Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1);
  if (knight) {
    // Long leg first, then the short one.
    const [cx, cy] = Math.abs(dx) > Math.abs(dy) ? [x2, y1] : [x1, y2];
    const lx = x2 - cx;
    const ly = y2 - cy;
    const len = Math.hypot(lx, ly);
    return `M${fmt(x1)} ${fmt(y1)}L${fmt(cx)} ${fmt(cy)}L${fmt(x2 - (lx / len) * shorten)} ${fmt(y2 - (ly / len) * shorten)}`;
  }
  const len = Math.hypot(dx, dy) || 1;
  return `M${fmt(x1)} ${fmt(y1)}L${fmt(x2 - (dx / len) * shorten)} ${fmt(y2 - (dy / len) * shorten)}`;
}
