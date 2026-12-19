import { sideToMove } from '@sevenchess/core';
import { Chess } from 'chess.js';
import { type EngineBuild, type EngineTransport, type Flavour, realTimers, type Timers } from './transport';
import { parseBestMove, parseInfo } from './uci';

/**
 * A computer opponent level. Weak levels search shallow, look at several candidates (MultiPV) and pick
 * one at random weighted by score (temperature `T`, centipawns), and sometimes play any legal move (`rnd`).
 * Stockfish's own UCI_Elo is not used on purpose: with fast moves it is weaker and inconsistent.
 * After changing a level, check the order of strength with bot-vs-bot matches of neighbouring levels.
 */
export interface LevelConfig {
  /** i18n key of the level name. */
  name: string;
  /** Rough rating for the rating system (calibrated by matches); null for full strength. */
  rating: number | null;
  depth?: number;
  mpv?: number;
  T?: number;
  rnd?: number;
  /** Full strength: plain search for `ms` milliseconds. */
  full?: boolean;
  ms?: number;
}

export const BOT_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

export const LEVELS: Record<BotLevel, LevelConfig> = {
  1: { name: 'level.pawn', rating: 400, depth: 1, mpv: 10, T: 250, rnd: 0.3 },
  2: { name: 'level.knight', rating: 600, depth: 2, mpv: 8, T: 150, rnd: 0.15 },
  3: { name: 'level.bishop', rating: 800, depth: 3, mpv: 6, T: 90, rnd: 0.08 },
  4: { name: 'level.rook', rating: 1000, depth: 4, mpv: 5, T: 65, rnd: 0.05 },
  5: { name: 'level.queen', rating: 1200, depth: 6, mpv: 4, T: 35, rnd: 0.025 },
  6: { name: 'level.king', rating: 1400, depth: 7, mpv: 4, T: 28, rnd: 0.015 },
  7: { name: 'level.candidate', rating: 1700, depth: 8, mpv: 3, T: 20, rnd: 0.005 },
  8: { name: 'level.master', rating: 2000, depth: 12, mpv: 2, T: 10, rnd: 0 },
  9: { name: 'level.grandmaster', rating: null, full: true, ms: 1200 },
};

export interface Candidate {
  uci: string;
  /** Side to move's point of view, centipawns (mate ≈ ±20000). */
  score: number;
}

/**
 * Picks the move of a weakened level from the engine's candidates. Pure (randomness injected).
 * A random legal move with probability `rnd`, otherwise softmax over candidates with temperature `T`.
 */
export function chooseMove(
  cfg: LevelConfig,
  cands: readonly Candidate[],
  best: string,
  legal: readonly string[],
  random: () => number = Math.random,
): string {
  if (!cfg.mpv) return best;
  if (cfg.rnd && legal.length && random() < cfg.rnd)
    return legal[Math.floor(random() * legal.length)] ?? best;
  if (!cands.length) return best;
  const T = cfg.T ?? 1;
  const top = Math.max(...cands.map((c) => c.score));
  const ws = cands.map((c) => Math.exp((c.score - top) / T));
  let r = random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cands.length; i++) {
    r -= ws[i] as number;
    if (r <= 0) return (cands[i] as Candidate).uci;
  }
  return best;
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** No engine at all: take the biggest capture, else any move. */
export function fallbackMove(fen: string, random: () => number = Math.random): string | null {
  const ms = new Chess(fen).moves({ verbose: true });
  if (!ms.length) return null;
  ms.sort((a, b) => (VALUE[b.captured ?? ''] ?? 0) - (VALUE[a.captured ?? ''] ?? 0));
  const m = ms[0]?.captured ? ms[0] : ms[Math.floor(random() * ms.length)];
  return m ? m.from + m.to + (m.promotion ?? '') : null;
}

export interface BotOptions {
  timers?: Timers;
  bootTimeoutMs?: number;
  random?: () => number;
}

interface Search {
  fen: string;
  cands: Map<number, Candidate>;
  finish(best: string | null): void;
}

/**
 * The computer opponent: its own engine (the analysis cache stays untouched), searches never overlap
 * (a promise chain), and it always answers with a move while one exists (fallback without an engine).
 */
export class Bot {
  private t: EngineTransport | null = null;
  private booting: Promise<boolean> | null = null;
  private flav: Flavour = 'none';
  private job: Search | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private readonly timers: Timers;
  private readonly bootTimeoutMs: number;
  private readonly random: () => number;

