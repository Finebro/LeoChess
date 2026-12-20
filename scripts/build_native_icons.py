"""Draws the phone-app icons and splash screens of the new version from assets/icon.svg (needs Playwright;
run by hand after changing the icon or re-creating apps/web/android|ios).

    python3 scripts/build_native_icons.py

Every PNG keeps the size of the file it replaces (the Capacitor templates decide the set of sizes):
  iOS      AppIcon (square, opaque: iOS rounds it), Splash (the tile on cream)
  Android  ic_launcher (rounded tile), ic_launcher_round (circle), ic_launcher_foreground (the «7» for adaptive
           icons on the gold background colour), splash (the tile on cream)
"""
import glob
import os
import re
import struct

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, 'apps', 'web')
RES = os.path.join(WEB, 'android', 'app', 'src', 'main', 'res')
IOS = os.path.join(WEB, 'ios', 'App', 'App', 'Assets.xcassets')
CREAM = '#fbf7ef'
GOLD = '#e9a041'

svg = open(os.path.join(ROOT, 'assets', 'icon.svg'), encoding='utf-8').read()
inner = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)
tile = re.search(r'<rect width="64" height="64"[^>]*/>', inner).group(0)
defs = re.search(r'<defs>.*?</defs>', inner, re.S).group(0)
mark = inner.replace(defs, '').replace(tile, '')  # the «7» and the little squares


def corners(rx):
    return '<svg viewBox="0 0 64 64">' + inner.replace(tile, tile.replace('rx="14"', f'rx="{rx}"')) + '</svg>'


def art(kind):
    if kind == 'square':  # iOS rounds the corners itself
        return corners(0)
    if kind == 'round':
        return corners(32)
    if kind == 'foreground':  # adaptive icon: 108dp canvas, the mark within the 66dp safe circle
        return f'<svg viewBox="-21 -21 106 106">{mark}</svg>'
    if kind == 'splash':
        return f'<svg viewBox="0 0 64 64">{inner}</svg>'
    return svg


def size(path):
    with open(path, 'rb') as f:
        f.seek(16)
        return struct.unpack('>II', f.read(8))


def draw(page, path, kind, background='transparent'):
    w, h = size(path)
    page.set_viewport_size({'width': w, 'height': h})
    side = min(w, h) // 4 if kind == 'splash' else min(w, h)
    pic = art(kind).replace('<svg ', f'<svg width="{side}" height="{side}" ', 1)
    page.set_content(
        f'<html><body style="margin:0;width:{w}px;height:{h}px;display:grid;place-items:center;'
        f'background:{background}">{pic}</body></html>'
    )
    page.screenshot(path=path, omit_background=background == 'transparent')


with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_page()
    for f in glob.glob(os.path.join(IOS, 'AppIcon.appiconset', '*.png')):
        draw(pg, f, 'square', GOLD)
    for f in glob.glob(os.path.join(IOS, 'Splash.imageset', '*.png')):
        draw(pg, f, 'splash', CREAM)
    for f in glob.glob(os.path.join(RES, 'mipmap-*', 'ic_launcher.png')):
        draw(pg, f, 'tile')
    for f in glob.glob(os.path.join(RES, 'mipmap-*', 'ic_launcher_round.png')):
        draw(pg, f, 'round')
    for f in glob.glob(os.path.join(RES, 'mipmap-*', 'ic_launcher_foreground.png')):
        draw(pg, f, 'foreground')
    for f in glob.glob(os.path.join(RES, 'drawable*', 'splash.png')):
        draw(pg, f, 'splash', CREAM)
    br.close()

bg = os.path.join(RES, 'values', 'ic_launcher_background.xml')
open(bg, 'w', encoding='utf-8').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    f'    <color name="ic_launcher_background">{GOLD.upper()}</color>\n</resources>\n'
)
print('ok')
