import { fenKey, type Score, sideToMove } from '@sevenchess/core';
import { type EngineBuild, type EngineTransport, type Flavour, realTimers, type Timers } from './transport';
import { parseBestMove, parseInfo } from './uci';

export interface Evaluation {
  /** From White's point of view. */
  score: Score;
  depth: number;
  /** Principal variation (uci), first move = the engine's choice. */
  pv: string[];
  /** The search ran to its own limit (was not interrupted). */
  full: boolean;
}

/** Depth limits by build: the asm.js fallback is several times slower. */
export const DEPTHS = { wasm: { fg: 24, bg: 18 }, asm: { fg: 18, bg: 14 } } as const;
/** Scores shallower than this are too noisy to judge a move. */
export const MIN_JUDGE_DEPTH = 14;

interface Job {
  fen: string;
  depth: number;
  ms: number;
  fg: boolean;
  stopped?: boolean;
}

export interface AnalyzerOptions {
  timers?: Timers;
  /** How long to wait for `uciok` before trying the next build. */
  bootTimeoutMs?: number;
  hashMb?: number;
}

type Listener = (fen: string, final: boolean) => void;

/**
 * Position analysis with one engine: a queue of positions, foreground requests jump the queue and
 * interrupt background work, results are cached by position (fenKey) and only improved by deeper ones.
 * If a build fails to start or crashes, the next build takes over the interrupted job.
 */
export class Analyzer {
  private t: EngineTransport | null = null;
  private buildIndex = -1;
  private failed = false;
  private cur: Job | null = null;
  private queue: Job[] = [];
  private cache = new Map<string, Evaluation>();
  private listeners = new Set<Listener>();
  private bootTimer: unknown = null;
  private readonly timers: Timers;
  private readonly bootTimeoutMs: number;
  private readonly hashMb: number;

  constructor(
    private readonly builds: readonly EngineBuild[],
    opts: AnalyzerOptions = {},
  ) {
    this.timers = opts.timers ?? realTimers;
    this.bootTimeoutMs = opts.bootTimeoutMs ?? 6000;
    this.hashMb = opts.hashMb ?? 32;
  }

  flavour(): Flavour {
    if (this.failed) return 'none';
    return this.builds[Math.max(0, this.buildIndex)]?.flavour ?? 'none';
  }

  /** Depth at which a background score counts as deep. */
  deepDepth(): number {
    return DEPTHS[this.flavour() === 'asm' ? 'asm' : 'wasm'].bg;
  }

  get(fen: string): Evaluation | undefined {
    return this.cache.get(fenKey(fen));
  }

  pending(): number {
    return this.queue.length + (this.cur ? 1 : 0);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Asks for a score. Foreground — the position on screen: first in line, deeper, stops background work.
   * Returns false when no engine can run.
   */
  request(fen: string, foreground = false): boolean {
    this.start();
    if (!this.t) return false;
    const k = fenKey(fen);
    const { depth } = this.limits(foreground);
    const cached = this.cache.get(k);
    if (cached && cached.depth >= depth) return true;
    const running = this.cur && fenKey(this.cur.fen) === k && !this.cur.stopped;
    if (foreground) {
      this.queue = this.queue.filter((q) => fenKey(q.fen) !== k);
      if (running) return true;
      this.queue.unshift({ fen, ...this.limits(true), fg: true });
      if (this.cur) {
        this.cur.stopped = true;
        this.t.post('stop');
      }
    } else if (!running && !this.queue.some((q) => fenKey(q.fen) === k)) {
      this.queue.push({ fen, ...this.limits(false), fg: false });
    }
    this.next();
    return true;
  }

  /** Resolves when the position has a score at least `minDepth` deep (or the search ends anyway). */
  evaluate(fen: string, minDepth = this.deepDepth()): Promise<Evaluation | undefined> {
    const have = this.get(fen);
    if (have && (have.depth >= minDepth || have.full)) return Promise.resolve(have);
    return new Promise((resolve) => {
      const k = fenKey(fen);
      const off = this.subscribe((f, final) => {
        if (fenKey(f) !== k || !final) return;
        off();
        resolve(this.get(fen));
      });
      if (!this.request(fen)) {
        off();
        resolve(undefined);
      }
    });
  }

  /** Drops queued work and stops the running search. */
  clear(): void {
    this.queue = [];
    if (this.cur && this.t) {
      this.cur.stopped = true;
      this.t.post('stop');
    }
  }

  dispose(): void {
    this.queue = [];
    this.cur = null;
    this.timers.clear(this.bootTimer);
    this.t?.terminate();
    this.t = null;
    this.failed = true;
  }

  /** Search limits for the current build. */
  private limits(fg: boolean): { depth: number; ms: number } {
    const asm = this.flavour() === 'asm';
    const d = DEPTHS[asm ? 'asm' : 'wasm'];
    return fg ? { depth: d.fg, ms: 4000 } : { depth: d.bg, ms: asm ? 3000 : 4000 };
  }

  private start(): void {
    if (this.t || this.failed) return;
    this.spawnNext();
  }

  private spawnNext(): void {
    this.timers.clear(this.bootTimer);
    try {
      this.t?.terminate();
    } catch {
      /* already gone */
    }
    this.t = null;
    const build = this.builds[++this.buildIndex];
    if (!build) {
      this.failed = true;
      this.cur = null;
      this.queue = [];
      return;
    }
    try {
      const t = build.create();
      t.onLine((l) => this.onLine(t, l));
      t.onError(() => this.onCrash(t));
      t.post('uci');
      t.post(`setoption name Hash value ${this.hashMb}`);
      t.post('isready');
      this.t = t;
      this.bootTimer = this.timers.set(() => this.onCrash(t), this.bootTimeoutMs);
    } catch {
      this.spawnNext();
    }
  }

  /** The build did not start or died: give the interrupted job to the next build. */
  private onCrash(t: EngineTransport): void {
    if (t !== this.t) return;
    const again = this.cur;
    this.cur = null;
    this.spawnNext();
    if (!this.t) return;
    // The next build is slower: its own limits for every waiting job.
    if (again) this.queue.unshift(again);
    this.queue = this.queue.map((j) => ({ fen: j.fen, fg: j.fg, ...this.limits(j.fg) }));
    this.next();
  }

  private onLine(t: EngineTransport, line: string): void {
    if (t !== this.t) return;
    if (line.startsWith('uciok')) this.timers.clear(this.bootTimer);
    const cur = this.cur;
    if (!cur) return;
    const info = parseInfo(line, sideToMove(cur.fen));
    if (info) {
      const k = fenKey(cur.fen);
      const old = this.cache.get(k);
      if (!old || old.depth <= info.depth)
        this.cache.set(k, { score: info.score, depth: info.depth, pv: info.pv, full: false });
      this.emit(cur.fen, false);
      return;
    }
    if (parseBestMove(line) !== undefined) {
      const ev = this.cache.get(fenKey(cur.fen));
      if (ev && !cur.stopped) ev.full = true;
      this.cur = null;
      this.emit(cur.fen, true);
      this.next();
    }
  }

  private next(): void {
    if (this.cur || !this.t) return;
    const job = this.queue.shift();
    if (!job) return;
    this.cur = job;
    this.t.post(`position fen ${job.fen}`);
    this.t.post(`go depth ${job.depth} movetime ${job.ms}`);
  }

  private emit(fen: string, final: boolean): void {
    for (const fn of this.listeners) fn(fen, final);
  }
}
