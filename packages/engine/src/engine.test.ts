import { replayUcis, type Score, START_FEN } from '@sevenchess/core';
import { describe, expect, it } from 'vitest';
import { Analyzer } from './analyzer';
import { Bot, chooseMove, fallbackMove, LEVELS } from './bot';
import { reviewGame, reviewMoves, terminalScore } from './review';
import type { EngineBuild, EngineTransport, Timers } from './transport';
import { parseBestMove, parseInfo } from './uci';

/** Scripted Stockfish: answers `uci`, and `go` with info lines from `think(fen)`. */
class FakeEngine implements EngineTransport {
  sent: string[] = [];
  private line: (l: string) => void = () => {};
  private err: (e: unknown) => void = () => {};
  private fen = '';
  private searching = false;
  constructor(
    private readonly think: (fen: string) => { lines: string[]; best: string },
    private readonly opts: { silent?: boolean; manual?: boolean } = {},
  ) {}
  post(c: string): void {
    this.sent.push(c);
    if (this.opts.silent) return;
    if (c === 'uci') queueMicrotask(() => this.line('uciok'));
    else if (c.startsWith('position fen ')) this.fen = c.slice(13);
    else if (c.startsWith('go')) {
      this.searching = true;
      if (!this.opts.manual) queueMicrotask(() => this.finish());
    } else if (c === 'stop' && this.searching) queueMicrotask(() => this.finish());
  }
  finish(): void {
    if (!this.searching) return;
    this.searching = false;
    const r = this.think(this.fen);
    for (const l of r.lines) this.line(l);
    this.line(`bestmove ${r.best}`);
  }
  crash(): void {
    this.err(new Error('boom'));
  }
  onLine(fn: (l: string) => void): void {
    this.line = fn;
  }
  onError(fn: (e: unknown) => void): void {
    this.err = fn;
  }
  terminate(): void {
    this.searching = false;
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));

class ManualTimers implements Timers {
  private fns = new Map<number, () => void>();
  private n = 0;
  set(fn: () => void, _ms: number): unknown {
    this.fns.set(++this.n, fn);
    return this.n;
  }
  clear(id: unknown): void {
    this.fns.delete(id as number);
  }
  fireAll(): void {
    const fs = [...this.fns.values()];
    this.fns.clear();
    for (const f of fs) f();
  }
}

const fixed =
  (cp: number, best = 'e2e4') =>
  () => ({
    lines: [`info depth 30 seldepth 40 multipv 1 score cp ${cp} nodes 1 pv ${best} e7e5`],
    best,
  });

describe('uci parsing', () => {
  it('reads info and bestmove lines', () => {
    const i = parseInfo('info depth 12 seldepth 18 multipv 2 score cp -35 nodes 10 pv g8f6 d2d4', 'b');
    expect(i).toMatchObject({ depth: 12, multipv: 2, score: { cp: 35 }, raw: -35, pv: ['g8f6', 'd2d4'] });
    expect(parseInfo('info depth 12 score cp 10 upperbound pv e2e4', 'w')).toBeNull();
    expect(parseInfo('info depth 3 score mate 2 pv d1h5', 'w')).toMatchObject({
      score: { mate: 2 },
      raw: 19998,
    });
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('info depth 1')).toBeUndefined();
  });
});

describe('analyzer', () => {
  it('scores a position from White’s side and caches it', async () => {
    const fake = new FakeEngine(fixed(-40, 'e7e5'));
    const a = new Analyzer([{ flavour: 'wasm', create: () => fake }], { timers: new ManualTimers() });
    const [, afterE4] = replayUcis(START_FEN, ['e2e4']);
    const ev = await a.evaluate(afterE4 as string);
    expect(ev).toMatchObject({ score: { cp: 40 }, depth: 30, pv: ['e7e5', 'e7e5'], full: true });
    expect(a.flavour()).toBe('wasm');
    const searches = fake.sent.filter((c) => c.startsWith('go')).length;
    await a.evaluate(afterE4 as string);
    expect(fake.sent.filter((c) => c.startsWith('go')).length).toBe(searches);
  });

  it('a foreground request interrupts background work', async () => {
    const fake = new FakeEngine(fixed(20), { manual: true });
    const a = new Analyzer([{ flavour: 'wasm', create: () => fake }], { timers: new ManualTimers() });
    const fens = replayUcis(START_FEN, ['e2e4', 'e7e5', 'g1f3']);
    a.request(fens[0] as string);
    a.request(fens[1] as string);
    expect(a.pending()).toBe(2);
    a.request(fens[3] as string, true);
    expect(fake.sent.at(-1)).toBe('stop');
    await flush();
    // The interrupted search is not «full»; the foreground position runs next, deeper.
    expect(a.get(fens[0] as string)?.full).toBe(false);
    expect(fake.sent.at(-1)).toBe('go depth 24 movetime 4000');
    expect(fake.sent.at(-2)).toBe(`position fen ${fens[3]}`);
  });

  it('falls back to the asm build when wasm does not start, then to none', async () => {
    const timers = new ManualTimers();
    const silent = new FakeEngine(fixed(0), { silent: true });
    const asm = new FakeEngine(fixed(15));
    const a = new Analyzer(
      [
        { flavour: 'wasm', create: () => silent },
        { flavour: 'asm', create: () => asm },
      ],
      { timers },
    );
    const done = a.evaluate(START_FEN);
    timers.fireAll(); // no uciok in time
    expect(await done).toMatchObject({ score: { cp: 15 } });
    expect(a.flavour()).toBe('asm');
    expect(asm.sent.some((c) => c === 'go depth 14 movetime 3000')).toBe(true);

    const dead = new Analyzer([], { timers });
    expect(dead.request(START_FEN)).toBe(false);
    expect(dead.flavour()).toBe('none');
    expect(await dead.evaluate(START_FEN)).toBeUndefined();
  });

  it('a crash hands the running job to the next build', async () => {
    const first = new FakeEngine(fixed(0), { manual: true });
    const second = new FakeEngine(fixed(33));
    const builds: EngineBuild[] = [
      { flavour: 'wasm', create: () => first },
      { flavour: 'asm', create: () => second },
    ];
    const a = new Analyzer(builds, { timers: new ManualTimers() });
    const p = a.evaluate(START_FEN);
    await flush();
    first.crash();
    expect(await p).toMatchObject({ score: { cp: 33 } });
  });
});