  constructor(
    private readonly builds: readonly EngineBuild[],
    opts: BotOptions = {},
  ) {
    this.timers = opts.timers ?? realTimers;
    this.bootTimeoutMs = opts.bootTimeoutMs ?? 8000;
    this.random = opts.random ?? Math.random;
  }

  flavour(): Flavour {
    return this.flav;
  }

  /** The level's move; `capMs` limits thinking time (the clock is running low). */
  move(fen: string, level: BotLevel, capMs?: number): Promise<string | null> {
    return this.ask(fen, LEVELS[level], capMs);
  }

  /** Full-strength move for a hint. */
  best(fen: string): Promise<string | null> {
    return this.ask(fen, { name: 'hint', rating: null, full: true, ms: 700 });
  }

  /** Stops the running search; it still answers (with what it has). */
  cancel(): void {
    if (this.job && this.t) this.t.post('stop');
  }

  dispose(): void {
    this.t?.terminate();
    this.t = null;
    this.job?.finish(null);
  }

  private ask(fen: string, cfg: LevelConfig, capMs?: number): Promise<string | null> {
    const p = this.chain
      .then(() => this.boot())
      .then((ok) => (ok ? this.run(fen, cfg, capMs) : null))
      .then((u) => u ?? fallbackMove(fen, this.random));
    this.chain = p.catch(() => undefined);
    return p;
  }

  private boot(): Promise<boolean> {
    if (this.t) return Promise.resolve(true);
    if (this.booting) return this.booting;
    this.booting = new Promise<boolean>((resolve) => {
      const tryBuild = (i: number) => {
        const build = this.builds[i];
        if (!build) {
          this.booting = null;
          resolve(false);
          return;
        }
        let done = false;
        let t: EngineTransport | null = null;
        const fail = () => {
          if (done) return;
          done = true;
          this.timers.clear(timer);
          try {
            t?.terminate();
          } catch {
            /* already gone */
          }
          tryBuild(i + 1);
        };
        const timer = this.timers.set(fail, this.bootTimeoutMs);
        try {
          t = build.create();
        } catch {
          fail();
          return;
        }
        const tt = t;
        tt.onError(() => {
          if (!done) return fail();
          if (this.t === tt) {
            this.t = null;
            this.job?.finish(null);
          }
        });
        tt.onLine((l) => {
          if (!done) {
            if (l.startsWith('uciok')) {
              done = true;
              this.timers.clear(timer);
              this.t = tt;
              this.flav = build.flavour;
              this.booting = null;
              tt.post('setoption name Hash value 16');
              resolve(true);
            }
            return;
          }
          this.onLine(l);
        });
        tt.post('uci');
      };
      tryBuild(0);
    });
    return this.booting;
  }

  private onLine(l: string): void {
    const job = this.job;
    if (!job) return;
    const info = parseInfo(l, sideToMove(job.fen));
    if (info) {
      const first = info.pv[0];
      if (first) job.cands.set(info.multipv, { uci: first, score: info.raw });
      return;
    }
    const best = parseBestMove(l);
    if (best !== undefined) job.finish(best);
  }

  private run(fen: string, cfg: LevelConfig, capMs?: number): Promise<string | null> {
    const t = this.t;
    if (!t) return Promise.resolve(null);
    const cap = capMs ? Math.max(80, Math.round(capMs)) : undefined;
    return new Promise((resolve) => {
      this.job = {
        fen,
        cands: new Map(),
        finish: (best) => {
          const j = this.job;
          this.job = null;
          if (!j || !best) return resolve(null);
          const legal = new Chess(fen)
            .moves({ verbose: true })
            .map((m) => m.from + m.to + (m.promotion ?? ''));
          resolve(chooseMove(cfg, [...j.cands.values()], best, legal, this.random));
        },
      };
      t.post(`setoption name MultiPV value ${cfg.mpv ?? 1}`);
      t.post(`position fen ${fen}`);
      if (cfg.mpv) t.post(`go depth ${cfg.depth ?? 1} movetime ${Math.min(2500, cap ?? 2500)}`);
      else t.post(`go movetime ${Math.min(cfg.ms ?? 1000, cap ?? cfg.ms ?? 1000)}`);
    });
  }
}
