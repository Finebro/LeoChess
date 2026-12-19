import type { Color } from '@sevenchess/core';

/**
 * The game clock as plain data and pure functions; the time source is passed in (performance.now() in the app,
 * fixed numbers in tests). The side to move loses time from `stamp`; a paused clock has `running: null`.
 */
export interface Clock {
  w: number;
  b: number;
  running: Color | null;
  stamp: number;
}

/** Minutes per side to choose from; 0 — no clock. */
export const TIMES = [0, 1, 3, 5, 10, 20, 30, 60] as const;
export type Minutes = (typeof TIMES)[number];

export const newClock = (minutes: number, now: number): Clock => ({
  w: minutes * 60_000,
  b: minutes * 60_000,
  running: 'w',
  stamp: now,
});

/** Time left for a side right now, counting the running move. */
export const left = (c: Clock, side: Color, now: number): number =>
  Math.max(0, c[side] - (c.running === side ? now - c.stamp : 0));

/** Takes the running time off and starts the other side's (or pauses with null). */
export function switchTo(c: Clock, next: Color | null, now: number): Clock {
  const out = { ...c, stamp: now, running: next };
  if (c.running) out[c.running] = left(c, c.running, now);
  return out;
}

/** The side whose time has run out, if any. */
export const flagged = (c: Clock, now: number): Color | null =>
  c.running && left(c, c.running, now) <= 0 ? c.running : null;

/** Whether `side` still has material to mate with (a lone king, or king and one minor piece, cannot). */
export function canMate(fen: string, side: Color): boolean {
  const placement = fen.split(' ')[0] ?? '';
  const mine = [...placement].filter(
    (ch) => /[pnbrq]/i.test(ch) && (ch === ch.toUpperCase()) === (side === 'w'),
  );
  if (!mine.length) return false;
  return !(mine.length === 1 && /[nb]/i.test(mine[0] as string));
}

/** Result when `side` runs out of time: the other side wins, or a draw if it cannot mate. */
export function flagResult(fen: string, side: Color): '1-0' | '0-1' | '1/2-1/2' {
  const winner: Color = side === 'w' ? 'b' : 'w';
  if (!canMate(fen, winner)) return '1/2-1/2';
  return winner === 'w' ? '1-0' : '0-1';
}

/** 5:07, 1:02:03, and tenths under ten seconds: 9,4. */
export function fmtClock(ms: number): string {
  const v = Math.max(0, ms);
  if (v < 10_000) return (v / 1000).toFixed(1).replace('.', ',');
  const t = Math.ceil(v / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
