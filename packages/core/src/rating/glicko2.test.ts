import { describe, expect, it } from 'vitest';
import { DEFAULT_RATING, expectedScore, isProvisional, updateRating } from './glicko2';

describe('Glicko-2', () => {
  it('matches the worked example from Glickman’s paper', () => {
    const r = updateRating({ rating: 1500, rd: 200, vol: 0.06 }, [
      { opponent: { rating: 1400, rd: 30 }, score: 1 },
      { opponent: { rating: 1550, rd: 100 }, score: 0 },
      { opponent: { rating: 1700, rd: 300 }, score: 0 },
    ]);
    expect(r.rating).toBeCloseTo(1464.06, 1);
    expect(r.rd).toBeCloseTo(151.52, 1);
    expect(r.vol).toBeCloseTo(0.05999, 4);
  });
  it('grows the deviation when no games are played', () => {
    const r = updateRating({ rating: 1500, rd: 50, vol: 0.06 }, []);
    expect(r.rating).toBe(1500);
    expect(r.rd).toBeGreaterThan(50);
  });
  it('raises the rating after a win against a stronger player', () => {
    const r = updateRating({ ...DEFAULT_RATING, rating: 800 }, [
      { opponent: { rating: 1000, rd: 60 }, score: 1 },
    ]);
    expect(r.rating).toBeGreaterThan(800);
    expect(isProvisional(r)).toBe(true);
  });
  it('expects equal players to score half', () => {
    expect(expectedScore({ rating: 1200, rd: 50 }, { rating: 1200, rd: 50 })).toBeCloseTo(0.5);
  });
});
