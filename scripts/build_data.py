"""Builds build/data.json from the Python content files in data/.

Every move is parsed with python-chess, so an illegal or mistyped move stops the build
with the line id and ply number. Comments are written inline in SAN strings as {…}.
"""
import hashlib, io, json, os, re, sys
import chess, chess.pgn

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'data'))
from openings import OPENINGS
from middlegame import MG
from morphy import MORPHY
from miniatures import MINIS
from studies_ua import UA as STUDY_UA, AUTHORS as STUDY_AUTHORS

SECTIONS = OPENINGS + [MORPHY, MINIS]
STUDIES_PGN = os.path.join(ROOT, 'data', 'studies', 'timman.pgn')
STUDIES_INTRO = ('Етюд — позиція, яку склав композитор: у ній є один-єдиний шлях до мети, «білі починають і виграють» '
                 'або «білі починають і роблять нічию». На відміну від партії, тут усе вирішують несподівані ідеї: жертви, '
                 'пат, тихі ходи, перетворення пішака не у ферзя. Розв\'язуй за білих: програма скаже, чи правильний хід, '
                 'на відомий хибний хід покаже спростування автора, а інший хід перевірить рушієм. Збірка Яна Тіммана '
                 '«100 етюдів, які треба знати» — з Lichess-досліджень dbali; коментарі перекладено українською.')
