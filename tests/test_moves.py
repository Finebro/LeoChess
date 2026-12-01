"""Запис ходів стовпчиком: рядок = номер, хід білих, хід чорних; коли стовпчик заповнено, ходи йдуть у сусідній;
поточний хід завжди на виду; варіант аналізу — окремим рядком; у грі нові ходи видно без гортання."""
from playwright.sync_api import sync_playwright
from conftest_helpers import open_page, tap

ROWS = "[...document.querySelectorAll('#moves .mr:not(.vr)')].map(r => [...r.children].map(c => c.textContent.trim()))"
COLS = """(sel => { const t = document.querySelector(sel + ' .mtab'), b = t.getBoundingClientRect();
  return { cols: t.classList.contains('cols'), lefts: [...new Set([...t.querySelectorAll('.mr')].map(r => Math.round(r.getBoundingClientRect().left)))].length,
           cur: (() => { const c = t.querySelector('.mv.cur'); if (!c) return null; const r = c.getBoundingClientRect();
                         return r.left >= b.left - 1 && r.right <= b.right + 1; })() }; })"""

with sync_playwright() as p:
    errs = []
    for w in (390, 1280):
        br, pg, e = open_page(p, width=w); errs += e; pg.wait_for_timeout(500)
        n = pg.evaluate('cur().san.length'); pg.evaluate(f'go({n})'); pg.wait_for_timeout(200)
        rows = pg.evaluate(ROWS)
        assert rows[0] == ['1', 'e4', 'e5'], rows[0]                      # number, White, Black in one row
        assert len(rows) == (n + 1) // 2 and [r[0] for r in rows] == [str(i + 1) for i in range(len(rows))]
        c = pg.evaluate(COLS + "('#moves')")
        assert c['cols'] and c['lefts'] >= 2 and c['cur'], f'{w}px: a long line must flow into a second column {c}'
        assert pg.evaluate('document.documentElement.scrollWidth') <= w, f'horizontal page scroll at {w}px'
        # clicking a move in the table still jumps there
        pg.click('#moves .mv[data-p="3"]'); assert pg.evaluate('S.ply') == 3
        # analysis: the main line stays in the table, a side line gets its own row and the Black move continues with «…»
        pg.click('#mode button[data-m="an"]'); pg.wait_for_timeout(300)
        pg.evaluate('anGo(S.an.mainIds[2])'); pg.wait_for_timeout(150)   # after 1.e4 e5 — White plays 2.d4 instead of 2.Nf3
        tap(pg, 'd2', 'd4', 300)
        assert pg.evaluate("document.querySelectorAll('#moves .mr.vr').length") == 1, 'side line must be a row of its own'
        txt = pg.inner_text('#moves .mr.vr'); assert 'd4' in txt, txt
        r2 = pg.evaluate(ROWS); assert r2[1][:2] == ['2', 'f3'] and r2[2][:2] == ['2', '…'], r2[:3]
        br.close()
    # the game: the latest move is always in sight in the strip under the board
    br, pg, e = open_page(p, width=390, height=844); errs += e
    pg.click('#bPlay'); pg.wait_for_selector('#play.open .lvl', state='visible')
    pg.click('#optFrom button[data-from="start"]'); pg.click('#optBook button[data-book=""]'); pg.click('#pStart'); pg.wait_for_timeout(400)
    sans = "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 c4 c6 cxb5 axb5 Nc3 Bb7".split()
    pg.evaluate("s => { Bot.cancel(); const P = S.pl; for (const m of s){ const r = P.g.move(m); P.sans.push(r.san); P.ucis.push(r.from + r.to); } P.over = true; render(); }", sans)
    pg.wait_for_timeout(200)
    c = pg.evaluate(COLS + "('#mstrip')")
    assert c['cols'] and c['cur'], f'game strip: the last move must be visible {c}'
    assert pg.evaluate('document.documentElement.scrollWidth') <= 390
    br.close()
    assert not errs, errs
    print('moves table: passed')
