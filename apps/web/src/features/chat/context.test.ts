import { readFileSync } from 'node:fs';
import { allLines, parseLibrary } from '@sevenchess/content';
import { START_FEN } from '@sevenchess/core';
import { describe, expect, it } from 'vitest';
import {
  CHAT_RULES,
  chatError,
  contextBlock,
  lastMoveText,
  markdownBlocks,
  messagesFor,
  moveText,
  pieceList,
  quickQuestions,
  type Turn,
} from './context';
import { lineScene, playScene, puzzleScene } from './scenes';

const lib = parseLibrary(JSON.parse(readFileSync(`${__dirname}/../../../../../build/data.json`, 'utf8')));
const hit = allLines(lib).find((r) => r.line.id === 'ita-piano');
if (!hit) throw new Error('ita-piano');

describe('what Claude is told', () => {
  it('writes moves with numbers, also from the middle of a game', () => {
    expect(moveText(START_FEN, ['e4', 'e5', 'Nf3'])).toBe('1. e4 e5 2. Nf3');
    expect(moveText('8/8/8/8/8/8/8/K6k b - - 0 12', ['Kg1', 'Kb2'])).toBe('12… Kg1 13. Kb2');
    expect(lastMoveText(START_FEN, ['e4', 'e5'])).toBe('після 1… e5');
    expect(lastMoveText(START_FEN, [])).toBe('');
    expect(pieceList(START_FEN)).toMatch(/^Білі: Ke1 Qd1 Ra1 Rh1 Bc1 Bf1 Nb1 Ng1 a2/);
  });

  it('the position block: moves, legal moves, score and the secret only while solving', () => {
    const { section, line } = hit;
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const train = lineScene({ section, line, ply: 2, fen, mode: 'train', myTurn: true });
    const block = contextBlock(train, { score: { cp: 35 }, depth: 18, pv: ['g1f3', 'b8c6'] });
    expect(block).toContain('Ходи: 1. e4 e5');
    expect(block).toContain('Можливі ходи:');
    expect(block).toContain(
      'Оцінка Stockfish (глибина 18, з боку білих): +0.3; найкраще продовження: 2. Nf3 Nc6 — це теж секрет',
    );
    expect(block).toContain(`Секрет (не розкривай одразу): правильний хід зараз — ${line.san[2]}`);
    const view = lineScene({ section, line, ply: 2, fen, mode: 'view' });
    expect(contextBlock(view)).not.toContain('Секрет');
    expect(quickQuestions(view)).toContain('chat.q.plan');
    expect(quickQuestions(train)).toContain('chat.q.hint');
  });

  it('a game and a puzzle', () => {
    const play = playScene({
      levelName: 'Пішак',
      level: 1,
      rating: 400,
      side: 'w',
      start: START_FEN,
      ucis: ['e2e4', 'e7e5'],
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      over: false,
    });
    expect(play.sans).toEqual(['e4', 'e5']);
    expect(contextBlock(play)).toContain('Учень зараз думає над ходом');
    expect(quickQuestions(play)).toContain('chat.q.botMove');
    const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';
    const puz = puzzleScene({
      rating: 900,
      themes: ['Мат на останній горизонталі'],
      side: 'w',
      start: fen,
      ucis: [],
      fen,
      rest: ['a1a8'],
      done: false,
      failed: false,
    });
    expect(puz.secret).toBe('Ra8#');
    expect(contextBlock(puz)).toContain('теми: Мат на останній горизонталі');
  });

  it('the conversation: rules first, the full position only with the last questions', () => {
    const turns: Turn[] = [];
    for (let i = 0; i < 5; i++) {
      turns.push({ role: 'user', q: `q${i}`, ctx: `<позиція ${i}>`, pos: `p${i}` });
      turns.push({ role: 'assistant', text: `a${i}` });
    }
    const m = messagesFor(turns);
    expect(m[0]).toEqual({ role: 'user', content: CHAT_RULES });
    expect(m[1]?.content).toBe('(Позиція тоді: p0)\n\nЗапитання учня: q0');
    expect(m[9]?.content).toBe('<позиція 4>\n\nЗапитання учня: q4');
    expect(m[5]?.content.startsWith('(Позиція тоді: p2)')).toBe(true);
    expect(m[7]?.content.startsWith('<позиція 3>')).toBe(true);
    expect(m.at(-1)).toEqual({ role: 'assistant', content: 'a4' });
  });

  it('errors: stopped, switched off, limits, refusals', () => {
    expect(chatError({ code: 'cancelled' })).toBeNull();
    expect(chatError({ code: 'not_granted' })).toEqual({ key: 'chat.err.notGranted', off: true });
    expect(chatError({ code: 'rate_limited', reason: 'usage_limit' })).toEqual({
      key: 'chat.err.usage',
      retry: true,
    });
    expect(chatError({ code: 'refused' })).toEqual({ key: 'chat.err.refused', drop: true });
    expect(chatError(new Error('boom'))).toEqual({ key: 'chat.err.network', retry: true });
  });

  it('answers are split into safe blocks (no HTML)', () => {
    expect(markdownBlocks('Ось план:\n- **розвиток**\n- рокіровка `O-O`\n\n<b>x</b>')).toEqual([
      { kind: 'p', parts: [{ text: 'Ось план:' }] },
      {
        kind: 'ul',
        items: [[{ text: 'розвиток', bold: true }], [{ text: 'рокіровка ' }, { text: 'O-O', code: true }]],
      },
      { kind: 'p', parts: [{ text: '<b>x</b>' }] },
    ]);
  });
});
