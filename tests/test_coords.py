"""«Знайди поле»: гра на назви полів. Відлік, правильне/хибне поле, підказки в спокійному режимі (стовпчик, потім поле),
таймер 30 с і кінець гри, зірки й рекорди, гра чорними (перевернута дошка), підписи й фігури, вихід у тренажер
і в інші режими без залишених таймерів, жодного горизонтального прокручування на 320–390 px."""
from playwright.sync_api import sync_playwright
from conftest_helpers import open_page

def start(pg, mode=None, side=None, labels=None, pieces=None):
    """Opens the sheet, picks the options with its own buttons and switches, starts and waits for «Вперед!»."""
    pg.click('#bCoord') if pg.is_visible('#bCoord') else pg.click('#coSet')
    pg.wait_for_selector('#coords.open'); pg.wait_for_timeout(300)
    if mode: pg.click(f'#optCoMode [data-cmode="{mode}"]')
    if side: pg.click(f'#optCoSide [data-cside="{side}"]')
    if labels is not None: pg.set_checked('#optCoLabels', labels, force=True)
    if pieces is not None: pg.set_checked('#optCoPieces', pieces, force=True)
    pg.click('#coStart'); pg.wait_for_function('S.co && S.co.live', timeout=5000)

def target(pg): return pg.evaluate('S.co.target')
def wrong(pg):
    t = target(pg); return next(f + r for f in 'abcdefgh' for r in '12345678' if f != t[0] and r != t[1])

