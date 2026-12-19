import type { Color, MoveLabel } from '@sevenchess/core';

/** Bump when a payload changes shape; old events keep their version and are upgraded on read (see upgrade.ts). */
export const EVENT_VERSION = 1;

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

/** Every fact the app records about a learner, by type. Payloads only ever gain optional fields. */
export interface EventPayloads {
  /** An opening line or a game from the library trained through. */
  'line.trained': { lineId: string; mistakes: number; hints: number };
  /** A middlegame task set of a line finished. */
  'middlegame.done': { lineId: string; mistakes: number };
  /** A composed study solved. */
  'study.solved': { studyId: string; mistakes: number; hints: number };
  /** A puzzle finished, solved or not. */
  'puzzle.attempted': {
    puzzleId: string;
    rating: number;
    themes: string[];
    solved: boolean;
    /** Solved without a mistake and without hints: only this counts for the puzzle rating. */
    clean: boolean;
  };
  /** A game against the computer finished. */
  'game.finished': {
    level: number;
    side: Color;
    result: GameResult;
    plies: number;
    /** No take-backs, no hints, from the start position: counts for the game rating. */
    rated: boolean;
    accuracy?: number;
    labels?: Partial<Record<MoveLabel, number>>;
  };
  /** A round of «Find the square». */
  'coords.played': {
    mode: 'time' | 'calm';
    score: number;
    misses: number;
    /** From whose side the board was seen (absent in events imported from the old version). */
    side?: 'w' | 'b';
    /** How long the round took, ms («calm» rounds are timed for records). */
    ms?: number;
  };
  /** A short lesson watched and its questions answered. */
  'lesson.done': { lessonId: string };
  /** Crystals and experience given once for something (a path node, a chest, a streak). */
  'reward.granted': {
    source: 'node' | 'chest' | 'streak' | 'bonus';
    ref: string;
    crystals: number;
    xp: number;
  };
  /** An item bought in the shop. */
  'shop.bought': { itemId: string; price: number };
  /** An item put on (or a slot cleared). */
  'item.equipped': { slot: string; itemId: string | null };
  /** Progress carried over from the single-file version. */
  'legacy.imported': { source: string; lines: number };
}

export type EventType = keyof EventPayloads;

interface EventBase<T extends EventType> {
  /** UUIDv7: unique across devices and sortable by creation time. */
  id: string;
  profileId: string;
  type: T;
  /** Milliseconds since the Unix epoch. */
  at: number;
  v: number;
  payload: EventPayloads[T];
}

export type ProgressEvent = { [T in EventType]: EventBase<T> }[EventType];
export type EventOf<T extends EventType> = Extract<ProgressEvent, { type: T }>;

/** Narrows an event by type. */
export const isEvent = <T extends EventType>(e: ProgressEvent, type: T): e is EventOf<T> => e.type === type;

let lastMs = -1;
let seq = 0;

/**
 * UUID version 7 (RFC 9562): 48-bit millisecond timestamp, a 12-bit counter, then random bits. The counter makes ids
 * made on one device strictly increasing even within the same millisecond, so sorting by id keeps creation order.
 */
export function uuidv7(now = Date.now(), rnd: (n: number) => Uint8Array = randomBytes): string {
  const b = rnd(16);
  if (now > lastMs) {
    lastMs = now;
    seq = b[7]! & 0x3ff; // random start, leaving room to count up
  } else if (++seq > 0xfff) {
    lastMs++;
    seq = 0;
  }
  b[6] = 0x70 | (seq >> 8);
  b[7] = seq & 0xff;
  let t = lastMs;
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256;
    t = Math.floor(t / 256);
  }
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function randomBytes(n: number): Uint8Array {
  const a = new Uint8Array(n);
  globalThis.crypto.getRandomValues(a);
  return a;
}

export interface Clock {
  now(): number;
}
export const systemClock: Clock = { now: () => Date.now() };

/** Makes a new event for a profile. */
export function createEvent<T extends EventType>(
  profileId: string,
  type: T,
  payload: EventPayloads[T],
  clock: Clock = systemClock,
): EventOf<T> {
  const at = clock.now();
  return { id: uuidv7(at), profileId, type, at, v: EVENT_VERSION, payload } as EventOf<T>;
}

/** Events in the order they happened (ties by id, which is time-sortable). */
export const byTime = (a: ProgressEvent, b: ProgressEvent): number =>
  a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
