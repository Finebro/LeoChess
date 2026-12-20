import type { MoveSound } from '@sevenchess/board';
import { useProfiles } from './profiles';

/**
 * Sounds of the app, made with Web Audio; nothing comes from the internet.
 * Moves are real recordings of wooden pieces (assets/sounds, CC0), copied into public/sounds by
 * scripts/prepare-assets.mjs and read as plain 16-bit PCM WAV (no decodeAudioData: same in every browser).
 * Until the recordings are loaded, or if they fail, a synthesized wooden knock stands in.
 * error / win / end / ok / go are synthesized tones. Off with «Звук ходів» in the profile.
 */
export type SoundKind = MoveSound | 'error' | 'win' | 'end' | 'ok' | 'go';

const FILES = ['move-1', 'move-2', 'move-3', 'capture-1', 'capture-2'] as const;
type Clip = (typeof FILES)[number];

let ctx: AudioContext | null = null;
let bufs: Partial<Record<Clip, AudioBuffer>> | null = null;
let loading = false;
let last = '';
let count = 0;

const enabled = () => useProfiles.getState().sound;

function ac(): AudioContext | null {
  if (!ctx) {
    const C =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    try {
      ctx = new C();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** A mono or stereo 16-bit PCM WAV → AudioBuffer (first channel). Exported for the unit test. */
export function wavToSamples(data: ArrayBuffer): { rate: number; samples: Float32Array } | null {
  const v = new DataView(data);
  const tag = (o: number) =>
    String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (data.byteLength < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let o = 12;
  let rate = 0;
  let channels = 1;
  let bits = 0;
  while (o + 8 <= data.byteLength) {
    const id = tag(o);
    const size = v.getUint32(o + 4, true);
    if (id === 'fmt ') {
      if (v.getUint16(o + 8, true) !== 1) return null; // PCM only
      channels = v.getUint16(o + 10, true);
      rate = v.getUint32(o + 12, true);
      bits = v.getUint16(o + 22, true);
    } else if (id === 'data') {
      if (bits !== 16 || !rate) return null;
      const n = Math.floor(Math.min(size, data.byteLength - o - 8) / (2 * channels));
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) samples[i] = v.getInt16(o + 8 + i * 2 * channels, true) / 32768;
      return { rate, samples };
    }
    o += 8 + size + (size & 1);
  }
  return null;
}

async function load(c: AudioContext): Promise<void> {
  if (bufs || loading) return;
  loading = true;
  try {
    const out: Partial<Record<Clip, AudioBuffer>> = {};
    await Promise.all(
      FILES.map(async (f) => {
        const r = await fetch(`${import.meta.env.BASE_URL}sounds/${f}.wav`);
        if (!r.ok) throw new Error(f);
        const w = wavToSamples(await r.arrayBuffer());
        if (!w) throw new Error(f);
        const b = c.createBuffer(1, w.samples.length, w.rate);
        b.getChannelData(0).set(w.samples);
        out[f] = b;
      }),
    );
    bufs = out;
  } catch {
    /* the synthesized knock stays */
  } finally {
    loading = false;
  }
}

function clip(c: AudioContext, t: number, name: Clip, gain: number): boolean {
  const b = bufs?.[name];
  if (!b) return false;
  const src = c.createBufferSource();
  const g = c.createGain();
  src.buffer = b;
  src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.05;
  g.gain.value = gain;
  src.connect(g).connect(c.destination);
  src.start(t);
  return true;
}

// Wooden knock, synthesized: a few inharmonic wood partials and a short click of contact; dies in ~0.1 s.
const WOOD: [number, number, number][] = [
  [0.47, 0.5, 0.022],
  [1, 1, 0.026],
  [2.32, 0.55, 0.015],
  [3.94, 0.35, 0.009],
  [5.6, 0.2, 0.006],
];
function wood(c: AudioContext, t: number, f0: number, gain: number, bright: number): void {
  const f = f0 * (1 + (Math.random() - 0.5) * 0.08);
  const n = Math.floor(c.sampleRate * 0.12);
  const d = new Float32Array(n);
  const ph = WOOD.map(() => Math.random() * 6.283);
  let peak = 0;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const s = i / c.sampleRate;
    let x = 0;
    for (const [j, [r, a, k]] of WOOD.entries())
      x += a * Math.exp(-s / k) * Math.sin(6.2832 * f * r * s + (ph[j] as number));
    x *= 1 - Math.exp(-s / 0.0006);
    lp += 0.35 * (Math.random() * 2 - 1 - lp);
    x += bright * lp * Math.exp(-s / 0.004);
    d[i] = x;
    peak = Math.max(peak, Math.abs(x));
  }
  for (let i = 0; i < n; i++) d[i] = (d[i] as number) / (peak || 1);
  const b = c.createBuffer(1, n, c.sampleRate);
  b.getChannelData(0).set(d);
  const src = c.createBufferSource();
  const g = c.createGain();
  src.buffer = b;
  g.gain.value = gain;
  src.connect(g).connect(c.destination);
  src.start(t);
}

function tone(
  c: AudioContext,
  t: number,
  f: number,
  dur: number,
  gain: number,
  type: OscillatorType = 'sine',
): void {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const anyMove = (): Clip => `move-${1 + Math.floor(Math.random() * 3)}` as Clip;
const KINDS: Record<SoundKind, (c: AudioContext, t: number) => void> = {
  move: (c, t) => {
    if (!clip(c, t, anyMove(), 0.8)) wood(c, t, 540, 0.55, 0.9);
  },
  capture: (c, t) => {
    // a ringing click of piece on piece
    if (!(clip(c, t, 'capture-1', 0.75) && clip(c, t + 0.018, 'capture-2', 0.6))) {
      wood(c, t, 980, 0.35, 1.4);
      wood(c, t + 0.03, 500, 0.65, 1);
    }
  },
  castle: (c, t) => {
    // the king, then the rook
    if (!(clip(c, t, 'move-1', 0.75) && clip(c, t + 0.13, 'move-2', 0.7))) {
      wood(c, t, 560, 0.5, 0.9);
      wood(c, t + 0.12, 500, 0.5, 0.9);
    }
  },
  error: (c, t) => {
    tone(c, t, 233, 0.18, 0.16, 'triangle');
    tone(c, t + 0.11, 175, 0.22, 0.14, 'triangle');
  },
  win: (c, t) => {
    for (const [i, f] of [523, 659, 784, 1047].entries()) tone(c, t + i * 0.09, f, 0.28, 0.11);
  },
  end: (c, t) => {
    tone(c, t, 392, 0.3, 0.11);
    tone(c, t + 0.16, 311, 0.42, 0.11);
  },
  ok: (c, t) => {
    tone(c, t, 880, 0.12, 0.08);
    tone(c, t + 0.06, 1319, 0.2, 0.07);
  },
  go: (c, t) => {
    for (const [i, f] of [523, 784, 1047].entries()) tone(c, t + i * 0.05, f, 0.3, 0.08);
  },
};

const listeners = new Set<(kind: SoundKind) => void>();

export const sound = {
  play(kind: SoundKind): void {
    last = kind;
    // Listeners hear every sound asked for, even with sound off: Leo reacts to a wrong move silently too.
    for (const fn of listeners) fn(kind);
    if (!enabled() || document.hidden) return;
    const c = ac();
    if (!c || c.state !== 'running') return;
    try {
      KINDS[kind](c, c.currentTime + 0.005);
      count++;
    } catch {
      /* never break the game for a sound */
    }
  },
  /** Calls `fn` with each sound asked for; returns the unsubscribe. */
  onPlay(fn: (kind: SoundKind) => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** For tests: the last sound asked for, how many were played, recordings or synthesis. */
  last: () => last,
  count: () => count,
  src: (): 'rec' | 'synth' => (bufs ? 'rec' : 'synth'),
};

// Browsers allow sound only after the first touch or key press; the recordings load then too.
const unlock = () => {
  if (!enabled()) return;
  const c = ac();
  if (c) void load(c);
};
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', unlock, { capture: true });
  document.addEventListener('keydown', unlock, { capture: true });
  (window as unknown as { __sound?: typeof sound }).__sound = sound;
}
