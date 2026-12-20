import { expect, test } from '@playwright/test';

test('a game with a 1-minute clock: time runs for the side to move, the flag ends the game', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('./#play');
  await page.locator('nav.tabs').getByRole('button', { name: /Грати/ }).click();
  await page.getByRole('button', { name: /Пішак/ }).click();
  await page.getByRole('button', { name: 'білими' }).click();
  await page.getByRole('button', { name: '1 хв' }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  await expect(page.getByTestId('clock-w')).toHaveText('1:00');
  await expect(page.getByTestId('clock-b')).toHaveText('1:00');

  await page.clock.runFor(5_000);
  await expect(page.getByTestId('clock-w')).toHaveText('0:55');
  await expect(page.getByTestId('clock-w')).toHaveClass(/run/);
  // My move: the computer answers from the book at once, and my clock runs again.
  const board = page.locator('.board-host');
  await board.locator('.sq[data-sq="e2"]').click();
  await board.locator('.sq[data-sq="e4"]').click();
  await expect(page.locator('.moves li .mv')).toHaveCount(2);
  await expect(page.getByTestId('clock-b')).toHaveText(/^(1:00|0:59)$/);

  await page.clock.runFor(56_000);
  await expect(page.getByRole('status')).toContainText('Час вийшов — поразка.');
  await expect(page.getByTestId('clock-w')).toHaveText('0,0');
  // A lost game: the small Leo beside it is sad with the learner.
  await expect(page.locator('.status [data-testid="leopard"]')).toHaveAttribute('data-mood', 'sad');
  await page
    .locator('nav.tabs')
    .getByRole('button', { name: /Профіль/ })
    .click();
  await expect(page.getByText(/Партій: 1/)).toBeVisible();

  // The choice of the clock is kept for the next game.
  await page.locator('nav.tabs').getByRole('button', { name: /Грати/ }).click();
  await page.getByRole('button', { name: 'Закрити партію' }).click();
  await expect(page.getByRole('button', { name: '1 хв' })).toHaveAttribute('aria-pressed', 'true');
});

test('leaving the full-screen game puts it on hold: the clock stops, the game goes on later', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('./#play');
  await page.locator('nav.tabs').getByRole('button', { name: /Грати/ }).click();
  await page.getByRole('button', { name: 'білими' }).click();
  await page.getByRole('button', { name: '3 хв' }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  await expect(page.locator('nav.tabs')).toBeHidden();
  await expect(page.locator('header.top')).toBeHidden();
  await page.clock.runFor(10_000);
  await expect(page.getByTestId('clock-w')).toHaveText('2:50');

  await page.getByRole('button', { name: /Вийти/ }).click();
  await expect(page.locator('nav.tabs')).toBeVisible();
  await page.clock.runFor(30_000);
  await expect(page.getByTestId('clock-w')).toHaveText('2:50');
  // While on hold the board does not take moves.
  await page.locator('.board-host .sq[data-sq="e2"]').click();
  await expect(page.locator('.board-host .sq.dest')).toHaveCount(0);

  await page.getByRole('button', { name: /Продовжити партію/ }).click();
  await expect(page.locator('nav.tabs')).toBeHidden();
  await page.clock.runFor(5_000);
  await expect(page.getByTestId('clock-w')).toHaveText('2:45');
});
