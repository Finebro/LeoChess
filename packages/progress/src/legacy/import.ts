import { type Clock, createEvent, type ProgressEvent, systemClock } from '../events';

/** Progress of the single-file version: localStorage «openingTrainer» = { lineId: {runs, best}, 'lineId#mg': {...} }. */
export type LegacyProgress = Record<string, { runs?: number; best?: number } | undefined>;

/**
 * Turns the old progress into events, once per line: the best run becomes a `line.trained` (or `middlegame.done`)
 * with that many mistakes. Old run counts are not replayed — they would inflate the statistics.
 */
export function importLegacyProgress(
  profileId: string,
  legacy: LegacyProgress,
  clock: Clock = systemClock,
): ProgressEvent[] {
  const out: ProgressEvent[] = [];
  let lines = 0;
  for (const [key, v] of Object.entries(legacy)) {
    if (!v || typeof v !== 'object' || !(Number(v.runs) > 0)) continue;
    const best = Number.isFinite(Number(v.best)) ? Math.max(0, Math.min(99, Number(v.best))) : 0;
    if (key.endsWith('#mg'))
      out.push(
        createEvent(profileId, 'middlegame.done', { lineId: key.slice(0, -3), mistakes: best }, clock),
      );
    else {
      out.push(createEvent(profileId, 'line.trained', { lineId: key, mistakes: best, hints: 0 }, clock));
      lines++;
    }
  }
  if (out.length)
    out.push(createEvent(profileId, 'legacy.imported', { source: 'openingTrainer', lines }, clock));
  return out;
}
