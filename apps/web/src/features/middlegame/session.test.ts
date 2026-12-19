import { readFileSync } from 'node:fs';
import { allLines, type Line, parseLibrary } from '@sevenchess/content';
import { describe, expect, it } from 'vitest';
import {
  autoMove,
  hint,
  hintSquares,
  learnersTurn,
  mgFens,
  moveLabel,
  startMg,
  taskIndex,
  taskTotal,
  tryMove,
} from './session';

const lib = parseLibrary(JSON.parse(readFileSync(`${__dirname}/../../../../../build/data.json`, 'utf8')));
const withMg = allLines(lib)
  .map((r) => r.line)
  .filter((l) => l.mg);
const byId = (id: string) => withMg.find((l) => l.id === id) as Line;

describe('middlegame', () => {
  it('every middlegame replays from a full position that matches the stored placements', () => {
    expect(withMg.length).toBeGreaterThan(10);
    for (const l of withMg) {
      const fens = mgFens(l);
      const mg = l.mg as NonNullable<Line['mg']>;
      expect(fens.length, l.id).toBe(mg.uci.length + 1);
      for (const [i, f] of fens.entries()) expect(f.split(' ')[0], `${l.id} ${i}`).toBe(mg.fen[i]);
      expect(fens[0]?.split(' ')[1], l.id).toBe(mg.t0);
    }
  });

  it('tasks, alternatives, mistakes, automatic moves and hints', () => {
    const l = byId('ita-piano');
    const mg = l.mg as NonNullable<Line['mg']>;
    let s = startMg(l);
    // Play through: the opponent and automatic moves come by themselves.
    let mistakes = 0;
    while (!s.done) {
      if (!learnersTurn(mg, s)) {
        s = autoMove(mg, s);
        continue;
      }
      expect(taskIndex(mg, s)).toBeGreaterThan(0);
      if (mistakes === 0) {
        const wrong = tryMove(mg, s, 'a1a1');
        expect(wrong.result).toBe('wrong');
        s = wrong.s;
        mistakes++;
        s = hint(mg, s);
        expect(hintSquares(mg, s)).toEqual([(mg.uci[s.ply] as string).slice(0, 2)]);
        s = hint(mg, s);
        expect(hintSquares(mg, s)).toHaveLength(2);
      }
      const r = tryMove(mg, s, mg.uci[s.ply] as string);
      expect(r.result).toBe('right');
      s = r.s;
    }
    expect(s.mistakes).toBe(1);
    expect(s.hints).toBe(1);
    expect(taskTotal(mg)).toBe(mg.kind.filter((k) => k === 't').length);
  });

  it('an accepted alternative counts as right', () => {
    const l = withMg.find((x) => x.mg?.alts.some((a, i) => a.length && x.mg?.kind[i] === 't')) as Line;
    const mg = l.mg as NonNullable<Line['mg']>;
    let s = startMg(l);
    while (!(learnersTurn(mg, s) && (mg.alts[s.ply] ?? []).length)) {
      s = learnersTurn(mg, s) ? tryMove(mg, s, mg.uci[s.ply] as string).s : autoMove(mg, s);
    }
    expect(tryMove(mg, s, (mg.alts[s.ply] as string[])[0] as string).result).toBe('alt');
  });

  it('move labels follow the move number and side', () => {
    const mg = byId('ita-piano').mg as NonNullable<Line['mg']>;
    expect(moveLabel(mg, 0)).toBe(mg.t0 === 'w' ? `${mg.n0}.` : `${mg.n0}…`);
  });
});
