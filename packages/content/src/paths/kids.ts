import type { PathDefinition } from '@sevenchess/core';

/**
 * First learning path of the kids version (1.e4 only). Titles are i18n keys (`path.kids.*`).
 * Rewards grow along the path; the chest at the end of an island gives a bonus.
 * Bump `version` when nodes change meaning: progress is evaluated from events, so it survives edits.
 */
export const KIDS_PATH: PathDefinition = {
  id: 'kids',
  version: 2,
  islands: [
    {
      id: 'board',
      title: 'path.kids.board',
      nodes: [
        {
          id: 'board-calm',
          title: 'path.kids.boardCalm',
          task: { type: 'coords', params: { mode: 'calm', minScore: 15 } },
          reward: { crystals: 10, xp: 10 },
        },
        {
          id: 'board-time',
          title: 'path.kids.boardTime',
          task: { type: 'coords', params: { mode: 'time', minScore: 8 } },
          reward: { crystals: 10, xp: 10 },
        },
        {
          id: 'board-mate1',
          title: 'path.kids.mate1',
          task: { type: 'puzzles', params: { count: 3, theme: 'mateIn1' } },
          reward: { crystals: 15, xp: 15 },
          chest: true,
        },
      ],
    },
    {
      id: 'italian',
      title: 'path.kids.italian',
      nodes: [
        {
          id: 'ita-piano',
          title: 'path.kids.itaPiano',
          task: { type: 'line', params: { lineId: 'ita-piano', maxMistakes: 2 } },
          reward: { crystals: 15, xp: 20 },
        },
        {
          id: 'ita-pianissimo',
          title: 'path.kids.itaPianissimo',
          task: { type: 'line', params: { lineId: 'ita-pianissimo', maxMistakes: 2 } },
          reward: { crystals: 15, xp: 20 },
        },
        {
          id: 'ita-clean',
          title: 'path.kids.itaClean',
          task: { type: 'lines', params: { lineIds: ['ita-piano', 'ita-pianissimo'], maxMistakes: 0 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'ita-mg',
          title: 'path.kids.itaMg',
          task: { type: 'middlegame', params: { lineId: 'ita-piano', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'ita-game',
          title: 'path.kids.firstWin',
          task: { type: 'game', params: { minLevel: 1, count: 1 } },
          reward: { crystals: 25, xp: 30 },
          chest: true,
        },
      ],
    },
    {
      id: 'traps',
      title: 'path.kids.traps',
      nodes: [
        {
          id: 'scholars',
          title: 'path.kids.scholars',
          task: { type: 'line', params: { lineId: 'mini-scholars-mate', maxMistakes: 1 } },
          reward: { crystals: 15, xp: 20 },
        },
        {
          id: 'legal',
          title: 'path.kids.legal',
          task: { type: 'line', params: { lineId: 'mini-legal', maxMistakes: 1 } },
          reward: { crystals: 15, xp: 20 },
        },
        {
          id: 'forks',
          title: 'path.kids.forks',
          task: { type: 'puzzles', params: { count: 5, theme: 'fork' } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'opera',
          title: 'path.kids.opera',
          task: { type: 'line', params: { lineId: 'mo-opera', maxMistakes: 2 } },
          reward: { crystals: 25, xp: 30 },
          chest: true,
        },
      ],
    },
    {
      id: 'black',
      title: 'path.kids.black',
      nodes: [
        {
          id: 'two-knights',
          title: 'path.kids.twoKnights',
          task: { type: 'line', params: { lineId: 'ita-two-knights', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'scan-qa5',
          title: 'path.kids.scanQa5',
          task: { type: 'line', params: { lineId: 'scan-qa5', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'level2',
          title: 'path.kids.level2',
          task: { type: 'game', params: { minLevel: 2, count: 2 } },
          reward: { crystals: 30, xp: 40 },
          chest: true,
        },
      ],
    },
    {
      id: 'f7',
      title: 'path.kids.f7',
      nodes: [
        {
          id: 'fried-liver',
          title: 'path.kids.friedLiver',
          task: { type: 'line', params: { lineId: 'ita-fried-liver', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 20 },
        },
        {
          id: 'polerio',
          title: 'path.kids.polerio',
          task: { type: 'line', params: { lineId: 'mini-fried-liver-polerio', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'mate2',
          title: 'path.kids.mate2',
          task: { type: 'puzzles', params: { count: 3, theme: 'mateIn2' } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'evans',
          title: 'path.kids.evans',
          task: { type: 'line', params: { lineId: 'ita-evans', maxMistakes: 2 } },
          reward: { crystals: 25, xp: 25 },
        },
        {
          id: 'level3',
          title: 'path.kids.level3',
          task: { type: 'game', params: { minLevel: 3, count: 1 } },
          reward: { crystals: 35, xp: 45 },
          chest: true,
        },
      ],
    },
    {
      id: 'ruy',
      title: 'path.kids.ruy',
      nodes: [
        {
          id: 'ruy-exchange',
          title: 'path.kids.ruyExchange',
          task: { type: 'line', params: { lineId: 'ruy-exchange', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'ruy-closed',
          title: 'path.kids.ruyClosed',
          task: { type: 'line', params: { lineId: 'ruy-closed', maxMistakes: 3 } },
          reward: { crystals: 25, xp: 30 },
        },
        {
          id: 'pins',
          title: 'path.kids.pins',
          task: { type: 'puzzles', params: { count: 5, theme: 'pin' } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'ruy-mg',
          title: 'path.kids.ruyMg',
          task: { type: 'middlegame', params: { lineId: 'ruy-closed', maxMistakes: 2 } },
          reward: { crystals: 25, xp: 30 },
        },
        {
          id: 'ruy-clean',
          title: 'path.kids.bothClean',
          task: { type: 'lines', params: { lineIds: ['ruy-exchange', 'ruy-closed'], maxMistakes: 0 } },
          reward: { crystals: 35, xp: 45 },
          chest: true,
        },
      ],
    },
    {
      id: 'caro',
      title: 'path.kids.caro',
      nodes: [
        {
          id: 'ck-classical',
          title: 'path.kids.ckClassical',
          task: { type: 'line', params: { lineId: 'ck-classical', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'ck-advance',
          title: 'path.kids.ckAdvance',
          task: { type: 'line', params: { lineId: 'ck-advance', maxMistakes: 2 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'ck-trap',
          title: 'path.kids.ckTrap',
          task: { type: 'line', params: { lineId: 'ck-trap', maxMistakes: 1 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'hanging',
          title: 'path.kids.hanging',
          task: { type: 'puzzles', params: { count: 5, theme: 'hangingPiece' } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'level3x2',
          title: 'path.kids.level3x2',
          task: { type: 'game', params: { minLevel: 3, count: 2 } },
          reward: { crystals: 40, xp: 50 },
          chest: true,
        },
      ],
    },
    {
      id: 'morphy',
      title: 'path.kids.morphy',
      nodes: [
        {
          id: 'vienna',
          title: 'path.kids.vienna',
          task: { type: 'line', params: { lineId: 'mini-vienna-queen-hunt', maxMistakes: 1 } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'danish',
          title: 'path.kids.danish',
          task: { type: 'line', params: { lineId: 'mini-danish-gibbs', maxMistakes: 2 } },
          reward: { crystals: 25, xp: 30 },
        },
        {
          id: 'back-rank',
          title: 'path.kids.backRank',
          task: { type: 'puzzles', params: { count: 3, theme: 'backRankMate' } },
          reward: { crystals: 20, xp: 25 },
        },
        {
          id: 'fast-squares',
          title: 'path.kids.fastSquares',
          task: { type: 'coords', params: { mode: 'time', minScore: 15 } },
          reward: { crystals: 20, xp: 20 },
        },
        {
          id: 'hampton',
          title: 'path.kids.hampton',
          task: { type: 'line', params: { lineId: 'mo-hampton', maxMistakes: 3 } },
          reward: { crystals: 30, xp: 35 },
        },
        {
          id: 'level4',
          title: 'path.kids.level4',
          task: { type: 'game', params: { minLevel: 4, count: 1 } },
          reward: { crystals: 45, xp: 60 },
          chest: true,
        },
      ],
    },
  ],
};
