import type { PathDefinition } from '@sevenchess/core';
import {
  type Clock,
  createEvent,
  type EventPayloads,
  type EventType,
  type ProgressEvent,
  systemClock,
} from './events';
import { project } from './projections/projection';
import { type RatingConfig, type Ratings, ratingProjection } from './projections/rating';
import { type Stats, statsProjection } from './projections/stats';
import { type Wallet, walletProjection } from './projections/wallet';
import type { EventStore } from './store/types';
import { evaluatePath, type PathStatus, pendingRewards } from './tasks/path';
import type { TaskRegistry } from './tasks/registry';

export interface Snapshot {
  events: number;
  stats: Stats;
  wallet: Wallet;
  ratings: Ratings;
  path: PathStatus | null;
}

export interface ProgressServiceOptions {
  store: EventStore;
  profileId: string;
  tasks: TaskRegistry;
  rating: RatingConfig;
  path?: PathDefinition;
  clock?: Clock;
}

export class NotEnoughCrystals extends Error {
  constructor(
    readonly need: number,
    readonly have: number,
  ) {
    super(`Not enough crystals: need ${need}, have ${have}`);
  }
}

/**
 * The one place the app writes progress through. It records events, gives path rewards as soon as a node is done,
 * and keeps an up-to-date snapshot of every projection for the screens.
 */
export class ProgressService {
  private events: ProgressEvent[] = [];
  private snap: Snapshot;
  private readonly listeners = new Set<(s: Snapshot) => void>();
  private readonly fresh = new Set<(events: readonly ProgressEvent[]) => void>();
  private readonly clock: Clock;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly o: ProgressServiceOptions) {
    this.clock = o.clock ?? systemClock;
    this.snap = this.compute();
  }

  async load(): Promise<Snapshot> {
    this.events = await this.o.store.list(this.o.profileId);
    return this.refresh();
  }

  snapshot(): Snapshot {
    return this.snap;
  }

  /** The whole event log of this profile (for a progress file). */
  allEvents(): readonly ProgressEvent[] {
    return [...this.events];
  }

  subscribe(fn: (s: Snapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** New facts as they are written (not the ones loaded from storage): for reactions such as the coach's. */
  onEvents(fn: (events: readonly ProgressEvent[]) => void): () => void {
    this.fresh.add(fn);
    return () => this.fresh.delete(fn);
  }

  /** Records one fact. Writes are serialized, so two quick calls never race. */
  record<T extends EventType>(type: T, payload: EventPayloads[T]): Promise<Snapshot> {
    return this.serial(async () => {
      await this.commit([createEvent(this.o.profileId, type, payload, this.clock)]);
      return this.grantRewards();
    });
  }

  /** Adds events made elsewhere (legacy import, sync from another device). */
  ingest(events: readonly ProgressEvent[]): Promise<Snapshot> {
    return this.serial(async () => {
      await this.commit(events.filter((e) => e.profileId === this.o.profileId));
      return this.grantRewards();
    });
  }

  /** Buys an item if there are enough crystals (and it is not owned yet). */
  buy(itemId: string, price: number): Promise<Snapshot> {
    return this.serial(async () => {
      const w = this.snap.wallet;
      if (w.owned[itemId]) return this.snap;
      if (w.crystals < price) throw new NotEnoughCrystals(price, w.crystals);
      await this.commit([createEvent(this.o.profileId, 'shop.bought', { itemId, price }, this.clock)]);
      return this.snap;
    });
  }

  /** Wears an owned item in a slot, or takes the slot off (null). Unowned items are ignored. */
  equip(slot: string, itemId: string | null): Promise<Snapshot> {
    return this.serial(async () => {
      const w = this.snap.wallet;
      if (itemId !== null && !w.owned[itemId]) return this.snap;
      if ((w.equipped[slot] ?? null) === itemId) return this.snap;
      await this.commit([createEvent(this.o.profileId, 'item.equipped', { slot, itemId }, this.clock)]);
      return this.snap;
    });
  }

  private serial<R>(fn: () => Promise<R>): Promise<R> {
    const p = this.queue.then(fn);
    this.queue = p.catch(() => undefined);
    return p;
  }

  private async commit(events: readonly ProgressEvent[]): Promise<void> {
    if (!events.length) return;
    await this.o.store.append(events);
    const known = new Set(this.events.map((e) => e.id));
    const added = events.filter((e) => !known.has(e.id));
    this.events.push(...added);
    this.events.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    this.refresh();
    if (added.length) for (const fn of this.fresh) fn(added);
  }

  private async grantRewards(): Promise<Snapshot> {
    const s = this.snap;
    if (!s.path) return s;
    const due = pendingRewards(s.path, s.wallet.granted).map((r) =>
      createEvent(
        this.o.profileId,
        'reward.granted',
        { source: 'node', ref: r.ref, ...r.reward },
        this.clock,
      ),
    );
    await this.commit(due);
    return this.snap;
  }

  private refresh(): Snapshot {
    this.snap = this.compute();
    for (const l of this.listeners) l(this.snap);
    return this.snap;
  }

  private compute(): Snapshot {
    const ev = this.events;
    return {
      events: ev.length,
      stats: project(statsProjection(), ev),
      wallet: project(walletProjection, ev),
      ratings: project(ratingProjection(this.o.rating), ev),
      path: this.o.path ? evaluatePath(this.o.path, ev, this.o.tasks) : null,
    };
  }
}
