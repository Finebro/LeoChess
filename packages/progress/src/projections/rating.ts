import { type Rating, scoreFor, updateRating } from '@sevenchess/core';
import type { Projection } from './projection';

export interface Ratings {
  game: Rating & { games: number };
  puzzle: Rating & { puzzles: number };
}

export interface RatingConfig {
  /** Rating of a bot level (calibrated by bot-vs-bot matches). */
  levelRating(level: number): { rating: number; rd: number };
  /** Starting point for a new learner (children start lower than the adult 1500). */
  initial: number;
}

/** Puzzles have a well-known rating; their deviation is small. */
const PUZZLE_RD = 75;

export function ratingProjection(cfg: RatingConfig): Projection<Ratings> {
  return {
    init: () => ({
      game: { rating: cfg.initial, rd: 350, vol: 0.06, games: 0 },
      puzzle: { rating: cfg.initial, rd: 350, vol: 0.06, puzzles: 0 },
    }),
    apply(r, e) {
      if (e.type === 'game.finished' && e.payload.rated) {
        const next = updateRating(r.game, [
          { opponent: cfg.levelRating(e.payload.level), score: scoreFor(e.payload.result, e.payload.side) },
        ]);
        r.game = { ...next, games: r.game.games + 1 };
      } else if (e.type === 'puzzle.attempted') {
        const next = updateRating(r.puzzle, [
          {
            opponent: { rating: e.payload.rating, rd: PUZZLE_RD },
            score: e.payload.solved && e.payload.clean ? 1 : 0,
          },
        ]);
        r.puzzle = { ...next, puzzles: r.puzzle.puzzles + 1 };
      }
      return r;
    },
  };
}
