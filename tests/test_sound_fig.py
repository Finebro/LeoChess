"""Move sounds (recorded wooden pieces: move, capture, castling; wrong move, mute switch) and figurine notation (piece pictures
instead of K Q R B N) in the move list and in messages."""
from playwright.sync_api import sync_playwright
from conftest_helpers import DATA, open_page, pick

def tap(pg, a, b): pg.click(f'.sq[data-sq="{a}"]'); pg.click(f'.sq[data-sq="{b}"]'); pg.wait_for_timeout(150)

with sync_playwright() as p:
    br, pg, errs = open_page(p)
    pg.evaluate('localStorage.clear()'); pg.reload()
    # sounds in analysis: a move, a capture
    pg.click('#mode button[data-m="an"]'); pg.evaluate('anGo(0)')
    tap(pg, 'e2', 'e4'); assert pg.evaluate('Sound.last()') == 'move'
    tap(pg, 'd7', 'd5'); tap(pg, 'e4', 'd5'); assert pg.evaluate('Sound.last()') == 'capture'
    played = pg.evaluate('Sound.count()'); assert played >= 3, played          # really played after the first click
    assert pg.evaluate('Sound.src()') == 'rec', 'the recorded wooden knocks must be used, not the synthesized fallback'
    # castling in the closed Ruy Lopez (5.O-O), stepping through the line
    pg.click('#mode button[data-m="view"]'); pick(pg, 0, 0)
    L = DATA[0]['lines'][0]; k = L['san'].index('O-O')
    pg.evaluate(f'go({k})'); pg.wait_for_timeout(100); pg.evaluate(f'go({k + 1})'); pg.wait_for_timeout(100)
    assert pg.evaluate('Sound.last()') == 'castle'
    # a jump to another position makes no sound
    n = pg.evaluate('Sound.count()'); pg.evaluate('go(0)'); pg.wait_for_timeout(100); assert pg.evaluate('Sound.count()') == n
    # a wrong move in training
    pg.click('#mode button[data-m="train"]'); tap(pg, 'a2', 'a4'); assert pg.evaluate('Sound.last()') == 'error'
    # the mute switch in «Вигляд»
    pg.click('#bSettings'); pg.wait_for_timeout(350); pg.click('label.row-sw:has(#optSound)'); pg.keyboard.press('Escape')
    n = pg.evaluate('Sound.count()'); tap(pg, 'b1', 'b3'); assert pg.evaluate('Sound.count()') == n, 'sound played while muted'
    assert pg.evaluate("JSON.parse(localStorage.getItem('openingTrainerStyle')).sound") == 'off'
    # figurines: the list of the closed Ruy Lopez shows pictures, no piece letters before squares
    pg.click('#mode button[data-m="view"]'); pg.evaluate(f'go({len(L["san"])})'); pg.wait_for_timeout(100)
    figs = pg.evaluate("[...document.querySelectorAll('#moves .fig')].map(e => e.className)")
    assert any('wn' in c for c in figs) and any('bn' in c and 'fb' in c for c in figs), figs
    txt = pg.inner_text('#moves'); assert 'Nf3' not in txt and 'f3' in txt, txt
    assert pg.evaluate("!!document.querySelector('#msg .fig') || document.getElementById('msg').textContent.includes('d7')")
    assert not errs, errs
    print('sound & figurines: passed')
