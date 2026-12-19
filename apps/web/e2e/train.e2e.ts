import { expect, type Page, test } from '@playwright/test';

const noSideScroll = async (page: Page) => {
  const [sw, cw] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(sw).toBeLessThanOrEqual(cw);
};

/** Plays a move by two taps; waits until the piece stands on the target square. */
async function move(page: Page, uci: string) {
  const board = page.locator('.board-host');
  await board.locator(`.sq[data-sq="${uci.slice(0, 2)}"]`).click();
  await board.locator(`.sq[data-sq="${uci.slice(2, 4)}"]`).click();
}

/** Waits for the opponent's move from the line (its target square holds a piece of its colour). */
const waitFor = (page: Page, sq: string, piece: string) =>
  expect(page.locator(`.pc[data-sq="${sq}"]`)).toHaveClass(new RegExp(piece));

test.beforeEach(async ({ page }) => {
  await page.goto('./#library');
});

test('training a line: a wrong move, hints, the finish is recorded', async ({ page }) => {
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await page.getByRole('button', { name: /Тренувати/ }).click();
  await expect(page.getByText('Твій хід!')).toBeVisible();

  // A move that is not in the line counts as a mistake; the position stays.
  await move(page, 'd2d4');
  await expect(page.getByTestId('train-mistakes')).toHaveText('Помилок: 1');
  await expect(page.getByText('Не за лінією')).toBeVisible();
  await expect(page.locator('.pc[data-sq="d2"]')).toHaveClass(/wp/);

  // Hints: the piece, then the square too.
  await page.getByRole('button', { name: /Підказка/ }).click();
  await expect(page.locator('.sq.hint')).toHaveCount(1);
  await expect(page.locator('.sq.hint')).toHaveAttribute('data-sq', 'e2');
  await page.getByRole('button', { name: /Підказка/ }).click();
  await expect(page.locator('.sq.hint')).toHaveCount(2);

  await move(page, 'e2e4');
  await expect(page.locator('.sq.hint')).toHaveCount(0);
  await waitFor(page, 'e5', 'bp');
  await move(page, 'd1h5');
  await waitFor(page, 'c6', 'bn');
  await move(page, 'f1c4');
  await waitFor(page, 'f6', 'bn');
  await noSideScroll(page);
  await move(page, 'h5f7');

  const done = page.getByTestId('train-done');
  await expect(done).toContainText('Лінію пройдено. Помилок: 1');
  await expect(page.getByTestId('train-progress')).toHaveText('Хід 7 з 7');

  // Again — and this time without mistakes.
  await page.getByRole('button', { name: 'Ще раз' }).click();
  for (const [u, sq, pc] of [
    ['e2e4', 'e5', 'bp'],
    ['d1h5', 'c6', 'bn'],
    ['f1c4', 'f6', 'bn'],
  ] as const) {
    await move(page, u);
    await waitFor(page, sq, pc);
  }
  await move(page, 'h5f7');
  await expect(done).toContainText('без помилок');

  // The line card shows the progress, the profile counts the line.
  await page
    .getByRole('button', { name: /Атакуючі мініатюри/ })
    .first()
    .click();
  await expect(page.locator('.line-card.clean', { hasText: 'Дитячий мат' })).toContainText('Пройдено 2');
  await page.getByRole('button', { name: /Профіль/ }).click();
  await expect(page.getByText('Пройдено ліній: 1')).toBeVisible();
});

test('the path opens the line to train and gives crystals for it', async ({ page }) => {
  // The board island is done (as if played in the old version): seed its events into the progress log.
  await page.evaluate(async () => {
    const profiles = JSON.parse(localStorage.getItem('sevenchess.profiles') ?? '{}') as {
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
    const at = Date.now() - 60_000;
    const ev = (i: number, type: string, payload: object) => ({
      id: `00000000-0000-7000-8000-${String(i).padStart(12, '0')}`,
      profileId: profiles.activeId,
      type,
      at: at + i,
      v: 1,
      payload,
    });
    const s = tx.objectStore('events');
    s.add(ev(1, 'coords.played', { mode: 'calm', score: 20, misses: 0 }));
    s.add(ev(2, 'coords.played', { mode: 'time', score: 12, misses: 1 }));
    for (let i = 0; i < 3; i++)
      s.add(
        ev(3 + i, 'puzzle.attempted', {
          puzzleId: `p${i}`,
          rating: 900,
          themes: ['mateIn1'],
          solved: true,
          clean: true,
        }),
      );
    // …and their rewards, as the app records them when a node is done.
    for (const [i, [ref, crystals]] of (
      [
        ['board-calm', 10],
        ['board-time', 10],
        ['board-mate1', 15],
      ] as const
    ).entries())
      s.add(ev(10 + i, 'reward.granted', { source: 'node', ref, crystals, xp: 10 }));
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  });
  await page.goto('./#path');
  await page.reload();
  const go = page.getByRole('button', { name: /Тренувати «Джуоко піано/ });
  await expect(go).toBeVisible();
  await expect(page.getByTestId('crystals')).toHaveText('35');
  await go.click();
  await expect(page.getByRole('heading', { name: /Джуоко піано/ })).toBeVisible();

  const ucis = [
    'e2e4',
    'e7e5',
    'g1f3',
    'b8c6',
    'f1c4',
    'f8c5',
    'c2c3',
    'g8f6',
    'd2d4',
    'e5d4',
    'c3d4',
    'c5b4',
  ];
  const rest = [
    'c1d2',
    'b4d2',
    'b1d2',
    'd7d5',
    'e4d5',
    'f6d5',
    'd1b3',
    'c6e7',
    'e1g1',
    'e8g8',
    'f1e1',
    'c7c6',
  ];
  const all = [...ucis, ...rest];
  for (let i = 0; i < all.length; i += 2) {
    await move(page, all[i] as string);
    await expect(page.getByTestId('train-progress')).toHaveText(`Хід ${i + 2} з ${all.length}`);
  }
  await expect(page.getByTestId('train-done')).toContainText('без помилок');
  await expect(page.getByText('+15 💎')).toBeVisible();
  await expect(page.getByTestId('crystals')).toHaveText('50');
  await page.getByRole('button', { name: /Шлях/ }).click();
  await expect(page.locator('.node.done', { hasText: 'Джуоко піано' })).toBeVisible();
});