NAG_MARK = {1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!'}


def parse_line(ln):
    b = chess.Board()
    toks = re.findall(r'\{[^}]*\}|\S+', ln['moves'])
    san, uci, fen, com = [], [], [b.fen().split(' ')[0]], {}
    for t in toks:
        if t.startswith('{'):
            com[len(san)] = t[1:-1].strip(); continue
        ann = re.sub(r'[!?]+$', '', t); mark = t[len(ann):]
        try:
            m = b.parse_san(ann)
        except Exception as e:
            raise SystemExit(f"{ln['id']}: bad move {t!r} at ply {len(san) + 1}: {e}")
        s = b.san(m); b.push(m)
        san.append(s + mark); uci.append(m.uci()); fen.append(b.fen().split(' ')[0])
    L = {k: ln[k] for k in ('id', 'name', 'side', 'plan')}
    L.update(san=san, uci=uci, fen=fen, com=com)
    return L


def parse_mg(L, m, lid):
    b = chess.Board()
    if m.get('start'):
        for x in m['start'].split(): b.push_san(x)
    else:
        for u in L['uci']: b.push_uci(u)
    G = dict(side=m['side'], goal=m['goal'], t0='w' if b.turn else 'b', n0=b.fullmove_number,
             custom=bool(m.get('start')), fen=[b.fen().split(' ')[0]], uci=[], san=[], kind=[], q=[], why=[], alts=[])
    side = chess.WHITE if m['side'] == 'w' else chess.BLACK
    for st in m['steps']:
        try:
            mv = b.parse_san(st[1])
        except Exception as e:
            raise SystemExit(f"{lid} (middlegame): bad move {st[1]!r}: {e}")
        if (st[0] in 'ta') != (b.turn == side):
            raise SystemExit(f"{lid} (middlegame): step {st[1]!r} has kind {st[0]!r} but it is the other side's turn")
        G['san'].append(b.san(mv)); G['uci'].append(mv.uci()); G['kind'].append(st[0])
        if st[0] == 't':
            G['alts'].append([b.parse_san(a).uci() for a in st[2]]); G['q'].append(st[3]); G['why'].append(st[4])
        else:
            G['alts'].append([]); G['q'].append(''); G['why'].append(st[2])
        b.push(mv); G['fen'].append(b.fen().split(' ')[0])
    return G


def _com(node):
    '''Comment after a move: python-chess 1.x has node.comment, 2.x a list node.comments.'''
    c = getattr(node, 'comments', None)
    return ' '.join(c) if c is not None else node.comment


def _scom(node):
    '''Comment before a variation\'s first move (starting_comment in 1.x, starting_comments in 2.x).'''
    c = getattr(node, 'starting_comments', None)
    return ' '.join(c) if c is not None else node.starting_comment


def _ua(text, where):
    '''Spanish comment from the study PGN -> its Ukrainian translation (data/studies_ua.py).'''
    c = re.sub(r'\s+', ' ', re.sub(r'\[%[^\]]*\]', '', text or '')).strip()
    if not c: return ''
    k = hashlib.sha1(c.encode()).hexdigest()[:8]
    if k not in STUDY_UA:
        raise SystemExit(f'{where}: no Ukrainian text for comment {k!r} in data/studies_ua.py:\n  {c}')
    return STUDY_UA[k]


def _mv(node, force):
    '''One move as a token for the page: ⟨3.Kg7?⟩ or ⟨3…Re8⟩ (the page draws figurines); no number for black
    right after white's move.'''
    b = node.parent.board(); n = b.fullmove_number
    mark = ''.join(NAG_MARK[x] for x in sorted(node.nags) if x in NAG_MARK)
    if b.turn: return f'⟨{n}.{node.san()}{mark}⟩'
    return f'⟨{n}…{node.san()}{mark}⟩' if force else f'⟨{node.san()}{mark}⟩'


def _var_text(v, where):
    '''A variation from its first move v: moves, comments and nested variations (in brackets) as one text.'''
    parts, force, x = [], True, v
    def one(node):
        nonlocal force
        if _scom(node): parts.append(_ua(_scom(node), where)); force = True
        parts.append(_mv(node, force)); force = False
        c = _ua(_com(node), where)
        if c: parts.append(c); force = True
    one(x)
    while x.variations:
        nxt = x.variations[0]; one(nxt)
        for alt in x.variations[1:]:
            parts.append('(' + _var_text(alt, where) + ')'); force = True
        x = nxt
    return ' '.join(p for p in parts if p)


def _var_tree(v, where):
    '''The variation as a tree for the analysis board: [uci, comment, child, child, …], main child first.'''
    return [v.move.uci(), _ua(_com(v), where)] + [_var_tree(ch, where) for ch in v.variations]


def parse_studies():
    '''data/studies/timman.pgn -> the «Етюди» section. White always starts; the main line is the solution,
    variations are the author's tries and refutations (shown as text, matched against wrong moves, and added
    to the analysis tree).'''
    pgn, lines = io.StringIO(open(STUDIES_PGN, encoding='utf-8').read()), []
    while True:
        g = chess.pgn.read_game(pgn)
        if g is None: break
        ch = g.headers.get('ChapterName', '')
        m = re.match(r'N[ºª°]\s*-?\s*(\d+)(B?)', ch, re.I)
        if not m: raise SystemExit(f'studies: cannot read the study number in {ch!r}')
        if m.group(2): continue                          # «B»: the original, unsound versions — not for solving
        num = int(m.group(1)); where = f'study {num}'
        if g.errors: raise SystemExit(f'{where}: bad PGN: {g.errors[0]}')
        if num not in STUDY_AUTHORS: raise SystemExit(f'{where}: add the author to AUTHORS in data/studies_ua.py')
        b0 = g.board()
        if b0.turn != chess.WHITE: raise SystemExit(f'{where}: expected White to move')
        y = re.search(r'\b(1[89]\d\d|20\d\d)\b', ch); year = y.group(1) if y else ''
        goal = 'draw' if re.search(r'tablas|entabl', ch, re.I) else 'win'
        san, uci, fen, com, vars_, alt = [], [], [b0.fen().split(' ')[0]], {}, {}, []
        node = g
        while node.variations:
            nxt, ply = node.variations[0], len(san) + 1
            b = node.board()
            mark = ''.join(NAG_MARK[x] for x in sorted(nxt.nags) if x in NAG_MARK)
            san.append(b.san(nxt.move) + mark); uci.append(nxt.move.uci())
            fen.append(nxt.board().fen().split(' ')[0])
            c = ' '.join(t for t in (_ua(_scom(nxt), where), _ua(_com(nxt), where)) if t)
            if c: com[ply] = c
            for a in node.variations[1:]:
                am = ''.join(NAG_MARK[x] for x in sorted(a.nags) if x in NAG_MARK)
                vars_.setdefault(ply, []).append({'u': a.move.uci(), 'm': am, 't': _var_text(a, where)})
                alt.append([ply - 1, _var_tree(a, where)])
            node = nxt
        if not san: raise SystemExit(f'{where}: no solution moves')
        author = STUDY_AUTHORS[num]
        lines.append(dict(id=f'st-{num}', name=f'№{num} {author}' + (f', {year}' if year else ''), side='w',
                          plan={'w': '', 'b': ''}, san=san, uci=uci, fen=fen, com=com, fen0=b0.fen(),
                          st=dict(num=num, author=author, year=year, goal=goal, about=_ua(_com(g), where),
                                  vars=vars_, alt=alt)))
    lines.sort(key=lambda L: L['st']['num'])
    return {'id': 'studies', 'name': 'Етюди', 'eco': '', 'intro': STUDIES_INTRO, 'lines': lines}


def main():
    out, n = [], 0
    for op in SECTIONS:
        o = dict(op); o['lines'] = []
        for ln in op['lines']:
            L = parse_line(ln)
            if ln['id'] in MG: L['mg'] = parse_mg(L, MG[ln['id']], ln['id'])
            o['lines'].append(L); n += 1
        out.append(o)
    st = parse_studies(); out.append(st); n += len(st['lines'])
    os.makedirs(os.path.join(ROOT, 'build'), exist_ok=True)
    json.dump(out, open(os.path.join(ROOT, 'build', 'data.json'), 'w'), ensure_ascii=False)
    print(f'data.json: {len(out)} sections, {n} lines')


if __name__ == '__main__':
    main()
