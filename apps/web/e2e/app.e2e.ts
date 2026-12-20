import { expect, type Page, test } from '@playwright/test';

const noSideScroll = async (page: Page) => {
  const [sw, cw] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(sw).toBeLessThanOrEqual(cw);
};

// Every test gets a fresh browser context, so storage starts empty.
test.beforeEach(async ({ page }) => {
  await page.goto('./#path');
});

test('kid profile opens on the path, fits narrow screens', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Моя стежка' })).toBeVisible();
  await expect(page.getByText('Острів дошки')).toBeVisible();
  await expect(page.getByTestId('stars')).toHaveText('0');
  await expect(page.locator('.node.current')).toHaveCount(1);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await noSideScroll(page);
  }
});

test('the path: island cards, the step to do now marked; a tap on another step tells what it asks', async ({
  page,
}) => {
  const here = page.locator('.node.current');
  await expect(here.locator('.st-state.here')).toHaveText('зараз');
  await expect(here.getByRole('button', { name: /Грати «Знайди поле»/ })).toBeVisible();
  await expect(page.locator('.island')).toHaveCount(8);
  // A step further on: what it is, and that it opens after the previous one.
  const next = page.getByRole('button', { name: 'Швидкі поля — ще закрито' });
  await next.click();
  await expect(next).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.node.open .node-card')).toContainText('Відкриється після попереднього');
  // Only one card is open at a time; a second tap closes it, and the card to do now comes back.
  await expect(page.locator('.node-card')).toHaveCount(1);
  await next.click();
  await expect(here.locator('.node-card')).toContainText('Знайди 15 полів');
  await noSideScroll(page);
});

test('kids library shows 1.e4 only, and a line can be stepped through', async ({ page }) => {
  await page.getByRole('button', { name: 'Граю' }).click();
  await expect(page.getByText('Лише 1.e4')).toBeVisible();
  await expect(page.getByRole('button', { name: /Етюди/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await expect(page.getByRole('button', { name: /Енглунда/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect(page.locator('.sq.last')).toHaveCount(2);
  await expect(page.locator('.pc[data-sq="e4"]')).toHaveClass(/wp/);
  await noSideScroll(page);
});

test('a game against the computer: theory label, bot answers with Stockfish 19', async ({ page }) => {
  await page.locator('nav.tabs').getByRole('button', { name: 'Граю' }).click();
  await page.getByRole('button', { name: /^Партія з комп/ }).click();
  await page.getByRole('button', { name: /Пішак/ }).click();
  await page.getByRole('button', { name: 'білими' }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  const board = page.locator('.board-host');
  await expect(board.locator('.pc')).toHaveCount(32);
  // Two taps: e2, then e4.
  await board.locator('.sq[data-sq="e2"]').click();
  await expect(board.locator('.sq.dest')).toHaveCount(2);
  await board.locator('.sq[data-sq="e4"]').click();
  await expect(board.locator('.pc[data-sq="e4"]')).toHaveClass(/wp/);
  // The computer answers (from the book first, then with the engine).
  await expect(page.locator('.moves li')).toHaveCount(1);
  await expect(page.locator('.moves li .mv')).toHaveCount(2, { timeout: 20_000 });
  // 1.e4 is in the studied lines: «теорія».
  await expect(page.locator('.moves .mv').first()).toHaveClass(/book/, { timeout: 30_000 });
  await noSideScroll(page);
  // The game takes the whole screen; «Вийти» puts it on hold and brings the tabs back.
  await expect(page.locator('nav.tabs')).toBeHidden();
  await page.getByRole('button', { name: /Вийти/ }).click();
  await expect(page.getByRole('status')).toContainText('Партію відкладено');
  await page.getByRole('button', { name: /Профіль/ }).click();
  await expect(page.getByText('Рушій: wasm')).toBeVisible();
});

test('resigning records the game in the profile', async ({ page }) => {
  await page.locator('nav.tabs').getByRole('button', { name: 'Граю' }).click();
  await page.getByRole('button', { name: /^Партія з комп/ }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  await page.getByRole('button', { name: 'Здатися' }).click();
  await expect(page.getByText('Поразка')).toBeVisible();
  await page.getByRole('button', { name: /Профіль/ }).click();
  await expect(page.getByText('Партій: 1 (+0 =0 −1)')).toBeVisible();
});

test('progress from the old version comes over once', async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem(
      'openingTrainer',
      JSON.stringify({ 'ita-piano': { runs: 2, best: 0 }, 'ruy-closed#mg': { runs: 1, best: 1 } }),
    ),
  );
  await page.getByRole('button', { name: /Профіль/ }).click();
  await page.getByRole('button', { name: /Перенести прогрес/ }).click();
  await expect(page.getByText('Перенесено ліній: 1')).toBeVisible();
  await expect(page.getByText('Пройдено ліній: 1')).toBeVisible();
  await page.getByRole('button', { name: /Перенести прогрес/ }).click();
  await expect(page.getByText('прогресу немає')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Пройдено ліній: 1')).toBeVisible();
});

test('dragging a piece makes the move', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse drag on desktop; touch is covered by the board unit tests');
  await page.locator('nav.tabs').getByRole('button', { name: 'Граю' }).click();
  await page.getByRole('button', { name: /^Партія з комп/ }).click();
  await page.getByRole('button', { name: 'білими' }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  const from = await page.locator('.sq[data-sq="g1"]').boundingBox();
  const to = await page.locator('.sq[data-sq="f3"]').boundingBox();
  if (!from || !to) throw new Error('no board');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.pc[data-sq="f3"]')).toHaveClass(/wn/);
});
