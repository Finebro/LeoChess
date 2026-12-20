import { expect, type Page, test } from '@playwright/test';

async function move(page: Page, uci: string) {
  const board = page.locator('.board-host');
  await board.locator(`.sq[data-sq="${uci.slice(0, 2)}"]`).click();
  await board.locator(`.sq[data-sq="${uci.slice(2, 4)}"]`).click();
}

const noSideScroll = async (page: Page) => {
  const [sw, cw] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(sw).toBeLessThanOrEqual(cw);
};

test('analysis: a variation is added, explained by the engine, kept after reload and deleted', async ({
  page,
}) => {
  await page.goto('./#library');
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await page.getByRole('button', { name: /Аналіз: ходи самостійно/ }).click();
  await expect(page.getByRole('heading', { name: 'Аналіз' })).toBeVisible();
  await expect(page.getByTestId('an-about')).toContainText('Початкова позиція');

  // Along the line: the first main move.
  await page.getByRole('button', { name: 'Далі', exact: true }).click();
  await expect(page.getByTestId('an-cur')).toHaveText('1.e4');

  // Black answers differently: a new variation, compared with the line.
  await move(page, 'c7c5');
  await expect(page.getByTestId('an-cur')).toHaveText(/1…c5/);
  await expect(page.getByTestId('an-about')).toContainText('За лінією тут було 1…e5');
  await expect(page.locator('.an-var')).toHaveCount(1);

  // White blunders the queen: the engine explains it (needs Stockfish to run in the browser).
  await move(page, 'd1h5');
  await move(page, 'b8c6');
  await move(page, 'h5f7');
  await expect(page.getByTestId('an-why')).toContainText(
    /Ферзь на f7 залишився без захисту|Суперник виграє ферзя/,
    {
      timeout: 60_000,
    },
  );
  await expect(page.getByTestId('an-cur')).toHaveText(/Qxf7\+\?\?/, { timeout: 30_000 });

  // The engine's best move on request.
  await page.getByRole('button', { name: /Хід рушія/ }).click();
  await expect(page.getByTestId('an-best')).toContainText('Kxf7');
  await noSideScroll(page);

  // The variation is saved: it is there after a reload.
  await page.reload();
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await page.getByRole('button', { name: /Аналіз: ходи самостійно/ }).click();
  const c5 = page.locator('.anmv', { hasText: 'c5' });
  await expect(c5).toHaveCount(1);
  await c5.click();
  await page.getByRole('button', { name: /Видалити варіант/ }).click();
  await expect(page.locator('.an-var')).toHaveCount(0);
  await expect(page.getByTestId('an-cur')).toHaveText('1.e4');
});

test('analysis of a study shows the author’s variations, which cannot be deleted', async ({ page }) => {
  await page.goto('./#profile');
  await page.getByRole('button', { name: 'Дорослий' }).click();
  await page
    .locator('nav.tabs')
    .getByRole('button', { name: /Дебюти/ })
    .click();
  await page.getByRole('button', { name: /Етюди/ }).click();
  await page
    .getByRole('button', { name: /^№33 Гурвич/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Аналіз: ходи самостійно/ }).click();
  const book = page.locator('.anmv.book').first();
  await expect(book).toBeVisible();
  await book.click();
  await expect(page.getByTestId('an-about')).toContainText('варіант автора');
  await expect(page.getByRole('button', { name: /Видалити варіант/ })).toHaveCount(0);
  await page.getByRole('button', { name: /До лінії/ }).click();
  await expect(page.getByTestId('an-about')).not.toContainText('варіант автора');
});
