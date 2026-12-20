import { bareSan, type Line, type Middlegame, type Section } from '@sevenchess/content';
import { type Color, START_FEN, ucisToSan } from '@sevenchess/core';
import type { Scene } from './context';

/** Scene builders: each board screen turns its state into what Claude is told (pure, so they are easy to test). */

const sideGen = (c: Color) => (c === 'w' ? 'білих' : 'чорних');
const sideIns = (c: Color) => (c === 'w' ? 'білими' : 'чорними');

/** Viewing a line or a study's solution, training a line, or solving a study. */
export function lineScene(o: {
  section: Section;
  line: Line;
  ply: number;
  fen: string;
  mode: 'view' | 'train';
  /** The learner is to move now (training or solving). */
  myTurn?: boolean;
}): Scene {
  const { section, line, ply, fen } = o;
  const start = line.fen0 ?? START_FEN;
  const sans = line.san.slice(0, ply).map(bareSan);
  const extra: string[] = [];
  let label = line.name;
  let mode: string;
  if (line.st) {
    const st = line.st;
    label = `Етюд №${st.num} · ${st.author}`;
    mode = `Етюд №${st.num} (${st.author}${st.year ? `, ${st.year}` : ''}, збірка Тіммана): ${
      st.goal === 'win' ? 'білі починають і виграють' : 'білі починають і роблять нічию'
    }. ${o.mode === 'train' ? 'Учень розв’язує етюд.' : 'Учень дивиться розв’язок автора.'}`;
    if (st.about) extra.push(`Вступ автора: ${st.about}`);
  } else {
    mode = `${
      o.mode === 'train'
        ? `Тренування: учень відтворює лінію за ${sideGen(line.side)} з пам’яті`
        : 'Перегляд лінії'
    } — розділ «${section.name}», лінія «${line.name}»`;
    const plan = line.plan[line.side] || line.plan.w;
    if (plan) extra.push(`План із тренажера: ${plan}`);
  }
  const com = ply > 0 ? line.com[String(ply)] : undefined;
  if (com) extra.push(`Коментар тренажера до останнього ходу (${line.san[ply - 1]}): ${com}`);
  const solving = o.mode === 'train' && !!o.myTurn && ply < line.uci.length;
  return {
    label,
    mode,
    fen,
    start,
    sans,
    extra,
    solving,
    ...(solving ? { secret: bareSan(line.san[ply] as string) } : {}),
    quick: solving ? 'solve' : 'view',
  };
}

/** The middlegame after a line. */
export function mgScene(o: {
  section: Section;
  line: Line;
  mg: Middlegame;
  ply: number;
  fen: string;
  myTurn: boolean;
}): Scene {
  const { section, line, mg, ply, fen } = o;
  const extra: string[] = [];
  const solving = o.myTurn && ply < mg.uci.length;
  const q = mg.q[ply];
  if (solving && q) extra.push(`Питання завдання: ${q}`);
  const before = mg.custom ? '' : `${line.san.map(bareSan).join(' ')} | далі мітельшпіль: `;
  extra.unshift(`Ходи до цього: ${before}${mg.san.slice(0, ply).join(' ')}`);
  return {
    label: `Мітельшпіль · ${line.name}`,
    mode: `Мітельшпіль після лінії «${line.name}» (розділ «${section.name}»): учень грає за ${sideGen(mg.side)}, мета — ${mg.goal}`,
    fen,
    extra,
    solving,
    ...(solving ? { secret: mg.san[ply] as string } : {}),
    quick: solving ? 'solve' : 'view',
  };
}

/** Free analysis of a line. */
export function analysisScene(o: {
  section: Section;
  line: Line;
  start: string;
  sans: string[];
  fen: string;
}): Scene {
  return {
    label: `Аналіз · ${o.line.name}`,
    mode: `Аналіз: учень сам пробує ходи й варіанти (розділ «${o.section.name}», лінія «${o.line.name}»)`,
    fen: o.fen,
    start: o.start,
    sans: o.sans,
    quick: 'view',
  };
}

/** A game against the computer. */
export function playScene(o: {
  levelName: string;
  level: number;
  rating: number | null;
  side: Color;
  start: string;
  ucis: string[];
  fen: string;
  over: boolean;
}): Scene {
  return {
    label: `Гра з комп’ютером · рівень ${o.level}`,
    mode: `Гра з комп’ютером: рівень ${o.level} «${o.levelName}»${o.rating ? ` (~${o.rating})` : ' (повна сила Stockfish)'}, учень грає ${sideIns(o.side)}${
      o.over ? '; партію закінчено' : ''
    }`,
    fen: o.fen,
    start: o.start,
    sans: ucisToSan(o.start, o.ucis),
    solving: !o.over,
    quick: o.over ? 'view' : 'play',
  };
}

/** A Lichess puzzle. */
export function puzzleScene(o: {
  rating: number;
  themes: string[];
  side: Color;
  /** Position before the opponent's move that sets the puzzle, and the moves since. */
  start: string;
  ucis: string[];
  fen: string;
  /** The rest of the solution from here, when it is the learner's turn. */
  rest: string[] | null;
  done: boolean;
  failed: boolean;
}): Scene {
  const extra: string[] = [];
  if (o.done) extra.push(`Задачу вже розв’язано${o.failed ? ' (з помилками)' : ''}.`);
  const rest = o.rest?.length ? ucisToSan(o.fen, o.rest) : [];
  const solving = !o.done && rest.length > 0;
  return {
    label: `Задача · рейтинг ${o.rating}`,
    mode: `Задача Lichess (рейтинг ${o.rating}${o.themes.length ? `, теми: ${o.themes.join(', ')}` : ''}): учень грає ${sideIns(
      o.side,
    )}, шукає найкраще продовження`,
    fen: o.fen,
    start: o.start,
    sans: ucisToSan(o.start, o.ucis),
    extra,
    solving,
    ...(solving
      ? { secret: rest[0] + (rest.length > 1 ? ` (увесь розв’язок: ${rest.join(' ')})` : '') }
      : {}),
    quick: solving ? 'solve' : 'view',
  };
}
