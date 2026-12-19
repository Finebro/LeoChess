import { byTime, type ProgressEvent } from '../events';
import type { EventStore } from './types';

export class MemoryStore implements EventStore {
  private readonly byId = new Map<string, ProgressEvent>();

  async append(events: readonly ProgressEvent[]): Promise<void> {
    for (const e of events) if (!this.byId.has(e.id)) this.byId.set(e.id, e);
  }

  async list(profileId: string, after = -Infinity): Promise<ProgressEvent[]> {
    return [...this.byId.values()].filter((e) => e.profileId === profileId && e.at > after).sort(byTime);
  }
}
