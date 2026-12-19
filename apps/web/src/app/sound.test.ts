import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wavToSamples } from './sound';

const wav = (name: string) => {
  const b = readFileSync(`${__dirname}/../../../../assets/sounds/${name}.wav`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe('wavToSamples', () => {
  it('reads the recordings of wooden pieces', () => {
    for (const f of ['move-1', 'move-2', 'move-3', 'capture-1', 'capture-2']) {
      const w = wavToSamples(wav(f));
      expect(w?.rate).toBe(32000);
      expect(w?.samples.length).toBe(4800);
      const peak = Math.max(...Array.from(w?.samples ?? [], Math.abs));
      expect(peak).toBeGreaterThan(0.1);
      expect(peak).toBeLessThanOrEqual(1);
    }
  });
  it('refuses what is not a 16-bit PCM WAV', () => {
    expect(wavToSamples(new ArrayBuffer(10))).toBeNull();
    expect(wavToSamples(new TextEncoder().encode('x'.repeat(64)).buffer)).toBeNull();
  });
});
