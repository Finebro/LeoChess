import { KIDS_PATH } from '@sevenchess/content';
import { LEVELS } from '@sevenchess/engine';
import { describe, expect, it } from 'vitest';
import { plural, t } from '.';
import { uk } from './uk';

describe('i18n', () => {
  it('fills placeholders and passes unknown keys through', () => {
    expect(t('path.done', { done: 2, total: 14 })).toBe('Пройдено 2 з 14');
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('picks the Ukrainian plural form', () => {
    const f = 'поле|поля|полів';
    expect([1, 2, 5, 11, 12, 21, 22, 25, 101].map((n) => plural(n, f))).toEqual([
      'поле',
      'поля',
      'полів',
      'полів',
      'полів',
      'поле',
      'поля',
      'полів',
      'поле',
    ]);
  });

  it('has a string for every key the content and engine use', () => {
    const keys = [
      ...KIDS_PATH.islands.flatMap((i) => [i.title, ...i.nodes.map((n) => n.title)]),
      ...Object.values(LEVELS).map((l) => l.name),
    ];
    for (const k of keys) expect(uk, k).toHaveProperty([k]);
  });
});
