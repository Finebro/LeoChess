"""Pawn promotion: the player chooses the piece (queen, knight, rook, bishop) in the game against the computer,
in analysis and in puzzles; tapping outside the picker cancels the move."""
import json
from playwright.sync_api import sync_playwright
from conftest_helpers import open_page

def tap(pg, u): pg.click(f'.sq[data-sq="{u[:2]}"]'); pg.click(f'.sq[data-sq="{u[2:4]}"]')

with sync_playwright() as p:
    br, pg, errs = open_page(p)
    # 1. game against the computer, resumed from a saved position with a white pawn on b7
    game = {'id': 1, 'level': 1, 'side': 'w', 'fen0': '4k3/1P6/8/8/8/8/8/4K3 w - - 0 1', 'from': '', 'book': None,
            'ucis': [], 'over': None, 'counted': False, 'hints': 0, 'undos': 0}
    pg.evaluate(f"localStorage.setItem('openingTrainerPlay', JSON.stringify({json.dumps({'game': game})}))"); pg.reload()
    pg.click('#bPlay'); pg.wait_for_selector('#pResume', state='visible'); pg.click('#pResume')
    tap(pg, 'b7b8'); pg.wait_for_selector('.promo'); assert pg.locator('.promo-pc').count() == 4
    pg.click('.promo', position={'x': 5, 'y': 5})                     # outside the pieces: cancel
    assert pg.locator('.promo').count() == 0 and pg.evaluate('S.pl.ucis.length') == 0
    tap(pg, 'b7b8'); pg.click('.promo-pc[data-p="n"]')
    assert pg.evaluate('S.pl.ucis[0]') == 'b7b8n' and pg.evaluate("S.pl.g.get('b8').type") == 'n'
    pg.wait_for_function('!S.pl.thinking', timeout=30000)
    # 2. analysis: a rook promotion becomes a variation (leave the game first: its mode tabs are hidden)
    pg.click('#fExit'); pg.click('#mode button[data-m="an"]')
    pg.evaluate("anNode().fen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1'; anNode().ch = []; renderBoard()")
    tap(pg, 'a7a8'); pg.wait_for_selector('.promo'); pg.click('.promo-pc[data-p="r"]')
    assert pg.evaluate('anNode().san').startswith('a8=R'), pg.evaluate('anNode().san')
    # 3. puzzles: the solution is an under-promotion; the queen is rejected, the knight solves it
    pg.evaluate("""enterPuzMode(); S.pz = { id: 't1', rating: 1000, themes: ['underPromotion'], sol: ['a7a8n'], i: 0, g: new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1'),
      ucis: [], sans: [], side: 'w', hint: null, hintLvl: 0, failed: false, hinted: false, done: false, busy: false, diff: 'easiest', theme: '' }; render()""")
    tap(pg, 'a7a8'); pg.click('.promo-pc[data-p="q"]'); assert not pg.evaluate('S.pz.done') and 'Не той хід' in pg.inner_text('#msg')
    tap(pg, 'a7a8'); pg.click('.promo-pc[data-p="n"]'); pg.wait_for_function('S.pz.done', timeout=5000)
    # 4. Escape cancels too
    pg.click('#mode button[data-m="an"]'); pg.evaluate("anNode().fen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1'; anNode().ch = []; renderBoard()")
    tap(pg, 'a7a8'); pg.wait_for_selector('.promo'); pg.keyboard.press('Escape'); assert pg.locator('.promo').count() == 0
    assert not errs, errs
    print('promotion: passed')
