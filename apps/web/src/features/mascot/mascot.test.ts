import { createEvent } from '@sevenchess/progress';
import { beforeEach, describe, expect, it } from 'vitest';
import { freshBeat, momentFor, reactTo, reactToSound, useMascot } from './mascot';

const ev = createEvent;
const game = (side: 'w' | 'b', result: '1-0' | '0-1' | '1/2-1/2') =>
  ev('p', 'game.finished', { level: 3, side, result, plies: 40, rated: true });
const puzzle = (solved: boolean) =>
  ev('p', 'puzzle.attempted', { puzzleId: 'x', rating: 1200, themes: [], solved, clean: solved });

describe('Leo reacts to what happens', () => {
  beforeEach(() => useMascot.setState({ beat: null, thinking: false }));

  it('picks a move for each event', () => {
    expect(momentFor(game('w', '1-0'))).toBe('win');
    expect(momentFor(game('b', '1-0'))).toBe('sad');
    expect(momentFor(game('w', '1/2-1/2'))).toBeNull();
    expect(momentFor(puzzle(true))).toBe('ok');
    expect(momentFor(puzzle(false))).toBe('sad');
    expect(momentFor(ev('p', 'reward.granted', { source: 'node', ref: 'n1', crystals: 5, xp: 10 }))).toBe(
      'win',
    );
    expect(momentFor(ev('p', 'shop.bought', { itemId: 'hat', price: 5 }))).toBeNull();
  });

  it('a win beats an «окей» beats sadness; an import is no reason to react', () => {
    reactTo([puzzle(false), puzzle(true)]);
    expect(useMascot.getState().beat?.kind).toBe('ok');
    reactTo([puzzle(true), ev('p', 'reward.granted', { source: 'node', ref: 'n', crystals: 1, xp: 1 })]);
    expect(useMascot.getState().beat).toMatchObject({ kind: 'win', n: 2 });
    reactTo([puzzle(true), puzzle(true), puzzle(true), puzzle(true)]);
    expect(useMascot.getState().beat?.n).toBe(2);
  });

  it('a wrong move (the error sound) makes him sad; other sounds do not', () => {
    reactToSound('move');
    expect(useMascot.getState().beat).toBeNull();
    reactToSound('error');
    expect(useMascot.getState().beat?.kind).toBe('sad');
  });

  it('a Leo who appears later reacts only to what just happened', () => {
    const beat = { kind: 'win' as const, n: 1, at: 10_000 };
    expect(freshBeat(beat, 10_500)).toBe(beat);
    expect(freshBeat(beat, 20_000)).toBeNull();
    expect(freshBeat(null, 0)).toBeNull();
  });
});
