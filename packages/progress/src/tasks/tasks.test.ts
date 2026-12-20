import type { PathDefinition } from '@sevenchess/core';
import { describe, expect, it } from 'vitest';
import { createEvent, type EventPayloads, type EventType, type ProgressEvent } from '../events';
import { ProgressService } from '../service';
import { MemoryStore } from '../store/memory';
import { FakeClock } from '../testing';
import { registerBuiltinTasks } from './builtin';
import { evaluatePath, pendingRewards } from './path';
import { TaskRegistry } from './registry';

const tasks = registerBuiltinTasks(new TaskRegistry());
const reward = { crystals: 10, xp: 5 };
const PATH: PathDefinition = {
  id: 'kids-e4',
  version: 1,
  islands: [
    {
      id: 'i1',
      title: 'path.i1',
      nodes: [
        { id: 'n1', title: 'n1', task: { type: 'line', params: { lineId: 'ruy-marshall' } }, reward },
        { id: 'n2', title: 'n2', task: { type: 'puzzles', params: { count: 2, theme: 'mateIn2' } }, reward },
        { id: 'n3', title: 'n3', task: { type: 'coords', params: { minScore: 15, mode: 'time' } }, reward },
        {
          id: 'n4',
          title: 'n4',
          task: { type: 'lesson', params: { lessonId: 'doubled-rooks' } },
          reward: { crystals: 30, xp: 20 },
          chest: true,
        },
      ],
    },
  ],
};

const clock = new FakeClock();
const ev = <T extends EventType>(type: T, payload: EventPayloads[T]): ProgressEvent => {
  clock.tick();
  return createEvent('kid', type, payload, clock);
};
const mate2 = () =>
  ev('puzzle.attempted', { puzzleId: 'x', rating: 900, themes: ['mateIn2'], solved: true, clean: true });

describe('task registry', () => {
  it('rejects unknown types and bad parameters, so content typos fail the tests', () => {
    expect(() => tasks.check({ type: 'dance', params: {} })).toThrow(/Unknown task type/);
    expect(() => tasks.check({ type: 'puzzles', params: { count: -1 } })).toThrow(/count/);
    expect(() => tasks.check({ type: 'game', params: { minLevel: 2, atLeast: 'maybe' } })).toThrow(/atLeast/);
    for (const n of PATH.islands[0]!.nodes) expect(() => tasks.check(n.task)).not.toThrow();
  });
  it('refuses to register a type twice', () => {
    expect(() => registerBuiltinTasks(tasks)).toThrow(/twice/);
  });
});

describe('path', () => {
  it('opens nodes one by one and counts only what was done after a node opened', () => {
    const early = mate2(); // solved before the path reached the puzzle node: does not count
    const s1 = evaluatePath(PATH, [early], tasks);
    expect(s1.current).toBe(0);
    expect(s1.nodes.map((n) => n.state)).toEqual(['current', 'locked', 'locked', 'locked']);

    const line = ev('line.trained', { lineId: 'ruy-marshall', mistakes: 1, hints: 0 });
    expect(evaluatePath(PATH, [early, line], tasks).current).toBe(0); // one mistake: not yet

    const clean = ev('line.trained', { lineId: 'ruy-marshall', mistakes: 0, hints: 0 });
    const s2 = evaluatePath(PATH, [early, line, clean, mate2()], tasks);
    expect(s2.current).toBe(1);
    expect(s2.nodes[1]!.progress).toEqual({ done: 1, total: 2 });
    expect(s2.nodes[1]!.openedAt).toBe(clean.at);
  });
  it('lists rewards of finished nodes that were not given yet', () => {
    const events = [ev('line.trained', { lineId: 'ruy-marshall', mistakes: 0, hints: 0 })];
    const st = evaluatePath(PATH, events, tasks);
    expect(pendingRewards(st, {})).toEqual([{ ref: 'n1', reward }]);
    expect(pendingRewards(st, { 'node:n1': true })).toEqual([]);
  });
});

describe('progress service', () => {
  const make = (store = new MemoryStore()) =>
    new ProgressService({
      store,
      profileId: 'kid',
      tasks,
      path: PATH,
      clock,
      rating: { initial: 800, levelRating: () => ({ rating: 800, rd: 80 }) },
    });

  it('walks the whole path, gives each reward once and lets the child shop', async () => {
    const store = new MemoryStore();
    const p = make(store);
    await p.load();
    const seen: number[] = [];
    p.subscribe((s) => seen.push(s.wallet.crystals));

    await p.record('line.trained', { lineId: 'ruy-marshall', mistakes: 0, hints: 0 });
    await p.record('puzzle.attempted', {
      puzzleId: 'a',
      rating: 900,
      themes: ['mateIn2'],
      solved: true,
      clean: true,
    });
    await p.record('puzzle.attempted', {
      puzzleId: 'b',
      rating: 900,
      themes: ['mateIn2'],
      solved: true,
      clean: false,
    });
    await p.record('coords.played', { mode: 'time', score: 16, misses: 0 });
    let s = await p.record('lesson.done', { lessonId: 'doubled-rooks' });
    expect(s.path?.current).toBe(-1);
    expect(s.wallet.crystals).toBe(60);
    expect(s.wallet.xp).toBe(35);
    expect(seen.at(-1)).toBe(60);

    await expect(p.buy('crown', 100)).rejects.toThrow(/Not enough crystals/);
    s = await p.buy('hat', 25);
    expect(s.wallet).toMatchObject({ crystals: 35, owned: { hat: true } });
    s = await p.equip('head', 'crown'); // not owned: nothing happens
    expect(s.wallet.equipped).toEqual({});
    s = await p.equip('head', 'hat');
    expect(s.wallet.equipped).toEqual({ head: 'hat' });
    const before = s.events;
    s = await p.equip('head', 'hat'); // already worn: no new event
    expect(s.events).toBe(before);
    s = await p.equip('head', null);
    expect(s.wallet.equipped).toEqual({});
    await p.equip('head', 'hat');

    // A fresh start from the same store sees the same state and gives nothing twice.
    const again = make(store);
    const s2 = await again.load();
    expect(s2.wallet.crystals).toBe(35);
    expect(s2.wallet.equipped).toEqual({ head: 'hat' });
    expect((await store.list('kid')).filter((e) => e.type === 'reward.granted')).toHaveLength(4);
  });

  it('serializes quick writes', async () => {
    const p = make();
    await p.load();
    await Promise.all([1, 2, 3].map((i) => p.record('lesson.done', { lessonId: `l${i}` })));
    expect(p.snapshot().events).toBe(3);
  });
});
