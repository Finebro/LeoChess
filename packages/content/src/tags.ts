import type { Library, Line, Section } from './types';

/** What a line is for the learner. */
export type LineKind = 'opening' | 'game' | 'study';

/**
 * Section → kind. The compiler does not write a kind yet, so it is kept here;
 * an unknown section is an opening section (new openings need no change).
 */
const SECTION_KIND: Record<string, LineKind> = {
  morphy: 'game',
  minis: 'game',
  studies: 'study',
};

export const sectionKind = (s: Pick<Section, 'id'>): LineKind => SECTION_KIND[s.id] ?? 'opening';

/** SAN without marks: 'Bxf7?!' → 'Bxf7'. */
export const bareSan = (san: string): string => san.replace(/[!?]+$/, '');

/** Mark of a move ('?', '??', '?!', '!', '!!', '!?') or ''. */
export const markOf = (san: string): string => san.slice(bareSan(san).length);

/** A move the line itself calls a mistake: the book does not play it, and it is never «book». */
export const isDubious = (san: string): boolean => markOf(san).startsWith('?');

export interface LineTags {
  kind: LineKind;
  /** First move of White from the initial position ('e4', 'd4'…); null for a line from its own position. */
  firstMove: string | null;
  plies: number;
  hasMiddlegame: boolean;
}

export const lineTags = (section: Pick<Section, 'id'>, line: Line): LineTags => ({
  kind: sectionKind(section),
  firstMove: line.fen0 || !line.san[0] ? null : bareSan(line.san[0]),
  plies: line.san.length,
  hasMiddlegame: !!line.mg,
});

export interface LineRef {
  section: Section;
  line: Line;
  tags: LineTags;
}

/** Every line of the library with its section and tags, in library order. */
export const allLines = (lib: Library): LineRef[] =>
  lib.flatMap((section) => section.lines.map((line) => ({ section, line, tags: lineTags(section, line) })));

/** Line by id, or undefined. */
export const findLine = (lib: Library, id: string): LineRef | undefined =>
  allLines(lib).find((r) => r.line.id === id);
