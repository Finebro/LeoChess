import { formatScore, type Score, sideToMove, ucisToSan } from '@sevenchess/core';
import { Chess } from 'chess.js';

/**
 * What Claude is told about the screen, as pure functions (same rules as the old version).
 * Every screen with a board describes itself as a `Scene`; before each question the chat turns it into a
 * `<позиція>` block: mode, moves, FEN, pieces, legal moves, Stockfish's score and — while the learner is solving —
 * the «secret» right move, so Claude can hint instead of giving it away.
 */
export interface Scene {
  /** Short title shown to the learner: «Claude бачить: …». */
  label: string;
  /** What is going on, for Claude. */
  mode: string;
  /** The position on screen, or null when there is no board (loading, «find the square»). */
  fen: string | null;
  /** Moves played so far (SAN) from `start`. */
  sans?: string[];
  start?: string;
  /** The learner is looking for a move now. */
  solving?: boolean;
  /** The right move while solving (never shown to the learner). */
  secret?: string;
  /** More facts: the trainer's comment, the plan, the task's question… */
  extra?: string[];
  /** Which quick questions fit. */
  quick?: 'play' | 'solve' | 'view' | 'none';
}

export interface EngineView {
  score: Score;
  depth: number;
  pv: string[];
}

export const CHAT_RULES = `Інструкції від тренажера SevenChess (учень їх не бачить). Ти — Claude, шаховий тренер у тренажері SevenChess. З тобою говорить дитина або юний шахіст зі спортивної школи.

Як відповідати:
- Українською, коротко й просто: 2–6 речень. Без довгих лекцій, таблиць і заголовків; можна **жирний** і короткий список через «- ».
- Ходи пиши латинською нотацією SAN (Nf3, O-O, Bxf7+, exd5); ходи чорних — із трикрапкою: 10…h6. Поля — латиницею (e4, f7).
- Пояснюй навіщо хід: загрози, слабкі поля, розвиток, безпека короля, план. Добрі запитання хвали, помилки пояснюй спокійно й по-доброму.

Позиція:
- До кожного запитання тренажер додає блок <позиція> — це правда про дошку зараз. Спирайся на нього: не вигадуй фігур, яких немає, і пропонуй лише ходи зі списку «Можливі ходи». Учень цей блок не бачить — не цитуй його дослівно.
- Оцінку Stockfish пояснюй словами: +1 — приблизно пішак переваги білих, −1 — чорних, «#3» — мат за 3 ходи.
- Якщо не впевнений у варіанті — так і скажи й порадь перевірити в режимі «Аналіз».

Коли учень розв'язує (у блоці є рядок «Секрет»):
- Не називай правильний хід одразу. Спершу навідна підказка: яку фігуру помітити, яка слабкість чи загроза, яке поле важливе.
- Назви хід, лише коли учень прямо просить відповідь або каже, що здається. Після відповіді поясни ідею.
- У грі з комп'ютером під час партії радь ідеї й плани; конкретний найкращий хід — лише на пряме прохання.

Інше:
- Говори лише про шахи й навчання; на інші теми лагідно поверни розмову до шахів. Не питай особистих даних.`;

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Half-moves before the first move of `fen`. */
const plyAt = (fen: string): number => {
  const f = fen.split(' ');
  return ((Number(f[5]) || 1) - 1) * 2 + (f[1] === 'b' ? 1 : 0);
};

/** «1. e4 e5 2. Nf3 …» from `start`; only the last `max` moves. */
export function moveText(start: string, sans: readonly string[], max = 60): string {
  const a0 = plyAt(start);
  const from = Math.max(0, sans.length - max);
  const body = sans
    .slice(from)
    .map((s, j) => {
      const i = from + j;
      const a = a0 + i;
      if (a % 2 === 0) return `${a / 2 + 1}. ${s}`;
      return i === from ? `${Math.floor(a / 2) + 1}… ${s}` : s;
    })
    .join(' ');
  return (from ? '… ' : '') + body;
}

/** «після 12… Nf6», or '' before the first move. */
export function lastMoveText(start: string, sans: readonly string[]): string {
  const last = sans.at(-1);
  if (!last) return '';
  const a = plyAt(start) + sans.length - 1;
  return `після ${Math.floor(a / 2) + 1}${a % 2 ? '…' : '.'} ${last}`;
}

/** «Білі: Kg1 Qd1 … e4. Чорні: …» */
export function pieceList(fen: string): string {
  const g = new Chess(fen);
  const by: Record<'w' | 'b', string[]> = { w: [], b: [] };
  const order = 'kqrbnp';
  const all = g
    .board()
    .flat()
    .filter((p): p is NonNullable<typeof p> => !!p)
    .sort((x, y) => order.indexOf(x.type) - order.indexOf(y.type) || x.square.localeCompare(y.square));
  for (const p of all) by[p.color].push(p.type === 'p' ? p.square : p.type.toUpperCase() + p.square);
  return `Білі: ${by.w.join(' ')}. Чорні: ${by.b.join(' ')}.`;
}

