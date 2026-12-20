import { buildBook, KIDS_PATH, type Library, type OpeningBook, parseLibrary } from '@sevenchess/content';
import { Analyzer, Bot, type EngineBuild, LEVELS, workerTransport } from '@sevenchess/engine';
import {
  IndexedDbStore,
  importLegacyProgress,
  type LegacyProgress,
  MemoryStore,
  ProgressService,
  registerBuiltinTasks,
  type Snapshot,
  TaskRegistry,
} from '@sevenchess/progress';
import { create } from 'zustand';
import { reactTo } from '../features/mascot/mascot';
import type { Profile } from './profiles';

/**
 * Long-lived services of the app, created once. Screens talk to them through hooks; nothing here knows
 * about React components, so the same services serve a native shell or tests.
 */

const asset = (path: string) => new URL(path, document.baseURI).href;

/** Stockfish 19 (wasm) first, the asm.js build for old browsers second. Each engine starts on first use. */
export const engineBuilds: EngineBuild[] = [
  { flavour: 'wasm', create: () => workerTransport(new Worker(asset('engine/stockfish-19.js'))) },
  { flavour: 'asm', create: () => workerTransport(new Worker(asset('engine/stockfish-10.js'))) },
];
/** Analysis (labels, hints, review) and the opponent use separate engines, so play never waits for analysis. */
export const analyzer = new Analyzer(engineBuilds);
export const bot = new Bot(engineBuilds);

// ---- content ----

interface ContentState {
  library: Library | null;
  book: OpeningBook | null;
  error: string | null;
}
export const useContent = create<ContentState>(() => ({ library: null, book: null, error: null }));

let loading: Promise<void> | null = null;
export function loadContent(): Promise<void> {
  loading ??= fetch(asset('content/library.json'))
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((raw: unknown) => {
      const library = parseLibrary(raw);
      useContent.setState({ library, book: buildBook(library), error: null });
    })
    .catch((e: unknown) => {
      loading = null;
      useContent.setState({ error: String(e) });
    });
  return loading;
}

// ---- progress ----

const tasks = registerBuiltinTasks(new TaskRegistry());
let eventStore: IndexedDbStore | MemoryStore | null = null;
const store = () => {
  // IndexedDB can be missing (very old browsers, some private modes): progress then lives for this visit.
  eventStore ??= typeof indexedDB === 'undefined' ? new MemoryStore() : new IndexedDbStore();
  return eventStore;
};

/** Rating of a bot level for the game rating; full strength counts as a strong master. */
const levelRating = (level: number) => ({ rating: LEVELS[level as 1]?.rating ?? 2400, rd: 60 });

interface ProgressState {
  profileId: string | null;
  service: ProgressService | null;
  snap: Snapshot | null;
}
export const useProgress = create<ProgressState>(() => ({ profileId: null, service: null, snap: null }));

let unsubscribe: (() => void) | null = null;

/** Switches progress to a profile: its own events, path and ratings. */
export async function openProfile(p: Profile): Promise<void> {
  if (useProgress.getState().profileId === p.id) return;
  unsubscribe?.();
  const service = new ProgressService({
    store: store(),
    profileId: p.id,
    tasks,
    rating: { levelRating, initial: p.kind === 'kid' ? 800 : 1200 },
    ...(p.kind === 'kid' ? { path: KIDS_PATH } : {}),
  });
  useProgress.setState({ profileId: p.id, service, snap: service.snapshot() });
  const offSnap = service.subscribe((snap) => {
    if (useProgress.getState().service === service) useProgress.setState({ snap });
  });
  // Leo cheers when the learner finishes something well.
  const offFresh = service.onEvents(reactTo);
  unsubscribe = () => {
    offSnap();
    offFresh();
  };
  const snap = await service.load();
  if (useProgress.getState().service === service) useProgress.setState({ snap });
}

const LEGACY_KEY = 'openingTrainer';
const importedKey = (profileId: string) => `sevenchess.legacyImported.${profileId}`;

/**
 * The single-file version lives on the same site (/LeoChess/), so its localStorage is readable here.
 * Imports once per profile; returns how many lines came over (null — already imported or nothing there).
 */
export async function importLegacy(): Promise<number | null> {
  const { service, profileId } = useProgress.getState();
  if (!service || !profileId) return null;
  let legacy: LegacyProgress = {};
  try {
    if (localStorage.getItem(importedKey(profileId))) return null;
    legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '{}') as LegacyProgress;
  } catch {
    return null;
  }
  const events = importLegacyProgress(profileId, legacy);
  if (!events.length) return 0;
  await service.ingest(events);
  try {
    localStorage.setItem(importedKey(profileId), String(Date.now()));
  } catch {
    /* ignore */
  }
  const last = events.at(-1);
  return last?.type === 'legacy.imported' ? last.payload.lines : 0;
}
