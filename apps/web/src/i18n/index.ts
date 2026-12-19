import { type Key, uk } from './uk';

export type { Key };

/** Translates a key; `{name}` placeholders are filled from `vars`. Unknown keys (from content data) pass through. */
export function t(key: Key | (string & {}), vars?: Record<string, string | number>): string {
  const s: string = (uk as Record<string, string>)[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => String(vars[k] ?? m)) : s;
}

/** Ukrainian plural form: `forms` is «one|few|many», e.g. «поле|поля|полів» (1 поле, 3 поля, 5 полів). */
export function plural(n: number, forms: string): string {
  const [one, few, many] = forms.split('|') as [string, string, string];
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