describe('bot', () => {
  it('chooses by temperature and sometimes randomly', () => {
    const cands = [
      { uci: 'a', score: 100 },
      { uci: 'b', score: 0 },
    ];
    const cold = { ...LEVELS[8] };
    expect(chooseMove(cold, cands, 'a', ['a', 'b'], () => 0.5)).toBe('a');
    const hot = { ...LEVELS[1], rnd: 0 };
    const picks = new Set<string>();
    for (let i = 0; i < 40; i++) picks.add(chooseMove(hot, cands, 'a', ['a', 'b'], () => i / 40));
    expect(picks).toEqual(new Set(['a', 'b']));
    expect(chooseMove(LEVELS[1], cands, 'a', ['x', 'y'], () => 0.1)).toBe('x');
    expect(chooseMove(LEVELS[9], cands, 'z', ['a'], () => 0)).toBe('z');
  });

  it('levels grow in strength', () => {
    for (let l = 1; l < 8; l++) {
      const a = LEVELS[l as 1];
      const b = LEVELS[(l + 1) as 1];
      expect(b.depth ?? 0).toBeGreaterThanOrEqual(a.depth ?? 0);
      expect(b.T ?? 0).toBeLessThan(a.T ?? 0);
      expect(b.rating ?? 0).toBeGreaterThan(a.rating ?? 0);
    }
  });

  it('plays the engine move through a queue, and without an engine takes the biggest capture', async () => {
    const fake = new FakeEngine(() => ({
      lines: ['info depth 1 multipv 1 score cp 50 pv e2e4', 'info depth 1 multipv 2 score cp -900 pv g1h3'],
      best: 'e2e4',
    }));
    const bot = new Bot([{ flavour: 'wasm', create: () => fake }], { random: () => 0.99 });
    const [m1, m2] = await Promise.all([bot.move(START_FEN, 5), bot.move(START_FEN, 9, 300)]);
    expect(m1).toBe('e2e4');
    expect(m2).toBe('e2e4');
    expect(bot.flavour()).toBe('wasm');
    expect(fake.sent).toContain('go depth 6 movetime 2500');
    expect(fake.sent).toContain('go movetime 300');

    const none = new Bot([], { random: () => 0 });
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';
    expect(await none.move(fen, 3)).toBe('e4d5');
    expect(fallbackMove('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBeNull();
  });
});

describe('review', () => {
  it('labels moves and counts accuracy', () => {
    const ucis = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'];
    const fens = replayUcis(START_FEN, ucis);
    const cp = [20, 30, 25, 0, 50, 50, 900, 0];
    const evals = fens.map((_, i): { score: Score; pv: string[] } => ({
      score: { cp: cp[i] as number },
      pv: [i === 2 ? 'd1h5' : 'x'],
    }));
    evals[7] = { score: terminalScore(fens[7] as string) ?? { cp: 0 }, pv: [] };
    const r = reviewMoves(fens, ucis, evals, (_f, u) => u === 'e2e4');
    expect(r.plies.map((p) => p?.label)).toEqual([
      'book',
      'excellent',
      'best',
      'good',
      'excellent',
      'blunder',
      'excellent',
    ]);
    expect(evals[7]?.score).toEqual({ mated: 'b' });
    expect(r.counts.b.blunder).toBe(1);
    expect(r.accuracy.w).toBeGreaterThan(r.accuracy.b ?? 100);
  });

  it('reviews a game with the analyzer', async () => {
    const fake = new FakeEngine(fixed(10, 'g1f3'));
    const a = new Analyzer([{ flavour: 'wasm', create: () => fake }], { timers: new ManualTimers() });
    const ucis = ['e2e4', 'e7e5'];
    const steps: number[] = [];
    const r = await reviewGame(a, replayUcis(START_FEN, ucis), ucis, undefined, (d) => steps.push(d));
    expect(steps).toEqual([1, 2, 3]);
    expect(r.plies).toHaveLength(2);
    expect(r.plies.every((p) => p?.best === 'g1f3')).toBe(true);
  });
});
