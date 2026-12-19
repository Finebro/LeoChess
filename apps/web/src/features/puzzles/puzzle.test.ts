import { describe, expect, it } from 'vitest';
import fork from '../../../e2e/fixtures/puzzle_fork.json';
import mate1 from '../../../e2e/fixtures/puzzle_mate1.json';
import { puzzleUrl } from './lichess';
import {
  clean,
  fromLichess,
  hint,
  hintSquares,
  type LichessPuzzle,
  learnersTurn,
  type Puzzle,
  reply,
  revealStep,
  startSolving,
  tryMove,
} from './puzzle';

const FIXTURES: Record<string, unknown> = { fork, mate1 };
const fixture = (name: string) => FIXTURES[name] as LichessPuzzle;

describe('puzzles', () => {
  it('sets up the position before the opponent’s last move', () => {
    const p = fromLichess(fixture('mate1'));
    expect(p).toMatchObject({ id: 'e9yxp', rating: 776, side: 'w', ply: 94, lastMove: 'h6g5' });
    expect(p.fen.split(' ')[1]).toBe('w');
    expect(() => fromLichess({ game: { pgn: '' }, puzzle: { id: 'x', rating: 1, solution: [] } })).toThrow();
  });

  it('solves a mate in one; a wrong move first makes it not clean', () => {
    const p = fromLichess(fixture('mate1'));
    let s = startSolving(p);
    const wrong = tryMove(p, s, 'd7d6');
    expect(wrong.result).toBe('wrong');
    expect(wrong.s.ucis).toEqual([]);
    s = tryMove(p, wrong.s, 'd7d5').s;
    expect(s).toMatchObject({ done: true, solved: true, failed: true });
    expect(clean(s)).toBe(false);
    expect(clean(tryMove(p, startSolving(p), 'd7d5').s)).toBe(true);
  });

  it('plays the opponent’s answers from the solution', () => {
    const p = fromLichess(fixture('fork'));
    let s = tryMove(p, startSolving(p), 'e1e7').s;
    expect(learnersTurn(p, s)).toBe(false);
    expect(tryMove(p, s, 'a4d7').result).toBe('ignored');
    s = reply(p, s);
    expect(s.ucis).toEqual(['e1e7', 'a4d7']);
    s = tryMove(p, s, 'e7f6').s;
    expect(s.done && clean(s)).toBe(true);
    expect(s.sans).toHaveLength(3);
  });

  it('hints the piece, then the square; a hint makes it not clean', () => {
    const p = fromLichess(fixture('fork'));
    let s = hint(p, startSolving(p));
    expect(hintSquares(p, s)).toEqual(['e1']);
    s = hint(p, s);
    expect(hintSquares(p, s)).toEqual(['e1', 'e7']);
    s = tryMove(p, s, 'e1e7').s;
    expect(hintSquares(p, s)).toEqual([]);
    s = tryMove(p, reply(p, s), 'e7f6').s;
    expect(s.solved).toBe(true);
    expect(clean(s)).toBe(false);
  });

  it('shows the solution move by move, as failed and not solved', () => {
    const p = fromLichess(fixture('fork'));
    let s = startSolving(p);
    while (!s.done) s = revealStep(p, s);
    expect(s).toMatchObject({ failed: true, solved: false });
    expect(s.ucis).toEqual(p.solution);
  });

  it('asks Lichess for the chosen difficulty and theme', () => {
    expect(puzzleUrl({ difficulty: 'easier', theme: 'mateIn1' })).toBe(
      'https://lichess.org/api/puzzle/next?difficulty=easier&angle=mateIn1',
    );
    expect(puzzleUrl({ daily: true })).toBe('https://lichess.org/api/puzzle/daily');
  });
});

describe('promotion in a puzzle', () => {
  const at = (fen: string, solution: string[]): Puzzle => ({
    id: 'promo',
    rating: 1500,
    themes: [],
    fen0: fen,
    lastMove: '',
    fen,
    solution,
    side: 'w',
    ply: 0,
  });
  it('the chosen piece must match the solution', () => {
    const p = at('8/P5k1/8/8/8/8/8/K7 w - - 0 1', ['a7a8n']);
    expect(tryMove(p, startSolving(p), 'a7a8q').result).toBe('wrong');
    const r = tryMove(p, startSolving(p), 'a7a8n');
    expect(r.result).toBe('right');
    expect(r.s.solved).toBe(true);
    // Without a chosen piece the move takes the solution's piece.
    expect(tryMove(p, startSolving(p), 'a7a8').s.ucis.at(-1)).toBe('a7a8n');
  });
  it('any piece that mates counts', () => {
    const p = at('k7/2P5/1K6/8/8/8/8/8 w - - 0 1', ['c7c8r']);
    const r = tryMove(p, startSolving(p), 'c7c8q');
    expect(r.result).toBe('right');
    expect(r.s.solved).toBe(true);
  });
});
