import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const mate1 = readFileSync(new URL('./fixtures/puzzle_mate1.json', import.meta.url), 'utf8');

test('the first screen: the banner, a line ready on the board, the coach and the adventures', async ({
  page,
}, info) => {
  await page.goto('./');
  // Nothing to choose first: a line of the first adventure is on the board, its name on the banner.
  await expect(page.locator('.board-host .pc')).toHaveCount(32);
  await expect(page.locator('.banner-title')).not.toBeEmpty();
  await expect(page.locator('.lib-line[aria-current="true"]')).toHaveCount(1);
  await expect(page.getByRole('tab', { name: 'Дивлюсь' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Вовчик Вітер')).toBeVisible();
  await expect(page.getByText('Мета на сьогодні')).toBeVisible();
  await expect(page.getByText('Таємна картка')).toBeVisible();
  // No cartoon and no shop any more.
  await expect(page.getByTestId('leopard')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Магазин/ })).toHaveCount(0);
  // The sections: at the top on a wide screen, at the bottom on a phone.
  const nav = await page.locator('nav.tabs').boundingBox();
  const vh = page.viewportSize()?.height ?? 0;
  if (info.project.name === 'desktop') expect(nav?.y ?? vh).toBeLessThan(40);
  else expect(nav?.y ?? 0).toBeGreaterThan(vh - 100);
  const [sw, cw] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(sw).toBeLessThanOrEqual(cw);
  // «Партія»: the game is set up; the coach says what to do.
  await page.getByRole('button', { name: /^Партія з комп/ }).click();
  await expect(page.getByRole('button', { name: 'Почати партію' })).toBeVisible();
  await expect(page.getByTestId('coach-say')).toContainText('Почати');
  await expect(page.locator('.banner-title')).toHaveText('Зіграй партію');
});

test('a solved puzzle: the coach cheers and the choice is remembered', async ({ page }) => {
  await page.route('https://lichess.org/api/puzzle/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: mate1 }),
  );
  await page.goto('./');
  await page.getByRole('button', { name: /^Задачі/ }).click();
  // One tap and the puzzle is on the board.
  await expect(page.getByRole('status')).toContainText('Знайди найкращий хід');
  await page.locator('.board-host .sq[data-sq="d7"]').click();
  await page.locator('.board-host .sq[data-sq="d5"]').click();
  await expect(page.getByRole('status')).toContainText('Розв’язано!');
  await expect(page.getByTestId('coach-say')).toContainText(/Окей|Супер|Чудово/);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Задачі/ })).toHaveAttribute('aria-pressed', 'true');
});

test('a wrong move: the coach comforts, then cheers for the right one', async ({ page }) => {
  await page.route('https://lichess.org/api/puzzle/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: mate1 }),
  );
  await page.goto('./');
  await page.getByRole('button', { name: /^Задачі/ }).click();
  await expect(page.getByRole('status')).toContainText('Знайди найкращий хід');
  await page.locator('.board-host .sq[data-sq="d7"]').click();
  await page.locator('.board-host .sq[data-sq="d6"]').click();
  await expect(page.getByTestId('coach-say')).toContainText(
    /Нічого страшного|Подумаймо|помиляються|Не сумуй/,
  );
  await page.locator('.board-host .sq[data-sq="d7"]').click();
  await page.locator('.board-host .sq[data-sq="d5"]').click();
  await expect(page.getByTestId('coach-say')).toContainText(/Окей|Супер|Чудово/);
});

test('leopard or wolf: chosen on the banner, the whole look follows, kept after a reload', async ({
  page,
}) => {
  await page.goto('./');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-animal', 'wolf');
  await page.getByRole('button', { name: 'Леопард' }).click();
  await expect(html).toHaveAttribute('data-animal', 'leo');
  await expect(page.getByText('Леопардик Лео')).toBeVisible();
  await page.reload();
  await expect(html).toHaveAttribute('data-animal', 'leo');
  await page.goto('./#profile');
  await page.getByRole('button', { name: 'Вовк' }).click();
  await expect(html).toHaveAttribute('data-animal', 'wolf');
});

test('«Колекція»: locked cards are riddles; a passed line opens the first photo', async ({ page }) => {
  await page.goto('./#collection');
  await expect(page.getByTestId('col-got')).toHaveText('Відкрито 0 з 4');
  await expect(page.getByText('Хтось маленький і плямистий')).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem('openingTrainer', JSON.stringify({ 'ita-piano': { runs: 1, best: 0 } })),
  );
  await page.goto('./#profile');
  await page.getByRole('button', { name: /Перенести прогрес/ }).click();
  await page.locator('nav.tabs').getByRole('button', { name: 'Колекція' }).click();
  await expect(page.getByTestId('col-got')).toHaveText('Відкрито 1 з 4');
  await expect(page.getByText('Леопардята народжуються сліпими')).toBeVisible();
});

test('lines open with one on the board; the list beside it; the last line is remembered', async ({
  page,
}) => {
  await page.goto('./#library');
  // No list to dig through first: the first line is already on the board.
  await expect(page.locator('.board-host .pc')).toHaveCount(32);
  await expect(page.locator('.lib-line[aria-current="true"]')).toHaveCount(1);
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await expect(page.locator('.banner-title')).toContainText('Дитячий мат');
  await page.reload();
  await expect(page.locator('.banner-title')).toContainText('Дитячий мат');
});
