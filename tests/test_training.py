"""Plays every opening line and every Morphy/miniature game in «Тренування» for the trainee's side.
Studies («Етюди», 91 of them) are many and long: here a sample, including under-promotions (picked in the popup)."""
from playwright.sync_api import sync_playwright
from conftest_helpers import DATA, open_page, tap, pick

STUDY_SAMPLE = {1, 13, 35, 63, 77, 86}

with sync_playwright() as p:
    br, pg, errs = open_page(p)
    for oi, o in enumerate(DATA):
        for li, l in enumerate(o['lines']):
            if o['id'] == 'studies' and l['st']['num'] not in STUDY_SAMPLE: continue
            pick(pg, oi, li); pg.click('#mode button[data-m="train"]')
            side = pg.evaluate('S.side')
            for i, u in enumerate(l['uci']):
                if (i % 2 == 0) == (side == 'w'):
                    pg.wait_for_function(f'S.ply=={i} && !S.busy', timeout=20000)
                    tap(pg, u[:2], u[2:4], 0)
                    if len(u) == 5 and 'st' in l: pg.click(f'.promo-pc[data-p="{u[4]}"]')
            pg.wait_for_function('S.done', timeout=20000)
            pg.click('#mode button[data-m="view"]')
            print('ok', l['id'])
    assert not errs, errs
    print('training: all lines passed')
