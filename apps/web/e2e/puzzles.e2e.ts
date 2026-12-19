import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/puzzle_${name}.json`, import.meta.url), 'utf8');

/** Lichess is replaced by saved puzzles: no internet needed. */
async function mockLichess(page: Page, name: string) {
  let calls = 0;
  await page.route('https://lichess.org/api/puzzle/**', (route) => {
    calls++;
    return route.fulfill({ contentType: 'application/json', body: fixture(name) });
  });
  return () => calls;
}

async function move(page: Page, uci: string) {
  await page.locator(`.board-host .sq[data-sq="${uci.slice(0, 2)}"]`).click();
  await page.locator(`.board-host .sq[data-sq="${uci.slice(2, 4)}"]`).click();
}

test('a puzzle with a reply: wrong move, hint, solved — not clean', async ({ page }) => {
  await mockLichess(page, 'fork');
  await page.goto('./#drills');
  await page.getByRole('button', { name: /Задачі/ }).click();
  await page.getByRole('button', { name: /Вилка/ }).click();
  await page.getByRole('button', { name: 'Почати' }).click();
  await expect(page.getByRole('status')).toContainText('Знайди найкращий хід за білих');
  await expect(page.getByTestId('puz-info')).toContainText('Рейтинг задачі 1345');

  await move(page, 'e1e2');
  await expect(page.getByRole('status')).toContainText('Не той хід');
  await page.getByRole('button', { name: /Підказка/ }).click();
  await expect(page.locator('.board-host .sq.hint')).toHaveAttribute('data-sq', 'e1');
  await move(page, 'e1e7');
  await expect(page.getByRole('status')).toContainText('Продовжуй');
  await expect(page.locator('.board-host .pc[data-sq="d7"]')).toHaveClass(/bq/);
  await move(page, 'e7f6');
  await expect(page.getByRole('status')).toContainText('з підказкою');
  await expect(page.getByTestId('puz-info')).toContainText('Теми: Ендшпіль');
  await expect(page.getByRole('link', { name: /Відкрити на Lichess/ })).toHaveAttribute(
    'href',
    'https://lichess.org/training/1jwoi',
  );
  await page.getByRole('button', { name: /Профіль/ }).click();
  await expect(page.getByText(/Рейтинг задач: \d+/)).toBeVisible();
});

test('without the internet: a clear message, «Наступна» tries again', async ({ page }) => {
  let online = false;
  await page.route('https://lichess.org/api/puzzle/**', (route) =>
    online ? route.fulfill({ contentType: 'application/json', body: fixture('mate1') }) : route.abort(),
  );
  await page.goto('./#drills');
  await page.getByRole('button', { name: /Задачі/ }).click();
  await page.getByRole('button', { name: 'Почати' }).click();
  await expect(page.getByRole('status')).toContainText('потрібен інтернет');
  online = true;
  await page.getByRole('button', { name: /Наступна/ }).click();
  await expect(page.getByRole('status')).toContainText('Знайди найкращий хід');
});

test('the path: three mates in one finish the board island', async ({ page }) => {
  await mockLichess(page, 'mate1');
  await page.goto('./#path');
  // The two «Знайди поле» nodes are done (with their rewards), as if played before.
  await page.evaluate(async () => {
    const { activeId } = JSON.parse(localStorage.getItem('sevenchess.profiles') ?? '{}') as {
      activeId: string;
    };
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
    const s = tx.objectStore('events');
    const at = Date.now() - 60_000;
    const ev = (i: number, type: string, payload: object) =>
      s.add({
        id: `00000000-0000-7000-8000-${String(i).padStart(12, '0')}`,
        profileId: activeId,
        type,
        at: at + i,
        v: 1,
        payload,
      });
    ev(1, 'coords.played', { mode: 'calm', score: 20, misses: 0 });
    ev(2, 'coords.played', { mode: 'time', score: 12, misses: 0 });
    ev(3, 'reward.granted', { source: 'node', ref: 'board-calm', crystals: 10, xp: 10 });
    ev(4, 'reward.granted', { source: 'node', ref: 'board-time', crystals: 10, xp: 10 });
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  });
  await page.reload();
  await expect(page.getByText('Розв’яжи задачі: 3 — тема «Мат в 1 хід»')).toBeVisible();
  await expect(page.getByTestId('crystals')).toHaveText('20');
  await page.getByRole('button', { name: /Розв’язувати задачі/ }).click();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByRole('status')).toContainText('Знайди найкращий хід');
    await move(page, 'd7d5');
    await expect(page.getByRole('status')).toContainText('Розв’язано!');
    if (i < 2) await page.getByRole('button', { name: /Наступна/ }).click();
  }
  await expect(page.getByTestId('crystals')).toHaveText('35');
  await page.locator('nav.tabs').getByRole('button', { name: /Шлях/ }).click();
  await expect(page.locator('.node.done', { hasText: 'Три мати в один хід' })).toBeVisible();
});

test('promotion: the learner chooses the piece; Escape cancels; the piece must match', async ({ page }) => {
  await mockLichess(page, 'promo');
  await page.goto('./#drills');
  await page.getByRole('button', { name: /Задачі/ }).click();
  await page.getByRole('button', { name: 'Почати' }).click();
  await expect(page.getByRole('status')).toContainText('Знайди найкращий хід за білих');
  const picker = page.getByRole('dialog', { name: 'Вибери фігуру' });

  await move(page, 'b7a8');
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('button')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await expect(page.locator('.board-host .pc[data-sq="b7"]')).toHaveClass(/wp/);

  await move(page, 'b7a8');
  await picker.getByRole('button', { name: 'Тура' }).click();
  await expect(page.getByRole('status')).toContainText('Не той хід');

  await move(page, 'b7a8');
  await picker.getByRole('button', { name: 'Ферзь' }).click();
  await expect(page.locator('.board-host .pc.wq[data-sq="a8"]')).toHaveCount(1);
  await expect(page.getByRole('status')).toContainText('не з першої спроби');
});
