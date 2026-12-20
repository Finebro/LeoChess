import { START_FEN } from '@sevenchess/core';
import { describe, expect, it } from 'vitest';
import { material } from './material';

describe('captured pieces', () => {
  it('nothing is captured at the start', () => {
    expect(material(START_FEN)).toEqual({ taken: { w: [], b: [] }, plus: { w: 0, b: 0 } });
  });

  it('counts captures and the material balance', () => {
    // White has taken a knight and a pawn, Black a pawn.
    const m = material('r1bqkbnr/ppp2ppp/8/3p4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 4');
    expect(m.taken.w).toEqual(['n', 'p']);
    expect(m.taken.b).toEqual(['p']);
    expect(m.plus).toEqual({ w: 3, b: 0 });
  });

  it('a promoted pawn is not a captured pawn', () => {
    // White promoted its a-pawn to a second queen; Black lost the queen and both rooks.
    const m = material('1nb1kbn1/pppppppp/8/8/8/8/1PPPPPPP/RNBQKBNQ b - - 0 20');
    expect(m.taken.b).toEqual(['r']); // White is missing the h1 rook only — the pawn became the queen
    expect(m.taken.w).toEqual(['q', 'r', 'r']);
    expect(m.plus.w).toBe(22); // 18+5+6+6+7 against 6+6+8
  });
});
