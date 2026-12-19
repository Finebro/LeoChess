import { scoreFor } from '@sevenchess/core';
import { countUntil, type TaskProgress, type TaskRegistry, type TaskType } from './registry';

// Small typed readers for task parameters coming from content data.
const str = (p: Record<string, unknown>, k: string): string => {
  const v = p[k];
  if (typeof v !== 'string' || !v) throw new Error(`task parameter «${k}» must be a non-empty string`);
  return v;
};
const num = (p: Record<string, unknown>, k: string, def?: number): number => {
  const v = p[k] ?? def;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0)
    throw new Error(`task parameter «${k}» must be a number ≥ 0`);
  return v;
};
const optStr = (p: Record<string, unknown>, k: string): string | undefined =>
  p[k] === undefined ? undefined : str(p, k);
const strList = (p: Record<string, unknown>, k: string): string[] => {
  const v = p[k];
  if (!Array.isArray(v) || !v.length || v.some((x) => typeof x !== 'string'))
    throw new Error(`task parameter «${k}» must be a list of ids`);
  return v as string[];
};

/** Train one opening line (or library game) `times` times with at most `maxMistakes` mistakes. */
export const lineTask: TaskType<{ lineId: string; maxMistakes: number; times: number }> = {
  type: 'line',
  parse: (p) => ({
    lineId: str(p, 'lineId'),
    maxMistakes: num(p, 'maxMistakes', 0),
    times: num(p, 'times', 1),
  }),
  evaluate: (p, ev) =>
    countUntil(
      ev,
      p.times,
      (e) =>
        e.type === 'line.trained' && e.payload.lineId === p.lineId && e.payload.mistakes <= p.maxMistakes,
    ),
};

/** Train every line of a list, each at least once with at most `maxMistakes` mistakes. */
export const linesTask: TaskType<{ lineIds: string[]; maxMistakes: number }> = {
  type: 'lines',
  parse: (p) => ({ lineIds: strList(p, 'lineIds'), maxMistakes: num(p, 'maxMistakes', 0) }),
  evaluate: (p, ev): TaskProgress => {
    const left = new Set(p.lineIds);
    for (const e of ev) {
      if (
        e.type === 'line.trained' &&
        e.payload.mistakes <= p.maxMistakes &&
        left.delete(e.payload.lineId) &&
        !left.size
      )
        return { done: p.lineIds.length, total: p.lineIds.length, completedAt: e.at, completedBy: e.id };
    }
    return { done: p.lineIds.length - left.size, total: p.lineIds.length };
  },
};

/** Solve `count` puzzles, optionally of one theme (Lichess theme names, e.g. «mateIn2»). */
export const puzzlesTask: TaskType<{ count: number; theme?: string }> = {
  type: 'puzzles',
  parse: (p) => {
    const theme = optStr(p, 'theme');
    return theme ? { count: num(p, 'count'), theme } : { count: num(p, 'count') };
  },
  evaluate: (p, ev) =>
    countUntil(
      ev,
      p.count,
      (e) =>
        e.type === 'puzzle.attempted' && e.payload.solved && (!p.theme || e.payload.themes.includes(p.theme)),
    ),
};

/** Score at least `minScore` in «Find the square», `times` rounds. */
export const coordsTask: TaskType<{ minScore: number; mode?: 'time' | 'calm'; times: number }> = {
  type: 'coords',
  parse: (p) => {
    const mode = optStr(p, 'mode');
    if (mode !== undefined && mode !== 'time' && mode !== 'calm')
      throw new Error('task parameter «mode» must be time or calm');
    const base = { minScore: num(p, 'minScore'), times: num(p, 'times', 1) };
    return mode ? { ...base, mode } : base;
  },
  evaluate: (p, ev) =>
    countUntil(
      ev,
      p.times,
      (e) =>
        e.type === 'coords.played' && e.payload.score >= p.minScore && (!p.mode || e.payload.mode === p.mode),
    ),
};

/** Beat (or at least draw with) the computer at a level or higher, `count` times. */
export const gameTask: TaskType<{ minLevel: number; count: number; atLeast: 'win' | 'draw' }> = {
  type: 'game',
  parse: (p) => {
    const atLeast = optStr(p, 'atLeast') ?? 'win';
    if (atLeast !== 'win' && atLeast !== 'draw')
      throw new Error('task parameter «atLeast» must be win or draw');
    return { minLevel: num(p, 'minLevel'), count: num(p, 'count', 1), atLeast };
  },
  evaluate: (p, ev) =>
    countUntil(ev, p.count, (e) => {
      if (e.type !== 'game.finished' || e.payload.level < p.minLevel) return false;
      const s = scoreFor(e.payload.result, e.payload.side);
      return p.atLeast === 'win' ? s === 1 : s >= 0.5;
    }),
};

/** Go through a lesson. */
export const lessonTask: TaskType<{ lessonId: string }> = {
  type: 'lesson',
  parse: (p) => ({ lessonId: str(p, 'lessonId') }),
  evaluate: (p, ev) =>
    countUntil(ev, 1, (e) => e.type === 'lesson.done' && e.payload.lessonId === p.lessonId),
};

/** Finish a line's middlegame tasks. */
export const middlegameTask: TaskType<{ lineId: string; maxMistakes: number }> = {
  type: 'middlegame',
  parse: (p) => ({ lineId: str(p, 'lineId'), maxMistakes: num(p, 'maxMistakes', 99) }),
  evaluate: (p, ev) =>
    countUntil(
      ev,
      1,
      (e) =>
        e.type === 'middlegame.done' && e.payload.lineId === p.lineId && e.payload.mistakes <= p.maxMistakes,
    ),
};

/** Solve `count` studies (any), or one particular study. */
export const studyTask: TaskType<{ count: number; studyId?: string }> = {
  type: 'study',
  parse: (p) => {
    const studyId = optStr(p, 'studyId');
    return studyId ? { count: 1, studyId } : { count: num(p, 'count', 1) };
  },
  evaluate: (p, ev) =>
    countUntil(
      ev,
      p.count,
      (e) => e.type === 'study.solved' && (!p.studyId || e.payload.studyId === p.studyId),
    ),
};

/** Registers every built-in task type (a new type is one more `.register(...)` here). */
export const registerBuiltinTasks = (r: TaskRegistry): TaskRegistry =>
  r
    .register(lineTask)
    .register(linesTask)
    .register(puzzlesTask)
    .register(coordsTask)
    .register(gameTask)
    .register(lessonTask)
    .register(middlegameTask)
    .register(studyTask);