with sync_playwright() as p:
    errs = []
    br, pg, e = open_page(p, 390, 844); errs += e
    # the sheet: modes, sides, switches
    pg.click('#bCoord'); pg.wait_for_selector('#coords.open')
    assert pg.is_visible('#optCoMode button[data-cmode="time"].on') and pg.is_checked('#optCoLabels') and not pg.is_checked('#optCoPieces')
    pg.click('[data-close="coords"]'); pg.wait_for_timeout(300)

    # ---- on time: countdown first, the board does not answer until «Вперед!»
    pg.evaluate("localStorage.removeItem('openingTrainerCoords')")
    pg.click('#bCoord'); pg.wait_for_selector('#coords.open'); pg.wait_for_timeout(300); pg.click('#coStart'); pg.wait_for_timeout(200)
    assert pg.is_visible('#coOver .co-cd') and pg.evaluate("document.body.classList.contains('focus') && S.mode") == 'coord'
    assert not pg.is_visible('header.top') and pg.is_visible('#coTop') and pg.is_visible('#ctrlCoord') and not pg.is_visible('#mstrip')
    assert not pg.evaluate('S.co.live')
    pg.wait_for_function('S.co.live', timeout=5000); assert not pg.is_visible('#coOver')
    assert pg.evaluate("Object.keys(pieces).length") == 0, 'no pieces by default'
    assert pg.evaluate("document.querySelectorAll('.sq .co').length") == 16 and pg.is_visible('.sq .co.f'), 'labels on the edges'

    t = target(pg); assert pg.inner_text('#coTarget') == t
    pg.click(f'.sq[data-sq="{t}"]'); pg.wait_for_timeout(80)
    assert pg.evaluate('[S.co.score, S.co.streak, S.co.miss]') == [1, 1, 0]
    assert pg.inner_text('#coScore') == '1' and target(pg) != t and pg.evaluate('Sound.last()') == 'ok'
    w = wrong(pg); pg.click(f'.sq[data-sq="{w}"]'); pg.wait_for_timeout(80)
    assert pg.evaluate('[S.co.score, S.co.streak, S.co.miss]') == [1, 0, 1] and pg.evaluate('Sound.last()') == 'error'
    assert pg.evaluate("document.querySelector('#layer .co-pop.bad').textContent") == w, 'the tapped square is named'
    assert w in pg.inner_text('#msg') and target(pg) in pg.inner_text('#msg')
    # a streak of five cheers
    for _ in range(5):
        pg.click(f'.sq[data-sq="{target(pg)}"]'); pg.wait_for_timeout(40)
    assert '5 поспіль' in pg.inner_text('#msg'), pg.inner_text('#msg')
    # targets never repeat right away
    seen = pg.evaluate('S.co.recent'); assert len(set(seen)) == len(seen)
    # time runs out -> results with stars and a record
    assert 25 <= int(pg.inner_text('#coTime')) <= 30
    pg.evaluate('S.co.end = performance.now() + 100'); pg.wait_for_function('S.co.over', timeout=3000); pg.wait_for_timeout(200)
    assert pg.is_visible('#coOver .co-res') and pg.inner_text('#coOver .co-big') == '6'
    assert pg.evaluate("document.querySelectorAll('.co-stars .ic.on').length") == 1, '6 squares = 1 star'
    assert 'рекорд' in pg.inner_text('#coOver .co-new').lower()
    assert pg.evaluate("JSON.parse(localStorage.getItem('openingTrainerCoords')).best['time|w']") == 6
    n0 = pg.evaluate('S.co.score'); pg.click('.sq[data-sq="e4"]', force=True); assert pg.evaluate('S.co.score') == n0, 'board is quiet after the end'
    # «Ще раз» from the results: a fresh game, the record stays
    pg.click('#coOver [data-co="again"]'); pg.wait_for_function('S.co.live', timeout=5000)
    assert pg.evaluate('[S.co.score, S.co.miss]') == [0, 0]
    pg.evaluate('S.co.end = performance.now() + 50'); pg.wait_for_function('S.co.over', timeout=3000); pg.wait_for_timeout(150)
    assert 'Рекорд: 6' in pg.inner_text('#coOver'), pg.inner_text('#coOver')
    # leave to the trainer: no timers left, the normal page is back
    pg.click('#coOver [data-co="exit"]'); pg.wait_for_timeout(300)
    assert pg.evaluate('S.mode') == 'view' and pg.is_visible('header.top') and not pg.is_visible('#coTop')
    assert not pg.evaluate("document.querySelector('#board').classList.contains('nocoords')") and pg.evaluate("Object.keys(pieces).length") == 32

    # ---- calm, as Black, no labels, with pieces: hints after two and three misses, 20 squares to finish
    start(pg, mode='calm', side='b', labels=False, pieces=True)
    assert pg.evaluate('S.flip') and pg.evaluate("document.querySelector('#board').classList.contains('nocoords')")
    assert not pg.is_visible('.sq .co.f') and pg.evaluate("Object.keys(pieces).length") == 32
    assert pg.text_content('#coL2') == 'Помилки'
    # black's view: a1 is in the top right corner
    b = pg.eval_on_selector('#board', 'e => e.getBoundingClientRect().toJSON()'); a1 = pg.eval_on_selector('.sq[data-sq="a1"]', 'e => e.getBoundingClientRect().toJSON()')
    assert a1['x'] > b['x'] + b['width'] * .8 and a1['y'] < b['y'] + b['height'] * .2
    t = target(pg)
    pg.click(f'.sq[data-sq="{wrong(pg)}"]'); pg.wait_for_timeout(60)
    assert pg.evaluate("document.querySelectorAll('.sq.cofile').length") == 0
    msg = pg.inner_text('#msg'); assert 'зліва' in msg and 'знизу' in msg, msg
    pg.click(f'.sq[data-sq="{wrong(pg)}"]'); pg.wait_for_timeout(60)
    assert pg.evaluate("[...document.querySelectorAll('.sq.cofile')].map(e => e.dataset.sq[0])") == [t[0]] * 8, 'the column lights up'
    pg.click(f'.sq[data-sq="{wrong(pg)}"]'); pg.wait_for_timeout(60)
    assert pg.evaluate("[...document.querySelectorAll('.sq.hint')].map(e => e.dataset.sq)") == [t], 'then the square itself'
    # the wording for Black counts from the player's left and bottom
    f = 'abcdefgh'.index(t[0]); ords = ['перший', 'другий', 'третій', 'четвертий', "п'ятий", 'шостий', 'сьомий', 'восьмий']
    assert f'{ords[7 - f]} зліва' in pg.inner_text('#msg'), pg.inner_text('#msg')
    for i in range(20):
        pg.click(f'.sq[data-sq="{target(pg)}"]'); pg.wait_for_timeout(30)
        if i == 0: assert pg.evaluate("document.querySelectorAll('.sq.cofile, .sq.hint').length") == 0, 'hints go with the next square'
    pg.wait_for_function('S.co.over', timeout=3000); pg.wait_for_timeout(200)
    assert pg.inner_text('#coScore') == '20/20' and '3' in pg.inner_text('#coTime')
    assert pg.evaluate("document.querySelectorAll('.co-stars .ic.on').length") == 2, '3 mistakes = 2 stars'
    assert pg.evaluate("JSON.parse(localStorage.getItem('openingTrainerCoords')).best['calm|b']") > 0
    assert pg.evaluate('document.documentElement.scrollWidth') <= 390

    # ---- leaving mid-game for the computer game or puzzles stops the clock
    start(pg, mode='time', side='w', labels=True, pieces=False)
    pg.click('#coSet'); pg.wait_for_selector('#coords.open'); pg.wait_for_timeout(250)
    assert not pg.evaluate('S.co.live') and pg.evaluate('S.mode') == 'coord'
    pg.click('#coStart'); pg.wait_for_function('S.co.live', timeout=5000)
    pg.evaluate("$('fExit').click()"); pg.wait_for_timeout(200)
    assert pg.evaluate('S.mode') == 'view' and pg.evaluate('S.co.dead')
    pg.evaluate('S.co.end = 0'); pg.wait_for_timeout(300); assert not pg.evaluate('S.co.over'), 'the timer of a left game is gone'
    start(pg, mode='time'); pg.evaluate('openPlay()'); pg.wait_for_timeout(300); pg.click('#pStart'); pg.wait_for_timeout(300)
    assert pg.evaluate('S.mode') == 'play' and pg.evaluate('S.co.dead') and not pg.is_visible('#coTop') and pg.is_visible('#ctrlPlay')
    assert not pg.evaluate("document.querySelector('#board').classList.contains('nocoords')")
    br.close()

    # ---- narrow phones and a wide screen: everything fits
    for w, h in ((320, 640), (360, 740), (1400, 860)):
        br, pg, e = open_page(p, w, h); errs += e
        start(pg, mode='time', side='w')
        assert pg.evaluate('document.documentElement.scrollWidth') <= w, f'horizontal scroll at {w}px'
        tb = pg.eval_on_selector('#coTarget', 'e => ({ height: e.offsetHeight })'); bd = pg.eval_on_selector('#board', 'e => e.getBoundingClientRect().toJSON()')
        assert tb['height'] > 30 and bd['width'] > min(w - 30, 600), (w, tb, bd)
        br.close()
    assert not errs, errs
    print('coords: OK')
