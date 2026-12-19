import { describe, expect, it } from 'vitest';
import { classifyMove, gameAccuracy, moveAccuracy, winChanceLoss } from './classify';
import { formatScore, parseUciScore, toPawns, winChances, winPercent } from './score';

describe('scores', () => {
  it('turns UCI scores to White’s point of view', () => {
    expect(parseUciScore('info depth 20 score cp 35 pv e2e4', 'w')).toEqual({ cp: 35 });
    expect(parseUciScore('info depth 20 score cp 35 pv e7e5', 'b')).toEqual({ cp: -35 });
    expect(parseUciScore('info depth 9 score mate 2 pv d8h4', 'b')).toEqual({ mate: -2 });
    expect(parseUciScore('info depth 0 score mate 0', 'w')).toEqual({ mated: 'w' });
    expect(parseUciScore('info depth 3 nodes 10', 'w')).toBeNull();
  });
  it('orders mates above any material', () => {
    expect(toPawns({ mate: 1 })).toBeGreaterThan(toPawns({ mate: 5 }));
    expect(toPawns({ mate: 5 })).toBeGreaterThan(toPawns({ cp: 3000 }));
    expect(toPawns({ mated: 'b' })).toBe(100);
  });
  it('maps scores to winning chances', () => {
    expect(winChances({ cp: 0 })).toBeCloseTo(0);
    expect(winChances({ cp: 300 })).toBeGreaterThan(0.5);
    expect(winPercent({ cp: 0 }, 'b')).toBeCloseTo(50);
    expect(winPercent({ mated: 'b' }, 'w')).toBeCloseTo(100);
  });
  it('formats scores', () => {
    expect(formatScore({ cp: 123 })).toBe('+1.2');
    expect(formatScore({ cp: -40 })).toBe('−0.4');
    expect(formatScore({ cp: 0 })).toBe('0.0');
    expect(formatScore({ mate: -3 })).toBe('#−3');
    expect(formatScore({ mated: 'w' })).toBe('0–1');
  });
});

describe('move classification', () => {
  const at = (before: number, after: number, mover: 'w' | 'b' = 'w', extra = {}) =>
    classifyMove({ before: { cp: before }, after: { cp: after }, mover, played: 'e2e4', ...extra });

  it('marks book moves and the engine’s choice first', () => {
    expect(at(30, -500, 'w', { book: true })).toBe('book');
    expect(at(30, 20, 'w', { engineBest: 'e2e4' })).toBe('best');
  });
  it('grades by the drop in winning chances', () => {
    expect(at(30, 25)).toBe('excellent');
    // near equality: ≈0.2 pawn ~ excellent, ≈0.5 good, ≈0.9 inaccuracy, ≈1.4 mistake, more — blunder (Lichess scale)
    expect(at(30, -20)).toBe('good');
    expect(at(30, -60)).toBe('inaccuracy');
    expect(at(30, -110)).toBe('mistake');
    expect(at(30, -300)).toBe('blunder');
  });
  it('judges black’s moves from black’s side', () => {
    expect(at(-30, 500, 'b')).toBe('blunder');
    expect(at(-30, -30, 'b')).toBe('excellent');
  });
  it('does not punish a move that keeps a huge advantage', () => {
    expect(at(2000, 1200)).toBe('excellent');
  });
  it('treats missing a mate as a blunder only when the win is gone', () => {
    expect(classifyMove({ before: { mate: 2 }, after: { cp: 900 }, mover: 'w', played: 'a2a3' })).toBe(
      'good',
    );
    expect(classifyMove({ before: { mate: 2 }, after: { cp: 0 }, mover: 'w', played: 'a2a3' })).toBe(
      'blunder',
    );
  });
  it('never reports a negative loss', () => {
    expect(winChanceLoss({ cp: 0 }, { cp: 300 }, 'w')).toBe(0);
  });
});

describe('accuracy', () => {
  it('is 100 for a perfect move and falls with the drop', () => {
    expect(moveAccuracy({ cp: 30 }, { cp: 30 }, 'w')).toBeCloseTo(100, 0);
    expect(moveAccuracy({ cp: 30 }, { cp: -300 }, 'w')).toBeLessThan(50);
    expect(gameAccuracy([100, 50])).toBe(75);
    expect(gameAccuracy([])).toBe(100);
  });
});
