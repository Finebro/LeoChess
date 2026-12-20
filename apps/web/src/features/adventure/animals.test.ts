import type { Stats } from '@sevenchess/progress';
import { describe, expect, it } from 'vitest';
import { CARDS, genitive, linesPassed, linesToday, nextCard, vocative } from './animals';

const stats = (lines: Record<string, number>) =>
  ({
    lines: Object.fromEntries(
      Object.entries(lines).map(([id, last]) => [id, { runs: 1, best: 0, clean: 1, last }]),
    ),
  }) as unknown as Stats;

describe('animals and cards', () => {
  it('calls the child by name', () => {
    expect(genitive('Ліза')).toBe('Лізи');
    expect(genitive('Оля')).toBe('Олі');
    expect(genitive('Макс')).toBeNull();
    expect(vocative('Ліза')).toBe('Лізо');
    expect(vocative('Оля')).toBe('Олю');
    expect(vocative('Макс')).toBe('Макс');
  });

  it('opens cards for lines passed, in order', () => {
    expect(nextCard(0)?.id).toBe(CARDS[0]?.id);
    expect(nextCard(1)?.id).toBe(CARDS[1]?.id);
    expect(nextCard(100)).toBeNull();
    expect(CARDS.map((c) => c.need)).toEqual([...CARDS.map((c) => c.need)].sort((a, b) => a - b));
  });

  it('counts lines passed and lines trained today', () => {
    const now = new Date(2026, 11, 20, 15).getTime();
    const s = stats({ a: now - 3_600_000, b: now - 30 * 3_600_000, c: now });
    expect(linesPassed(s)).toBe(3);
    expect(linesToday(s, now)).toBe(2);
    expect(linesToday(undefined, now)).toBe(0);
  });
});
