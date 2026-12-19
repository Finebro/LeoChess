import type { ProgressEvent } from '../events';

/** Where a profile's events are kept. Implementations: memory (tests), IndexedDB (browser, Capacitor). */
export interface EventStore {
  /** Adds events; an event whose id is already stored is ignored (safe to retry and to sync twice). */
  append(events: readonly ProgressEvent[]): Promise<void>;
  /** All events of a profile, oldest first; `after` limits to events created later than that time. */
  list(profileId: string, after?: number): Promise<ProgressEvent[]>;
}

/** Sends local events to a server and brings back events made on other devices (Supabase later). */
export interface SyncAdapter {
  push(events: readonly ProgressEvent[]): Promise<void>;
  pull(profileId: string, after: number): Promise<ProgressEvent[]>;
}
