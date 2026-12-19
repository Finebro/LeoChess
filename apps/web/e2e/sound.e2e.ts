import { expect, type Page, test } from '@playwright/test';

type SoundApi = { last(): string; count(): number; src(): string };
const snd = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __sound: SoundApi }).__sound;
    return { last: s.last(), count: s.count(), src: s.src() };
  });

test('moves sound with the wooden recordings; the profile switch turns sound off', async ({ page }) => {
  await page.goto('./#library');
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect.poll(async () => (await snd(page)).last).toBe('move');
  // The recordings load after the first touch; then moves use them, not the synthesized knock.
  await expect.poll(async () => (await snd(page)).src).toBe('rec');
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect.poll(async () => (await snd(page)).count).toBeGreaterThanOrEqual(1);

  await page
    .locator('nav.tabs')
    .getByRole('button', { name: /Профіль/ })
    .click();
  const box = page.getByLabel('🔊 Звук ходів');
  await expect(box).toBeChecked();
  await box.uncheck();
  await page
    .locator('nav.tabs')
    .getByRole('button', { name: /Дебюти/ })
    .click();
  const before = (await snd(page)).count;
  await page.getByRole('button', { name: 'Далі' }).click();
  await expect.poll(async () => (await snd(page)).last).toBe('move');
  expect((await snd(page)).count).toBe(before);
  // The choice is kept.
  await page.reload();
  await page
    .locator('nav.tabs')
    .getByRole('button', { name: /Профіль/ })
    .click();
  await expect(page.getByLabel('🔊 Звук ходів')).not.toBeChecked();
});
