import { expect, type Page, test } from '@playwright/test';

const noSideScroll = async (page: Page) => {
  const [sw, cw] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(sw).toBeLessThanOrEqual(cw);
};

/** Taps the square whose name is shown; returns it. */
async function hitTarget(page: Page): Promise<string> {
  const target = page.getByTestId('co-target');
  await expect(target).toHaveText(/^[a-h][1-8]$/);
  const sq = (await target.textContent()) as string;
  await page.locator(`.board-host .sq[data-sq="${sq}"]`).click();
  return sq;
}

test('the path opens «Знайди поле»: 20 calm squares finish the first node', async ({ page }) => {
  await page.goto('./#path');
  await page.getByRole('button', { name: /Грати «Знайди поле»/ }).click();
  await expect(page.getByRole('button', { name: /^Знайди поле/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Спокійно/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Почати!' }).click();
  // The round takes the whole screen; a countdown first.
  await expect(page.locator('nav.tabs')).toBeHidden();
  await expect(page.getByTestId('co-countdown')).toBeVisible();

  // A miss: the hint explains, the counter goes up.
  const first = page.getByTestId('co-target');
  await expect(first).toHaveText(/^[a-h][1-8]$/, { timeout: 5000 });
  const target = (await first.textContent()) as string;
  const wrong = target === 'a1' ? 'h8' : 'a1';
  await page.locator(`.board-host .sq[data-sq="${wrong}"]`).click();
  await expect(page.getByTestId('co-right')).toHaveText('1');
  await expect(page.getByRole('status')).toContainText(`Це ${wrong}.`);
  // Two more misses light the square itself.
  await page.locator(`.board-host .sq[data-sq="${wrong}"]`).click();
  await expect(page.locator('.board-host .sq.hint')).toHaveCount(8);
  await page.locator(`.board-host .sq[data-sq="${wrong}"]`).click();
  await expect(page.locator('.board-host .sq.hint')).toHaveCount(1);
  await noSideScroll(page);

  for (let i = 0; i < 20; i++) {
    await hitTarget(page);
    if (i < 19) await expect(page.getByTestId('co-score')).toHaveText(`${i + 1}/20`);
  }
  const result = page.getByTestId('co-result');
  await expect(result).toContainText('помилок: 3');
  await expect(result).toContainText('Перший рекорд');
  await page.getByRole('button', { name: 'Вийти' }).click();
  await expect(page.getByText('Найшвидше з боку білих')).toBeVisible();
  // Back on the path: the first node is done and paid.
  await page.goto('./#path');
  await expect(page.getByTestId('crystals')).toHaveText('10');
  await expect(page.locator('.node.done', { hasText: 'Знайди 15 полів' })).toBeVisible();
});

test('30 seconds on time: the round ends by itself and counts the squares', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#drills');
  await page.getByRole('button', { name: /Знайди поле/ }).click();
  await page.getByRole('button', { name: /На швидкість/ }).click();
  await page.getByRole('button', { name: 'чорних' }).click();
  await page.getByRole('button', { name: 'Почати!' }).click();
  await page.clock.runFor(2500);
  // Seen from black: a8 is at the bottom right.
  const a8 = await page.locator('.board-host .sq[data-sq="a8"]').boundingBox();
  const h1 = await page.locator('.board-host .sq[data-sq="h1"]').boundingBox();
  expect(a8 && h1 && a8.y > h1.y && a8.x > h1.x).toBe(true);
  for (let i = 0; i < 3; i++) await hitTarget(page);
  await expect(page.getByTestId('co-score')).toHaveText('3');
  await page.clock.runFor(31_000);
  const result = page.getByTestId('co-result');
  await expect(result).toContainText('3 поля за 30 секунд');
  await expect(result).toContainText('До наступної зірки: ще 2 поля');
  await page.getByRole('button', { name: /Ще раз/ }).click();
  await expect(page.getByTestId('co-countdown')).toBeVisible();
  await page.getByRole('button', { name: /Вийти/ }).click();
  await expect(page.getByText('Рекорд з боку чорних: 3')).toBeVisible();
});
