import { readFileSync } from 'node:fs';
import { allLines, parseLibrary } from '@sevenchess/content';
import { legalUcis } from '@sevenchess/core';
import { describe, expect, it } from 'vitest';
import {
  applyVerdict,
  engineVerdict,
  hint,
  hintSquares,
  idea,
  isStudy,
  judge,
  learnersTurn,
  opponentMove,
  type StudyLine,
  startStudy,
  studyFens,
  variationParts,
} from './solve';

const lib = parseLibrary(JSON.parse(readFileSync(`${__dirname}/../../../../../build/data.json`, 'utf8')));
const studies = allLines(lib)
  .map((r) => r.line)
  .filter(isStudy) as StudyLine[];

describe('studies', () => {
  it('all 91 studies replay and can be solved with the author’s moves', () => {
    expect(studies).toHaveLength(91);
    for (const l of studies) {
      const fens = studyFens(l);
      let s = startStudy(l);
      while (!s.done) {
        if (!learnersTurn(l, s)) {
          s = opponentMove(l, s);
          continue;
        }
        const v = judge(l, s, fens[s.ply] as string, l.uci[s.ply] as string);
        expect(v?.kind, `${l.id} ply ${s.ply}`).toBe('right');
        s = applyVerdict(l, s, v as NonNullable<typeof v>);
      }
      expect(s.mistakes).toBe(0);
    }
  });

  it('a move the author analysed as wrong is a mistake with the author’s text', () => {
    let found = 0;
    for (const l of studies) {
      const fens = studyFens(l);
      for (const [key, vs] of Object.entries(l.st.vars)) {
        const ply = Number(key) - 1;
        if (l.uci[ply] === undefined || ply % 2 !== 0) continue;
        for (const v of vs.filter((x) => x.m.includes('?'))) {
          const s = { ...startStudy(l), ply };
          const r = judge(l, s, fens[ply] as string, v.u);
          if (!r) continue;
          expect(r.kind, `${l.id} ${v.u}`).toBe('wrong');
          if (r.kind === 'wrong') expect(r.why).toBe('author');
          expect(applyVerdict(l, s, r).mistakes).toBe(1);
          found++;
        }
      }
    }
    expect(found).toBeGreaterThan(5);
  });

  it('other moves go to the engine; its score decides by the goal', () => {
    const reti = studies.find((l) => l.id === 'st-1') as StudyLine; // a draw study
    const s = startStudy(reti);
    const fen = studyFens(reti)[0] as string;
    const legal = ['h8h7', 'h8g8'].find((u) => {
      const r = judge(reti, s, fen, u);
      return r?.kind === 'engine';
    }) as string;
    const v = judge(reti, s, fen, legal);
    if (v?.kind !== 'engine') throw new Error('expected an engine check');
    expect(engineVerdict(reti, v, { score: { cp: -50 }, pv: [] }).kind).toBe('good'); // −0.5 still holds a draw
    const black = ucisToSanFirst(v.fen);
    const bad = engineVerdict(reti, v, { score: { cp: -500 }, pv: [black] });
    expect(bad.kind).toBe('wrong');
    if (bad.kind === 'wrong') expect(bad.reply).toHaveLength(1);
    expect(engineVerdict(reti, v, undefined).kind).toBe('wrong');
    // good other moves are not mistakes and do not move on
    expect(applyVerdict(reti, s, { kind: 'good', san: 'Kh7', how: 'engine' })).toEqual(s);
  });

  it('hints: words, piece, square', () => {
    const l = studies[0] as StudyLine;
    let s = hint(l, startStudy(l));
    expect(s.hintLevel).toBe(1);
    expect(hintSquares(l, s)).toEqual([]);
    s = hint(l, s);
    expect(hintSquares(l, s)).toEqual([l.uci[0]?.slice(0, 2)]);
    s = hint(l, s);
    expect(hintSquares(l, s)).toHaveLength(2);
    expect(s.hints).toBe(1);
    expect(idea('Kg7')).toEqual({ piece: 'K', kind: 'quiet', surprising: false });
    expect(idea('g8=N+!!')).toMatchObject({ piece: 'P', kind: 'promoteOther', surprising: true });
    expect(idea('Rxe8#')).toMatchObject({ kind: 'mate' });
    expect(idea('O-O')).toMatchObject({ piece: 'castle' });
  });

  it('variation text: moves and words', () => {
    expect(variationParts('⟨2…h3⟩ ⟨3.Ke7⟩ і нічия')).toEqual([
      { move: '2…h3', color: 'b' },
      { text: ' ' },
      { move: '3.Ke7', color: 'w' },
      { text: ' і нічия' },
    ]);
  });
});

const ucisToSanFirst = (fen: string): string => legalUcis(fen)[0] as string;
