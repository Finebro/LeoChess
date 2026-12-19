import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { Chess } from 'chess.js';

type Mg = { uci: string[]; kind: string[]; alts: string[][]; side: 'w' | 'b'; goal: string };
type Line = { id: string; name: string; uci: string[]; mg: Mg };
const data = JSON.parse(readFileSync(new URL('../../../build/data.json', import.meta.url), 'utf8')) as {
  name: string;
  lines: Line[];
}[];
const section = data.find((s) => s.lines.some((l) => l.id === 'ita-piano')) as {
  name: string;
  lines: Line[];
};
const line = section.lines.find((l) => l.id === 'ita-piano') as Line;
const { mg } = line;
const tasks = mg.kind.filter((k) => k === 't').length;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A legal move at the first task that is neither the plan's move nor an accepted alternative. */
function wrongMove(): string {
  const g = new Chess();
  const play = (u: string) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  for (const u of line.uci) play(u);
  const first = mg.kind.indexOf('t');
  for (const u of mg.uci.slice(0, first)) play(u);
  const ok = [mg.uci[first], ...(mg.alts[first] ?? [])].map((u) => u?.slice(0, 4));
  const m = g.moves({ verbose: true }).find((x) => !ok.includes(x.from + x.to) && !x.promotion);
  if (!m) throw new Error('no wrong move');
  return m.from + m.to;
}

async function move(page: Page, uci: string) {
  const board = page.locator('.board-host');
  await board.locator(`.sq[data-sq="${uci.slice(0, 2)}"]`).click();
  await board.locator(`.sq[data-sq="${uci.slice(2, 4)}"]`).click();
}

/** Seeds the progress log as if the board island and both Italian lines were done (with their rewards). */
async function seedUpToMiddlegame(page: Page) {
  await page.evaluate(async () => {
    const { activeId } = JSON.parse(localStorage.getItem('sevenchess.profiles') ?? '{}') as {
      activeId: string;
    };
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('sevenchess', 1);
      r.onupgradeneeded = () =>
        r.result
          .createObjectStore('events', { keyPath: 'id' })
          .createIndex('profile_at', ['profileId', 'at']);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const tx = db.transaction('events', 'readwrite');
    const s = tx.objectStore('events');
    const at = Date.now() - 60_000;
    let i = 0;
    const add = (type: string, payload: object) => {
      i++;
      s.add({
        id: `00000000-0000-7000-8000-${String(i).padStart(12, '0')}`,
        profileId: activeId,
        type,
        at: at + i,
        v: 1,
        payload,
      });
    };
    add('coords.played', { mode: 'calm', score: 20, misses: 0 });
    add('coords.played', { mode: 'time', score: 12, misses: 1 });
    for (let k = 0; k < 3; k++)
      add('puzzle.attempted', {
        puzzleId: `p${k}`,
        rating: 900,
        themes: ['mateIn1'],
        solved: true,
        clean: true,
      });
    add('line.trained', { lineId: 'ita-piano', mistakes: 0, hints: 0 });
    add('line.trained', { lineId: 'ita-pianissimo', mistakes: 0, hints: 0 });
    // «Both without mistakes» counts runs after the node opens.
    add('line.trained', { lineId: 'ita-piano', mistakes: 0, hints: 0 });
    add('line.trained', { lineId: 'ita-pianissimo', mistakes: 0, hints: 0 });
    for (const [ref, crystals] of [
      ['board-calm', 10],
      ['board-time', 10],
      ['board-mate1', 15],
      ['ita-piano', 15],
      ['ita-pianissimo', 15],
      ['ita-clean', 20],
    ] as const)
      add('reward.granted', { source: 'node', ref, crystals, xp: 10 });
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  });
}

/** Solves every task of the plan (the opponent's answers come by themselves). */
async function solvePlan(page: Page, from = 1) {
  let task = 0;
  for (let i = 0; i < mg.uci.length; i++) {
    if (mg.kind[i] !== 't') continue;
    task++;
    if (task < from) continue;
    await expect(page.getByRole('status')).toContainText(`Завдання ${task} з ${tasks}`, { timeout: 10_000 });
    await move(page, mg.uci[i] as string);
  }
  await expect(page.getByTestId('mg-done')).toBeVisible({ timeout: 10_000 });
}

test('middlegame from the library: a mistake, a hint, the plan explained move by move', async ({ page }) => {
  await page.goto('./#library');
  await page
    .getByRole('button', { name: new RegExp(esc(section.name)) })
    .first()
    .click();
  await page
    .getByRole('button', { name: new RegExp(esc(line.name)) })
    .first()
    .click();
  await page.getByRole('button', { name: /Мітельшпіль:/ }).click();
  await expect(page.getByText(mg.goal).first()).toBeVisible();

  const first = mg.kind.indexOf('t');
  await expect(page.getByRole('status')).toContainText(`Завдання 1 з ${tasks}`, { timeout: 10_000 });
  await move(page, wrongMove());
  await expect(page.getByTestId('mg-mistakes')).toHaveText('Помилок: 1');
  await expect(page.getByRole('status')).toContainText('Не за планом');
  await page.getByRole('button', { name: /Підказка/ }).click();
  await expect(page.locator('.board-host .sq.hint')).toHaveAttribute(
    'data-sq',
    mg.uci[first]?.slice(0, 2) ?? '',
  );

  await move(page, mg.uci[first] as string);
  await solvePlan(page, 2);
  await expect(page.getByTestId('mg-done')).toContainText('План виконано. Помилок: 1');
  await expect(page.getByTestId('mg-log').locator('li')).toHaveCount(mg.uci.length);
});

test('the path opens the middlegame node and gives crystals for it', async ({ page }) => {
  await page.goto('./#path');
  await seedUpToMiddlegame(page);
  await page.reload();
  await expect(page.getByTestId('crystals')).toHaveText('85');
  await expect(page.locator('.node.current')).toContainText('План у мітельшпілі');
  await page
    .locator('.node.current')
    .getByRole('button', { name: /Мітельшпіль/ })
    .click();
  await solvePlan(page);
  await expect(page.getByTestId('mg-done')).toContainText('без помилок');
  await expect(page.getByTestId('crystals')).toHaveText('105');
});
