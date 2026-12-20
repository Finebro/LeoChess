import { EVENT_VERSION, type EventType, type ProgressEvent } from './events';

/**
 * A progress file: the whole event log of one profile, to carry it to another device without a server
 * (save on one, open on the other: events are merged by id, so opening the same file twice changes nothing,
 * and rewards or purchases made on both devices still count once).
 */
export interface ProgressBackup {
  app: 'sevenchess';
  kind: 'progress';
  v: 1;
  savedAt: number;
  profile: { name: string; kind: string };
  events: ProgressEvent[];
}

export class BackupError extends Error {}

type Check = 'string' | 'number' | 'boolean' | 'array' | 'string|null';
/** Required payload fields per event type: enough that a bad file cannot break a projection. */
const SHAPES: Record<EventType, Record<string, Check>> = {
  'line.trained': { lineId: 'string', mistakes: 'number', hints: 'number' },
  'middlegame.done': { lineId: 'string', mistakes: 'number' },
  'study.solved': { studyId: 'string', mistakes: 'number', hints: 'number' },
  'puzzle.attempted': {
    puzzleId: 'string',
    rating: 'number',
    themes: 'array',
    solved: 'boolean',
    clean: 'boolean',
  },
  'game.finished': { level: 'number', side: 'string', result: 'string', plies: 'number', rated: 'boolean' },
  'coords.played': { mode: 'string', score: 'number', misses: 'number' },
  'lesson.done': { lessonId: 'string' },
  'reward.granted': { source: 'string', ref: 'string', crystals: 'number', xp: 'number' },
  'shop.bought': { itemId: 'string', price: 'number' },
  'item.equipped': { slot: 'string', itemId: 'string|null' },
  'legacy.imported': { source: 'string', lines: 'number' },
};

const fits = (v: unknown, c: Check): boolean =>
  c === 'array'
    ? Array.isArray(v)
    : c === 'string|null'
      ? v === null || typeof v === 'string'
      : c === 'number'
        ? typeof v === 'number' && Number.isFinite(v)
        : typeof v === c;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function makeBackup(
  events: readonly ProgressEvent[],
  profile: { name: string; kind: string },
  savedAt = Date.now(),
): ProgressBackup {
  return { app: 'sevenchess', kind: 'progress', v: 1, savedAt, profile, events: [...events] };
}

/**
 * Reads a progress file for a profile on this device: checks every event and gives it this profile's id.
 * Events of unknown types or newer versions are skipped (counted), so a file from a newer app still opens.
 */
export function readBackup(
  text: string,
  profileId: string,
): { events: ProgressEvent[]; skipped: number; profile: ProgressBackup['profile'] | null } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('not JSON');
  }
  if (!isObj(data) || data.app !== 'sevenchess' || data.kind !== 'progress' || !Array.isArray(data.events))
    throw new BackupError('not a SevenChess progress file');
  const events: ProgressEvent[] = [];
  let skipped = 0;
  for (const e of data.events) {
    const shape = isObj(e) && typeof e.type === 'string' ? SHAPES[e.type as EventType] : undefined;
    const ok =
      shape &&
      isObj(e) &&
      typeof e.id === 'string' &&
      e.id.length > 0 &&
      typeof e.at === 'number' &&
      Number.isFinite(e.at) &&
      typeof e.v === 'number' &&
      e.v <= EVENT_VERSION &&
      isObj(e.payload) &&
      Object.entries(shape).every(([k, c]) => fits((e.payload as Record<string, unknown>)[k], c));
    if (!ok) {
      skipped++;
      continue;
    }
    events.push({ ...(e as unknown as ProgressEvent), profileId });
  }
  const p = data.profile;
  const profile =
    isObj(p) && typeof p.name === 'string' && typeof p.kind === 'string'
      ? { name: p.name, kind: p.kind }
      : null;
  return { events, skipped, profile };
}
