import { type Key, uk } from './uk';

export type { Key };

/** Translates a key; `{name}` placeholders are filled from `vars`. Unknown keys (from content data) pass through. */
export function t(key: Key | (string & {}), vars?: Record<string, string | number>): string {
  const s: string = (uk as Record<string, string>)[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => String(vars[k] ?? m)) : s;
}
