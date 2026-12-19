/**
 * The only thing the engine code knows about Stockfish: send a UCI command, hear lines back.
 * In the browser it is a Web Worker; in tests a scripted fake; on mobile it could be a native engine.
 */
export interface EngineTransport {
  post(command: string): void;
  onLine(listener: (line: string) => void): void;
  onError(listener: (error: unknown) => void): void;
  terminate(): void;
}

/** One engine build to try, best first: Stockfish 19 (wasm), then the asm.js fallback. */
export interface EngineBuild {
  flavour: 'wasm' | 'asm';
  create(): EngineTransport;
}

export type Flavour = EngineBuild['flavour'] | 'none';

/** Timers are injected so tests can drive time. */
export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

export const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

/** A Web Worker as a transport (the worker script is Stockfish's own UCI loop). */
export function workerTransport(worker: Worker): EngineTransport {
  return {
    post: (c) => worker.postMessage(c),
    onLine: (fn) => {
      worker.onmessage = (e: MessageEvent) => fn(String(e.data));
    },
    onError: (fn) => {
      worker.onerror = (e) => fn(e);
    },
    terminate: () => worker.terminate(),
  };
}
