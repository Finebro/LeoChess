import { describe, expect, it } from 'vitest';
import {
  CALM_COUNT,
  hintSquares,
  newRound,
  randomSquare,
  stars,
  tap,
  timeUp,
  toNextStar,
  why,
} from './rules';

/** A predictable random: cycles through the given values. */
const seq = (...v: number[]) => {
  let i = 0;
  return () => v[i++ % v.length] as number;
};

describe('«Знайди поле» rules', () => {
  it('names a square and does not repeat a recent one', () => {
    expect(randomSquare([], seq(0, 0))).toBe('a1');
    expect(randomSquare(['a1'], seq(0, 0, 0.99, 0.99))).toBe('h8');
  });

  it('counts a hit and gives a new target; a miss breaks the streak', () => {
    let r = newRound('time', 'w', seq(0.5, 0.5));
    expect(r.target).toBe('e5');
    const miss = tap(r, 'e4');
    expect(miss.result).toBe('miss');
    expect(miss.round).toMatchObject({ misses: 1, streak: 0, targetMisses: 1, target: 'e5' });
    const hit = tap(miss.round, 'e5', seq(0, 0));
    expect(hit.result).toBe('hit');
    expect(hit.round).toMatchObject({ score: 1, streak: 1, targetMisses: 0, target: 'a1' });
    r = timeUp(hit.round);
    expect(tap(r, r.target).result).toBe('ignored');
  });

  it('ends a calm round after 20 squares, with stars for few mistakes', () => {
    let r = newRound('calm', 'b');
    for (let i = 0; i < CALM_COUNT; i++) r = tap(r, r.target).round;
    expect(r.done).toBe(true);
    expect(stars(r)).toBe(3);
    expect(stars({ ...r, misses: 3 })).toBe(2);
    expect(stars({ ...r, misses: 4 })).toBe(1);
  });

  it('gives stars for squares in 30 s and says how many are left to the next', () => {
    const r = newRound('time', 'w');
    expect(stars({ ...r, score: 4 })).toBe(0);
    expect(toNextStar({ ...r, score: 4 })).toBe(1);
    expect(stars({ ...r, score: 12 })).toBe(2);
    expect(toNextStar({ ...r, score: 12 })).toBe(8);
    expect(toNextStar({ ...r, score: 25 })).toBe(0);
  });

  it('lights the file after two misses and the square after three (calm only)', () => {
    let r = newRound('calm', 'w', seq(0.25, 0.25)); // c3
    r = tap(r, 'a1').round;
    expect(hintSquares(r)).toEqual({ file: null, square: null });
    r = tap(r, 'a1').round;
    expect(hintSquares(r)).toEqual({ file: 'c', square: null });
    r = tap(r, 'a1').round;
    expect(hintSquares(r)).toEqual({ file: 'c', square: 'c3' });
    expect(hintSquares({ ...r, mode: 'time' })).toEqual({ file: null, square: null });
  });

  it('counts the file from the left and the rank from the bottom, from the learner’s side', () => {
    const w = newRound('calm', 'w', seq(0.25, 0.25)); // c3
    expect(why(w, 'c7')).toEqual({ fileOk: true, rankOk: false, fileFromLeft: 3, rankFromBottom: 3 });
    const b = { ...w, side: 'b' as const };
    expect(why(b, 'h3')).toEqual({ fileOk: false, rankOk: true, fileFromLeft: 6, rankFromBottom: 6 });
  });
});
