"""Дитяча версія: перемикач версій (шапка й «Вигляд»), теми «Леопард»/«Вовк», банер з фото, тренер біля дошки,
класичні фігури, назви режимів, збереження вибору, колекція фотокарток і нова картка після пройденої лінії."""
from playwright.sync_api import sync_playwright
from conftest_helpers import DATA, open_page, tap, pick

def kids(pg): return pg.evaluate('document.documentElement.dataset.kids || ""')
def label(pg, m): return pg.inner_text(f'#mode button[data-m="{m}"] span')

def train_line(pg, sec, ln):
    l = DATA[sec]['lines'][ln]
    pick(pg, sec, ln); pg.click('#mode button[data-m="train"]'); side = pg.evaluate('S.side')
    for i, u in enumerate(l['uci']):
        if (i % 2 == 0) == (side == 'w'):
            pg.wait_for_function(f'S.ply=={i} && !S.busy', timeout=20000); tap(pg, u[:2], u[2:4], 0)
    pg.wait_for_function('S.done', timeout=20000)

with sync_playwright() as p:
    br, pg, errs = open_page(p, 390, 900)
    pg.evaluate('localStorage.clear()'); pg.reload()
    # звичайна версія за замовчуванням
    assert kids(pg) == '' and not pg.is_visible('#kidHero') and not pg.is_visible('#kidAv')
    assert label(pg, 'train') == 'Тренування'
    # на телефоні перемикач — у «Вигляді»
    pg.click('#bSettings'); pg.wait_for_timeout(350)
    assert pg.is_visible('#lookOpts') and not pg.is_visible('#kidOpts')
    pg.click('#optVer [data-ver="on"]'); pg.wait_for_timeout(100)
    assert kids(pg) == 'leo' and pg.is_visible('#kidOpts') and not pg.is_visible('#lookOpts')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    assert pg.is_visible('#kidHero') and pg.is_visible('#kidAv')
    assert pg.evaluate("$('khImg').src.startsWith('data:image/webp') && $('kidAv').src.startsWith('data:image/webp')"), 'photos not embedded'
    assert [label(pg, m) for m in ('view', 'train', 'an')] == ['Дивлюсь', 'Граю', 'Досліджую']
    assert pg.inner_text('#khTitle') == DATA[0]['lines'][0]['name']
    assert pg.is_visible('#kidNext') and 'ще 1 лінію' in pg.inner_text('#knTxt')        # тизер наступної картки
    cls = pg.get_attribute('#board', 'class'); assert 'th-kleo' in cls and 'pt-' not in cls, cls     # класичні фігури
    assert pg.evaluate("document.documentElement.scrollWidth") <= 390, 'horizontal scroll on a phone'
    # тема «Вовк» з банера
    pg.click('.kh-switch [data-kid-theme="wolf"]'); pg.wait_for_timeout(100)
    assert kids(pg) == 'wolf' and 'th-kwolf' in pg.get_attribute('#board', 'class')
    assert pg.get_attribute('#kidAv', 'alt') == 'Вовчик Вітер'
    # вибір зберігається й діє з першого кадру (ранній скрипт у <head>)
    pg.reload(); assert kids(pg) == 'wolf'
    st = pg.evaluate("JSON.parse(localStorage.getItem('openingTrainerStyle'))"); assert st['kids'] == 'on' and st['kidTheme'] == 'wolf', st
    # тематичні фігури, обрані раніше, повертаються у звичайній версії
    pg.evaluate("prefs.pieces = 'gems'; prefs.board = 'pearl'; savePrefs(); applyStyle()")
    assert 'pt-' not in pg.get_attribute('#board', 'class')
    # колекція: усе закрито
    pg.click('#khCol'); pg.wait_for_selector('#kidCol.open')
    assert pg.locator('#kcGrid .kc.shut').count() == 4 and pg.locator('#kcGrid .kc.open').count() == 0
    pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    # перша пройдена лінія відкриває першу картку
    train_line(pg, 1, 0)
    pg.wait_for_selector('#kidWin.open', timeout=3000)
    assert pg.inner_text('#kwName') == 'Леопардик' and 'Лізо' in pg.inner_text('#kwTitle')
    pg.click('#kwCol'); pg.wait_for_selector('#kidCol.open')
    assert pg.locator('#kcGrid .kc.open').count() == 1
    pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    assert pg.inner_text('#khColN') == '1/4'
    # повторне проходження тієї ж лінії нової картки не дає
    pg.click('#mode button[data-m="train"]'); train_line(pg, 1, 0); pg.wait_for_timeout(1000)
    assert not pg.evaluate("$('kidWin').classList.contains('open')")
    # назад до звичайної версії: тема фігур користувача повертається
    pg.click('#bSettings'); pg.wait_for_timeout(350); pg.click('#optVer [data-ver="off"]'); pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    assert kids(pg) == '' and not pg.is_visible('#kidHero') and label(pg, 'train') == 'Тренування'
    cls = pg.get_attribute('#board', 'class'); assert 'pt-gems' in cls and 'th-pearl' in cls, cls
    br.close()

    # широкий екран: кнопка в шапці, банер над трьома колонками
    br, pg, errs2 = open_page(p, 1366, 900)
    pg.evaluate('localStorage.clear()'); pg.reload()
    assert pg.is_visible('#bKids'); pg.click('#bKids'); pg.wait_for_timeout(100)
    assert kids(pg) == 'leo' and pg.get_attribute('#bKids', 'aria-pressed') == 'true' and pg.is_visible('#kidHero')
    assert pg.inner_text('#lib .sheet-head h2') == 'Мої пригоди'
    # у режимі гри банер ховається
    pg.click('#bPlay'); pg.wait_for_timeout(350); pg.click('#pStart'); pg.wait_for_timeout(400)
    assert not pg.is_visible('#kidHero')
    pg.click('#fExit'); pg.wait_for_timeout(200); assert pg.is_visible('#kidHero')
    pg.click('#bKids'); assert kids(pg) == ''
    assert not errs and not errs2, errs + errs2
    br.close()
    print('kids version: passed')
