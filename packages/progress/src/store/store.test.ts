import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createEvent } from '../events';
import { FakeClock } from '../testing';
import { IndexedDbStore } from './indexeddb';
import { MemoryStore } from './memory';
import type { EventStore } from './types';

const stores: [string, () => EventStore][] = [
  ['memory', () => new MemoryStore()],
  ['indexeddb', () => new IndexedDbStore(`t-${Math.random()}`)],
];

describe.each(stores)('%s store', (_, make) => {
  it('keeps events per profile in time order and ignores duplicates', async () => {
    const s = make();
    const c = new FakeClock(1000);
    const a = createEvent('kid', 'lesson.done', { lessonId: 'a' }, c);
    c.tick();
    const b = createEvent('kid', 'lesson.done', { lessonId: 'b' }, c);
    const other = createEvent('dad', 'lesson.done', { lessonId: 'x' }, c);
    await s.append([b, other]);
    await s.append([a, b]);
    expect((await s.list('kid')).map((e) => e.payload)).toEqual([{ lessonId: 'a' }, { lessonId: 'b' }]);
    expect((await s.list('kid', 1000)).map((e) => e.id)).toEqual([b.id]);
    expect(await s.list('dad')).toHaveLength(1);
  });
});
