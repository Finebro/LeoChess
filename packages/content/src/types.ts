import type { Color } from '@sevenchess/core';

/**
 * Learning content as the Python compiler (`scripts/build_data.py`) writes it to `build/data.json`.
 * Every move there is already checked with python-chess; here the shape is checked and typed.
 */

/** Middlegame continuation of a line: tasks for the learner and the opponent's answers. */
export interface Middlegame {
  side: Color;
  goal: string;
  /** Side to move and move number at the first position of the middlegame. */
  t0: Color;
  n0: number;
  /** true when the middlegame starts from its own position rather than the end of the line. */
  custom: boolean;
  fen: string[];
  uci: string[];
  san: string[];
  /** 't' — learner's task, 'o' — opponent's answer, 'a' — learner's move played automatically. */
  kind: ('t' | 'o' | 'a')[];
  q: string[];
  why: string[];
  /** Accepted alternatives (uci) for each task. */
  alts: string[][];
}

/** An author's variation shown instead of the move at a ply. */
export interface StudyVariation {
  /** First move of the variation (uci). */
  u: string;
  /** Mark of that move: '', '?', '!', '?!'… */
  m: string;
  /** Text with moves in ⟨…⟩. */
  t: string;
}

/** Variation tree node: [uci, comment, ...children]. */
export type StudyTree = [string, string, ...StudyTree[]];

export interface Study {
  num: number;
  author: string;
  year: string;
  goal: 'win' | 'draw';
  about: string;
  vars: Record<string, StudyVariation[]>;
  alt: [number, StudyTree][];
}

export interface Line {
  id: string;
  name: string;
  /** The side the learner plays. */
  side: Color;
  plan: { w: string; b: string };
  /** SAN with marks ('Bxf7?'), one per ply. */
  san: string[];
  uci: string[];
  /** Piece placement before the first move and after every ply (san.length + 1 items). */
  fen: string[];
  /** Comment after a ply (key — ply number from 1). */
  com: Record<string, string>;
  mg?: Middlegame;
  /** Full start FEN when the line does not start from the initial position (studies). */
  fen0?: string;
  st?: Study;
}

export interface Section {
  id: string;
  name: string;
  /** ECO range or years. */
  eco: string;
  intro: string;
  lines: Line[];
}

export type Library = Section[];
