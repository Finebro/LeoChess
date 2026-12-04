"""Downloads the study collection for «Етюди» from Lichess into data/studies/timman.pgn.

The page itself never goes online for studies: the PGN is committed and build_data.py reads it.
Run this only to refresh the collection (python3 scripts/import_studies.py). After it, build_data.py
lists every comment that still needs a Ukrainian text in data/studies_ua.py.

Source: «100 Endgame Studies you must know — Jan Timman», Lichess studies by dbali
(Spanish comments; chapters №1, №2, №12–№100). The Lichess study API needs no login.
"""
import os, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUDIES = ['N5gFu6ML', 'ySxCKKXp']
URL = 'https://lichess.org/api/study/{}.pgn?comments=true&variations=true&clocks=false'


def main():
    parts = []
    for sid in STUDIES:
        req = urllib.request.Request(URL.format(sid), headers={'User-Agent': 'SevenChess build script'})
        with urllib.request.urlopen(req, timeout=60) as r:
            parts.append(r.read().decode('utf-8').strip() + '\n\n')
    out = os.path.join(ROOT, 'data', 'studies', 'timman.pgn')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(''.join(parts))
    print(f'{out}: {sum(p.count("[Event ") for p in parts)} chapters')


if __name__ == '__main__':
    main()
