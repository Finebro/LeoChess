import { START_FEN } from '@sevenchess/core';
import { useEffect } from 'react';
import { create } from 'zustand';
import { analyzer } from '../../app/services';
import {
  chatError,
  contextBlock,
  type EngineView,
  lastMoveText,
  messagesFor,
  type Scene,
  type Turn,
} from './context';

/**
 * The chat with Claude. It works only when the page is open inside Claude (an artifact published with the
 * `sample` capability): `window.claude.use('sample')` gives a function and the chat button appears. Elsewhere
 * (GitHub Pages, a file) there is no `window.claude` and the chat stays hidden. Nothing is sent anywhere else.
 */
type SampleFn = (
  input: { role: 'user' | 'assistant'; content: string }[],
  opts?: { cache?: boolean; signal?: AbortSignal; onText?: (u: { text: string }) => void },
) => Promise<{ text: string; truncated?: boolean }>;

declare global {
  interface Window {
    claude?: { use?: (name: string) => Promise<unknown> };
  }
}

/** One message as the learner sees it. */
export interface ViewItem {
  role: 'user' | 'assistant';
  text: string;
  /** Under the learner's question: which position it was about. */
  pos?: string;
  /** Claude's answer is still coming. */
  pending?: boolean;
  /** i18n key of an error instead of (or after) the answer. */
  err?: string;
  retry?: boolean;
}

const KEY = 'sevenchess.chat';

interface Saved {
  turns: Turn[];
  view: ViewItem[];
}

function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return { turns: Array.isArray(v.turns) ? v.turns : [], view: Array.isArray(v.view) ? v.view : [] };
  } catch {
    return { turns: [], view: [] };
  }
}

function save(s: Saved): void {
  const view = s.view.filter((x) => !x.pending);
  try {
    localStorage.setItem(KEY, JSON.stringify({ turns: s.turns, view }));
  } catch {
    try {
      localStorage.setItem(KEY, JSON.stringify({ turns: s.turns.slice(-8), view: view.slice(-20) }));
    } catch {
      /* private mode: the chat lives for this visit */
    }
  }
}

/** The screen's description for Claude: every board screen sets it while it is shown. */
export const useScene = create<{ scene: Scene | null }>(() => ({ scene: null }));

/** Publishes the screen's scene while the component is mounted (pass a memoized object). */
export function useChatScene(scene: Scene | null): void {
  useEffect(() => {
    useScene.setState({ scene });
  }, [scene]);
  useEffect(() => () => useScene.setState({ scene: null }), []);
}

/** A fresh Stockfish score for the position, waiting at most ~2.5 s. */
async function engineFor(fen: string | null): Promise<EngineView | null> {
  if (!fen || analyzer.flavour() === 'none') return null;
  const ok = () => {
    const e = analyzer.get(fen);
    return e && (e.depth >= 16 || e.full) ? e : null;
  };
  if (!ok() && analyzer.request(fen, true))
    await Promise.race([analyzer.evaluate(fen, 16), new Promise((r) => window.setTimeout(r, 2500))]);
  const e = analyzer.get(fen);
  return e ? { score: e.score, depth: e.depth, pv: e.pv } : null;
}

export interface ChatState extends Saved {
  /** The chat can work here (the page is open inside Claude). */
  ready: boolean;
  open: boolean;
  busy: boolean;
  setOpen(open: boolean): void;
  send(q: string): Promise<void>;
  /** Stops the answer being written (what is written stays). */
  stop(): void;
  retry(index: number): void;
  clear(): void;
}

let sample: SampleFn | null = null;
let ctl: AbortController | null = null;

export const useChat = create<ChatState>((set, get) => {
  const initial = load();
  const commit = (patch: Partial<ChatState>) => {
    set(patch);
    const s = get();
    save({ turns: s.turns, view: s.view });
  };
  return {
    ...initial,
    ready: false,
    open: false,
    busy: false,
    setOpen: (open) => set({ open }),
    async send(raw) {
      const q = raw.trim();
      if (!q || get().busy || !sample) return;
      const scene0 = useScene.getState().scene;
      const last = scene0?.sans ? lastMoveText(scene0.start ?? START_FEN, scene0.sans) : '';
      const pos = scene0 ? scene0.label + (last ? ` · ${last}` : '') : '';
      const u: ViewItem = { role: 'user', text: q, pos };
      const a: ViewItem = { role: 'assistant', text: '', pending: true };
      set({ busy: true, view: [...get().view, u, a] });
      const scene = useScene.getState().scene ?? scene0;
      const engine = await engineFor(scene?.fen ?? null);
      const turn: Turn = {
        role: 'user',
        q,
        ctx: scene ? contextBlock(scene, engine) : '<позиція>\nДошки на екрані немає.\n</позиція>',
        pos,
      };
      const turns = [...get().turns, turn];
      set({ turns });
      const my = new AbortController();
      ctl = my;
      const ai = get().view.lastIndexOf(a);
      // The answer is updated by its place in the list (a «new conversation» meanwhile drops it).
      const patchA = (p: Partial<ViewItem>) => {
        const view = get().view.slice();
        const cur = view[ai];
        if (cur?.role !== 'assistant') return;
        view[ai] = { ...cur, ...p };
        set({ view });
      };
      try {
        const r = await sample(messagesFor(turns), {
          cache: false,
          signal: my.signal,
          onText: ({ text }) => patchA({ text }),
        });
        const text = (r.text.trim() || '…') + (r.truncated ? ' …' : '');
        patchA({ text, pending: false });
        commit({ turns: [...get().turns, { role: 'assistant', text }] });
      } catch (e) {
        const r = chatError(e);
        const partial = (e as { text?: string })?.text ?? '';
        if (!r) {
          // stopped by the learner: keep what was written, or forget the question
          if (partial) {
            const text = `${partial} …`;
            patchA({ text, pending: false });
            commit({ turns: [...get().turns, { role: 'assistant', text }] });
          } else
            commit({
              turns: get().turns.filter((x) => x !== turn),
              view: get().view.filter((_, i) => i !== ai && i !== ai - 1),
            });
        } else {
          patchA({ text: r.drop ? '' : partial, pending: false, err: r.key, retry: !!r.retry });
          commit({ turns: get().turns.filter((x) => x !== turn) });
          if (r.off) {
            sample = null;
            set({ ready: false });
          }
        }
      } finally {
        if (ctl === my) ctl = null;
        set({ busy: false });
      }
    },
    stop() {
      ctl?.abort();
    },
    retry(index) {
      const view = get().view;
      const u = view[index];
      if (u?.role !== 'user' || get().busy) return;
      commit({ view: [...view.slice(0, index), ...view.slice(index + 2)] });
      void get().send(u.text);
    },
    clear() {
      ctl?.abort();
      ctl = null;
      commit({ turns: [], view: [], busy: false });
    },
  };
});

/** Looks for Claude once at start: the chat is ready only when `sample` is granted to this page. */
export function detectClaude(): void {
  const use = typeof window !== 'undefined' ? window.claude?.use : undefined;
  if (typeof use !== 'function') return;
  Promise.resolve()
    .then(() => use('sample'))
    .then((fn) => {
      if (typeof fn === 'function') {
        sample = fn as SampleFn;
        useChat.setState({ ready: true });
      }
    })
    .catch(() => {});
}
