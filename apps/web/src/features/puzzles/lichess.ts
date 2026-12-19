import { fromLichess, type LichessPuzzle, type Puzzle } from './puzzle';

/**
 * Puzzles from the Lichess database (CC0), the one part of the app that needs the internet. No account; CORS
 * is allowed. Difficulty is relative to 1500 for anonymous users; `angle` is a theme. Requests go one at a time.
 */
export const DIFFICULTIES = ['easiest', 'easier', 'normal', 'harder', 'hardest'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Measured ratings of what each difficulty brings (for the hint under the button). */
export const DIFFICULTY_RANGE: Record<Difficulty, string> = {
  easiest: '≈700–1000',
  easier: '≈1200–1300',
  normal: '≈1300–1550',
  harder: '≈1550–1700',
  hardest: '≈1900–2200',
};

export const THEMES = [
  '',
  'mateIn1',
  'mateIn2',
  'fork',
  'pin',
  'hangingPiece',
  'backRankMate',
  'endgame',
  'opening',
] as const;

export interface Query {
  daily?: boolean;
  difficulty?: Difficulty;
  theme?: string;
}

export function puzzleUrl(q: Query): string {
  if (q.daily) return 'https://lichess.org/api/puzzle/daily';
  const theme = q.theme ? `&angle=${encodeURIComponent(q.theme)}` : '';
  return `https://lichess.org/api/puzzle/next?difficulty=${q.difficulty ?? 'easiest'}${theme}`;
}

let chain: Promise<unknown> = Promise.resolve();

/** Fetches one puzzle; requests never overlap. */
export function fetchPuzzle(q: Query, fetcher: typeof fetch = fetch): Promise<Puzzle> {
  const p = chain.then(async () => {
    const r = await fetcher(puzzleUrl(q), { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return fromLichess((await r.json()) as LichessPuzzle);
  });
  chain = p.catch(() => undefined);
  return p;
}
