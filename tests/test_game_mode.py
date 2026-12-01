"""Game mode against the computer: only the board, clocks and game controls; a bigger board; the clock runs
for the side to move; running out of time loses (or wins); the evaluation bar and sound switch; resume; exit."""
from playwright.sync_api import sync_playwright
from conftest_helpers import open_page

MY_TURN = "S.pl.over || (!S.pl.thinking && S.pl.g.turn() === S.pl.side)"
def tap(pg, a, b): pg.click(f'.sq[data-sq="{a}"]'); pg.click(f'.sq[data-sq="{b}"]')
def start(pg, level, tc, side='w'):
    pg.click('#pNew' if pg.evaluate("document.body.classList.contains('focus')") else '#bPlay')   # in the game the header is hidden
    pg.wait_for_selector('#play.open .lvl', state='visible')
    pg.click(f'.lvl[data-level="{level}"]'); pg.click(f'#optTime button[data-tc="{tc}"]'); pg.click(f'#optSide button[data-side="{side}"]')
    pg.click('#optFrom button[data-from="start"]'); pg.click('#optBook button[data-book=""]'); pg.click('#pStart')

with sync_playwright() as p:
    br, pg, errs = open_page(p)
    pg.evaluate('localStorage.clear()'); pg.reload()
    board0 = pg.locator('#board').bounding_box()['width']
    # 1. a one-minute game: focus layout, clocks
    start(pg, 1, 1)
    assert pg.evaluate("document.body.classList.contains('focus')") and not pg.is_visible('.top') and not pg.is_visible('#mode')
    assert pg.locator('#board').bounding_box()['width'] > board0 + 10, 'the board should be bigger in the game'
    assert pg.is_visible('#clkTop') and pg.is_visible('#clkBot') and pg.inner_text('#clkBot .t') in ('1:00', '0:59')
    assert 'Рівень 1' in pg.inner_text('#fTitle') and '1 хв' in pg.inner_text('#fTitle')
    pg.wait_for_timeout(1200); tap(pg, 'e2', 'e4')
    pg.wait_for_function(MY_TURN, timeout=30000)
    assert pg.evaluate("S.pl.clock.w") < 59500 and pg.evaluate("S.pl.clock.b") < 60000
    assert 'on' in pg.get_attribute('#clkBot', 'class')
    # 2. the evaluation bar shows a number, and can be switched off and on
    pg.wait_for_function("document.getElementById('evalVN').textContent !== ''", timeout=60000)
    pg.click('#fEval'); assert pg.is_hidden('#evalV'); pg.click('#fEval'); assert pg.is_visible('#evalV')
    pg.click('#fSound'); assert pg.evaluate('prefs.sound') == 'off'; pg.click('#fSound'); assert pg.evaluate('prefs.sound') == 'on'
    # 3. the clock and the game survive a reload
    pg.reload(); pg.click('#bPlay'); pg.wait_for_selector('#pResume', state='visible'); pg.click('#pResume')
    assert pg.evaluate('S.pl.tc') == 1 and 0 < pg.evaluate('S.pl.clock.w') < 59500
    # 4. my time runs out: a loss
    pg.wait_for_function(MY_TURN, timeout=30000); pg.evaluate('S.pl.clock.w = 300; S.pl.stamp = performance.now()')
    pg.wait_for_function('!!S.pl.over', timeout=5000)
    assert pg.evaluate('S.pl.over') == 'loss:час' and 'Час закінчився' in pg.inner_text('#msg'), pg.inner_text('#msg')
    # 5. the computer's time runs out while it thinks: a win
    start(pg, 9, 3); pg.wait_for_timeout(300); tap(pg, 'd2', 'd4'); pg.wait_for_timeout(50)
    pg.evaluate('S.pl.clock.b = 60; S.pl.stamp = performance.now()'); pg.wait_for_function('!!S.pl.over', timeout=5000)
    assert pg.evaluate('S.pl.over') == 'win:час', pg.evaluate('S.pl.over'); pg.wait_for_timeout(2500)
    assert pg.evaluate('S.pl.ucis.length') == 1, 'the computer moved after its flag fell'
    # 6. no clock at all
    start(pg, 1, 0); assert pg.is_hidden('#clkTop') and pg.is_hidden('#clkBot') and 'без годинника' in pg.inner_text('#fTitle')
    # 7. exit back to the trainer
    pg.click('#fExit'); assert pg.evaluate('S.mode') == 'view' and pg.is_visible('.top') and not pg.evaluate("document.body.classList.contains('focus')")
    assert pg.evaluate('document.documentElement.scrollWidth') <= 390
    assert not errs, errs
    print('game mode: passed')
