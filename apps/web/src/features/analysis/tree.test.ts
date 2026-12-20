import { readFileSync } from 'node:fs';
import { allLines, type Line, parseLibrary } from '@sevenchess/content';
import { describe, expect, it } from 'vitest';
import { explainMove, markOf } from './explain';
import {
  buildTree,
  deletable,
  lineEnd,
  mainAncestor,
  mainMoveInstead,
  moveLabel,
  nodeAt,
  play,
  remove,
  rows,
  userPaths,
} from './tree';

const lib = parseLibrary(JSON.parse(readFileSync(`${__dirname}/../../../../../build/data.json`, 'utf8')));
const lines = allLines(lib).map((r) => r.line);
const byId = (id: string): Line => {
  const l = lines.find((x) => x.id === id);
  if (!l) throw new Error(id);
  return l;
};

describe('analysis tree', () => {
  it('builds every line: main line, middlegame continuation and author variations', () => {
    for (const line of lines) {
      const tree = buildTree(line);
      const contMg = line.mg && !line.mg.custom ? line.mg.uci.length : 0;
      expect(tree.mainIds.length, line.id).toBe(line.uci.length + 1 + contMg);
      const last = nodeAt(tree, tree.mainIds[line.uci.length]);
      expect(last?.fen.split(' ')[0], line.id).toBe(line.fen[line.uci.length]);
      if (line.st?.alt.length)
        expect(
          tree.nodes.some((n) => n?.book),
          line.id,
        ).toBe(true);
    }
  });

  it('adds a variation, reuses an existing move and saves only own variations', () => {
    const line = byId('ita-piano');
    let tree = buildTree(line);
    const after1 = tree.mainIds[1] as number; // 1.e4
    const same = play(tree, 0, 'e2e4');
    expect(same?.id).toBe(after1);
    expect(same?.tree).toBe(tree);
    const v = play(tree, after1, 'c7c5');
    if (!v) throw new Error('c5');
    tree = v.tree;
    expect(nodeAt(tree, v.id)?.san).toBe('c5');
    expect(mainMoveInstead(tree, v.id)?.san).toBe('e5');
    expect(mainAncestor(tree, v.id).id).toBe(after1);
    const v2 = play(tree, v.id, 'g1f3');
    if (!v2) throw new Error('Nf3');
    tree = v2.tree;
    expect(userPaths(tree)).toEqual([['e2e4', 'c7c5', 'g1f3']]);
    expect(lineEnd(tree, v.id)).toBe(v2.id);
    expect(play(tree, v2.id, 'e1e8')).toBeNull();
    // rebuilt from the saved paths, the variation is back
    const again = buildTree(line, userPaths(tree));
    expect(userPaths(again)).toEqual([['e2e4', 'c7c5', 'g1f3']]);
  });

  it('deletes own variations but never the main line or author variations', () => {
    const line = byId('ita-piano');
    let tree = buildTree(line, [['e2e4', 'c7c5', 'g1f3']]);
    const c5 = tree.nodes.find((n) => n?.san === 'c5');
    if (!c5) throw new Error('c5');
    expect(deletable(nodeAt(tree, tree.mainIds[2]))).toBe(false);
    const r = remove(tree, c5.id);
    if (!r) throw new Error('remove');
    tree = r.tree;
    expect(r.id).toBe(tree.mainIds[1]);
    expect(userPaths(tree)).toEqual([]);
    const st = lines.find((l) => l.st?.alt.length);
    if (!st) throw new Error('study');
    const stTree = buildTree(st);
    const book = stTree.nodes.find((n) => n?.book);
    expect(deletable(book ?? null)).toBe(false);
    expect(remove(stTree, book?.id ?? -1)).toBeNull();
  });

  it('labels moves from the position (studies start mid-game)', () => {
    const tree = buildTree(byId('ita-piano'));
    expect(moveLabel(tree, nodeAt(tree, tree.mainIds[1]) as never)).toBe('1.');
    expect(moveLabel(tree, nodeAt(tree, tree.mainIds[2]) as never)).toBe('1…');
    const st = lines.find((l) => l.fen0 && l.fen0.split(' ')[1] === 'w');
    if (!st?.fen0) throw new Error('study');
    const stTree = buildTree(st);
    const n = Number(st.fen0.split(' ')[5]);
    expect(moveLabel(stTree, nodeAt(stTree, stTree.mainIds[1]) as never)).toBe(`${n}.`);
  });

  it('lists the main line with variations as rows, nested ones in parentheses', () => {
    let tree = buildTree(byId('ita-piano'));
    const e4 = tree.mainIds[1] as number;
    const a = play(tree, e4, 'c7c5');
    if (!a) throw new Error('c5');
    tree = a.tree;
    const b = play(tree, a.id, 'g1f3');
    if (!b) throw new Error('Nf3');
    tree = b.tree;
    const c = play(tree, a.id, 'b1c3');
    if (!c) throw new Error('Nc3');
    tree = c.tree;
    const r = rows(tree);
    expect(r[0]).toMatchObject({ kind: 'main', label: '1.' });
    expect(r[1]).toMatchObject({ kind: 'main', label: '1…' });
    const v = r[2];
    if (v?.kind !== 'var') throw new Error('variation row');
    const text = v.tokens
      .map((x) => (x.kind === 'move' ? `${x.label}${x.node.san}` : x.kind === 'open' ? '(' : ')'))
      .join(' ');
    expect(text).toBe('1…c5 2.Nf3 ( 2.Nc3 )');
  });
});

describe('explaining a move', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  it('the engine move is the best', () => {
    expect(
      explainMove(start, 'e2e4', { score: { cp: 30 }, pv: ['e2e4'] }, { score: { cp: 30 }, pv: [] }),
    ).toEqual({
      kind: 'best',
    });
  });

  it('mate is mate', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
    expect(
      explainMove(fen, 'a1a8', { score: { mate: 1 }, pv: ['a1a8'] }, { score: { mated: 'b' }, pv: [] }),
    ).toEqual({
      kind: 'mate',
    });
  });

  it('a missed mate', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
    const e = explainMove(
      fen,
      'a1a2',
      { score: { mate: 1 }, pv: ['a1a8'] },
      { score: { cp: 400 }, pv: ['g8f8'] },
    );
    expect(e).toMatchObject({
      kind: 'weak',
      label: 'blunder',
      reason: { kind: 'missedMate', line: '1.Ra8#' },
    });
    expect(markOf('blunder')).toBe('??');
  });

  it('a piece left hanging', () => {
    // White can take the queen on d5 but puts its own queen next to it.
    const fen = '4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1';
    const e = explainMove(
      fen,
      'd1d4',
      { score: { cp: 900 }, pv: ['d1d5'] },
      { score: { cp: -900 }, pv: ['d5d4', 'e1e2'] },
    );
    expect(e).toMatchObject({
      kind: 'weak',
      label: 'blunder',
      reason: { kind: 'hangs', piece: 'q', square: 'd4' },
    });
  });

  it('a small loss is fine', () => {
    const e = explainMove(
      start,
      'd2d4',
      { score: { cp: 30 }, pv: ['e2e4'] },
      { score: { cp: 25 }, pv: ['d7d5'] },
    );
    expect(e).toEqual({ kind: 'fine', best: '1.e4' });
  });
});
