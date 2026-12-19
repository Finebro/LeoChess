import { byTime, type ProgressEvent } from '../events';
import type { EventStore } from './types';

const STORE = 'events';

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** Events in IndexedDB (works in browsers and in the Capacitor WebView). One object store, keyed by event id. */
export class IndexedDbStore implements EventStore {
  private db: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly name = 'sevenchess',
    private readonly factory: IDBFactory = globalThis.indexedDB,
  ) {}

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const r = this.factory.open(this.name, 1);
      r.onupgradeneeded = () => {
        const s = r.result.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('profile_at', ['profileId', 'at']);
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return this.db;
  }

  async append(events: readonly ProgressEvent[]): Promise<void> {
    if (!events.length) return;
    const db = await this.open();
    const tx = db.transaction(STORE, 'readwrite');
    const s = tx.objectStore(STORE);
    for (const e of events) {
      const exists = await req(s.getKey(e.id));
      if (exists === undefined) s.add(e);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async list(profileId: string, after = -Infinity): Promise<ProgressEvent[]> {
    const db = await this.open();
    const range = IDBKeyRange.bound([profileId, after], [profileId, Infinity], true, false);
    const all = await req(db.transaction(STORE).objectStore(STORE).index('profile_at').getAll(range));
    return (all as ProgressEvent[]).sort(byTime);
  }
}
