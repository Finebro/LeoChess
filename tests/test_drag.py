"""Dragging pieces with the mouse: training, analysis, puzzles and the game against the computer.
A drop on an illegal square sends the piece back; a short press is still a normal click."""
import json, os
from playwright.sync_api import sync_playwright
from conftest_helpers import ROOT, DATA, open_page, pick

FIX = json.load(open(os.path.join(ROOT, 'tests', 'fixtures', 'puzzle_mate1.json'), encoding='utf-8'))

def center(pg, sq):
    b = pg.locator(f'.sq[data-sq="{sq}"]').bounding_box(); return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2

def drag(pg, a, b, steps=8):
    x0, y0 = center(pg, a); x1, y1 = center(pg, b)
    pg.mouse.move(x0, y0); pg.mouse.down(); pg.mouse.move(x0 + 8, y0 + 8, steps=2)
    lifted = pg.evaluate('Drag.active()')
    pg.mouse.move(x1, y1, steps=steps); pg.mouse.up(); pg.wait_for_timeout(350)
    return lifted

def piece_at(pg, sq):                                     # the code of the piece element drawn on that square
    return pg.evaluate(f"(() => {{ const p = pieces['{sq}']; if (!p) return null; const r = p.el.getBoundingClientRect(), s = document.querySelector('.sq[data-sq=\"{sq}\"]').getBoundingClientRect();"
                       " return Math.abs(r.left - s.left) < 3 && Math.abs(r.top - s.top) < 3 ? p.code : 'misplaced'; })()")

with sync_playwright() as p:
    br, pg, errs = open_page(p)
    pg.route('https://lichess.org/api/puzzle/**', lambda r: r.fulfill(status=200, content_type='application/json',
             headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(FIX)))
    # 1. training (Italian, white): the first move of the line by dragging; a wrong drop glides back
    pick(pg, 1, 0); pg.click('#mode button[data-m="train"]')
    u = DATA[1]['lines'][0]['uci']
    assert drag(pg, 'b1', 'b3') and pg.evaluate('S.ply') == 0 and piece_at(pg, 'b1') == 'wn', 'illegal drop must send the knight back'
    assert pg.evaluate('S.mistakes') == 1
    assert drag(pg, u[0][:2], u[0][2:4]); pg.wait_for_function('S.ply >= 1')
    assert piece_at(pg, u[0][2:4]) is not None and pg.evaluate("pieces['" + u[0][:2] + "']") is None
    # 2. analysis: a dragged move becomes a variation; dropping back on its own square changes nothing
    pg.click('#mode button[data-m="an"]'); pg.evaluate('anGo(0)'); pg.wait_for_timeout(200)
    n0 = pg.evaluate('S.an.cur'); drag(pg, 'g1', 'g1'); assert pg.evaluate('S.an.cur') == n0 and piece_at(pg, 'g1') == 'wn'
    assert drag(pg, 'b1', 'c3') and pg.evaluate('anNode().san') == 'Nc3' and piece_at(pg, 'c3') == 'wn'
    # 3. a short press is still a click: click-click moves work as before
    pg.click('.sq[data-sq="e7"]'); pg.click('.sq[data-sq="e5"]'); pg.wait_for_timeout(200); assert pg.evaluate('anNode().san') == 'e5'
    # 4. puzzles: the solution can be dragged
    pg.evaluate("puzSt.diff = 'easiest'; nextPuz(false)"); pg.wait_for_function("S.pz.id && !S.pz.busy", timeout=10000)
    sol = FIX['puzzle']['solution'][0]; assert drag(pg, sol[:2], sol[2:4]); pg.wait_for_function('S.pz.done', timeout=5000)
    # 5. game against the computer: drag e2–e4, the computer answers
    pg.evaluate("playSt.level = 1; playSt.side = 'w'; playSt.from = 'start'; playSt.book = null; newGame()")
    assert drag(pg, 'e2', 'e4') and pg.evaluate('S.pl.ucis[0]') == 'e2e4'
    pg.wait_for_function('S.pl.ucis.length === 2', timeout=30000)
    # 6. the opponent's pieces cannot be lifted
    assert not drag(pg, 'd7', 'd5') and pg.evaluate('S.pl.ucis.length') == 2
    assert not errs, errs
    print('drag: passed')
