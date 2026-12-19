import type { Line } from '@sevenchess/content';
import { describe, expect, it } from 'vitest';
import {
  hint,
  hintSquares,
  learnersTurn,
  opponentMove,
  startSession,
  trainable,
  tryMove,
  turnAt,
} from './session';

const line = (over: Partial<Line> = {}): Line => ({
  id: 'scholars',
  name: 'Дитячий мат',
  side: 'w',
  plan: { w: '', b: '' },
  san: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6?', 'Qxf7#'],
  uci: ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'],
  fen: [],
  com: {},
  ...over,
});

describe('line training session', () => {
  it('lets the learner play their moves and the line play the opponent', () => {
    const L = line();
    let s = startSession(L);
    expect(learnersTurn(L, s)).toBe(true);
    s = tryMove(L, s, 'e2e4').session;
    expect(s.ply).toBe(1);
    expect(learnersTurn(L, s)).toBe(false);
    expect(tryMove(L, s, 'e7e5').result).toBe('ignored');
    s = opponentMove(L, s);
    expect(s.ply).toBe(2);
    for (const u of ['f1c4', 'd1h5', 'h5f7']) {
      const r = tryMove(L, s, u);
      expect(r.result).toBe('right');
      s = opponentMove(L, r.session);
    }
    expect(s.done).toBe(true);
    expect(s.mistakes).toBe(0);
    expect(opponentMove(L, s)).toBe(s);
  });

  it('counts a wrong move and stays on the same ply', () => {
    const L = line();
    const r = tryMove(L, startSession(L), 'd2d4');
    expect(r.result).toBe('wrong');
    expect(r.session.ply).toBe(0);
    expect(r.session.mistakes).toBe(1);
    expect(tryMove(L, r.session, 'e2e4').session.mistakes).toBe(1);
  });

  it('takes the promotion piece from the line', () => {
    const L = line({ uci: ['a7a8q'], san: ['a8=Q'] });
    expect(tryMove(L, startSession(L), 'a7a8').result).toBe('right');
  });

  it('starts with the opponent when the learner plays black', () => {
    const L = line({ side: 'b' });
    const s = startSession(L);
    expect(learnersTurn(L, s)).toBe(false);
    expect(opponentMove(L, s).ply).toBe(1);
  });

  it('follows the side to move of a line from its own position', () => {
    const L = line({ fen0: '8/8/8/8/8/8/k7/K7 b - - 0 1', side: 'b' });
    expect(turnAt(L, 0)).toBe('b');
    expect(learnersTurn(L, startSession(L))).toBe(true);
  });

  it('shows the piece, then the square; one hint per move is counted', () => {
    const L = line();
    let s = hint(L, startSession(L));
    expect(hintSquares(L, s)).toEqual(['e2']);
    s = hint(L, s);
    expect(hintSquares(L, s)).toEqual(['e2', 'e4']);
    expect(hint(L, s)).toBe(s);
    expect(s.hints).toBe(1);
    s = tryMove(L, s, 'e2e4').session;
    expect(s.hintLevel).toBe(0);
    expect(hintSquares(L, s)).toEqual([]);
  });

  it('leaves studies to their own solving rules', () => {
    expect(trainable(line())).toBe(true);
    expect(trainable(line({ st: {} as Line['st'] }))).toBe(false);
  });
});
