import { describe, expect, it } from 'vitest';
import { createEvent, type EventPayloads, type EventType, type ProgressEvent } from '../events';
import { FakeClock } from '../testing';
import { project } from './projection';
import { ratingProjection } from './rating';
import { currentStreak, statsProjection } from './stats';
import { walletProjection } from './wallet';

const clock = new FakeClock();
const ev = <T extends EventType>(type: T, payload: EventPayloads[T], dt = 60_000): ProgressEvent => {
  clock.tick(dt);
  return createEvent('kid', type, payload, clock);
};
const utcDay = (at: number) => new Date(at).toISOString().slice(0, 10);

describe('stats', () => {
  it('counts lines, puzzles, games and active days', () => {
    const events = [
      ev('line.trained', { lineId: 'L', mistakes: 2, hints: 0 }),
      ev('line.trained', { lineId: 'L', mistakes: 0, hints: 0 }),
      ev('puzzle.attempted', {
        puzzleId: 'p',
        rating: 900,
        themes: ['mateIn2', 'short'],
        solved: true,
        clean: true,
      }),
      ev('puzzle.attempted', {
        puzzleId: 'q',
        rating: 900,
        themes: ['mateIn2'],
        solved: false,
        clean: false,
      }),
      ev(
        'game.finished',
        { level: 2, side: 'b', result: '0-1', plies: 40, rated: true, labels: { blunder: 1, best: 5 } },
        86_400_000,
      ),
      ev('coords.played', { mode: 'time', score: 14, misses: 1 }),
      ev('coords.played', { mode: 'time', score: 11, misses: 0 }),
      ev('coords.played', { mode: 'time', score: 9, misses: 0, side: 'w' }),
      ev('coords.played', { mode: 'time', score: 12, misses: 2, side: 'w' }),
      ev('coords.played', { mode: 'calm', score: 20, misses: 0, side: 'b', ms: 41_000 }),
      ev('coords.played', { mode: 'calm', score: 20, misses: 3, side: 'b', ms: 52_000 }),
    ];
    const s = project(statsProjection(utcDay), events);
    expect(s.lines.L).toEqual({ runs: 2, best: 0, clean: 1, last: events[1]!.at });
    expect(s.puzzles).toMatchObject({
      attempted: 2,
      solved: 1,
      clean: 1,
      streak: 0,
      bestStreak: 1,
      byTheme: { mateIn2: { attempted: 2, solved: 1 } },
    });
    expect(s.games).toMatchObject({ played: 1, won: 1, byLevel: { 2: { won: 1, drawn: 0, lost: 0 } } });
    expect(s.games.labels).toMatchObject({ blunder: 1, best: 5, good: 0 });
    expect(s.coords.best.time).toBe(14);
    // Records need the side (the old version's events have none): most squares, the fastest calm round.
    expect(s.coords.records).toEqual({ 'time|w': 12, 'calm|b': 41_000 });
    expect(s.days).toHaveLength(2);
  });
  it('counts a streak that is still alive today or yesterday', () => {
    const days = ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-05'];
    expect(currentStreak(days, '2026-12-05')).toBe(3);
    expect(currentStreak(days, '2026-12-06')).toBe(3);
    expect(currentStreak(days, '2026-12-07')).toBe(0);
    expect(currentStreak(['2026-12-31', '2027-01-01'], '2027-01-01')).toBe(2);
  });
});

describe('wallet', () => {
  it('adds rewards once, takes off purchases, equips only owned items', () => {
    const r = ev('reward.granted', { source: 'node', ref: 'n1', crystals: 20, xp: 10 });
    const w = project(walletProjection, [
      r,
      { ...r, id: 'other-device-copy' },
      ev('shop.bought', { itemId: 'hat', price: 15 }),
      ev('item.equipped', { slot: 'head', itemId: 'hat' }),
      ev('item.equipped', { slot: 'neck', itemId: 'scarf-not-owned' }),
    ]);
    expect(w).toMatchObject({ crystals: 5, xp: 10, owned: { hat: true }, equipped: { head: 'hat' } });
  });
});

describe('ratings', () => {
  const cfg = { initial: 800, levelRating: (l: number) => ({ rating: 400 + l * 200, rd: 80 }) };
  it('moves the game rating only with rated games', () => {
    const r = project(ratingProjection(cfg), [
      ev('game.finished', { level: 3, side: 'w', result: '1-0', plies: 30, rated: true }),
      ev('game.finished', { level: 3, side: 'w', result: '0-1', plies: 30, rated: false }),
    ]);
    expect(r.game.games).toBe(1);
    expect(r.game.rating).toBeGreaterThan(800);
  });
  it('drops the puzzle rating for a failed puzzle and raises it for a clean solve', () => {
    const up = project(ratingProjection(cfg), [
      ev('puzzle.attempted', { puzzleId: 'a', rating: 800, themes: [], solved: true, clean: true }),
    ]);
    const down = project(ratingProjection(cfg), [
      ev('puzzle.attempted', { puzzleId: 'a', rating: 800, themes: [], solved: true, clean: false }),
    ]);
    expect(up.puzzle.rating).toBeGreaterThan(800);
    expect(down.puzzle.rating).toBeLessThan(800);
  });
});
