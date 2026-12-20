import { expect, type Page, test } from '@playwright/test';

/** Puts a reward of `crystals` into the progress log (as the path does when a node is done), then reloads. */
async function giveCrystals(page: Page, crystals: number) {
  await page.evaluate(async (crystals) => {
    const profiles = JSON.parse(localStorage.getItem('sevenchess.profiles') ?? '{}') as { activeId: string };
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
    tx.objectStore('events').add({
      id: '00000000-0000-7000-8000-000000000001',
      profileId: profiles.activeId,
      type: 'reward.granted',
      at: Date.now() - 1000,
      v: 1,
      payload: { source: 'test', ref: 'shop', crystals, xp: 0 },
    });
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  }, crystals);
  await page.reload();
}

test('the shop: wear a free animal, buy a frame with crystals, it stays after a reload', async ({ page }) => {
  await page.goto('./#profile');
  await expect(page.getByTestId('crystals')).toHaveText('0');
  await giveCrystals(page, 40);
  await expect(page.getByTestId('crystals')).toHaveText('40');

  // The crystals in the header open the shop.
  await page.getByRole('button', { name: /Кристали: 40/ }).click();
  await expect(page.getByRole('heading', { name: 'Магазин' })).toBeVisible();
  await expect(page.getByTestId('avatar').first()).toHaveAttribute('aria-label', 'Леопардик Лео');

  // A free animal is worn at once.
  const wolf = page.locator('.shop-item', { hasText: 'Вовчик Вітер' });
  await wolf.getByRole('button', { name: 'Вдягнути' }).click();
  await expect(wolf).toContainText('Вдягнуто');
  await expect(page.getByTestId('avatar').first()).toHaveAttribute('aria-label', 'Вовчик Вітер');

  // Too expensive: the button says how many crystals are missing.
  await expect(
    page.locator('.shop-item', { hasText: 'Дракончик' }).getByRole('button', { name: 'Бракує 40 💎' }),
  ).toBeDisabled();

  // Buying asks once more, then takes the crystals and wears the frame.
  await page.getByRole('tab', { name: 'Рамки' }).click();
  const gold = page.locator('.shop-item', { hasText: 'Золота рамка' });
  await gold.getByRole('button', { name: 'Купити · 35 💎' }).click();
  await gold.getByRole('button', { name: /Точно купити/ }).click();
  await expect(page.getByRole('status')).toHaveText('Куплено: Золота рамка!');
  await expect(page.getByTestId('crystals')).toHaveText('5');
  await expect(gold.getByRole('button', { name: 'Зняти' })).toBeVisible();
  await expect(page.locator('.top .avatar')).toHaveClass(/framed/);

  // Everything is in the progress log: it survives a reload.
  await page.reload();
  await expect(page.getByTestId('crystals')).toHaveText('5');
  await expect(page.locator('.top .avatar')).toHaveClass(/framed/);
  await expect(page.locator('.top .avatar')).toHaveAttribute('aria-label', 'Вовчик Вітер');
  await page.getByRole('tab', { name: 'Рамки' }).click();
  await page
    .locator('.shop-item', { hasText: 'Золота рамка' })
    .getByRole('button', { name: 'Зняти' })
    .click();
  await expect(page.locator('.top .avatar')).not.toHaveClass(/framed/);

  // No sideways scroll on a narrow phone.
  await page.setViewportSize({ width: 320, height: 700 });
  const [sw, cw] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(sw).toBeLessThanOrEqual(cw);
});

test('the profile shows the look and opens the shop', async ({ page }) => {
  await page.goto('./#profile');
  await expect(page.getByText('Мій вигляд')).toBeVisible();
  await page.getByRole('button', { name: 'Магазин', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Магазин' })).toBeVisible();
  await page.getByRole('button', { name: 'Назад', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Профіль' })).toBeVisible();
});
