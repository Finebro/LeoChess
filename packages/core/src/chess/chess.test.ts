import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { fenKey, moveNumberLabel, plyOf, START_FEN, sideToMove } from './fen';
import { applyUci, gameStatus, legalUcis, parseUci, replayUcis, scoreFor, ucisToSan } from './moves';

describe('fen helpers', () => {
  it('reads side to move and ply', () => {
    expect(sideToMove(START_FEN)).toBe('w');
    const g = new Chess();
    g.move('e4');
    expect(sideToMove(g.fen())).toBe('b');
    expect(plyOf(START_FEN)).toBe(0);
    expect(plyOf(g.fen())).toBe(1);
    g.move('e5');
    expect(plyOf(g.fen())).toBe(2);
  });
  it('drops move counters from the cache key', () => {
    expect(fenKey(START_FEN)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
  });
  it('labels move numbers', () => {
    expect(moveNumberLabel(0)).toBe('1.');
    expect(moveNumberLabel(1)).toBe('1…');
    expect(moveNumberLabel(18)).toBe('10.');
    expect(moveNumberLabel(19)).toBe('10…');
  });
});

describe('moves', () => {
  it('parses UCI', () => {
    expect(parseUci('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(parseUci('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
    expect(parseUci('e7e8k')).toBeNull();
    expect(parseUci('z2e4')).toBeNull();
  });
  it('applies moves and refuses illegal ones without throwing', () => {
    const g = new Chess();
    expect(applyUci(g, 'e2e4')?.san).toBe('e4');
    expect(applyUci(g, 'e2e4')).toBeNull();
  });
  it('converts a UCI line to SAN, castling included', () => {
    expect(ucisToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1'])).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'Bc4',
      'Nf6',
      'O-O',
    ]);
  });
  it('replays moves into full positions and names the illegal ply', () => {
    const fens = replayUcis(START_FEN, ['e2e4', 'e7e5']);
    expect(fens).toHaveLength(3);
    expect(fens[1]).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    expect(() => replayUcis(START_FEN, ['e2e4', 'e2e4'])).toThrow('ply 2');
  });
  it('lists 20 moves at the start', () => {
    expect(legalUcis(START_FEN)).toHaveLength(20);
  });
  it('detects mate and scores it', () => {
    const g = new Chess();
    for (const m of ['f3', 'e5', 'g4', 'Qh4#']) g.move(m);
    const st = gameStatus(g);
    expect(st).toEqual({ over: true, result: '0-1', reason: 'checkmate' });
    expect(scoreFor('0-1', 'b')).toBe(1);
    expect(scoreFor('0-1', 'w')).toBe(0);
    expect(scoreFor('1/2-1/2', 'w')).toBe(0.5);
  });
});
