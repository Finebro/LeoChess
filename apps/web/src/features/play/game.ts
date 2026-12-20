import type { Square } from '@sevenchess/board';
import { type Color, gameStatus, type MoveLabel, START_FEN } from '@sevenchess/core';
import { type BotLevel, type PlyReview, reviewMoves, terminalScore } from '@sevenchess/engine';
import { Chess, type Move } from 'chess.js';
import { create } from 'zustand';
import { analyzer, bot, useContent, useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import { type Clock, flagged, flagResult, left, type Minutes, newClock, switchTo } from './clock';

export type SidePref = Color | 'random';
export type Result = '1-0' | '0-1' | '1/2-1/2';

export interface PlayState {
  level: BotLevel;
  sidePref: SidePref;
  /** Minutes per side for new games; 0 — no clock. */
  minutes: Minutes;
  /** A game in progress or finished; null — the setup screen. */
  game: {
    side: Color;
    level: BotLevel;
    fens: string[];
    ucis: string[];
    sans: string[];
    result: Result | null;
    /** Take-backs or hints make the game unrated. */
    rated: boolean;
    clock: Clock | null;
    /** Why the game ended, when it is not plain from the position. */
    reason?: 'time' | 'resign';
  } | null;
  selected: Square | null;
  /** A pawn move to the last rank waits for the learner to choose the piece. */
  promo: { from: Square; to: Square } | null;
  thinking: boolean;
  /** The game is on hold (the learner left the full-screen game): no clock, no moves, the bot waits. */
  paused: boolean;
  hint: [Square, Square] | null;
  review: (PlyReview | null)[];
  setLevel(l: BotLevel): void;
  setSide(s: SidePref): void;
  setMinutes(m: Minutes): void;
  /** Checks the clock (called every 100 ms while a game with a clock is on). */
  tick(): void;
  start(): void;
  tap(sq: Square): void;
  drop(from: Square, to: Square): void;
  /** The chosen promotion piece; null cancels the move. */
  promote(piece: 'q' | 'r' | 'b' | 'n' | null): void;
  resign(): void;
  undo(): void;
  askHint(): Promise<void>;
  /** Puts the game on hold: the clock stops, the bot stops thinking. */
  pause(): void;
  /** Goes on with a paused game: the clock of the side to move runs again, the bot moves if it is its turn. */
  resume(): void;
  leave(): void;
}

const uciOf = (m: Pick<Move, 'from' | 'to' | 'promotion'>) => m.from + m.to + (m.promotion ?? '');

/** Legal moves from a square in the current position (uci). */
export function movesFrom(fen: string, sq: Square): Move[] {
  try {
    return new Chess(fen).moves({ square: sq, verbose: true });
  } catch {
    return [];
  }
}

const PREFS = 'sevenchess.play';
const prefs = (() => {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? '{}') as {
      level?: BotLevel;
      sidePref?: SidePref;
      minutes?: Minutes;
    };
  } catch {
    return {};
  }
})();

/** Game token: a reply of the bot to an old game (after «new game» or take-back) is ignored. */
let token = 0;

