"""«Етюди»: розділ зі збірки Тіммана — розв'язування з перевіркою ходів, відомі хибні спроби, перевірка рушієм,
підказки (словами → фігура → поле), перетворення з вибором фігури, розв'язок із варіантами автора, аналіз."""
from playwright.sync_api import sync_playwright
from conftest_helpers import DATA, OUT, open_page, tap, pick

SEC = next(i for i, o in enumerate(DATA) if o['id'] == 'studies')
ST = DATA[SEC]['lines']
idx = {l['st']['num']: i for i, l in enumerate(ST)}

def solve_to(pg, l, ply):
    """Plays the solution (white moves; black answers itself) until S.ply == ply."""
    for i, u in enumerate(l['uci'][:ply]):
        if i % 2 == 0:
            pg.wait_for_function(f'S.ply=={i} && !S.busy', timeout=20000)
            tap(pg, u[:2], u[2:4], 0)
            if len(u) == 5: pg.click(f'.promo-pc[data-p="{u[4]}"]')
    pg.wait_for_function(f'S.ply=={ply} && !S.busy', timeout=20000)

with sync_playwright() as p:
    br, pg, errs = open_page(p)
    assert len(ST) == 91 and all(l['side'] == 'w' and l['fen0'].split()[1] == 'w' for l in ST)

    # вибір етюду одразу відкриває розв'язування; підписи режимів інші, «Граю за» немає
    pick(pg, SEC, idx[13])
    assert pg.evaluate('S.mode') == 'train', pg.evaluate('S.mode')
    assert pg.text_content('#mode [data-m="train"] span') == "Розв'язувати"
    assert pg.text_content('#mode [data-m="view"] span') == "Розв'язок"
    assert pg.is_hidden('#bSide')
    msg = pg.text_content('#msg'); assert 'Етюд №13' in msg and 'виграють' in msg, msg
    assert 'Про етюд' in pg.text_content('#hPlan') and 'тура' in pg.text_content('#plan'), pg.text_content('#plan')
    assert pg.evaluate("document.querySelectorAll('#layer .pc').length") == 7   # стартова позиція етюду, не партії
    pg.screenshot(path=f'{OUT}/studies_start.png')

    # підказка: спершу словами (без підсвітки), потім фігура, потім поле
    pg.click('#bHint'); assert 'ходить' in pg.text_content('#msg') and pg.locator('.sq.hint').count() == 0
    pg.click('#bHint'); assert pg.locator('.sq.hint').count() == 1
    pg.click('#bHint'); assert pg.locator('.sq.hint').count() == 2

    # хід, якого фігура зробити не може, — просто знімає вибір, без помилки
    tap(pg, 'b6', 'b8'); assert pg.evaluate('S.mistakes') == 0 and pg.evaluate('S.sel') is None

    # відома хибна спроба автора: 3.Kg7? — помилка зі спростуванням
    solve_to(pg, ST[idx[13]], 4)
    tap(pg, 'h6', 'g7', 300)
    msg = pg.inner_text('#msg'); assert 'хибний' in msg and '4.' in msg and pg.locator('#msg .stv .fig').count() > 3, msg
    assert pg.evaluate('S.mistakes') == 1 and pg.evaluate('S.ply') == 4
    pg.screenshot(path=f'{OUT}/studies_try.png')

    # невідомий хід перевіряє рушій: Реті, 1.Kh7? (лише 1.Kg7! рятує) — програє
    pick(pg, SEC, idx[1])
    tap(pg, 'h8', 'h7', 200)
    pg.wait_for_function("!S.busy && !/перевіряю/.test(document.getElementById('msg').textContent)", timeout=20000)
    msg = pg.inner_text('#msg'); assert 'не досягає мети' in msg, msg
    assert pg.evaluate('S.mistakes') == 1
    # розв'язок до кінця — етюд зараховано
    solve_to(pg, ST[idx[1]], 0)
    for i, u in enumerate(ST[idx[1]]['uci']):
        if i % 2 == 0:
            pg.wait_for_function(f'S.ply=={i} && !S.busy', timeout=20000); tap(pg, u[:2], u[2:4], 0)
    pg.wait_for_function('S.done', timeout=20000)
    assert "Етюд розв'язано" in pg.text_content('#msg')
    assert pg.evaluate("JSON.parse(localStorage.getItem('openingTrainer'))['st-1'].runs") == 1

    # перетворення на туру (Надарейшвілі, 8.a8=R): ферзь — помилка або «теж», тура — далі за розв'язком
    l86 = ST[idx[86]]; pick(pg, SEC, idx[86]); solve_to(pg, l86, 14)
    tap(pg, 'a7', 'a8', 200); assert pg.locator('.promo-pc').count() == 4
    pg.click('.promo-pc[data-p="r"]'); pg.wait_for_function('S.ply >= 15', timeout=5000)

    # «Розв'язок»: коментарі й варіанти автора під ходом
    pick(pg, SEC, idx[13]); pg.click('#mode button[data-m="view"]')
    pg.evaluate('go(5)'); pg.wait_for_timeout(200)
    assert pg.locator('#msg .stv').count() >= 1 and '3.' in pg.inner_text('#msg .stv'), pg.inner_text('#msg')
    pg.screenshot(path=f'{OUT}/studies_view.png')

    # аналіз: варіанти автора — у дереві (не зберігаються, не видаляються)
    pg.click('#mode button[data-m="an"]'); pg.wait_for_timeout(300)
    nb = pg.evaluate('S.an.nodes.filter(n => n && n.book).length'); assert nb > 10, nb
    bid = pg.evaluate('S.an.nodes.find(n => n && n.book).id'); pg.evaluate(f'anGo({bid})')
    assert pg.is_disabled('#aDel') and 'варіант автора' in pg.text_content('#msg')
    assert pg.evaluate("localStorage.getItem('openingTrainerAn')") in (None, '{}')
    assert pg.evaluate('S.an.nodes[0].fen') == ST[idx[13]]['fen0']

    # бібліотека: «етюди», мітка мети, комп'ютер не грає етюди як дебютну книгу
    assert pg.evaluate('BOOK_SECTIONS().every(o => o.id !== "studies")')
    pg.click('#lineBar'); pg.wait_for_selector('#lib.open #chips')
    assert '91 етюд' in pg.text_content('#secInfo') and 'білі виграють' in pg.text_content('#chips')
    pg.screenshot(path=f'{OUT}/studies_lib.png'); pg.keyboard.press('Escape')
    assert pg.evaluate('document.documentElement.scrollWidth') <= 390
    assert not errs, errs
    br.close()
print('studies: ok')
