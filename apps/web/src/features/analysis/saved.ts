/**
 * The learner's own analysis variations, by profile and line, in localStorage `sevenchess.analysis`
 * ({ profileId: { lineId: [[uci, …], …] } }). This is the learner's notebook, not progress, so it is not an event.
 */
const KEY = 'sevenchess.analysis';

type All = Record<string, Record<string, string[][]>>;

function readAll(): All {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as All) : {};
  } catch {
    return {};
  }
}

export function loadVariations(profileId: string, lineId: string): string[][] {
  const v = readAll()[profileId]?.[lineId];
  return Array.isArray(v) ? v.filter((p) => Array.isArray(p) && p.every((u) => typeof u === 'string')) : [];
}

export function saveVariations(profileId: string, lineId: string, paths: string[][]): void {
  const all = readAll();
  const mine = { ...(all[profileId] ?? {}) };
  if (paths.length) mine[lineId] = paths;
  else delete mine[lineId];
  all[profileId] = mine;
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode: kept for this visit only */
  }
}
