import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const mate1 = readFileSync(new URL('./fixtures/puzzle_mate1.json', import.meta.url), 'utf8');

test('the first screen: a ready board, Leo, and the choice beside it', async ({ page }, info) => {
  await page.goto('./');
  // Nothing to choose first: the board is set up for a game.
  await expect(page.locator('.board-host .pc')).toHaveCount(32);
  await expect(page.getByRole('button', { name: /^Партія/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Почати партію' })).toBeVisible();
  await expect(page.getByTestId('coach-say')).toContainText('Почати');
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

  // Leo waves hello when he first appears; tapping him: he shows «окей» with his paw, then rests again.
  const leo = page.getByTestId('leopard').first();
  await expect(leo).toHaveAttribute('data-mood', 'hi');
  await expect(leo).toHaveAttribute('data-mood', 'idle');
  await page.locator('.leo-btn').first().click();
  await expect(leo).toHaveAttribute('data-mood', 'ok');
  await expect(leo).toHaveAttribute('data-mood', 'idle', { timeout: 5000 });
});

test('a solved puzzle: Leo cheers and the choice is remembered', async ({ page }) => {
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
  await expect(page.getByTestId('leopard').first()).toHaveAttribute('data-mood', 'ok');
  await expect(page.getByTestId('coach-say')).toContainText(/Окей|Супер|Чудово/);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Задачі/ })).toHaveAttribute('aria-pressed', 'true');
});

test('a wrong move: Leo is sad and comforts, then cheers for the right one', async ({ page }) => {
  await page.route('https://lichess.org/api/puzzle/**', (route) =>
    route.fulfill({ contentType: 'application/json', body: mate1 }),
  );
  await page.goto('./');
  await page.getByRole('button', { name: /^Задачі/ }).click();
  await expect(page.getByRole('status')).toContainText('Знайди найкращий хід');
  const leo = page.getByTestId('leopard').first();
  await page.locator('.board-host .sq[data-sq="d7"]').click();
  await page.locator('.board-host .sq[data-sq="d6"]').click();
  await expect(leo).toHaveAttribute('data-mood', 'sad');
  await expect(page.getByTestId('coach-say')).toContainText(
    /Нічого страшного|Подумаймо|промахуються|Не сумуй/,
  );
  await page.locator('.board-host .sq[data-sq="d7"]').click();
  await page.locator('.board-host .sq[data-sq="d5"]').click();
  await expect(leo).toHaveAttribute('data-mood', 'ok');
});

test('a game: small Leo beside it thinks while the computer picks a move', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'білими' }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  const mini = page.locator('.status [data-testid="leopard"]');
  await expect(mini).toHaveAttribute('data-mood', 'idle');
  // Every mood the small Leo shows is written down: the computer's move can be quick.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { moods: string[] }).moods = seen;
    const note = () => {
      const m = document.querySelector('.status [data-testid="leopard"]')?.getAttribute('data-mood');
      if (m && seen.at(-1) !== m) seen.push(m);
    };
    new MutationObserver(note).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  // 1.a3 is not in the opening book: the engine has to think.
  await page.locator('.board-host .sq[data-sq="a2"]').click();
  await page.locator('.board-host .sq[data-sq="a3"]').click();
  await expect(page.locator('.moves li .mv')).toHaveCount(2, { timeout: 20_000 });
  await expect(mini).toHaveAttribute('data-mood', 'idle');
  expect(await page.evaluate(() => (window as unknown as { moods: string[] }).moods)).toContain('think');
});

test('themes: Leopard by default, Classic in the profile, kept after a reload', async ({ page }) => {
  await page.goto('./#profile');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-skin', 'leo');
  await page.getByRole('button', { name: /Класика/ }).click();
  await expect(html).toHaveAttribute('data-skin', 'classic');
  await page.reload();
  await expect(html).toHaveAttribute('data-skin', 'classic');
  await page.getByRole('button', { name: /Леопард сонячна/ }).click();
  await expect(html).toHaveAttribute('data-skin', 'leo');
});

test('«Дебюти» open with a line on the board; the list beside it; the last line is remembered', async ({
  page,
}) => {
  await page.goto('./#library');
  // No list to dig through first: the first line is already on the board.
  await expect(page.locator('.board-host .pc')).toHaveCount(32);
  await expect(page.locator('.lib-line[aria-current="true"]')).toHaveCount(1);
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await expect(page.getByRole('heading', { name: 'Дитячий мат' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Дитячий мат' })).toBeVisible();
});
