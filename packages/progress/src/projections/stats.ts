import { MOVE_LABELS, type MoveLabel, scoreFor } from '@sevenchess/core';
import type { Projection } from './projection';

export interface RunStats {
  runs: number;
  /** Fewest mistakes in one run. */
  best: number;
  /** Runs without a mistake. */
  clean: number;
  last: number;
}

export interface Stats {
  lines: Record<string, RunStats>;
  middlegames: Record<string, RunStats>;
  studies: Record<string, RunStats>;
  puzzles: {
    attempted: number;
    solved: number;
    clean: number;
    /** Clean puzzles in a row now, and the longest such run. */
    streak: number;
    bestStreak: number;
    byTheme: Record<string, { attempted: number; solved: number }>;
  };
  games: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    byLevel: Record<number, { won: number; drawn: number; lost: number }>;
    labels: Record<MoveLabel, number>;
  };
  coords: {
    rounds: number;
    best: { time: number; calm: number };
    /** Records by «mode|side»: most squares in 30 s («time|w»), or the fastest calm round in ms («calm|b»). */
    records: Record<string, number>;
  };
  lessons: Record<string, number>;
  /** Days with any activity, as YYYY-MM-DD in the learner's time zone, ascending. */
  days: string[];
}

/** Local calendar day of a timestamp (the learner's own time zone). */
export const localDay = (at: number): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const run = (prev: RunStats | undefined, mistakes: number, at: number): RunStats => ({
  runs: (prev?.runs ?? 0) + 1,
  best: Math.min(prev?.best ?? Number.POSITIVE_INFINITY, mistakes),
  clean: (prev?.clean ?? 0) + (mistakes === 0 ? 1 : 0),
  last: at,
});

const LEARNING = new Set([
  'line.trained',
  'middlegame.done',
  'study.solved',
  'puzzle.attempted',
  'game.finished',
  'coords.played',
  'lesson.done',
]);

export function statsProjection(dayOf: (at: number) => string = localDay): Projection<Stats> {
  return {
    init: () => ({
      lines: {},
      middlegames: {},
      studies: {},
      puzzles: { attempted: 0, solved: 0, clean: 0, streak: 0, bestStreak: 0, byTheme: {} },
      games: {
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        byLevel: {},
        labels: Object.fromEntries(MOVE_LABELS.map((l) => [l, 0])) as Record<MoveLabel, number>,
      },
      coords: { rounds: 0, best: { time: 0, calm: 0 }, records: {} },
      lessons: {},
      days: [],
    }),
    apply(s, e) {
      if (LEARNING.has(e.type)) {
        const d = dayOf(e.at);
        if (s.days[s.days.length - 1] !== d && !s.days.includes(d)) {
          s.days.push(d);
          s.days.sort();
        }
      }
      switch (e.type) {
        case 'line.trained':
          s.lines[e.payload.lineId] = run(s.lines[e.payload.lineId], e.payload.mistakes, e.at);
          break;
        case 'middlegame.done':
          s.middlegames[e.payload.lineId] = run(s.middlegames[e.payload.lineId], e.payload.mistakes, e.at);
          break;
        case 'study.solved':
          s.studies[e.payload.studyId] = run(s.studies[e.payload.studyId], e.payload.mistakes, e.at);
          break;
        case 'puzzle.attempted': {
          const p = s.puzzles;
          p.attempted++;
          if (e.payload.solved) p.solved++;
          if (e.payload.clean) p.clean++;
          p.streak = e.payload.clean ? p.streak + 1 : 0;
          p.bestStreak = Math.max(p.bestStreak, p.streak);
          for (const t of e.payload.themes) {
            const th = p.byTheme[t] ?? { attempted: 0, solved: 0 };
            p.byTheme[t] = th;
            th.attempted++;
            if (e.payload.solved) th.solved++;
          }
          break;
        }
        case 'game.finished': {
          const g = s.games;
          const sc = scoreFor(e.payload.result, e.payload.side);
          const lv = g.byLevel[e.payload.level] ?? { won: 0, drawn: 0, lost: 0 };
          g.byLevel[e.payload.level] = lv;
          g.played++;
          const key = sc === 1 ? 'won' : sc === 0.5 ? 'drawn' : 'lost';
          g[key]++;
          lv[key]++;
          for (const [k, n] of Object.entries(e.payload.labels ?? {})) g.labels[k as MoveLabel] += n ?? 0;
          break;
        }
        case 'coords.played': {
          s.coords.rounds++;
          const b = s.coords.best;
          b[e.payload.mode] = Math.max(b[e.payload.mode], e.payload.score);
          const { mode, side, ms, score } = e.payload;
          if (side) {
            const k = `${mode}|${side}`;
            const old = s.coords.records[k];
            if (mode === 'time' && score > 0 && (old === undefined || score > old))
              s.coords.records[k] = score;
            if (mode === 'calm' && ms && (old === undefined || ms < old)) s.coords.records[k] = ms;
          }
          break;
        }
        case 'lesson.done':
          s.lessons[e.payload.lessonId] = (s.lessons[e.payload.lessonId] ?? 0) + 1;
          break;
      }
      return s;
    },
  };
}

/** Days in a row with activity, ending today or yesterday (a streak survives until the day is over). */
export function currentStreak(days: readonly string[], today: string): number {
  const set = new Set(days);
  const step = (d: string, by: number) => {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() + by);
    return t.toISOString().slice(0, 10);
  };
  let d = set.has(today) ? today : step(today, -1);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = step(d, -1);
  }
  return n;
}
