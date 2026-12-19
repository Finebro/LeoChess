import { readFileSync } from 'node:fs';
import { fenKey, replayUcis, START_FEN } from '@sevenchess/core';
import { registerBuiltinTasks, TaskRegistry } from '@sevenchess/progress';
import { beforeAll, describe, expect, it } from 'vitest';
import { forAudience } from './audience';
import { buildBook } from './book';
import { KIDS_PATH } from './paths/kids';
import { validatePath } from './paths/validate';
import { allLines, bareSan, isDubious, lineTags, markOf } from './tags';
import type { Library } from './types';
import { ContentError, parseLibrary } from './validate';

// The library the Python compiler writes (`python3 scripts/build_data.py`; CI runs it before the tests).
const DATA = new URL('../../../build/data.json', import.meta.url);
let raw: unknown;
let lib: Library;

beforeAll(() => {
  try {
    raw = JSON.parse(readFileSync(DATA, 'utf8'));
  } catch {
    throw new Error('build/data.json is missing: run `python3 scripts/build_data.py` first');
  }
  lib = parseLibrary(raw);
});

describe('library', () => {
  it('parses every section and line', () => {
    expect(lib.map((s) => s.id)).toEqual(['ruy', 'ita', 'ck', 'scan', 'morphy', 'minis', 'studies']);
    expect(allLines(lib).length).toBeGreaterThan(120);
  });

  it('every line replays legally and matches its positions', () => {
    for (const { line } of allLines(lib)) {
      const fens = replayUcis(line.fen0 ?? START_FEN, line.uci);
      expect(
        fens.map((f) => f.split(' ')[0]),
        line.id,
      ).toEqual(line.fen);
    }
  });

  it('points at the broken field', () => {
    const bad = structuredClone(raw) as { lines: { side: string }[] }[];
    (bad[1]?.lines[0] as { side: string }).side = 'x';
    expect(() => parseLibrary(bad)).toThrow(ContentError);
    expect(() => parseLibrary(bad)).toThrow(/ita\.lines\[0\]\.side/);
  });

  it('rejects duplicate ids', () => {
    const dup = structuredClone(raw) as { lines: { id: string }[] }[];
    (dup[0]?.lines[1] as { id: string }).id = dup[0]?.lines[0]?.id as string;
    expect(() => parseLibrary(dup)).toThrow(/duplicate/);
  });
});

describe('tags', () => {
  it('reads marks', () => {
    expect(bareSan('Bxf7?!')).toBe('Bxf7');
    expect(markOf('Qh5??')).toBe('??');
    expect(isDubious('Nf3!?')).toBe(false);
    expect(isDubious('Nf3?!')).toBe(true);
  });

  it('knows kinds and first moves', () => {
    const tagsOf = (id: string) => {
      const r = allLines(lib).find((x) => x.line.id === id);
      if (!r) throw new Error(id);
      return lineTags(r.section, r.line);
    };
    expect(tagsOf('ruy-closed')).toMatchObject({ kind: 'opening', firstMove: 'e4', hasMiddlegame: true });
    expect(tagsOf('mini-englund')).toMatchObject({ kind: 'game', firstMove: 'd4' });
    expect(tagsOf('st-1')).toMatchObject({ kind: 'study', firstMove: null });
  });
});

describe('audience', () => {
  it('kids see 1.e4 openings and games, no studies', () => {
    const kids = forAudience(lib, 'kids');
    const refs = allLines(kids);
    expect(kids.map((s) => s.id)).not.toContain('studies');
    expect(refs.every((r) => r.tags.firstMove === 'e4')).toBe(true);
    expect(refs.map((r) => r.line.id)).not.toContain('mini-englund');
    expect(refs.length).toBe(allLines(lib).filter((r) => r.tags.firstMove === 'e4').length);
  });

  it('the full library is untouched', () => {
    expect(allLines(forAudience(lib, 'full')).length).toBe(allLines(lib).length);
  });
});

describe('opening book', () => {
  it('knows the main moves and keeps games out', () => {
    const book = buildBook(lib);
    const [, afterE4] = replayUcis(START_FEN, ['e2e4']);
    expect(book.moves(START_FEN)).toEqual(['e2e4']);
    expect(book.has(afterE4 as string, 'e7e5')).toBe(true);
    expect(book.has(afterE4 as string, 'c7c6')).toBe(true);
    expect(book.has(afterE4 as string, 'd7d5')).toBe(true);
    // Scholar's mate lives in «Miniatures», not in the theory.
    const scholars = replayUcis(START_FEN, ['e2e4', 'e7e5', 'd1h5']).at(-1) as string;
    expect(book.moves(scholars)).toEqual([]);
    expect(book.lines(afterE4 as string).length).toBeGreaterThan(15);
    expect(book.size).toBeGreaterThan(300);
  });

  it('never offers a move the line marks as a mistake', () => {
    const book = buildBook(lib);
    const openings = allLines(lib).filter((r) => r.tags.kind === 'opening' && !r.line.fen0);
    const unmarked = new Set<string>();
    const dubious: [string, string, string][] = [];
    for (const { line } of openings) {
      const fens = replayUcis(START_FEN, line.uci).map(fenKey);
      line.san.forEach((san, i) => {
        const key = `${fens[i]}|${line.uci[i]}`;
        if (isDubious(san)) dubious.push([fens[i] as string, line.uci[i] as string, `${line.id}:${i + 1}`]);
        else unmarked.add(key);
      });
    }
    expect(dubious.length).toBeGreaterThan(0);
    // A marked move is theory only where another line plays it in the same position without a mark.
    for (const [fen, u, where] of dubious) expect(book.has(fen, u), where).toBe(unmarked.has(`${fen}|${u}`));
  });
});

describe('kids path', () => {
  it('refers only to lines a kid can open, with valid task parameters', () => {
    const tasks = registerBuiltinTasks(new TaskRegistry());
    expect(() => validatePath(KIDS_PATH, forAudience(lib, 'kids'), (s) => tasks.check(s))).not.toThrow();
  });

  it('catches a missing line and a bad parameter', () => {
    const tasks = registerBuiltinTasks(new TaskRegistry());
    const broken = structuredClone(KIDS_PATH);
    const node = broken.islands[1]?.nodes[0];
    if (!node) throw new Error('no node');
    node.task.params.lineId = 'mini-englund';
    expect(() => validatePath(broken, forAudience(lib, 'kids'))).toThrow(/mini-englund/);
    node.task = { type: 'coords', params: { mode: 'fast', minScore: 1 } };
    expect(() => validatePath(broken, lib, (s) => tasks.check(s))).toThrow(/mode/);
    node.task = { type: 'middlegame', params: { lineId: 'mini-legal', maxMistakes: 1 } };
    expect(() => validatePath(broken, lib)).toThrow(/no middlegame/);
  });
});