export const usePlay = create<PlayState>((set, get) => {
  const savePrefs = () => {
    try {
      localStorage.setItem(
        PREFS,
        JSON.stringify({ level: get().level, sidePref: get().sidePref, minutes: get().minutes }),
      );
    } catch {
      /* ignore */
    }
  };

  const current = () => {
    const g = get().game;
    return g ? (g.fens.at(-1) as string) : START_FEN;
  };

  /** Plays a uci move for whoever is to move; returns false if illegal. */
  const apply = (uci: string): boolean => {
    const g = get().game;
    if (!g || g.result) return false;
    const chess = new Chess();
    for (const u of g.ucis) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    let m: Move;
    try {
      m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
    } catch {
      return false;
    }
    const st = gameStatus(chess);
    const now = performance.now();
    set({
      game: {
        ...g,
        clock: g.clock ? switchTo(g.clock, st.over ? null : (chess.turn() as Color), now) : null,
        fens: [...g.fens, chess.fen()],
        ucis: [...g.ucis, uciOf(m)],
        sans: [...g.sans, m.san],
        result: st.over ? st.result : null,
      },
      selected: null,
      hint: null,
    });
    analyse();
    if (st.over) finish();
    return true;
  };

  /** Scores every position in the background; labels appear as the scores arrive. */
  const analyse = () => {
    const g = get().game;
    if (!g) return;
    for (const f of g.fens) if (!terminalScore(f) && !analyzer.get(f)?.full) analyzer.request(f);
    refreshReview();
  };

  const refreshReview = () => {
    const g = get().game;
    if (!g) return;
    const book = useContent.getState().book;
    const evals = g.fens.map((f) => {
      const end = terminalScore(f);
      if (end) return { score: end, pv: [] };
      const e = analyzer.get(f);
      return e && (e.full || e.depth >= analyzer.deepDepth()) ? e : undefined;
    });
    set({ review: reviewMoves(g.fens, g.ucis, evals, book ? (f, u) => book.has(f, u) : undefined).plies });
  };
  analyzer.subscribe((_fen, final) => {
    if (final) refreshReview();
  });

  const botTurn = async () => {
    const g = get().game;
    if (!g || g.result) return;
    const fen = current();
    if (fen.split(' ')[1] === g.side) return;
    const my = ++token;
    set({ thinking: true });
    const book = useContent.getState().book;
    const fromBook = g.fens[0] === START_FEN && g.level <= 8 ? book?.moves(fen) : undefined;
    // In the opening the computer plays theory (a random book move), like the old version's «computer's opening».
    const uci = fromBook?.length
      ? (fromBook[Math.floor(Math.random() * Math.min(3, fromBook.length))] as string)
      : await bot.move(
          fen,
          g.level,
          g.clock ? left(g.clock, g.side === 'w' ? 'b' : 'w', performance.now()) / 30 : undefined,
        );
    if (my !== token) return;
    set({ thinking: false });
    if (uci) apply(uci);
  };

  const finish = () => {
    const g = get().game;
    const svc = useProgress.getState().service;
    if (!g?.result) return;
    const won = g.result === (g.side === 'w' ? '1-0' : '0-1');
    window.setTimeout(() => sound.play(won ? 'win' : 'end'), 300);
    if (!svc) return;
    // Labels of the learner's own moves; accuracy if the review is complete enough.
    const mine = get().review.filter((r): r is PlyReview => !!r && r.mover === g.side);
    const labels: Partial<Record<MoveLabel, number>> = {};
    for (const r of mine) labels[r.label] = (labels[r.label] ?? 0) + 1;
    const accuracy = mine.length
      ? Math.round(mine.reduce((a, r) => a + r.accuracy, 0) / mine.length)
      : undefined;
    void svc.record('game.finished', {
      level: g.level,
      side: g.side,
      result: g.result,
      plies: g.ucis.length,
      rated: g.rated,
      labels,
      ...(accuracy !== undefined ? { accuracy } : {}),
    });
  };

  return {
    level: prefs.level ?? 2,
    sidePref: prefs.sidePref ?? 'w',
    minutes: prefs.minutes ?? 0,
    game: null,
    selected: null,
    promo: null,
    thinking: false,
    paused: false,
    hint: null,
    review: [],
    setLevel(level) {
      set({ level });
      savePrefs();
    },
    setSide(sidePref) {
      set({ sidePref });
      savePrefs();
    },
    setMinutes(minutes) {
      set({ minutes });
      savePrefs();
    },
    tick() {
      const g = get().game;
      if (!g || g.result || !g.clock || get().paused) return;
      const side = flagged(g.clock, performance.now());
      if (!side) return;
      token++;
      bot.cancel();
      set({
        game: {
          ...g,
          clock: { ...switchTo(g.clock, null, performance.now()), [side]: 0 },
          result: flagResult(g.fens.at(-1) as string, side),
          reason: 'time',
        },
        thinking: false,
        selected: null,
        promo: null,
      });
      finish();
    },
    start() {
      token++;
      bot.cancel();
      const pref = get().sidePref;
      const side: Color = pref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : pref;
      set({
        game: {
          side,
          level: get().level,
          fens: [START_FEN],
          ucis: [],
          sans: [],
          result: null,
          rated: true,
          clock: get().minutes ? newClock(get().minutes, performance.now()) : null,
        },
        selected: null,
        promo: null,
        thinking: false,
        paused: false,
        hint: null,
        review: [],
      });
      analyse();
      void botTurn();
    },
    tap(sq) {
      const g = get().game;
      if (!g || g.result || get().thinking || get().paused) return;
      const fen = current();
      if (fen.split(' ')[1] !== g.side) return;
      const sel = get().selected;
      if (sel && sel !== sq) {
        const m = movesFrom(fen, sel).find((x) => x.to === sq);
        if (m) {
          if (m.promotion) {
            set({ promo: { from: sel, to: sq } });
            return;
          }
          if (apply(uciOf(m))) void botTurn();
          return;
        }
      }
      const own = movesFrom(fen, sq).length > 0;
      set({ selected: own && sel !== sq ? sq : null });
    },
    drop(from, to) {
      set({ selected: from });
      get().tap(to);
    },
    promote(piece) {
      const pr = get().promo;
      set({ promo: null, selected: null });
      const g = get().game;
      if (!pr || !piece || !g || g.result || get().thinking) return;
      if (apply(pr.from + pr.to + piece)) void botTurn();
    },
    resign() {
      const g = get().game;
      if (!g || g.result) return;
      token++;
      bot.cancel();
      set({
        game: {
          ...g,
          result: g.side === 'w' ? '0-1' : '1-0',
          reason: 'resign',
          clock: g.clock ? switchTo(g.clock, null, performance.now()) : null,
        },
        thinking: false,
      });
      finish();
    },
    undo() {
      const g = get().game;
      if (!g || g.result || g.ucis.length === 0) return;
      token++;
      bot.cancel();
      // Back to the learner's last turn.
      let n = g.ucis.length - 1;
      if (n > 0 && ((g.fens[n] as string).split(' ')[1] as Color) !== g.side) n--;
      set({
        game: {
          ...g,
          fens: g.fens.slice(0, n + 1),
          ucis: g.ucis.slice(0, n),
          sans: g.sans.slice(0, n),
          rated: false,
          clock: g.clock
            ? switchTo(g.clock, (g.fens[n] as string).split(' ')[1] as Color, performance.now())
            : null,
        },
        selected: null,
        promo: null,
        thinking: false,
        hint: null,
      });
      refreshReview();
      void botTurn();
    },
    async askHint() {
      const g = get().game;
      if (!g || g.result || get().thinking) return;
      const fen = current();
      set({ game: { ...g, rated: false } });
      const u = await bot.best(fen);
      if (u && current() === fen) set({ hint: [u.slice(0, 2) as Square, u.slice(2, 4) as Square] });
    },
    pause() {
      const g = get().game;
      if (!g || g.result || get().paused) return;
      token++;
      bot.cancel();
      set({
        game: { ...g, clock: g.clock ? switchTo(g.clock, null, performance.now()) : null },
        paused: true,
        thinking: false,
        selected: null,
        promo: null,
      });
    },
    resume() {
      const g = get().game;
      if (!g || !get().paused) return;
      const toMove = (current().split(' ')[1] === 'b' ? 'b' : 'w') as Color;
      set({
        game: { ...g, clock: g.clock && !g.result ? switchTo(g.clock, toMove, performance.now()) : g.clock },
        paused: false,
      });
      void botTurn();
    },
    leave() {
      token++;
      bot.cancel();
      set({
        game: null,
        thinking: false,
        paused: false,
        selected: null,
        promo: null,
        hint: null,
        review: [],
      });
    },
  };
});
