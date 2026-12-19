import { type ChildProcess, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { legalUcis, replayUcis, START_FEN } from '@sevenchess/core';
import { afterAll, describe, expect, it } from 'vitest';
import { Analyzer } from './analyzer';
import { Bot } from './bot';
import type { EngineBuild, EngineTransport } from './transport';

// The real Stockfish 19 build from vendor/, run by Node (its loader supports Node as well as workers).
const VENDOR = new URL('../../../vendor/stockfish/', import.meta.url);
const dir = mkdtempSync(join(tmpdir(), 'sf-'));
copyFileSync(new URL('stockfish-19-lite-single.js', VENDOR), join(dir, 'sf.cjs'));
copyFileSync(new URL('stockfish-19-lite-single.wasm', VENDOR), join(dir, 'sf.wasm'));

const children: ChildProcess[] = [];
function nodeStockfish(): EngineTransport {
  const p = spawn(process.execPath, [join(dir, 'sf.cjs')], { stdio: ['pipe', 'pipe', 'ignore'] });
  children.push(p);
  let buf = '';
  let onLine: (l: string) => void = () => {};
  p.stdout?.on('data', (d: Buffer) => {
    buf += d.toString();
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const l of lines) onLine(l.trim());
  });
  return {
    post: (c) => p.stdin?.write(`${c}\n`),
    onLine: (fn) => {
      onLine = fn;
    },
    onError: (fn) => {
      p.on('error', fn);
    },
    terminate: () => p.kill(),
  };
}
const builds: EngineBuild[] = [{ flavour: 'wasm', create: nodeStockfish }];

afterAll(() => {
  for (const c of children) c.kill();
});

describe('real Stockfish 19', () => {
  it('analyses a position', async () => {
    const a = new Analyzer(builds);
    // White mates in one: Qxf7#.
    const fens = replayUcis(START_FEN, ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6']);
    const ev = await a.evaluate(fens.at(-1) as string, 10);
    expect(ev?.score).toEqual({ mate: 1 });
    expect(ev?.pv[0]).toBe('h5f7');
    a.dispose();
  }, 30_000);

  it('the bot plays legal moves at every strength and mates when it must', async () => {
    const bot = new Bot(builds);
    const m1 = await bot.move(START_FEN, 1);
    expect(legalUcis(START_FEN)).toContain(m1);
    const mate = replayUcis(START_FEN, ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6']).at(-1) as string;
    expect(await bot.move(mate, 9, 400)).toBe('h5f7');
    expect(await bot.best(mate)).toBe('h5f7');
    bot.dispose();
  }, 30_000);
});