/** The `<позиція>` block for one question. */
export function contextBlock(scene: Scene, engine?: EngineView | null): string {
  const out = ['<позиція>', `Режим: ${scene.mode}`];
  if (scene.fen) {
    const g = new Chess(scene.fen);
    const start = scene.start ?? START;
    if (scene.sans?.length) out.push(`Ходи: ${moveText(start, scene.sans)}`);
    out.push(
      `FEN: ${scene.fen}`,
      pieceList(scene.fen),
      `Хід ${sideToMove(scene.fen) === 'w' ? 'білих' : 'чорних'}${g.inCheck() ? ' (шах!)' : ''}.`,
    );
    if (g.isCheckmate()) out.push('Мат — партію закінчено.');
    else if (g.isStalemate()) out.push('Пат — нічия.');
    else if (g.isDraw()) out.push('Нічия.');
    else out.push(`Можливі ходи: ${g.moves().join(' ')}`);
    if (engine && engine.depth >= 10) {
      const pv = moveText(scene.fen, ucisToSan(scene.fen, engine.pv.slice(0, 6)));
      out.push(
        `Оцінка Stockfish (глибина ${engine.depth}, з боку білих): ${formatScore(engine.score)}; найкраще продовження: ${pv}${scene.solving ? ' — це теж секрет' : ''}`,
      );
    }
  }
  for (const x of scene.extra ?? []) out.push(x);
  if (scene.solving && scene.secret)
    out.push(`Секрет (не розкривай одразу): правильний хід зараз — ${scene.secret}`);
  else if (scene.solving)
    out.push('Учень зараз думає над ходом — підказуй, а не називай найкращий хід одразу.');
  out.push('</позиція>');
  return out.join('\n');
}

/** A turn of the conversation as it is kept: the learner's question with the position then, or Claude's answer. */
export type Turn =
  { role: 'user'; q: string; ctx: string; pos: string } | { role: 'assistant'; text: string };

export interface SampleMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * What Claude gets: the rules as the first learner turn (there is no system role), then the last 24 turns.
 * The full position goes only with the last two questions; older ones carry a short «(Позиція тоді: …)».
 */
export function messagesFor(turns: readonly Turn[]): SampleMessage[] {
  const tail = turns.slice(-24);
  while (tail.length && tail[0]?.role !== 'user') tail.shift();
  let lastUser = -1;
  tail.forEach((x, i) => {
    if (x.role === 'user') lastUser = i;
  });
  return [
    { role: 'user', content: CHAT_RULES },
    ...tail.map((x, i): SampleMessage => {
      if (x.role === 'assistant') return { role: 'assistant', content: x.text };
      const head = i >= lastUser - 2 ? `${x.ctx}\n\n` : `(Позиція тоді: ${x.pos})\n\n`;
      return { role: 'user', content: `${head}Запитання учня: ${x.q}` };
    }),
  ];
}

/** How a failed request is shown. */
export interface ChatError {
  /** i18n key of the message. */
  key: string;
  /** Offer «ask again». */
  retry?: boolean;
  /** The question is dropped from the conversation. */
  drop?: boolean;
  /** The chat cannot work in this view: hide it. */
  off?: boolean;
}

const OFF = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];

/** null — the learner stopped the answer (keep what was written). */
export function chatError(e: unknown): ChatError | null {
  const err = (e ?? {}) as { code?: string; reason?: string };
  const c = err.code;
  if (c === 'cancelled' || (e instanceof DOMException && e.name === 'AbortError')) return null;
  if (c && OFF.includes(c))
    return { key: c === 'not_granted' ? 'chat.err.notGranted' : 'chat.err.off', off: true };
  if (c === 'rate_limited')
    return { key: err.reason === 'usage_limit' ? 'chat.err.usage' : 'chat.err.rate', retry: true };
  if (c === 'session_expired') return { key: 'chat.err.session', retry: true };
  if (c === 'refused') return { key: 'chat.err.refused', drop: true };
  if (c === 'empty_completion') return { key: 'chat.err.empty' };
  if (c === 'prompt_too_large') return { key: 'chat.err.tooLarge' };
  return { key: 'chat.err.network', retry: true };
}

/** Quick questions for the scene (i18n keys). */
export function quickQuestions(scene: Scene | null): string[] {
  const q = scene?.quick ?? (scene?.solving ? 'solve' : 'view');
  if (q === 'none' || !scene) return [];
  if (q === 'play') return ['chat.q.next', 'chat.q.threats', 'chat.q.botMove'];
  if (q === 'solve') return ['chat.q.hint', 'chat.q.main', 'chat.q.whyBad'];
  return ['chat.q.lastMove', 'chat.q.plan', 'chat.q.better'];
}

/** Splits an answer into blocks for safe drawing (no HTML): paragraphs and lists, with **bold** and `code` runs. */
export type Inline = { text: string; bold?: boolean; code?: boolean };
export type Block = { kind: 'p'; parts: Inline[] } | { kind: 'ul'; items: Inline[][] };

function inline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let at = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > at) out.push({ text: s.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], bold: true });
    else out.push({ text: m[2] as string, code: true });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ text: s.slice(at) });
  return out;
}

export function markdownBlocks(text: string): Block[] {
  const out: Block[] = [];
  let list: Inline[][] | null = null;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(raw);
    if (li) {
      list ??= [];
      list.push(inline(li[1] as string));
      continue;
    }
    if (list) {
      out.push({ kind: 'ul', items: list });
      list = null;
    }
    if (raw.trim()) out.push({ kind: 'p', parts: inline(raw.replace(/^#+\s*/, '')) });
  }
  if (list) out.push({ kind: 'ul', items: list });
  return out;
}
