import { describe, expect, it } from 'vitest';
import { BackupError, makeBackup, readBackup } from './backup';
import { ProgressService } from './service';
import { MemoryStore } from './store/memory';
import { registerBuiltinTasks } from './tasks/builtin';
import { TaskRegistry } from './tasks/registry';
import { FakeClock } from './testing';

const tasks = registerBuiltinTasks(new TaskRegistry());
const make = (profileId: string, clock: FakeClock) =>
  new ProgressService({
    store: new MemoryStore(),
    profileId,
    tasks,
    clock,
    rating: { initial: 800, levelRating: () => ({ rating: 800, rd: 80 }) },
  });

describe('progress file', () => {
  it('carries a profile to another device; opening it twice or both ways changes nothing more', async () => {
    const clock = new FakeClock(1_000_000);
    const phone = make('phone-kid', clock);
    const tablet = make('tablet-kid', clock);
    await phone.load();
    await tablet.load();
    await phone.record('line.trained', { lineId: 'ita-piano', mistakes: 0, hints: 0 });
    await phone.record('reward.granted', { source: 'bonus', ref: 'x', crystals: 30, xp: 5 });
    await phone.buy('av-fox', 20);
    await tablet.record('coords.played', { mode: 'time', score: 12, misses: 0 });
    await tablet.record('reward.granted', { source: 'bonus', ref: 'x', crystals: 30, xp: 5 }); // same reward

    const file = JSON.stringify(makeBackup(phone.allEvents(), { name: 'Ліза', kind: 'kid' }));
    const read = readBackup(file, 'tablet-kid');
    expect(read).toMatchObject({ skipped: 0, profile: { name: 'Ліза', kind: 'kid' } });
    expect(read.events.every((e) => e.profileId === 'tablet-kid')).toBe(true);

    let s = await tablet.ingest(read.events);
    expect(s.events).toBe(5);
    expect(s.wallet).toMatchObject({ crystals: 10, owned: { 'av-fox': true } }); // 30 once, minus 20
    expect(s.stats.lines['ita-piano']).toBeTruthy();
    s = await tablet.ingest(readBackup(file, 'tablet-kid').events);
    expect(s.events).toBe(5);

    // Back to the phone: it gets the tablet's round, nothing doubles.
    const back = JSON.stringify(makeBackup(tablet.allEvents(), { name: 'Ліза', kind: 'kid' }));
    const p = await phone.ingest(readBackup(back, 'phone-kid').events);
    expect(p.events).toBe(5);
    expect(p.wallet.crystals).toBe(10);
  });

  it('refuses other files and skips broken or unknown events', () => {
    expect(() => readBackup('hello', 'k')).toThrow(BackupError);
    expect(() => readBackup('{"app":"other","events":[]}', 'k')).toThrow(BackupError);
    const good = { id: 'a', profileId: 'x', type: 'lesson.done', at: 1, v: 1, payload: { lessonId: 'l' } };
    const file = JSON.stringify({
      app: 'sevenchess',
      kind: 'progress',
      v: 1,
      events: [
        good,
        { ...good, id: 'b', type: 'future.thing' },
        { ...good, id: 'c', v: 99 },
        { ...good, id: 'd', type: 'puzzle.attempted', payload: { puzzleId: 'p', themes: 'mate' } },
        { ...good, id: '', payload: { lessonId: 'l' } },
      ],
    });
    const r = readBackup(file, 'k');
    expect(r.events.map((e) => e.id)).toEqual(['a']);
    expect(r).toMatchObject({ skipped: 4, profile: null });
  });
});

describe('fresh events', () => {
  it('tells listeners about new facts only, once each', async () => {
    const svc = make('p1', new FakeClock(1_700_000_000_000));
    await svc.load();
    const seen: string[] = [];
    const off = svc.onEvents((es) => seen.push(...es.map((e) => e.type)));
    await svc.record('coords.played', { mode: 'calm', score: 20, misses: 0 });
    const copy = svc.allEvents();
    await svc.ingest(copy); // the same events again: nothing new
    off();
    await svc.record('coords.played', { mode: 'calm', score: 18, misses: 2 });
    expect(seen).toEqual(['coords.played']);
  });
});
