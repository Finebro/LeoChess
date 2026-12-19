import { describe, expect, it } from 'vitest';
import { canMate, flagged, flagResult, fmtClock, left, newClock, switchTo } from './clock';

describe('clock', () => {
  it('runs for the side to move and switches after a move', () => {
    let c = newClock(1, 1000);
    expect(left(c, 'w', 11_000)).toBe(50_000);
    expect(left(c, 'b', 11_000)).toBe(60_000);
    c = switchTo(c, 'b', 11_000);
    expect(c.w).toBe(50_000);
    expect(left(c, 'b', 16_000)).toBe(55_000);
    c = switchTo(c, null, 16_000);
    expect(left(c, 'b', 99_000)).toBe(55_000);
    expect(flagged(c, 999_999)).toBeNull();
  });
  it('flags the side whose time ran out', () => {
    const c = newClock(1, 0);
    expect(flagged(c, 59_999)).toBeNull();
    expect(flagged(c, 60_000)).toBe('w');
  });
  it('a flag is a draw when the other side cannot mate', () => {
    expect(canMate('8/8/8/8/8/8/8/K6k w - - 0 1', 'b')).toBe(false);
    expect(canMate('8/8/8/8/8/8/n7/K6k w - - 0 1', 'b')).toBe(false);
    expect(canMate('8/8/8/8/8/8/p7/K6k w - - 0 1', 'b')).toBe(true);
    expect(flagResult('8/8/8/8/8/8/n7/K6k w - - 0 1', 'w')).toBe('1/2-1/2');
    expect(flagResult('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'w')).toBe('0-1');
    expect(flagResult('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'b')).toBe('1-0');
  });
  it('formats like a chess clock', () => {
    expect(fmtClock(300_000)).toBe('5:00');
    expect(fmtClock(61_000)).toBe('1:01');
    expect(fmtClock(3_723_000)).toBe('1:02:03');
    expect(fmtClock(9_440)).toBe('9,4');
    expect(fmtClock(-5)).toBe('0,0');
  });
});
