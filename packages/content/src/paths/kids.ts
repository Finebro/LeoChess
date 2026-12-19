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
  ],
};
