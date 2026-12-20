import { expect, type Page, test } from '@playwright/test';

/** Seeds a reward into the progress log of the active profile (as the path does), then reloads. */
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
      id: '00000000-0000-7000-8000-000000000042',
      profileId: profiles.activeId,
      type: 'reward.granted',
      at: Date.now() - 1000,
      v: 1,
      payload: { source: 'bonus', ref: 'backup-test', crystals, xp: 0 },
    });
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  }, crystals);
  await page.reload();
}

test('progress goes to another device in a file; opening it again adds nothing', async ({
  browser,
}, info) => {
  // Device 1: some progress, saved to a file.
  const one = await browser.newContext(info.project.use);
  const a = await one.newPage();
  await a.goto('./#profile');
  await giveCrystals(a, 40);
  await expect(a.getByTestId('crystals')).toHaveText('40');
  const [download] = await Promise.all([
    a.waitForEvent('download'),
    a.getByRole('button', { name: '💾 Зберегти у файл' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^sevenchess-progress-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();
  await expect(a.getByTestId('backup-status')).toHaveText('Збережено подій: 1.');

  // Device 2: a fresh profile of its own; the file adds the progress.
  const two = await browser.newContext(info.project.use);
  const b = await two.newPage();
  await b.goto('./#profile');
  await expect(b.getByTestId('crystals')).toHaveText('0');
  await b.locator('#backup-file').setInputFiles(file);
  await expect(b.getByTestId('backup-status')).toHaveText('Додано подій: 1.');
  await expect(b.getByTestId('crystals')).toHaveText('40');
  await b.locator('#backup-file').setInputFiles(file);
  await expect(b.getByTestId('backup-status')).toHaveText('Усе з цього файлу вже є.');
  await b.reload();
  await expect(b.getByTestId('crystals')).toHaveText('40');

  // Any other file is refused with a plain message.
  await b.locator('#backup-file').setInputFiles({
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello": 1}'),
  });
  await expect(b.getByTestId('backup-status')).toHaveText('Це не файл прогресу SevenChess.');
  await one.close();
  await two.close();
});
