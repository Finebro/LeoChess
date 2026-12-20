import { expect, type Page, test } from '@playwright/test';

/**
 * Inside Claude the page gets `window.claude.use('sample')`. Here it is replaced by a fake that remembers what it
 * was sent and answers with a fixed text (no network, no Claude).
 */
async function fakeClaude(page: Page, mode: 'answer' | 'slow' | 'refuse' = 'answer') {
  await page.addInitScript((m) => {
    const w = window as unknown as { __asked: unknown[]; claude: unknown };
    w.__asked = [];
    w.claude = {
      use: async (name: string) =>
        name !== 'sample'
          ? null
          : (input: unknown, opts: { signal?: AbortSignal; onText?: (u: { text: string }) => void }) => {
              w.__asked.push(input);
              if (m === 'refuse') return Promise.reject({ code: 'refused' });
              if (m === 'slow')
                return new Promise((_, reject) => {
                  opts.onText?.({ text: 'Подивись на пішака' });
                  opts.signal?.addEventListener('abort', () =>
                    reject({ code: 'cancelled', text: 'Подивись на пішака' }),
                  );
                });
              const text = 'Хороше запитання! Тут грають **2. Nf3** — розвиток і напад на пішака e5.';
              opts.onText?.({ text: text.slice(0, 20) });
              return Promise.resolve({ text });
            },
    };
  }, mode);
}

const lastAsked = (page: Page) =>
  page.evaluate(() => {
    const a = (window as unknown as { __asked: { role: string; content: string }[][] }).__asked;
    return a.at(-1) ?? [];
  });

test('outside Claude there is no chat button', async ({ page }) => {
  await page.goto('./#library');
  await expect(page.getByRole('button', { name: /Спитати Claude/ })).toHaveCount(0);
});

test('training a line: Claude sees the position and the secret move, answers with moves in bold', async ({
  page,
}) => {
  await fakeClaude(page);
  await page.goto('./#library');
  await page.getByRole('button', { name: /Атакуючі мініатюри/ }).click();
  await page.getByRole('button', { name: /Дитячий мат/ }).click();
  await page.getByRole('button', { name: /Тренувати/ }).click();
  await page.getByRole('button', { name: /Спитати Claude/ }).click();
  await expect(page.getByTestId('chat-sees')).toContainText('Дитячий мат');
  await page.getByRole('button', { name: 'Дай підказку' }).click();
  const answer = page.getByTestId('chat-answer').last();
  await expect(answer).toContainText('Хороше запитання!');
  await expect(answer.locator('b', { hasText: '2. Nf3' })).toBeVisible();

  const asked = await lastAsked(page);
  expect(asked[0]?.content).toContain('Інструкції від тренажера SevenChess');
  const q = asked.at(-1)?.content ?? '';
  expect(q).toContain('Режим: Тренування: учень відтворює лінію за білих');
  expect(q).toContain('FEN: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  expect(q).toContain('Секрет (не розкривай одразу): правильний хід зараз — e4');
  expect(q).toContain('Запитання учня: Дай підказку');

  // The conversation is kept after a reload.
  await page.reload();
  await page.getByRole('button', { name: /Спитати Claude/ }).click();
  await expect(page.getByTestId('chat-answer').last()).toContainText('Хороше запитання!');
  // «New conversation» asks once more before clearing.
  await page.getByRole('button', { name: /Нова розмова/ }).click();
  await page.getByRole('button', { name: /Ще раз/ }).click();
  await expect(page.getByTestId('chat-answer')).toHaveCount(0);
});

test('stopping an answer keeps what was written', async ({ page }) => {
  await fakeClaude(page, 'slow');
  await page.goto('./#library');
  await page.getByRole('button', { name: /Спитати Claude/ }).click();
  await page.locator('#chat-input').fill('Що робити?');
  await page.getByRole('button', { name: 'Надіслати' }).click();
  await expect(page.getByTestId('chat-answer').last()).toContainText('Подивись на пішака');
  await page.getByRole('button', { name: 'Зупинити' }).click();
  await expect(page.getByTestId('chat-answer').last()).toContainText('Подивись на пішака …');
  await expect(page.getByRole('button', { name: 'Надіслати' })).toBeVisible();
});

test('a refused question shows a gentle message', async ({ page }) => {
  await fakeClaude(page, 'refuse');
  await page.goto('./#library');
  await page.getByRole('button', { name: /Спитати Claude/ }).click();
  await page.locator('#chat-input').fill('Щось не про шахи');
  await page.locator('#chat-input').press('Enter');
  await expect(page.getByTestId('chat-answer').last()).toContainText('Спитай про шахи трохи інакше');
});
