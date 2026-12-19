import { create } from 'zustand';
import { useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import { type Difficulty, fetchPuzzle, type Query } from './lichess';
import {
  clean,
  hint,
  type Puzzle,
  reply,
  revealStep,
  type Solving,
  startSolving,
  type TryResult,
  tryMove,
} from './puzzle';

export type Phase = 'setup' | 'loading' | 'error' | 'intro' | 'solve' | 'reply' | 'done';
export type Note = 'watch' | 'find' | 'right' | 'goOn' | 'wrong' | 'hint1' | 'hint2' | 'done' | 'shown';

export interface PuzzlePrefs {
  difficulty: Difficulty;
  theme: string;
}

export interface PuzzlesState {
  prefs: PuzzlePrefs;
  phase: Phase;
  daily: boolean;
  puzzle: Puzzle | null;
  s: Solving | null;
  note: Note;
  last: { sq: string; result: TryResult; at: number } | null;
  setPrefs(p: Partial<PuzzlePrefs>): void;
  next(daily?: boolean): Promise<void>;
  move(uci: string): void;
  askHint(): void;
  showSolution(): void;
  leave(): void;
}

const PREFS = 'sevenchess.puzzles';
type Saved = PuzzlePrefs & { seen: string[] };
const load = (): Saved => {
  const d: Saved = { difficulty: 'easiest', theme: '', seen: [] };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<Saved>) };
  } catch {
    return d;
  }
};
let saved = load();
const save = () => {
  try {
    localStorage.setItem(PREFS, JSON.stringify(saved));
  } catch {
    /* ignore */
  }
};

export const OPPONENT_DELAY_MS = 700;

/** A puzzle fetched in advance for these settings. */
let prefetched: { key: string; p: Promise<Puzzle> } | null = null;
const keyOf = (q: Query) => `${q.difficulty}|${q.theme ?? ''}`;
const prefetch = (q: Query) => {
  const p = fetchPuzzle(q);
  prefetched = { key: keyOf(q), p };
  p.catch(() => {
    if (prefetched?.p === p) prefetched = null;
  });
};

/** Puzzle token: timers and loads of an older puzzle are ignored. */
let token = 0;

export const usePuzzles = create<PuzzlesState>((set, get) => {
  const later = (fn: () => void, ms: number) => {
    const my = token;
    window.setTimeout(() => {
      if (my === token) fn();
    }, ms);
  };

  const record = (p: Puzzle, s: Solving) => {
    window.setTimeout(() => sound.play(s.solved && clean(s) ? 'win' : 'end'), 250);
    void useProgress.getState().service?.record('puzzle.attempted', {
      puzzleId: p.id,
      rating: p.rating,
      themes: p.themes,
      solved: s.solved,
      clean: clean(s),
    });
  };

  const opponent = () => {
    later(() => {
      const { puzzle, s } = get();
      if (!puzzle || !s) return;
      set({ s: reply(puzzle, s), phase: 'solve', note: 'goOn' });
    }, OPPONENT_DELAY_MS);
  };

  return {
    prefs: { difficulty: saved.difficulty, theme: saved.theme },
    phase: 'setup',
    daily: false,
    puzzle: null,
    s: null,
    note: 'watch',
    last: null,
    setPrefs(p) {
      const prefs = { ...get().prefs, ...p };
      saved = { ...saved, ...prefs };
      save();
      set({ prefs });
    },
    async next(daily = false) {
      const my = ++token;
      set({ phase: 'loading', daily, puzzle: null, s: null, last: null });
      const q: Query = daily
        ? { daily: true }
        : { difficulty: get().prefs.difficulty, theme: get().prefs.theme };
      const take = () => {
        if (!daily && prefetched?.key === keyOf(q)) {
          const p = prefetched.p;
          prefetched = null;
          return p;
        }
        return fetchPuzzle(q);
      };
      try {
        let p = await take();
        if (!daily && saved.seen.includes(p.id)) p = await fetchPuzzle(q); // one retry for a puzzle seen before
        if (my !== token) return;
        saved = { ...saved, seen: [...saved.seen, p.id].slice(-300) };
        save();
        set({ puzzle: p, s: startSolving(p), phase: 'intro', note: 'watch' });
        later(() => set({ phase: 'solve', note: 'find' }), OPPONENT_DELAY_MS);
        if (!daily) prefetch(q);
      } catch {
        if (my === token) set({ phase: 'error' });
      }
    },
    move(uci) {
      const { puzzle, s, phase } = get();
      if (!puzzle || !s || phase !== 'solve') return;
      const r = tryMove(puzzle, s, uci);
      if (r.result === 'ignored') return;
      set({ s: r.s, last: { sq: uci.slice(2, 4), result: r.result, at: Date.now() } });
      if (r.result === 'wrong') {
        sound.play('error');
        return set({ note: 'wrong' });
      }
      if (r.s.done) {
        set({ phase: 'done', note: 'done' });
        record(puzzle, r.s);
        return;
      }
      set({ phase: 'reply', note: 'right' });
      opponent();
    },
    askHint() {
      const { puzzle, s, phase } = get();
      if (!puzzle || !s || phase !== 'solve') return;
      const h = hint(puzzle, s);
      set({ s: h, note: h.hintLevel === 2 ? 'hint2' : 'hint1' });
    },
    showSolution() {
      const { puzzle, s, phase } = get();
      if (!puzzle || !s || phase !== 'solve') return;
      set({ phase: 'reply' });
      const step = () => {
        const cur = get();
        if (!cur.puzzle || !cur.s) return;
        const n = revealStep(cur.puzzle, cur.s);
        set({ s: n });
        if (n.done) {
          set({ phase: 'done', note: 'shown' });
          record(cur.puzzle, n);
        } else later(step, 750);
      };
      step();
    },
    leave() {
      token++;
      set({ phase: 'setup', puzzle: null, s: null, last: null });
    },
  };
});
