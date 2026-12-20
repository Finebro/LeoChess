import { expect, test } from '@playwright/test';

// Installable app: manifest, and the offline cache lets the app open and work with no internet.
test.use({ serviceWorkers: 'allow' });

test('the app is installable and works offline after the first visit', async ({ page, context }) => {
  await page.goto('./#path');
  await expect(page.getByRole('heading', { name: 'Мій шлях' })).toBeVisible();

  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
    return href ? (await fetch(href)).json() : null;
  });
  expect(manifest).toMatchObject({ short_name: 'SevenChess', display: 'standalone', start_url: './' });

  // The first visit installs the cache; wait until it controls the page.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) =>
        navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }),
      );
  });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Мій шлях' })).toBeVisible();
  await page.getByRole('button', { name: /Дебюти/ }).click();
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect(page.locator('.pc[data-sq="e4"]')).toHaveClass(/wp/);

  // Stockfish (a worker with its wasm) also starts from the cache: a game against the computer.
  await page.locator('nav.tabs').getByRole('button', { name: /Грати/ }).click();
  await page.getByRole('button', { name: 'білими' }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  const board = page.locator('.board-host');
  await board.locator('.sq[data-sq="d2"]').click();
  await board.locator('.sq[data-sq="d4"]').click();
  await expect(page.locator('.moves li .mv')).toHaveCount(2, { timeout: 20_000 });
  await page.getByRole('button', { name: /Вийти/ }).click();
  await page.getByRole('button', { name: /Профіль/ }).click();
  await expect(page.getByText('Рушій: wasm')).toBeVisible();
  await context.setOffline(false);
});
