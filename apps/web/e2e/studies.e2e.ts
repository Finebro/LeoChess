import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

type Line = { id: string; name: string; uci: string[] };
const studies = (
  JSON.parse(readFileSync(new URL('../../../build/data.json', import.meta.url), 'utf8')) as {
    id: string;
    lines: Line[];
  }[]
).find((s) => s.id === 'studies') as { lines: Line[] };
const study = (id: string) => studies.lines.find((l) => l.id === id) as Line;

async function move(page: Page, uci: string) {
  const board = page.locator('.board-host');
  await board.locator(`.sq[data-sq="${uci.slice(0, 2)}"]`).click();
  await board.locator(`.sq[data-sq="${uci.slice(2, 4)}"]`).click();
}

/** Studies are for older players: switch the profile to an adult one, then open a study to solve. */
async function openStudy(page: Page, id: string) {
  await page.goto('./#profile');
  await page.getByRole('button', { name: 'Дорослий' }).click();
  await page
    .locator('nav.tabs')
    .getByRole('button', { name: /Дебюти/ })
    .click();
  await page.getByRole('button', { name: /Етюди/ }).click();
  await page
    .getByRole('button', { name: new RegExp(`^${study(id).name}`) })
    .first()
    .click();
  await page.getByRole('button', { name: /Розв’язувати етюд/ }).click();
}

test('a study: the author’s wrong move is refuted, then the solution is found', async ({ page }) => {
  const l = study('st-33');
  await openStudy(page, 'st-33');
  await expect(page.getByRole('heading', { name: /Етюд №33 · Гурвич, 1959/ })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Знайди перший хід за білих');

  await move(page, 'h8a8');
  await expect(page.getByRole('status')).toContainText('автор розібрав як хибний');
  await expect(page.getByTestId('st-mistakes')).toHaveText('Помилок: 1');

  await page.getByRole('button', { name: /Підказка/ }).click();
  await expect(page.getByRole('status')).toContainText('Підказка: ходить');
  await page.getByRole('button', { name: /Підказка/ }).click();
  await expect(page.locator('.board-host .sq.hint')).toHaveAttribute('data-sq', l.uci[0]?.slice(0, 2) ?? '');

  for (let i = 0; i < l.uci.length; i += 2) {
    if (i > 0) await expect(page.getByRole('status')).toContainText('Твій хід', { timeout: 10_000 });
    await move(page, l.uci[i] as string);
  }
  await expect(page.getByTestId('st-done')).toContainText('Етюд розв’язано. Помилок: 1');
});

test('a move the author did not foresee is checked by the engine', async ({ page }) => {
  await openStudy(page, 'st-1');
  await move(page, 'h8h7');
  await expect(page.getByRole('status')).toContainText(/теж тримає нічию|не досягає мети/, {
    timeout: 20_000,
  });
});
