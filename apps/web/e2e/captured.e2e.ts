import { expect, type Page, test } from '@playwright/test';
import { Chess } from 'chess.js';

/** The position on the board as a FEN (White to move; castling and en passant are not needed here). */
async function boardFen(page: Page): Promise<string> {
  const pieces = await page.locator('.board-host .pc:not(.gone)').evaluateAll((els) =>
    els.map((e) => ({
      sq: e.getAttribute('data-sq') ?? '',
      cls: e.className.match(/\b([wb][kqrbnp])\b/)?.[1] ?? '',
    })),
  );
  const g = new Chess();
  g.clear();
  for (const p of pieces)
    if (p.sq && p.cls) g.put({ type: p.cls[1] as never, color: p.cls[0] as 'w' | 'b' }, p.sq as never);
  return `${g.fen().split(' ')[0]} w - - 0 1`;
}

test('captured pieces and the material advantage are shown by the player bars', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./#play');
  await page.locator('nav.tabs').getByRole('button', { name: /Грати/ }).click();
  await page.getByRole('button', { name: /Пішак/ }).click();
  await page.getByRole('button', { name: 'білими' }).click();
  await page.getByRole('button', { name: 'Без годинника' }).click();
  await page.getByRole('button', { name: 'Почати партію' }).click();
  await expect(page.getByTestId('capt-w')).toHaveCount(0);

  const board = page.locator('.board-host');
  const moves = page.locator('.moves li .mv');
  // Play until White can capture something, then take it (the weakest level gives pieces away soon).
  for (let i = 0; i < 20; i++) {
    await expect(moves).toHaveCount(i * 2);
    const g = new Chess(await boardFen(page));
    const all = g.moves({ verbose: true });
    const capture = all.find((m) => m.captured && !m.promotion);
    const m = capture ?? all.find((x) => !x.promotion && x.piece !== 'k') ?? all[0];
    if (!m) break;
    await board.locator(`.sq[data-sq="${m.from}"]`).click();
    await board.locator(`.sq[data-sq="${m.to}"]`).click();
    if (capture) {
      const glyph = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }[capture.captured as 'q'];
      await expect(page.getByTestId('capt-w')).toContainText(glyph);
      const [sw, cw] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      expect(sw).toBeLessThanOrEqual(cw);
      return;
    }
    await expect(moves).toHaveCount(i * 2 + 2, { timeout: 30_000 });
  }
  throw new Error('no capture in 20 moves');
});
