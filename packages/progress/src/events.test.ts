import { describe, expect, it } from 'vitest';
import { createEvent, uuidv7 } from './events';
import { importLegacyProgress } from './legacy/import';
import { FakeClock } from './testing';

describe('events', () => {
  it('makes time-sortable UUIDv7 ids', () => {
    const a = uuidv7(1000);
    const b = uuidv7(2000);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });
  it('keeps ids increasing within one millisecond', () => {
    const ids = Array.from({ length: 300 }, () => uuidv7(5_000_000));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(300);
  });
  it('stamps profile, time and version', () => {
    const e = createEvent('p1', 'lesson.done', { lessonId: 'rooks' }, new FakeClock(5000));
    expect(e).toMatchObject({
      profileId: 'p1',
      type: 'lesson.done',
      at: 5000,
      v: 1,
      payload: { lessonId: 'rooks' },
    });
  });
});

describe('legacy import', () => {
  it('turns the old {runs, best} map into one event per line', () => {
    const ev = importLegacyProgress('kid', {
      'ruy-closed': { runs: 4, best: 0 },
      'ruy-closed#mg': { runs: 1, best: 2 },
      'ita-x': { runs: 0, best: 99 },
      junk: undefined,
    });
    expect(ev.map((e) => e.type)).toEqual(['line.trained', 'middlegame.done', 'legacy.imported']);
    expect(ev[0]!.payload).toEqual({ lineId: 'ruy-closed', mistakes: 0, hints: 0 });
    expect(ev[1]!.payload).toEqual({ lineId: 'ruy-closed', mistakes: 2 });
    expect(ev[2]!.payload).toEqual({ source: 'openingTrainer', lines: 1 });
  });
  it('imports nothing from an empty store', () => {
    expect(importLegacyProgress('kid', {})).toEqual([]);
  });
});
