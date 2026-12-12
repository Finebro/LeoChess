const DATA = /* @@DATA@@ */;
const $ = id => document.getElementById(id);
const store = {
  get(){ try{ return JSON.parse(localStorage.getItem('openingTrainer')||'{}') }catch(e){ return {} } },
  set(v){ try{ localStorage.setItem('openingTrainer', JSON.stringify(v)) }catch(e){} }
};
let prog = store.get();
const S = { op:0, ln:0, ply:0, mode:'view', side:'w', flip:false, sel:null, hint:0, mistakes:0, done:false, busy:false, auto:null, flash:null };

const line = () => DATA[S.op].lines[S.ln];
const cur = () => S.mode === 'mg' ? line().mg : line();
const turnAt = p => ((S.mode === 'mg' && line().mg.t0 === 'b' ? 1 : 0) + p) % 2 === 0 ? 'w' : 'b';
function label(i){ const M = cur(); const base = S.mode === 'mg' ? (M.n0 - 1) * 2 + (M.t0 === 'b' ? 1 : 0) : 0; const a = base + i;
  return `${Math.floor(a/2)+1}${a%2===0?'.':'…'}`; }
const sqName = (f, r) => 'abcdefgh'[f] + (r + 1);
/* ---------- етюди (розділ 'studies'): позиція не з початку партії, білі починають ---------- */
const isSt = () => !!line().st;
const ST_GOAL = { win: 'Білі починають і виграють', draw: 'Білі починають і роблять нічию' };
const ST_SHORT = { win: 'білі виграють', draw: 'нічия' };
const fullFens = {};
function lineFens(L){                    // повні FEN після кожного півходу лінії (з fen0 для етюду)
  if (fullFens[L.id]) return fullFens[L.id];
  const g = new Chess(L.fen0 || undefined), out = [g.fen()];
  L.uci.forEach(u => { g.move({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] || 'q' }); out.push(g.fen()); });
  return fullFens[L.id] = out;
}
/* варіанти автора приходять текстом із ходами в ⟨…⟩: ⟨3.Kg7?⟩ ⟨Re8⟩ ⟨3…Rg8⟩ — малюємо їх фігурками */
const vtxt = t => t.replace(/⟨(?:(\d+)(\.|…))?([^⟩]+)⟩/g, (m, n, sep, san) => `<b class="vm">${n ? n + sep : ''}${fig(san, sep === '.' ? 'w' : 'b')}</b>`);
function stNotes(L, ply){                // коментар до ходу + варіанти автора замість цього ходу
  const c = L.com[ply] || '', vs = (L.st && L.st.vars[ply]) || [];
  return (c ? ' — ' + c : '') + vs.map(v => `<span class="stv">↳ ${vtxt(v.t)}</span>`).join('');
}
const PC_UA = { q: ['ферзь', 'ферзі', 'ферзів'], r: ['тура', 'тури', 'тур'], b: ['слон', 'слони', 'слонів'], n: ['кінь', 'коні', 'коней'], p: ['пішак', 'пішаки', 'пішаків'] };
function material(fen, col){             // «король, тура, 2 пішаки»
  const cnt = {}; for (const ch of fen.split(' ')[0]) if (/[a-z]/i.test(ch) && (ch === ch.toUpperCase()) === (col === 'w')) cnt[ch.toLowerCase()] = (cnt[ch.toLowerCase()] || 0) + 1;
  return ['король'].concat('qrbnp'.split('').filter(k => cnt[k]).map(k => cnt[k] === 1 ? PC_UA[k][0] : `${cnt[k]} ${plural(cnt[k], ...PC_UA[k])}`)).join(', ');
}

function parseFen(fen){
  const b = {}; const rows = fen.split('/');
  rows.forEach((row, i) => { let f = 0; const r = 7 - i;
    for (const ch of row){ if (/\d/.test(ch)) f += +ch; else { b[sqName(f, r)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); f++; } } });
  return b;
}

/* ---------- library: sections and line cards ---------- */
const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };
const icon = (id, cls) => `<svg class="ic${cls ? ' ' + cls : ''}"><use href="#i-${id}"/></svg>`;
const doneIn = o => o.lines.filter(l => prog[l.id]).length;
const thumbs = {};
function thumb(l){                       // small board with the final position of the line
  if (thumbs[l.id]) return thumbs[l.id];
  const pos = parseFen(l.st ? l.fen[0] : l.fen[l.fen.length - 1]), fl = l.side === 'b'; let h = '';
  for (const sq in pos){ const f = 'abcdefgh'.indexOf(sq[0]), r = +sq[1] - 1, x = fl ? 7 - f : f, y = fl ? r : 7 - r;
    h += `<i class="pc ${pos[sq]}" style="transform:translate(${x*100}%,${y*100}%)"></i>`; }
  return thumbs[l.id] = `<span class="thumb" aria-hidden="true">${h}</span>`;
}
let libKey = '', headKey = '';
const WIDE = window.matchMedia('(min-width:1180px)');      // the library is a sidebar here, a sheet below
const DOCK = window.matchMedia('(min-width:900px)');      // чат із Claude тут — панель збоку, дошка лишається доступною
// чи відкрита шторка, що закриває сторінку (бічна панель чату на широкому екрані не закриває)
const modalOpen = () => [...document.querySelectorAll('.sheet.open')].some(s => !(s.id === 'chat' && DOCK.matches));
const libShown = () => WIDE.matches || $('lib').classList.contains('open');
function renderTabs(force){
  if (S.lib === undefined) S.lib = S.op;
  const pk = JSON.stringify(prog), hk = [S.op, S.ln, pk, S.mode === 'play' && S.pl ? S.pl.id + ':' + S.pl.level : '', S.mode === 'puz' && S.pz ? S.pz.id : ''].join('|');
  if (hk !== headKey){ headKey = hk; renderHead(); }
  if (!force && !libShown()) { libKey = ''; return; }    // a closed sheet is rebuilt when it opens
  const key = [S.lib, S.op, S.ln, pk].join('|');
  if (key === libKey && !force) return; libKey = key;
  $('tabs').innerHTML = DATA.map((o, i) => { const d = doneIn(o);
    return `<button class="tab ${i===S.lib?'on':''}" data-i="${i}" role="tab" aria-selected="${i===S.lib}">${o.name}<span class="cnt${d===o.lines.length?' full':''}">${d}/${o.lines.length}</span></button>`; }).join('');
  const O = DATA[S.lib], d = doneIn(O), n = O.lines.length;
  $('secInfo').innerHTML = `<span>${O.eco ? O.eco + ' · ' : ''}${n} ${O.id === 'studies' ? plural(n, 'етюд', 'етюди', 'етюдів') : plural(n, 'лінія', 'лінії', 'ліній')}</span><span class="bar"><i style="width:${Math.round(100*d/n)}%"></i></span><span>${d}/${n}</span>`;
  $('chips').innerHTML = O.lines.map((l, i) => {
    const p = prog[l.id], mg = prog[l.id + '#mg'], mv = Math.ceil(l.san.length/2);
    const st = p ? (p.best === 0 ? `<span class="bdg ok">${icon('check')}без помилок</span>` : `<span class="bdg go">${icon('star')}пройдено ×${p.runs}</span>`) : '<span class="bdg">нова</span>';
    const mgB = l.mg ? `<span class="bdg${mg ? ' ok' : ''}" title="${mg ? 'Мітельшпіль пройдено' : 'Є завдання з мітельшпілю'}">${icon(mg ? 'check' : 'puzzle')}мітельшпіль</span>` : '';
    const on = S.lib === S.op && i === S.ln;
    return `<button class="chip ${on?'on':''}" data-i="${i}"${on?' aria-current="true"':''}>${thumb(l)}<span class="ch-t"><span class="ch-name">${l.name}</span>`
      + `<span class="ch-meta"><i class="disc ${l.side}"></i>${l.st ? ST_SHORT[l.st.goal] : `за ${l.side==='w'?'білих':'чорних'}`} · ${mv} ${plural(mv, 'хід', 'ходи', 'ходів')}</span><span class="badges">${st}${mgB}</span></span></button>`;
  }).join('');
}
function renderHead(){                   // header: overall progress; line bar: current line
  const all = DATA.reduce((a, o) => a + o.lines.length, 0), done = DATA.reduce((a, o) => a + doneIn(o), 0);
  $('progPill').innerHTML = `${icon('star')}${done}/${all} <small>пройдено</small>`;
  const L = line(), O0 = DATA[S.op], P = S.mode === 'play' && S.pl;
  const Z = S.mode === 'puz' && S.pz;
  $('lbSec').textContent = Z ? 'Шахові задачі · Lichess' : P ? `Гра з комп'ютером · ти граєш ${sideName(P.side)}` : L.st ? `${O0.name} · ${ST_SHORT[L.st.goal]}` : `${O0.name} · за ${L.side==='w'?'білих':'чорних'}`;
  $('lbName').textContent = Z ? puzLabel() : P ? `Рівень ${P.level} «${LEVELS[P.level].name}» (${LEVELS[P.level].elo})` : L.name;
  $('lnPrev').disabled = S.op === 0 && S.ln === 0; $('lnNext').disabled = S.op === DATA.length - 1 && S.ln === DATA[S.op].lines.length - 1;
}
function stepLine(d){                    // previous / next line through all sections
  let op = S.op, ln = S.ln + d;
  if (ln < 0){ if (op === 0) return; op--; ln = DATA[op].lines.length - 1; }
  else if (ln >= DATA[op].lines.length){ if (op === DATA.length - 1) return; op++; ln = 0; }
  S.lib = op; selectLine(op, ln);
}

(WIDE.addEventListener ? WIDE.addEventListener('change', () => renderTabs(true)) : WIDE.addListener(() => renderTabs(true)));

/* ---------- sheets (library on narrow screens, settings) ---------- */
function openSheet(id){ if (id === 'lib'){ S.lib = S.op; renderTabs(true); } $(id).classList.add('open'); document.body.classList.toggle('lock', modalOpen());
  if (id === 'lib'){ const c = document.querySelector('#chips .chip.on'), t = document.querySelector('#tabs .tab.on');
    if (c) c.scrollIntoView({ block: 'nearest' }); if (t) t.scrollIntoView({ block: 'nearest', inline: 'center' }); } }
function closeSheet(id){ $(id).classList.remove('open'); document.body.classList.toggle('lock', modalOpen()); }
document.querySelectorAll('.sheet').forEach(sh => sh.addEventListener('click', e => {
  if (e.target === sh || e.target.closest('[data-close]')) closeSheet(sh.id); }));

/* the 64 squares are built once (and again only when the board is flipped); a render just swaps classes,
   so the page does not rebuild the board on every move */
let sqEls = null, sqFlip = null;
function buildSquares(){
  let html = '';
  for (let i = 0; i < 64; i++){
    const row = Math.floor(i/8), col = i % 8, r = S.flip ? row : 7 - row, f = S.flip ? 7 - col : col;
    let inner = '';
    if (row === 7) inner += `<span class="co f">${'abcdefgh'[f]}</span>`;
    if (col === 0) inner += `<span class="co r">${r+1}</span>`;
    html += `<div class="sq ${(f + r) % 2 ? 'l' : 'd'}" data-sq="${sqName(f, r)}">${inner}</div>`;
  }
  $('sqs').innerHTML = html; sqFlip = S.flip;
  sqEls = Array.from($('sqs').children, el => ({ el, n: el.dataset.sq, base: el.className }));
}
function renderBoard(){
  if (S.mode === 'coord') return coordBoard();
  const P = (S.mode === 'play' && S.pl) || (S.mode === 'puz' && S.pz), A = S.mode === 'an' || !!P, nd = S.mode === 'an' ? anNode() : null;
  const L = A ? null : cur();
  const pos = parseFen(P ? P.g.fen().split(' ')[0] : nd ? nd.fen.split(' ')[0] : L.fen[S.ply]);
  const last = P ? (P.ucis[P.ucis.length - 1] || null) : nd ? (nd.uci || null) : (S.ply > 0 ? L.uci[S.ply-1] : null);
  const exp = P ? P.hint : !A && ((S.mode==='train') || (S.mode==='mg' && L.kind[S.ply]==='t')) && S.ply < L.uci.length ? L.uci[S.ply] : null;
  if (P) S.hint = P.hint ? (P.hintLvl || 2) : 0;
  const best = nd && S.showBest ? ((evOf(nd) || {}).pv || [])[0] : null;
  if (!sqEls || sqFlip !== S.flip) buildSquares();
  const mark = {}, add = (n, c) => { if (n) mark[n] = mark[n] ? mark[n] + ' ' + c : c; };
  if (last){ add(last.slice(0,2), 'last'); add(last.slice(2,4), 'last'); }
  add(S.sel, 'sel');
  if (best){ add(best.slice(0,2), 'bm'); add(best.slice(2,4), 'bm'); }
  if (A && S.sel && S.dests) for (const n in S.dests) add(n, pos[n] || S.dests[n].flags.includes('e') ? 'cap' : 'dot');
  const hb = !A && S.mode === 'train' && isSt() ? 1 : 0;      // в етюді перша підказка — словами
  if (exp && S.hint >= 1 + hb) add(exp.slice(0,2), 'hint');
  if (exp && S.hint >= 2 + hb) add(exp.slice(2,4), 'hint');
  if (S.flash) add(S.flash.sq, S.flash.cls);
  for (const q of sqEls){ const c = mark[q.n] ? q.base + ' ' + mark[q.n] : q.base; if (q.el.className !== c) q.el.className = c; }
  $('board').classList.toggle('train', S.mode !== 'view'); $('board').classList.remove('nocoords');
  renderPieces(pos);
}

/* pieces live in their own layer and slide between squares */
let pieces = {};
function sqXY(n){ const f = 'abcdefgh'.indexOf(n[0]), r = +n[1] - 1; return S.flip ? [7 - f, r] : [f, 7 - r]; }
function place(el, n){ if (el.classList.contains('drag')) return;            // a piece in the player's hand stays there
  const [x, y] = sqXY(n); el.style.transform = `translate(${x*100}%,${y*100}%)`; }
function renderPieces(pos){
  const layer = $('layer'), next = {}, removed = [], had = Object.keys(pieces).length; let moved = 0, born = 0;
  for (const sq in pieces){ if (pos[sq] === pieces[sq].code) next[sq] = pieces[sq]; else removed.push({ sq, ...pieces[sq] }); }
  const dist = (a, b) => Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(+a[1] - +b[1]);
  for (const sq of Object.keys(pos).filter(q => !next[q])){
    const code = pos[sq]; let bi = -1, bd = 99;
    removed.forEach((r, i) => { if (r.code === code && !r.used){ const d = dist(r.sq, sq); if (d < bd){ bd = d; bi = i; } } });
    if (bi >= 0){
      const r = removed[bi]; r.used = true; moved++; r.el.classList.add('up');
      const [x1, y1] = sqXY(r.sq), [x2, y2] = sqXY(sq), d = Math.hypot(x2 - x1, y2 - y1);
      const dur = r.el === Drag.snapEl() ? .14 : Math.min(.75, .38 + .07 * d);   // a dropped piece just settles; longer hops glide longer
      r.el.style.setProperty('--dur', dur.toFixed(2) + 's');
      clearTimeout(r.el._t); r.el._t = setTimeout(() => r.el.classList.remove('up'), dur * 1000 + 30);
      next[sq] = { el: r.el, code };
    } else {
      born++; const el = document.createElement('div'); el.className = 'pc ' + code;
      el.style.transition = 'none'; el.style.opacity = 0; place(el, sq); layer.appendChild(el);
      void el.offsetWidth; el.style.transition = ''; el.style.opacity = 1;
      next[sq] = { el, code };
    }
  }
  removed.filter(r => !r.used).forEach(r => { r.el.style.opacity = 0; setTimeout(() => r.el.remove(), 280); });
  for (const sq in next) place(next[sq].el, sq);
  pieces = next;
  // one move on the board (not a jump to another position): knock, capture or castling sound
  const gone = removed.filter(r => !r.used).length;
  if (had && moved + born <= 2 && moved + born > 0 && gone <= 2)
    Sound.play(moved === 2 ? 'castle' : gone > born ? 'capture' : 'move');
}

/* ---------- figurine notation: piece pictures instead of the letters K Q R B N in moves ----------
   fig('Nf3', 'w') -> knight picture + 'f3', in the chosen piece set; promotions '=Q' too. SAN is safe text. */
const FIG = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n' }, FIG_UA = { k: 'король', q: 'ферзь', r: 'тура', b: 'слон', n: 'кінь' };
const figIcon = (c, p) => `<i class="fig pc ${c}${p}${c === 'b' ? ' fb' : ''}" role="img" aria-label="${FIG_UA[p]}"></i>`;
function fig(san, color){
  if (!san) return '';
  return san.replace(/^([KQRBN])/, (m, p) => figIcon(color, FIG[p])).replace(/=([QRBN])/, (m, p) => '=' + figIcon(color, FIG[p]));
}
const labCol = lb => lb.endsWith('.') ? 'w' : 'b';
/* move label + figurine move, e.g. «12… [knight]f6» */
const mvText = (lb, san) => `${lb} ${fig(san, labCol(lb))}`;

/* ---------- sounds, made in the browser (Web Audio), nothing to download ----------
   A wooden knock for a move (filtered noise + a short low body), two knocks for a capture or castling,
   a soft low tone for a wrong move, a little rising chime for a win. Off with «Звук» in «Вигляд». */
const SOUND_SAMPLES = /* @@SOUNDS@@ */null;   // записи дерев'яних фігур (assets/sounds), вбудовує build.py
const Sound = (() => {
  let ctx = null, last = '', count = 0, bufs = null;
  const on = () => prefs.sound !== 'off';
  function ac(){
    if (!ctx){ const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { ctx = new C(); } catch(e){ return null; } }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  /* Стук дерев'яної фігури об дерев'яну дошку (модальний синтез): мить контакту — дуже короткий клацаючий шум,
     далі кілька власних частот дерева (негармонійні, як у дерев'яного бруска) і низьке «тук» дошки; усе гасне
     за 40–90 мс. Кожен удар трохи інший (висота ±4 %, фази), щоб повтори не звучали механічно. */
  const WOOD = [[0.47, .5, .022], [1, 1, .026], [2.32, .55, .015], [3.94, .35, .009], [5.6, .2, .006]];   // частка f0, гучність, згасання (с)
  function woodData(sr, f0, bright, len){
    const n = Math.floor(sr * (len || .12)), d = new Float32Array(n), ph = WOOD.map(() => Math.random() * 6.283);
    let peak = 0, lp = 0;
    for (let i = 0; i < n; i++){
      const t = i / sr; let v = 0;
      WOOD.forEach(([r, a, k], j) => { v += a * Math.exp(-t / k) * Math.sin(6.2832 * f0 * r * t + ph[j]); });
      v *= 1 - Math.exp(-t / .0006);                                   // м'який фронт: удар, а не цифровий клац
      lp += .35 * ((Math.random() * 2 - 1) - lp);                       // шум контакту, трохи приглушений
      v += bright * lp * Math.exp(-t / .004);
      d[i] = v; peak = Math.max(peak, Math.abs(v));
    }
    for (let i = 0; i < n; i++) d[i] /= peak || 1;
    return d;
  }
  function wood(c, t, f0, gain, bright){
    const f = f0 * (1 + (Math.random() - .5) * .08), data = woodData(c.sampleRate, f, bright);
    const b = c.createBuffer(1, data.length, c.sampleRate); b.getChannelData(0).set(data);
    const src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; lp.type = 'lowpass'; lp.frequency.value = 6500; g.gain.value = gain;
    src.connect(lp).connect(g).connect(c.destination); src.start(t);
  }
  function tone(c, t, f, dur, gain, type){
    const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
  }
  // справжні записи: PCM → AudioBuffer один раз (без decodeAudioData — працює однаково в усіх браузерах)
  function samples(c){
    if (bufs || !SOUND_SAMPLES) return bufs;
    bufs = {};
    for (const [k, v] of Object.entries(SOUND_SAMPLES)){
      const s = atob(v.pcm), n = s.length >> 1, b = c.createBuffer(1, n, v.sr), d = b.getChannelData(0);
      for (let i = 0; i < n; i++){ let x = s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8); if (x > 32767) x -= 65536; d[i] = x / 32768; }
      bufs[k] = b;
    }
    return bufs;
  }
  function clip(c, t, name, gain, rate){
    const b = samples(c); if (!b || !b[name]) return false;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b[name]; src.playbackRate.value = rate || (1 + (Math.random() - .5) * .05); g.gain.value = gain;
    src.connect(g).connect(c.destination); src.start(t); return true;
  }
  const anyMove = () => 'move-' + (1 + Math.floor(Math.random() * 3));
  const KINDS = {
    move:    (c, t) => clip(c, t, anyMove(), .8) || wood(c, t, 540, .55, .9),
    capture: (c, t) => (clip(c, t, 'capture-1', .75) && clip(c, t + .018, 'capture-2', .6))   // дзвінкий «клац» фігури об фігуру
                        || (wood(c, t, 980, .35, 1.4), wood(c, t + .03, 500, .65, 1)),
    castle:  (c, t) => (clip(c, t, 'move-1', .75) && clip(c, t + .13, 'move-2', .7))         // король, потім тура
                        || (wood(c, t, 560, .5, .9), wood(c, t + .12, 500, .5, .9)),
    error:   (c, t) => { tone(c, t, 233, .18, .16, 'triangle'); tone(c, t + .11, 175, .22, .14, 'triangle'); },
    win:     (c, t) => [523, 659, 784, 1047].forEach((f, i) => tone(c, t + i * .09, f, .28, .11)),
    end:     (c, t) => { tone(c, t, 392, .3, .11); tone(c, t + .16, 311, .42, .11); },
    ok:      (c, t) => { tone(c, t, 880, .12, .08); tone(c, t + .06, 1319, .2, .07); },          // «Знайди поле»: влучив
    go:      (c, t) => [523, 784, 1047].forEach((f, i) => tone(c, t + i * .05, f, .3, .08)),
  };
  function play(kind){
    last = kind; if (!on() || document.hidden) return;
    const c = ac(); if (!c || c.state !== 'running') return;
    try { KINDS[kind](c, c.currentTime + .005); count++; } catch(e){}
  }
  // browsers allow sound only after the first touch or key press
  const unlock = () => { if (on()) ac(); };
  document.addEventListener('pointerdown', unlock, { capture: true }); document.addEventListener('keydown', unlock, { capture: true });
  return { play, last: () => last, count: () => count, woodData, src: () => bufs ? 'rec' : 'synth' };
})();

/* ---------- choosing the piece for a pawn promotion ----------
   Four pieces over the promotion square, stacked towards the middle of the board (as on Lichess).
   Resolves to 'q' | 'r' | 'b' | 'n', or null when the player taps elsewhere or presses Escape. */
let promoDone = null;
function askPromotion(sq, color){
  if (promoDone) promoDone(null);
  return new Promise(resolve => {
    const [x, y] = sqXY(sq), dir = y === 0 ? 1 : -1, box = document.createElement('div');
    box.className = 'promo'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Вибери фігуру');
    box.innerHTML = [['q', 'Ферзь'], ['n', 'Кінь'], ['r', 'Тура'], ['b', 'Слон']].map(([p, t], k) =>
      `<button class="promo-pc" data-p="${p}" title="${t}" aria-label="${t}" style="left:${x * 12.5}%;top:${(y + dir * k) * 12.5}%"><i class="pc ${color}${p}"></i></button>`).join('');
    const done = p => { promoDone = null; document.removeEventListener('keydown', esc, true); box.remove(); resolve(p); };
    const esc = e => { if (e.key === 'Escape'){ e.stopPropagation(); done(null); } };
    box.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('.promo-pc'); done(b ? b.dataset.p : null); });
    document.addEventListener('keydown', esc, true);
    promoDone = done; $('board').appendChild(box);
  });
}
const isPromo = m => m && m.flags && m.flags.includes('p');

/* style settings */
let prefs = (() => { try { return JSON.parse(localStorage.getItem('openingTrainerStyle') || '{}') } catch(e){ return {} } })();
const savePrefs = () => { try{ localStorage.setItem('openingTrainerStyle', JSON.stringify(prefs)) }catch(_){} };
const PIECES = [['classic','Класичні'],['leo','Леопард'],['gems','Самоцвіти'],['fox','Лисиці'],['lynx','Рись'],['panda','Панди'],['wolf','Вовки']];
const BOARDS = [['wood','Дерево'],['savanna','Савана'],['green','Зелена'],['blue','Сіро-блакитна'],['pearl','Перлова'],['forest','Осінній ліс'],['night','Нічний ліс'],['taiga','Тайга'],['bamboo','Бамбук']];
const BOARD_FOR = { classic:'wood', leo:'savanna', gems:'pearl', fox:'forest', lynx:'taiga', panda:'bamboo', wolf:'night' };
$('optPieces').innerHTML = PIECES.map(([k, t]) => `<button class="opt" data-pieces="${k}"><span class="sw-p th-${BOARD_FOR[k]}${k === 'classic' ? '' : ' pt-' + k}"><i class="pc wn"></i><i class="pc bn"></i></span>${t}</button>`).join('');
$('optBoard').innerHTML = BOARDS.map(([k, t]) => `<button class="opt" data-board="${k}"><span class="sw-b th-${k}"></span>${t}</button>`).join('');
/* Themed piece sets live in the page as raw SVG (JSON in #pieceSets) and become CSS only when used:
   first as vector images (at once), then, piece by piece in the background, as PNG bitmaps.
   Browsers redraw vector images on every repaint, and the big themed drawings (hundreds of facets in
   «Самоцвіти») made moves and scrolling stutter; a bitmap is drawn once. Any failure keeps the vectors. */
const Raster = (() => {
  const CODES = ['wk','wq','wr','wb','wn','wp','bk','bq','br','bb','bn','bp'], done = {}, vec = {}; let sets = null;
  function svgOf(theme, code){
    if (!sets){ try { sets = JSON.parse($('pieceSets').textContent); } catch(e){ sets = {}; } }
    return (sets[theme] || {})[code];
  }
  const uri = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  function vector(theme){
    if (theme === 'classic' || vec[theme]) return; vec[theme] = true;
    const st = document.createElement('style'); st.dataset.vector = theme;
    st.textContent = CODES.filter(c => svgOf(theme, c)).map(c => `.pt-${theme} .pc.${c}{background-image:url("${uri(svgOf(theme, c))}")}`).join('\n');
    document.head.appendChild(st);
  }
  async function one(theme, code, size){
    const svg = svgOf(theme, code); if (!svg) return '';
    const img = new Image(); img.src = uri(svg); await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(img, 0, 0, size, size);
    return `.pt-${theme} .pc.${code}{background-image:url("${c.toDataURL('image/png')}")}`;
  }
  function make(theme){
    if (!theme || theme === 'classic') return;
    vector(theme); if (done[theme]) return done[theme];
    const sq = ($('board').clientWidth || 400) / 8, size = Math.max(128, Math.min(256, Math.ceil(sq * (window.devicePixelRatio || 1))));
    const pause = () => new Promise(r => setTimeout(r, 0));   // one piece at a time, so the page never freezes
    return done[theme] = (async () => { const rules = []; for (const c of CODES){ rules.push(await one(theme, c, size)); await pause(); } return rules; })().then(rules => {
      if (rules.some(r => !r)) throw new Error('no vector image for ' + theme);
      const st = document.createElement('style'); st.dataset.raster = theme; st.textContent = rules.join('\n'); document.body.appendChild(st);
      const v = document.head.querySelector(`style[data-vector="${theme}"]`); if (v) v.remove();   // the vectors are no longer needed
    }).catch(() => { delete done[theme]; });
  }
  return { make, async all(){ PIECES.forEach(([k]) => k !== 'classic' && vector(k)); for (const [k] of PIECES) await make(k); } };
})();
function applyStyle(){
  const kid = prefs.kids === 'on', pcs = kid ? 'classic' : prefs.pieces || 'classic', th = kid ? (prefs.kidTheme === 'wolf' ? 'kwolf' : 'kleo') : prefs.board || 'wood';
  ['board', 'lib', 'moves', 'msg', 'clkTop', 'clkBot', 'chat'].forEach(id => { const el = $(id);
    el.className = el.className.split(' ').filter(c => c && !/^(th|pt)-/.test(c)).join(' ');
    el.classList.add('th-' + th); if (pcs !== 'classic') el.classList.add('pt-' + pcs); });
  document.querySelectorAll('[data-pieces]').forEach(b => b.classList.toggle('on', b.dataset.pieces === pcs));
  document.querySelectorAll('[data-board]').forEach(b => b.classList.toggle('on', b.dataset.board === th));
  $('coach').hidden = !COACH_ON || prefs.coach === 'off'; $('optSound').checked = prefs.sound !== 'off';
  applyTheme(); Kids.apply();
  Raster.make(pcs);
}
// Оформлення: 'light' | 'dark' | 'auto' (як у системі). Ранній скрипт у <head> ставить тему до першого кадру.
function applyTheme(){
  const t = prefs.theme === 'light' || prefs.theme === 'dark' ? prefs.theme : 'auto', root = document.documentElement;
  if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t;
  document.querySelectorAll('[data-theme-opt]').forEach(b => b.classList.toggle('on', b.dataset.themeOpt === t));
  document.querySelectorAll('meta[name=theme-color]').forEach(m => {
    if (!m.dataset.c) m.dataset.c = m.content;
    m.content = t === 'auto' ? m.dataset.c : t === 'dark' ? '#191714' : '#f7f3ea'; });
}
document.querySelectorAll('[data-theme-opt]').forEach(b => b.onclick = () => { prefs.theme = b.dataset.themeOpt; savePrefs(); applyTheme(); });
$('settings').addEventListener('click', e => { const b = e.target.closest('.opt'); if (!b) return;
  if (b.dataset.pieces){ prefs.pieces = b.dataset.pieces; prefs.board = BOARD_FOR[prefs.pieces]; } else prefs.board = b.dataset.board;
  savePrefs(); applyStyle(); });
$('optSound').onchange = e => { prefs.sound = e.target.checked ? 'on' : 'off'; savePrefs(); if (e.target.checked) Sound.play('move'); };
$('bSettings').onclick = () => { openSheet('settings'); setTimeout(Raster.all, 350); };   // swatches too, after the sheet slid in

/* ---------- дитяча версія: фото тварин, тренер біля дошки, колекція фотокарток ----------
   prefs.kids = 'on' | 'off', prefs.kidTheme = 'leo' | 'wolf'. Уся різниця у вигляді — CSS за html[data-kids]
   (ранній скрипт у <head> ставить його до першого кадру); тут — тексти, фото й нагороди. Шахова логіка та сама. */
const KID_IMG = /* @@KIDS@@ */null;      // { 'leo-hero': 'data:image/webp;base64,…', … } з assets/kids (вбудовує build.py)
const KID = { name: 'Ліза', voc: 'Лізо' };   // для кого версія: ім'я й кличний відмінок
const KID_THEMES = {
  leo:  { hero: 'leo-hero', heroAlt: 'Леопард відпочиває на гілці акації в савані', av: 'cub-av', coach: 'Леопардик Лео', board: 'kleo', color: '#f4ebda' },
  wolf: { hero: 'wolf-hero', heroAlt: 'Сірий вовк на сніговому пагорбі в сосновому лісі', av: 'wolf-face-av', coach: 'Вовчик Вітер', board: 'kwolf', color: '#0f1b2a' }
};
// фотокартки відкриваються за пройдені лінії (як у шапці: лінія пройдена хоч раз)
const KID_CARDS = [
  { img: 'cub-card', name: 'Леопардик', need: 1, fact: 'Леопардята народжуються сліпими й розплющують очі приблизно через тиждень.' },
  { img: 'wolf-face-card', name: 'Сірий вовк', need: 3, fact: 'Вовки живуть родинами — зграями — і разом доглядають вовченят.' },
  { img: 'leo-hero', name: 'Леопард на акації', need: 6, fact: 'Леопард чудово лазить по деревах і навіть затягує туди свою здобич.' },
  { img: 'wolf-hero', name: 'Вовк у зимовому лісі', need: 10, fact: 'Густе зимове хутро гріє вовка навіть у сильний мороз.' }
];
const Kids = (() => {
  const on = () => prefs.kids === 'on';
  const theme = () => prefs.kidTheme === 'wolf' ? 'wolf' : 'leo';
  const img = k => (KID_IMG && KID_IMG[k]) || '';
  const done = () => DATA.reduce((a, o) => a + doneIn(o), 0);
  const opened = n => KID_CARDS.filter(c => n >= c.need).length;
  let fonts = false, heroKey = '';
  function loadFonts(){                 // м'які округлі шрифти; без інтернету лишаються системні
    if (fonts) return; fonts = true;
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@500;600;700;800;900&family=Rubik:wght@500;600;700;800&display=swap';
    document.head.appendChild(l);
  }
  function apply(){
    const root = document.documentElement, T = KID_THEMES[theme()];
    if (on()){ root.dataset.kids = theme(); loadFonts(); } else delete root.dataset.kids;
    document.querySelectorAll('[data-kid-img]').forEach(e => { const s = img(e.dataset.kidImg); if (s && e.getAttribute('src') !== s) e.src = s; });
    const h = $('khImg'), hs = img(T.hero); if (hs && h.getAttribute('src') !== hs) h.src = hs; h.alt = T.heroAlt; h.hidden = !hs;
    const a = $('kidAv'), as = img(T.av); if (as && a.getAttribute('src') !== as) a.src = as; a.alt = T.coach; a.title = T.coach;
    document.querySelectorAll('[data-kid-theme]').forEach(b => { const s = b.dataset.kidTheme === theme(); b.classList.toggle('on', s); if (b.getAttribute('role') === 'radio') b.setAttribute('aria-checked', s); });
    document.querySelectorAll('[data-ver]').forEach(b => b.classList.toggle('on', b.dataset.ver === (on() ? 'on' : 'off')));
    $('kidOpts').hidden = !on(); $('lookOpts').hidden = on();
    const k = $('bKids'); k.setAttribute('aria-pressed', on()); k.classList.toggle('on', on());
    k.title = on() ? 'Повернутися до звичайної версії' : 'Дитяча версія'; k.setAttribute('aria-label', on() ? 'Повернутися до звичайної версії' : 'Увімкнути дитячу версію');
    document.querySelector('.brand-t small').textContent = on() ? 'дитяча версія' : 'шаховий тренажер';
    document.querySelector('#lib .sheet-head h2').textContent = on() ? 'Мої пригоди' : 'Що тренуємо?';
    document.querySelectorAll('meta[name=theme-color]').forEach(m => { if (on()) m.content = T.color; });
    heroKey = '';
  }
  function set(v){ prefs.kids = v ? 'on' : 'off'; savePrefs(); applyStyle(); render(); }
  function setTheme(t){ prefs.kidTheme = t; savePrefs(); applyStyle(); render(); }
  // банер над дошкою: що зараз відбувається, простими словами
  function hero(){
    if (!on()) return;
    const n = done(), next = KID_CARDS.find(c => n < c.need), L = line(), O = DATA[S.op];
    const key = [S.op, S.ln, S.mode, n, S.mode === 'puz' && S.pz ? S.pz.id : '', S.side, theme()].join('|');
    if (key === heroKey) return; heroKey = key;
    const left = next ? next.need - n : 0, toCard = next ? `Ще ${left} ${plural(left, 'лінія', 'лінії', 'ліній')} — і відкриється нова фотокартка.` : 'Усі фотокартки вже твої!';
    let kick, title, sub;
    if (S.mode === 'puz'){ kick = 'Шахові задачки'; title = 'Знайди найкращий хід!'; sub = 'Задачки з реальних партій. Не поспішай — подумай, що загрожує королю.'; }
    else {
      kick = `${O.name} · ${L.st ? 'етюд' : 'лінія'} ${S.ln + 1} з ${O.lines.length}`; title = L.name;
      sub = L.st ? `${ST_GOAL[L.st.goal]}. Шукай найсильніший хід.`
        : S.mode === 'train' ? `Граєш за ${S.side === 'w' ? 'білих' : 'чорних'}. ${toCard}`
        : S.mode === 'mg' ? 'Задачки: знайди хід за планом.'
        : S.mode === 'an' ? 'Досліджуй: роби будь-які ходи за обидві сторони.'
        : 'Дивись, як ідуть ходи, і читай підказки тренера.';
    }
    $('khKick').textContent = kick; $('khTitle').textContent = title; $('khSub').textContent = sub;
    $('khColN').textContent = `${opened(n)}/${KID_CARDS.length}`;
    const kn = $('kidNext'); kn.hidden = !next;          // тизер наступної картки над інфокарткою
    if (next){ const s = img(next.img); if ($('knImg').getAttribute('src') !== s) $('knImg').src = s;
      $('knTxt').textContent = `Пройди ще ${left} ${plural(left, 'лінію', 'лінії', 'ліній')} — і вона твоя`; }
  }
  function collection(){
    const n = done(), next = KID_CARDS.find(c => n < c.need);
    $('kcNote').textContent = next ? `Пройдено ${n} ${plural(n, 'лінію', 'лінії', 'ліній')}. Наступна картка відкриється, коли пройдеш ${next.need}.` : `Усі ${KID_CARDS.length} фотокартки зібрано, ${KID.voc}!`;
    $('kcGrid').innerHTML = KID_CARDS.map(c => n >= c.need
      ? `<figure class="kc open"><img src="${img(c.img)}" alt="${c.name}"><figcaption><b>${c.name}</b><span>${c.fact}</span></figcaption></figure>`
      : `<figure class="kc shut"><img src="${img(c.img)}" alt=""><span class="kc-lock">${icon('lock')}<b>Таємна картка</b><small>ще ${c.need - n} ${plural(c.need - n, 'лінія', 'лінії', 'ліній')}</small></span></figure>`).join('');
    openSheet('kidCol');
  }
  // після пройденої лінії: якщо відкрилась нова картка — святкуємо
  function reward(before, mistakes){
    const after = done(); if (!on() || opened(after) <= opened(before)) return false;
    const c = KID_CARDS[opened(after) - 1];
    $('kwTitle').textContent = mistakes === 0 ? `Ти впоралась, ${KID.voc}!` : `Лінію пройдено, ${KID.voc}!`;
    $('kwSub').textContent = `«${line().name}» — ${mistakes === 0 ? 'без жодної помилки' : `помилок: ${mistakes}`}. За це — нова фотокартка!`;
    $('kwImg').src = img(c.img); $('kwImg').alt = c.name; $('kwName').textContent = c.name; $('kwFact').textContent = c.fact;
    $('kwTag').textContent = `Нова картка · ${opened(after)} з ${KID_CARDS.length}`;
    setTimeout(() => openSheet('kidWin'), 700);
    return true;
  }
  $('bKids').onclick = () => set(!on());
  document.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => set(b.dataset.ver === 'on'));
  document.querySelectorAll('[data-kid-theme]').forEach(b => b.onclick = () => setTheme(b.dataset.kidTheme));
  $('khCol').onclick = $('kidNext').onclick = collection;
  $('kwCol').onclick = () => { closeSheet('kidWin'); collection(); };
  return { on, theme, apply, hero, reward, collection, done, opened, set, board: () => KID_THEMES[theme()].board, coach: () => KID_THEMES[theme()].coach };
})();

/* ---------- leopard coach: mime only ---------- */
const COACH_ON = false;                 // hidden for now at the author's request; true brings the leopard back (also restore #optCoach in index.html)
const Coach = (() => {
  const svg = $('coachSvg'); let t = null;
  function react(mood){
    if (!COACH_ON || prefs.coach === 'off') return;
    clearTimeout(t);
    svg.setAttribute('class', 'leo-coach'); void svg.getBoundingClientRect();   // restart animations
    svg.setAttribute('class', 'leo-coach m-' + mood);
    if (mood !== 'idle') t = setTimeout(() => svg.setAttribute('class', 'leo-coach m-idle'), mood === 'cheer' ? 3200 : 2600);
  }
  function kind(san){
    const s = san.replace(/[!?]+$/, '');
    if (s.includes('#')) return 'mate';
    if (s.startsWith('O-O')) return 'castle';
    if (s.includes('+')) return 'check';
    if (s.includes('x')) return 'capture';
    return /^[NBRQ]/.test(s) ? 'piece' : 'other';
  }
  const MOOD = { mate:'cheer', castle:'cool', check:'surprised', capture:'pounce', piece:'happy', other:'idle' };
  return {
    view(san){ react(MOOD[kind(san)]); },
    idle(){ react('idle'); },
    mine(san){ const k = kind(san); react(k === 'piece' || k === 'other' ? 'happy' : MOOD[k]); },
    opp(san){ const k = kind(san); react(k === 'check' ? 'surprised' : k === 'capture' || k === 'castle' ? 'think' : 'idle'); },
    wrong(){ react('sad'); },
    hint(){ react('think'); },
    finish(m){ react(m === 0 ? 'cheer' : 'happy'); }
  };
})();

/* ---------- free analysis: variation tree, both sides ---------- */
const AN_KEY = 'openingTrainerAn';
function anStore(){ try { return JSON.parse(localStorage.getItem(AN_KEY) || '{}') } catch(e){ return {} } }
function anSave(){
  const N = S.an.nodes, paths = [];
  N.forEach(n => { if (n && !n.main && !n.book && !n.ch.some(c => N[c] && !N[c].main)) { const p = []; let x = n; while (x.p !== null){ p.unshift(x.uci); x = N[x.p]; } paths.push(p); } });
  const all = anStore(); if (paths.length) all[line().id] = paths; else delete all[line().id];
  try { localStorage.setItem(AN_KEY, JSON.stringify(all)) } catch(e){}
}
const anNode = (id = S.an.cur) => S.an.nodes[id];
function anAdd(pid, mv, main, com){
  const N = S.an.nodes, p = N[pid];
  const id = N.length; N.push({ id, p: pid, san: mv.san, uci: mv.from + mv.to + (mv.promotion || ''), fen: null, ch: [], main, com: com || '', d: p.d + 1 });
  const g = new Chess(p.fen); g.move(mv); N[id].fen = g.fen(); p.ch.push(id); return id;
}
function anPlay(pid, uci, main, com){
  const p = S.an.nodes[pid];
  const ex = p.ch.find(c => S.an.nodes[c] && S.an.nodes[c].uci === uci); if (ex !== undefined) return ex;
  const g = new Chess(p.fen);
  const mv = g.move({ from: uci.slice(0,2), to: uci.slice(2,4), promotion: uci[4] || 'q' }); if (!mv) return null;
  return anAdd(pid, { from: mv.from, to: mv.to, promotion: mv.promotion, san: mv.san }, main, com);
}
function anBuild(){
  const L = line(), M = L.mg && !L.mg.custom ? L.mg : null;
  S.an = { nodes: [{ id: 0, p: null, san: '', uci: '', fen: L.fen0 || new Chess().fen(), ch: [], main: true, com: '', d: 0 }], cur: 0, mainIds: [0] };
  let id = 0;
  L.uci.forEach((u, i) => { id = anPlay(id, u, true, L.com[i+1]); S.an.mainIds.push(id); });
  if (M) M.uci.forEach((u, i) => { id = anPlay(id, u, true, M.why[i] ? '(мітельшпіль) ' + M.why[i] : '(мітельшпіль)'); S.an.mainIds.push(id); });
  if (L.st){                              // варіанти автора етюду: у дереві, але не зберігаються й не видаляються
    const add = (pid, t) => { const x = anPlay(pid, t[0], false, t[1]); if (x === null) return; S.an.nodes[x].book = true; t.slice(2).forEach(c => add(x, c)); };
    L.st.alt.forEach(([b, t]) => add(S.an.mainIds[b], t));
  }
  (anStore()[L.id] || []).forEach(path => { let x = 0; for (const u of path){ const y = anPlay(x, u, false); if (y === null) break; x = y; } });
}
function startAn(fromPly){
  stopTimers();
  anBuild(); S.sel = null; S.dests = null; S.done = false; S.busy = false; S.hint = 0;
  S.an.cur = S.an.mainIds[Math.max(0, Math.min(fromPly || 0, S.an.mainIds.length - 1))];
  S.flip = line().side === 'b'; S.showBest = false; Eng.clear(); render(); anMsg(); Coach.idle(); engReq();
}
function anGo(id, animateCoach){
  if (id === undefined || id === null || !S.an.nodes[id]) return;
  S.an.cur = id; S.sel = null; S.dests = null; S.showBest = false; render(); anMsg(); engReq();
  if (animateCoach && id) Coach.view(anNode().san);
}
function anLabel(n, force){ const white = n.d % 2 === 1, num = Math.ceil(n.d / 2); return white ? `${num}.` : (force ? `${num}…` : ''); }
function anMoves(){
  const N = S.an.nodes;
  const mv = (id, force, bare) => { const n = N[id]; const lb = bare ? '' : anLabel(n, force);
    const mk = engOn() ? moveMark(n) : '', e0 = engOn() && !n.main ? evOf(n) : null, e = okEv(e0) ? e0 : null;
    const q = mk ? `<span class="q ${mk === '??' ? 'q3' : mk === '?' ? 'q2' : 'q1'}">${mk}</span>` : '';
    return `<span class="mv${id === S.an.cur ? ' cur' : ''}${n.main ? '' : ' alt'}${n.com ? ' c' : ''}" data-n="${id}">${lb ? `<span class="n">${lb}</span>` : ''}${fig(n.san, n.d % 2 ? 'w' : 'b')}${q}${e ? `<span class="evc">${evText(e)}</span>` : ''}</span>`; };
  const cont = (id, force, lvl) => { let out = '', x = id;
    while (true){ const ch = N[x].ch.filter(c => N[c]); if (!ch.length) break;
      const [m, ...alts] = ch; out += mv(m, force) + ' '; force = false;
      for (const a of alts){
        const body = mv(a, true) + ' ' + cont(a, false, lvl + 1);
        out += lvl === 0 ? `<span class="var v1">${body}</span>` : `<span class="var v2">(${body.trim()}) </span>`;
        force = true; }
      x = m; }
    return out; };
  const items = []; let x = 0;
  while (true){ const ch = N[x].ch.filter(c => N[c]); if (!ch.length) break;
    const [m, ...alts] = ch; items.push({ a: N[m].d - 1, cell: mv(m, false, true) });
    for (const a of alts) items.push({ row: `<span class="var v1">${mv(a, true)} ${cont(a, false, 1)}</span>` });
    x = m; }
  return `<div class="anmv">${mvTable(items)}</div>`;
}
/* ---------- plain-language explanation built from the engine's lines ---------- */
const PV_ = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PNAME = { p: 'пішака', n: 'коня', b: 'слона', r: 'туру', q: 'ферзя', k: 'короля' };
const PNOM = { p: 'Пішак', n: 'Кінь', b: 'Слон', r: 'Тура', q: 'Ферзь', k: 'Король' };
function matW(fen){ let s = 0; for (const ch of fen.split(' ')[0]) { const l = ch.toLowerCase(); if (PV_[l] !== undefined) s += ch === l ? -PV_[l] : PV_[l]; } return s; }
// play an engine line from fen; return material swing for `side` and what each side captured
function runLine(fen, pv, side, maxPly = 6){
  const g = new Chess(fen), m0 = matW(fen), lost = [], won = []; let n = Math.min(maxPly, pv.length); if (n > 1 && n % 2) n--;
  const moves = [];
  for (let i = 0; i < n; i++){
    const u = pv[i], m = g.move({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] || 'q' }); if (!m) break;
    moves.push(m);
    if (m.captured){ (m.color === side ? won : lost).push(m.captured); }
  }
  const d = (matW(g.fen()) - m0) * (side === 'w' ? 1 : -1);
  return { swing: d, lost, won, moves };
}
const topPc = arr => arr.slice().sort((a, b) => PV_[b] - PV_[a])[0];
const mateFor = (e, side) => e && e.mate !== undefined && e.mate !== 0 && ((e.mate > 0) === (side === 'w'));
function explain(n){
  if (!n || n.main || n.p === null || !engOn()) return '';
  const p = S.an.nodes[n.p], ep = evOf(p), en = evOf(n);
  const ready = e => e && (e.terminal || e.d >= MIN_D);
  if (!ready(en) || !deepEv(ep)) return '<span class="why wait">💡 Рушій ще рахує цю позицію…</span>';
  const side = p.fen.split(' ')[1], opp = side === 'w' ? 'b' : 'w';
  const best = ep.pv && ep.pv.length ? pvSan(p.fen, ep.pv, 1) : '';
  const bestLine = ep.pv && ep.pv.length ? pvSan(p.fen, ep.pv, 5) : '';
  const reply = en.pv && en.pv.length ? pvSan(n.fen, en.pv, 4) : '';
  const g = new Chess(n.fen);
  if (g.in_checkmate()) return '<span class="why ok">💡 Мат! Кращого ходу не буває.</span>';
  if (ep.pv && ep.pv[0] === n.uci) return '<span class="why ok">💡 Це найкращий хід за рушієм.</span>';
  const mark = moveMark(n), out = [];
  if (mateFor(ep, side) && !mateFor(en, side)) out.push(`Пропущено мат: <b>${bestLine}</b>.`);
  else if (mateFor(en, opp)) out.push(`Після цього ходу суперник ставить мат: <b>${reply}</b>.`);
  else {
    const r = en.pv ? runLine(n.fen, en.pv, side) : null;            // what the opponent does next
    const first = r && r.moves[0];
    if (r && r.swing <= -2.5 && r.lost.length){
      const pc = topPc(r.lost);
      out.push(first && first.captured && PV_[first.captured] >= 3
        ? `${PNOM[first.captured]} на ${first.to} ${first.captured === 'r' ? 'залишилася' : 'залишився'} без захисту — суперник одразу бере: <b>${reply}</b>.`
        : `Суперник виграє ${PNAME[pc]}: <b>${reply}</b>.`);
    } else if (r && r.swing <= -0.9 && r.lost.length){
      out.push(`Суперник виграє пішака: <b>${reply}</b>.`);
    } else {
      const b = ep.pv ? runLine(p.fen, ep.pv, side) : null;          // what the best move would have achieved
      if (b && b.swing >= 2.5 && b.won.length) out.push(`Пропущено виграш ${PNAME[topPc(b.won)]}: <b>${bestLine}</b>.`);
      else if (b && b.swing >= 0.9 && b.won.length) out.push(`Пропущено виграш пішака: <b>${bestLine}</b>.`);
    }
  }
  if (!mark && !out.length) return `<span class="why ok">💡 Хід тримає позицію: різниця з найкращим (${best}) невелика.</span>`;
  if (!out.length && mark === '?!') out.push(`Неточність: хід не програє матеріалу, але сильніше було <b>${best}</b> (оцінка ${evText(ep)} замість ${evText(en)}).`);
  else if (!out.length) out.push(`Оцінка змінилась з ${evText(ep)} до ${evText(en)} — позиція помітно погіршилась без прямої втрати матеріалу. Подивись, що дає суперникові його відповідь: <b>${reply}</b>.`);
  if (best && !/Пропущено|Неточність/.test(out[0])) out.push(`Краще було <b>${best}</b>.`);
  const cls = mark === '??' ? 'bad' : mark === '?' ? 'mid' : 'soft';
  return `<span class="why ${cls}">💡 ${out.join(' ')}</span>`;
}

function anMsg(){
  const n = anNode(), g = new Chess(n.fen), N = S.an.nodes;
  const side = g.turn() === 'w' ? 'білих' : 'чорних';
  let st = g.in_checkmate() ? '<b>Мат.</b>' : g.in_stalemate() ? '<b>Пат — нічия.</b>' : g.in_draw() ? '<b>Нічия.</b>' : (g.in_check() ? `<b>Шах!</b> Хід ${side}.` : `Хід ${side}.`);
  let head = n.id ? `<b>${mvText(anLabel(n, true), n.san)}</b>` : '<b>Початкова позиція.</b>';
  let txt = '';
  if (n.main) txt = n.com ? ' — ' + n.com : '';
  else {
    let x = n; while (!N[x.p].main) x = N[x.p];
    const par = N[x.p], lineMv = par.ch.map(c => N[c]).find(c => c && c.main);
    txt = n.book ? ` — <span class="var-tag">варіант автора</span> ${n.com}`
      : ` — <span class="var-tag">варіант</span> ${lineMv ? `За ${isSt() ? 'розв\'язком' : 'лінією'} тут було <b>${mvText(anLabel(lineMv, true), lineMv.san)}</b>.` : 'Позиція вже за межами лінії.'}`;
  }
  const why = explain(n);
  setMsg(`${head}${txt}${why ? '<br>' + why : ''}<br>${st} Ходи вільно за обидві сторони — кожен новий хід стає варіантом.`);
}
function anTap(sq){
  const n = anNode(), g = new Chess(n.fen);
  if (S.sel && S.dests && S.dests[sq]){
    const mv = S.dests[sq];
    if (isPromo(mv) && !S.promo){ S.promo = true; askPromotion(sq, mv.color).then(p => { S.promo = false;
      if (!p || S.mode !== 'an' || anNode() !== n){ S.sel = null; S.dests = null; renderBoard(); return; }
      const id = anPlay(n.id, mv.from + mv.to + p, false); if (id === null) return; anSave(); anGo(id, true); }); return; }
    const uci = mv.from + mv.to;
    const was = n.ch.find(c => S.an.nodes[c] && S.an.nodes[c].uci === uci);
    const id = anPlay(n.id, uci, false); if (id === null) return;
    if (was === undefined) anSave();
    anGo(id, true); return;
  }
  const pc = g.get(sq);
  if (pc && pc.color === g.turn() && S.sel !== sq){
    S.sel = sq; S.dests = {};
    g.moves({ square: sq, verbose: true }).forEach(m => { S.dests[m.to] = m; });
  } else { S.sel = null; S.dests = null; }
  renderBoard();
}
function anDelete(){
  const n = anNode(); if (n.main || n.book || n.p === null) return;
  const N = S.an.nodes, kill = id => { N[id].ch.forEach(kill); N[id] = null; };
  const par = N[n.p]; par.ch = par.ch.filter(c => c !== n.id); kill(n.id); anSave(); anGo(par.id);
}
function anToLine(){ let x = anNode(); while (!x.main) x = S.an.nodes[x.p]; anGo(x.id); }
function anEnd(){ let x = anNode(); while (x.ch.length){ const c = x.ch.map(i => S.an.nodes[i]).find(Boolean); if (!c) break; x = c; } anGo(x.id); }
function anClearAll(){
  const all = anStore(); delete all[line().id]; try { localStorage.setItem(AN_KEY, JSON.stringify(all)) } catch(e){}
  const mainDepth = (() => { let x = anNode(); while (!x.main) x = S.an.nodes[x.p]; return x.d; })();
  startAn(mainDepth);
}

/* ---------- Stockfish (asm.js, runs in a Web Worker) ---------- */
const Eng = (() => {
  let w = null, failed = false, cur = null, queue = [], cache = {}, onUpd = () => {};
  const key = fen => fen.split(' ').slice(0, 4).join(' ');
  let flavour = 'wasm', okT = null;
  function spawn(id){
    const wk = new Worker(URL.createObjectURL(new Blob([$(id).textContent], { type: 'text/javascript' })));
    wk.onmessage = e => { const l = String(e.data); if (l.startsWith('uciok')) clearTimeout(okT); onLine(l); };
    wk.onerror = () => fallback();
    wk.postMessage('uci'); wk.postMessage('setoption name Hash value 32'); wk.postMessage('isready');
    return wk;
  }
  function fallback(){                       // WebAssembly build failed: use the slower asm.js build
    clearTimeout(okT); try { w && w.terminate(); } catch(e){}
    if (flavour === 'asm'){ failed = true; w = null; cur = null; return; }
    flavour = 'asm'; const again = cur; cur = null;
    try { w = spawn('sfsrc'); } catch(e){ failed = true; w = null; return; }
    if (again) queue.unshift(again); next();
  }
  function start(){
    if (w || failed) return;
    try { w = spawn('sfwasm'); okT = setTimeout(fallback, 6000); } catch(e){ fallback(); }
  }
  function onLine(l){
    if (!cur) return;
    if (l.startsWith('info') && l.includes(' pv ') && l.includes(' score ') && !/ (upper|lower)bound/.test(l)){
      const d = +l.match(/ depth (\d+)/)[1], m = l.match(/ score (cp|mate) (-?\d+)/);
      const sgn = cur.fen.split(' ')[1] === 'w' ? 1 : -1;
      const r = m[1] === 'cp' ? { cp: +m[2] * sgn, d } : { mate: +m[2] * sgn, d };
      r.pv = l.split(' pv ')[1].trim().split(' ');
      const k = key(cur.fen); if (!cache[k] || cache[k].d <= d) cache[k] = r;
      onUpd(cur.fen, false);
    } else if (l.startsWith('bestmove')){
      const f = cur.fen, c = cache[key(f)];
      if (c && !cur.stopped) c.full = true;     // search ran to its own limit, not interrupted
      cur = null; onUpd(f, true); next();
    }
  }
  function next(){
    if (cur || !w || !queue.length) return;
    cur = queue.shift(); w.postMessage('position fen ' + cur.fen); w.postMessage(`go depth ${cur.depth} movetime ${cur.ms}`);
  }
  function req(fen, fg){
    start(); if (!w) return false;
    const k = key(fen), depth = fg ? (flavour === 'wasm' ? 24 : 18) : (flavour === 'wasm' ? 18 : 14), c = cache[k];
    if (c && c.d >= depth) return true;
    if (fg){
      queue = queue.filter(q => key(q.fen) !== k);
      if (cur && key(cur.fen) === k && !cur.stopped) return true;
      queue.unshift({ fen, depth, ms: 4000, fg: true });
      if (cur){ cur.stopped = true; w.postMessage('stop'); }
    } else if (!(cur && key(cur.fen) === k && !cur.stopped) && !queue.some(q => key(q.fen) === k)){
      queue.push({ fen, depth, ms: flavour === 'wasm' ? 4000 : 3000 });
    }
    next(); return true;
  }
  return { req, get: fen => cache[key(fen)], flavour: () => failed ? 'none' : flavour, deep: () => flavour === 'wasm' ? 18 : 14, onUpdate(f){ onUpd = f; }, pending: () => queue.length + (cur ? 1 : 0),
           clear(){ queue = []; if (cur && w){ cur.stopped = true; w.postMessage('stop'); } }, failed: () => failed };
})();

const engOn = () => prefs.engine !== 'off';
function evOf(n){
  if (!n) return null;
  const g = new Chess(n.fen);
  if (g.in_checkmate()) return { mate: 0, loser: g.turn(), d: 99, terminal: true };
  if (g.in_draw() || g.in_stalemate()) return { cp: 0, d: 99, terminal: true };
  return Eng.get(n.fen) || null;
}
function evPawns(e){                       // white's point of view, in pawns
  if (!e) return null;
  if (e.mate !== undefined){ if (e.mate === 0) return e.loser === 'w' ? -100 : 100; return e.mate > 0 ? 100 - e.mate : -100 - e.mate; }
  return e.cp / 100;
}
function evText(e){
  if (!e) return '…';
  if (e.mate !== undefined) return e.mate === 0 ? (e.loser === 'w' ? '0–1' : '1–0') : `#${e.mate > 0 ? '' : '−'}${Math.abs(e.mate)}`;
  const v = e.cp / 100; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
}
const MIN_D = 14;                           // shallower scores are too noisy to judge a move
const okEv = e => e && (e.terminal || e.d >= MIN_D);
const deepEv = e => e && (e.terminal || e.d >= Eng.deep() || (e.full && e.d >= MIN_D));
const winCh = p => 2 / (1 + Math.exp(-0.368 * p)) - 1;   // pawns -> winning chances in [-1, 1] (as on Lichess)
function moveMark(n){                      // ?!, ?, ?? for the move that led to node n
  if (!n || n.p === null || n.main) return '';           // the main line keeps its human annotations
  const p = S.an.nodes[n.p], en = evOf(n), ep = evOf(p);
  if (!okEv(en) || !deepEv(ep)) return '';   // judge only against a deep score of the position before the move
  if (ep.pv && ep.pv[0] === n.uci) return '';                                // the engine's own choice is never a mistake
  const wMove = p.fen.split(' ')[1] === 'w';
  const a = evPawns(ep), b = evPawns(en);
  const loss = (winCh(a) - winCh(b)) * (wMove ? 1 : -1);
  if (loss >= 0.3) return '??'; if (loss >= 0.2) return '?'; if (loss >= 0.1) return '?!'; return '';
}
function pvSan(fen, pv, n = 6){
  const g = new Chess(fen); let out = [], ply0 = (+fen.split(' ')[5] - 1) * 2 + (fen.split(' ')[1] === 'b' ? 1 : 0);
  for (let i = 0; i < Math.min(n, pv.length); i++){
    const u = pv[i], m = g.move({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] || 'q' }); if (!m) break;
    const a = ply0 + i; out.push((a % 2 === 0 ? `${a/2+1}. ` : (i === 0 ? `${Math.floor(a/2)+1}… ` : '')) + m.san);
  }
  return out.join(' ');
}
function engPanel(){
  const box = $('engBox'); box.hidden = S.mode !== 'an';
  if (S.mode !== 'an') return;
  $('engOn').checked = engOn();
  const n = anNode(), e = evOf(n);
  $('engBody').hidden = !engOn();
  if (!engOn()) return;
  if (Eng.failed()){ $('evNum').textContent = '—'; $('evInfo').textContent = 'Рушій не запустився в цьому браузері.'; return; }
  const v = evPawns(e);
  $('evFill').style.width = (v === null ? 50 : 50 + 50 * Math.tanh(v / 4)) + '%';
  $('evNum').textContent = evText(e);
  const mark = moveMark(n);
  const verdict = mark === '??' ? ' · хід програє багато' : mark === '?' ? ' · помилка' : mark === '?!' ? ' · неточність' : '';
  $('evInfo').textContent = e ? (e.terminal ? 'Гру завершено' : `глибина ${e.d}${Eng.pending() ? ' · рахую…' : ''}`) + verdict : 'рахую…';
  const best = e && e.pv && e.pv.length ? pvSan(n.fen, e.pv) : '';
  $('evPv').innerHTML = S.showBest && best ? `Найкраще продовження: <b>${best}</b>` : '';
  $('aBest').textContent = S.showBest ? 'Сховати найкращий хід' : 'Показати найкращий хід';
  $('aBest').disabled = !best;
  const q = Eng.pending(); $('aCheck').textContent = q > 1 ? `Перевіряю… (${q})` : 'Перевірити мої варіанти';
}
function engReq(){
  if (S.mode !== 'an' || !engOn()) return;
  const n = anNode(), g = new Chess(n.fen);
  if (!g.game_over()) Eng.req(n.fen, true);
  if (n.p !== null && !(evOf(S.an.nodes[n.p]) || {}).terminal) Eng.req(S.an.nodes[n.p].fen, false);
}
Eng.onUpdate((fen, final) => {
  if (S.mode === 'play'){ if (S.pl && fen === S.pl.g.fen()) showEval(); return; }
  if (S.mode !== 'an') return;
  if (anNode().fen === fen || final) engPanel();
  if (final){ $('moves').innerHTML = anMoves(); mvDirty = true; mvFit(); if (S.showBest) renderBoard();
    const n = anNode(); if (!n.main && (n.fen === fen || (n.p !== null && S.an.nodes[n.p].fen === fen))) anMsg(); }
});

let movesKey = '', infoKey = '';
/* Запис ходів стовпчиком: рядок = номер, хід білих, хід чорних. items: {a: півхід від початку партії (0 = 1. білих),
   cell: html клітинки .mv} або {row: html на всю ширину рядка (варіант в аналізі)}. */
function mvTable(items){
  let h = '', half = false, num = 0;
  const close = () => { if (half) h += '<span class="mv-e"></span></div>'; half = false; };
  for (const it of items){
    if (it.row != null){ close(); h += `<div class="mr vr">${it.row}</div>`; continue; }
    const white = it.a % 2 === 0; num = Math.floor(it.a / 2) + 1;
    const row = `<div class="mr${num % 2 ? ' o' : ''}"><span class="mn">${num}</span>`;
    if (white){ close(); h += row + it.cell; half = true; }
    else { if (!half) h += row + '<span class="mv-e">…</span>'; h += it.cell + '</div>'; half = false; }
  }
  if (half) h += '</div>';
  return h ? `<div class="mtab">${h}</div>` : '';
}
/* Стовпчики: коли місце в стовпчику закінчилось, ходи йдуть у сусідній праворуч (column-fill:auto з фіксованою висотою).
   Висота: не менше minR рядків, а довгий запис спершу заповнює ширину, далі росте вниз до maxR рядків; що не вмістилось —
   гортається вбік. Поточний хід завжди видно. */
const MV_COL = 140, MV_GAP = 14;
let mvDirty = true;
function mvCols(t, minR, maxR){
  t.classList.remove('cols'); t.style.height = '';
  const first = t.querySelector('.mr:not(.vr)'); if (!first) return;
  const rowH = first.offsetHeight || 26, total = t.scrollHeight, W = t.clientWidth;
  if (total <= minR * rowH + 2) return;                              // вміщається в один стовпчик
  const fit = Math.max(1, Math.floor((W + MV_GAP) / (MV_COL + MV_GAP)));
  const H = Math.min(maxR * rowH, Math.max(minR * rowH, Math.ceil(total / fit) + rowH));
  t.classList.add('cols'); t.style.height = H + 'px';
}
function mvShowCur(t){
  const c = t.querySelector('.mv.cur') || (t.classList.contains('end') && t.querySelector('.mr:last-child'));
  if (!c) return; const r = c.getBoundingClientRect(), b = t.getBoundingClientRect();
  if (r.right > b.right) t.scrollLeft += r.right - b.right + 6; else if (r.left < b.left) t.scrollLeft -= b.left - r.left + 6;
}
function mvFit(){
  const focusWide = matchMedia('(min-width:900px) and (orientation:landscape)').matches;
  for (const [id, minR, maxR] of [['moves', 10, 16], ['mstrip', focusWide ? 14 : 5, focusWide ? 14 : 5]]){
    const t = $(id).querySelector('.mtab'); if (!t) continue;
    if (mvDirty) mvCols(t, minR, maxR);
    mvShowCur(t);
  }
  mvDirty = false;
}
addEventListener('resize', () => { mvDirty = true; mvFit(); });
function renderMoves(){
  if (S.mode === 'coord') return;
  if (S.mode !== 'view' && S.mode !== 'train' && S.mode !== 'mg') mvDirty = true;
  if (S.mode === 'an'){ movesKey = ''; $('moves').innerHTML = anMoves(); return; }
  if (S.mode === 'play'){ movesKey = ''; $('moves').innerHTML = $('mstrip').innerHTML = playMoves(); return; }
  if (S.mode === 'puz'){ movesKey = ''; $('moves').innerHTML = puzMoves(); return; }
  const growing = (S.mode === 'train' || S.mode === 'mg') && !S.done;
  const key = [S.op, S.ln, S.mode, S.done, growing ? S.ply : ''].join('|');
  if (key === movesKey){                 // same list: only the highlighted move changes
    const o = $('moves').querySelector('.mv.cur'), n = $('moves').querySelector(`.mv[data-p="${S.ply}"]`);
    if (o !== n){ if (o) o.classList.remove('cur'); if (n) n.classList.add('cur'); }
    return;
  }
  movesKey = key; mvDirty = true;
  const L = cur(), items = [], base = S.mode === 'mg' ? (L.n0 - 1) * 2 + (L.t0 === 'b' ? 1 : 0) : 0;
  L.san.forEach((s, i) => {
    if ((S.mode === 'train' || S.mode === 'mg') && !S.done && i >= S.ply) return;
    const c = (S.mode === 'mg' ? L.why[i] : L.com[i+1] || (L.st && L.st.vars[i+1])) ? ' c' : '';
    items.push({ a: base + i, cell: `<span class="mv${S.ply===i+1?' cur':''}${c}" data-p="${i+1}">${fig(s, (base + i) % 2 ? 'b' : 'w')}</span>` });
  });
  $('moves').innerHTML = mvTable(items) || (S.mode!=='view' ? '<span class="mv-ph">Ходи зʼявлятимуться в міру тренування.</span>' : '');
}

function renderInfo(){
  if (S.mode === 'coord') return;
  if (S.mode === 'play') return playInfo();
  if (S.mode === 'puz') return puzInfo();
  const O = DATA[S.op], L = line();
  const key = [S.op, S.ln, S.mode, JSON.stringify(prog[L.id + (S.mode === 'mg' ? '#mg' : '')] || 0)].join('|');
  if (key === infoKey) return; infoKey = key;
  $('lnTitle').textContent = L.name + (S.mode === 'mg' ? ' · мітельшпіль' : S.mode === 'an' ? ' · аналіз' : '');
  if (L.st) return stInfo(O, L);
  $('lnSub').textContent = S.mode === 'an' ? 'Основна лінія звичайним шрифтом, твої варіанти — курсивом. Варіанти зберігаються в цьому браузері.'
    : S.mode === 'mg'
    ? `План: ${L.mg.goal}. Граєш за ${L.mg.side==='w'?'білих':'чорних'} · завдань: ${L.mg.kind.filter(k => k==='t').length}`
    : O.id === 'morphy' ? `${O.name} · ${Math.ceil(L.san.length/2)} ходів · Морфі грає ${L.side==='w'?'білими':'чорними'} · у тренуванні шукаєш його ходи`
    : O.id === 'minis' ? `${O.name} · ${Math.ceil(L.san.length/2)} ходів · атакують ${L.side==='w'?'білі':'чорні'} · у тренуванні шукаєш їхні ходи`
    : `${O.name} · ${O.eco} · ${Math.ceil(L.san.length/2)} ходів · основна сторона: ${L.side==='w'?'білі':'чорні'}`;
  $('plan').innerHTML = `<p><span class="lbl"><i class="disc w"></i>Білі:</span> ${L.plan.w}</p><p><span class="lbl"><i class="disc b"></i>Чорні:</span> ${L.plan.b}</p>`;
  $('intro').textContent = O.intro; const mo = O.id === 'morphy' || O.id === 'minis';
  $('hPlan').textContent = mo ? 'Уроки партії' : 'План у мітельшпілі'; $('hIntro').textContent = O.id === 'morphy' ? 'Стиль Морфі' : O.id === 'minis' ? 'Про розділ' : 'Про дебют';
  const p = prog[L.id + (S.mode === 'mg' ? '#mg' : '')];
  $('stats').innerHTML = icon('star') + (p ? `Пройдено ${p.runs} ${plural(p.runs, 'раз', 'рази', 'разів')}, найкращий результат: ${p.best === 0 ? 'без помилок' : `${p.best} ${plural(p.best, 'помилка', 'помилки', 'помилок')}`}.` : (S.mode === 'mg' ? 'Мітельшпіль цієї лінії ще не тренували.' : 'Цю лінію ще не тренували.'));
}

function stInfo(O, L){
  const T = L.st, mv = Math.ceil(L.san.length/2);
  $('lnSub').textContent = S.mode === 'an' ? 'Розв\'язок звичайним шрифтом, варіанти автора й твої — курсивом. Твої варіанти зберігаються в цьому браузері.'
    : `${ST_GOAL[T.goal]} · розв'язок: ${mv} ${plural(mv, 'хід', 'ходи', 'ходів')}`;
  $('hPlan').textContent = 'Про етюд'; $('hIntro').textContent = 'Про етюди';
  $('plan').innerHTML = `<p><span class="lbl">Завдання:</span> ${ST_GOAL[T.goal]}.</p><p><span class="lbl">Автор:</span> ${T.author}${T.year ? ', ' + T.year : ''} · етюд №${T.num} зі збірки Тіммана</p>`
    + `<p><span class="lbl"><i class="disc w"></i>Білі:</span> ${material(L.fen0, 'w')}</p><p><span class="lbl"><i class="disc b"></i>Чорні:</span> ${material(L.fen0, 'b')}</p>`
    + (T.about ? `<p>${T.about}</p>` : '');
  $('intro').textContent = O.intro;
  const p = prog[L.id];
  $('stats').innerHTML = icon('star') + (p ? `Розв'язано ${p.runs} ${plural(p.runs, 'раз', 'рази', 'разів')}, найкращий результат: ${p.best === 0 ? 'без помилок' : `${p.best} ${plural(p.best, 'помилка', 'помилки', 'помилок')}`}.` : 'Цей етюд ще не розв\'язували.');
}

function setMsg(html, err){ const m = $('msg'); m.innerHTML = html; m.classList.toggle('err', !!err); }

function viewMsg(){
  const L = line();
  if (S.ply === 0) { setMsg(L.st ? `<b>${ST_GOAL[L.st.goal]}.</b> Натисни ▶, щоб іти розв'язком; коментарі й варіанти автора зʼявлятимуться тут.` : 'Натисни ▶, щоб іти ходами. Коментарі зʼявлятимуться тут.'); return; }
  if (L.st) { const i = S.ply - 1; setMsg(`<b>${mvText(label(i), L.san[i])}</b>${stNotes(L, S.ply)}${S.ply === L.san.length ? '<br><i>Кінець розв\'язку.</i>' : ''}`); return; }
  const i = S.ply - 1; const n = Math.floor(i/2)+1;
  const head = `<b>${n}${i%2===0?'.':'…'} ${fig(L.san[i], i % 2 ? 'b' : 'w')}</b>`;
  setMsg(L.com[S.ply] ? `${head} — ${L.com[S.ply]}` : head + (S.ply === L.san.length ? ' — кінець лінії. Подивись план праворуч.' : ''));
}

function render(){ const mgB = document.querySelector('#mode button[data-m="mg"]'); mgB.hidden = !line().mg; $('mode').classList.toggle('three', !line().mg);
  renderTabs(); renderBoard(); renderMoves(); renderInfo(); engPanel(); $('ctrlView').hidden = S.mode!=='view'; $('ctrlTrain').hidden = S.mode!=='train' && S.mode!=='mg'; $('ctrlAn').hidden = S.mode!=='an'; $('ctrlPlay').hidden = S.mode!=='play'; $('ctrlPuz').hidden = S.mode!=='puz'; $('ctrlCoord').hidden = $('coTop').hidden = S.mode!=='coord'; $('bSide').hidden = S.mode==='mg' || isSt();
  const kid = Kids.on(), lbl = (m, t) => { document.querySelector(`#mode [data-m="${m}"] span`).textContent = t; };
  lbl('view', isSt() ? 'Розв\'язок' : kid ? 'Дивлюсь' : 'Перегляд'); lbl('train', isSt() ? 'Розв\'язувати' : kid ? 'Граю' : 'Тренування');
  lbl('mg', kid ? 'Задачки' : 'Мітельшпіль'); lbl('an', kid ? 'Досліджую' : 'Аналіз'); Kids.hero();
  $('bSide').textContent = 'Граю за: ' + (S.side==='w'?'білих':'чорних');
  document.querySelectorAll('#mode button').forEach(b => b.classList.toggle('on', b.dataset.m === S.mode));
  if (S.mode === 'an') { const n = anNode(); $('aPrev').disabled = $('aStart').disabled = n.p === null; $('aNext').disabled = $('aEnd').disabled = !n.ch.some(c => S.an.nodes[c]);
    $('aDel').disabled = n.main || !!n.book; $('aLine').disabled = n.main; }
  const F = (S.mode === 'play' && !!S.pl) || S.mode === 'coord'; document.body.classList.toggle('focus', F); document.body.classList.toggle('coord', S.mode === 'coord');
  $('fbar').hidden = !F; $('mstrip').hidden = !F || S.mode !== 'play'; $('fEval').hidden = S.mode === 'coord';
  if (S.mode === 'coord') $('fTitle').textContent = 'Знайди поле · ' + (S.co.mode === 'time' ? 'на швидкість' : 'спокійно');
  if (F) $('fSound').innerHTML = icon(prefs.sound === 'off' ? 'mute' : 'sound');
  if (F && S.mode === 'play'){ const P = S.pl; $('fTitle').textContent = `Рівень ${P.level} «${LEVELS[P.level].name}» · ${P.tc ? TIMES.find(t => t[0] === P.tc)[1] : 'без годинника'}`;
    $('fSound').innerHTML = icon(prefs.sound === 'off' ? 'mute' : 'sound'); $('fEval').classList.toggle('off', prefs.evalBar === 'off'); }
  renderClocks(); showEval(); mvFit();
  if (S.mode === 'play') playButtons();
  if (S.mode === 'puz') puzButtons();
  if (S.mode === 'view') { $('bPrev').disabled = $('bStart').disabled = S.ply===0; $('bNext').disabled = $('bEnd').disabled = S.ply===line().san.length; }
  if (Chat) Chat.sync();
}

function setAuto(on){ $('bAuto').innerHTML = icon(on ? 'pause' : 'play') + `<span>${on ? 'Стоп' : 'Авто'}</span>`; }
function stopAuto(){ if (S.auto){ clearInterval(S.auto); S.auto = null; setAuto(false); } }
function go(p){ const prev = S.ply; S.ply = Math.max(0, Math.min(line().san.length, p)); render(); viewMsg();
  if (S.mode !== 'view') return;
  if (S.ply === prev + 1) Coach.view(line().san[S.ply - 1]);
  else if (S.ply === 0) Coach.idle();
  else if (S.ply !== prev) Coach.idle(); }

function selectLine(op, ln){
  if (S.mode === 'play'){ leavePlay(); S.mode = 'view'; }
  if (S.mode === 'puz'){ leavePuz(); S.mode = 'view'; }
  if (S.mode === 'coord'){ leaveCoord(); S.mode = 'view'; }
  stopAuto(); stopTimers(); S.op = op; S.ln = ln; S.lib = op; (S.lastLn = S.lastLn || {})[op] = ln; S.side = line().side;
  if (isSt() && S.mode === 'view') S.mode = 'train';       // етюд одразу розв'язуємо, а не дивимось розв'язок
  if (S.mode === 'mg' && !line().mg) S.mode = 'view';
  if (S.mode === 'train') startTrain(); else if (S.mode === 'mg') startMg(); else if (S.mode === 'an') startAn(0); else { S.flip = S.side === 'b'; go(0); }
}

/* ---------- training ---------- */
function startTrain(){
  stopTimers();
  S.ply = 0; S.lastMine = ''; S.sel = null; S.hint = 0; S.mistakes = 0; S.done = false; S.busy = false; S.flash = null;
  S.flip = S.side === 'b'; render();
  Coach.idle();
  if (isSt()) { const T = line().st; setMsg(`<b>Етюд №${T.num} · ${T.author}${T.year ? ', ' + T.year : ''}.</b> ${ST_GOAL[T.goal]}. Знайди перший хід за білих.`); return; }
  if (turnAt(0) !== S.side) { setMsg('Суперник ходить першим…'); oppMove(); }
  else setMsg(`Твій хід за ${S.side==='w'?'білих':'чорних'}. Зіграй перший хід лінії «${line().name}».`);
}

/* pending opponent moves / middlegame steps must never leak into another line or mode */
function stopTimers(){ if (promoDone) promoDone(null); clearTimeout(S.stT); S.stTok = (S.stTok || 0) + 1; clearTimeout(S.mgT); clearTimeout(S.oppT); clearTimeout(S.flashT); S.flash = null; S.busy = false; }
function oppMove(){
  S.busy = true;
  clearTimeout(S.oppT); S.oppT = setTimeout(() => { S.ply++; S.busy = false; afterMove(false); }, 900);
}

function afterMove(mine){
  const L = line(); S.sel = null; S.hint = 0; render();
  const i = S.ply - 1; const n = Math.floor(i/2)+1; const mv = `${n}${i%2===0?'.':'…'} ${fig(L.san[i], i % 2 ? 'b' : 'w')}`;
  const c = L.st ? stNotes(L, S.ply) : L.com[S.ply] ? ` — ${L.com[S.ply]}` : '';
  if (S.ply >= L.san.length) { finish(mine, mv + c); return; }
  if (mine) Coach.mine(L.san[i]); else Coach.opp(L.san[i]);
  if (mine) { S.lastMine = `<b>✓ ${mv}</b>${c}`; setMsg(S.lastMine); oppMove(); }
  else { setMsg((S.lastMine ? S.lastMine + '<br>' : '') + `Суперник: <b>${mv}</b>${c}<br><i>Твій хід.</i>`); S.lastMine = ''; }
}

function finish(mine, last){
  S.done = true; const L = line();
  const before = Kids.done(), p = prog[L.id] || { runs:0, best:99 }; p.runs++; p.best = Math.min(p.best, S.mistakes); prog[L.id] = p; store.set(prog);
  render(); Coach.finish(S.mistakes); Sound.play('win'); Kids.reward(before, S.mistakes);
  if (L.st){ setMsg(`<b>${last}</b><br><br>${S.mistakes === 0 ? '🎉 Етюд розв\'язано без помилок!' : `Етюд розв'язано. Помилок: ${S.mistakes}.`}`
    + `<br>Увесь розв'язок з коментарями — у «Розв'язку», варіанти автора на дошці — в «Аналізі».`); return; }
  const res = S.mistakes === 0 ? '🎉 Лінію пройдено без помилок!' : `Лінію пройдено. Помилок: ${S.mistakes}. Спробуй ще раз без них.`;
  setMsg(`<b>${last}</b><br><br>${res}<br>Тепер прочитай план у мітельшпілі — саме заради нього ці ходи.`);
}

function tap(n){
  if (S.mode === 'coord') return coordTap(n);
  if (S.mode === 'play') return playTap(n);
  if (S.mode === 'puz') return puzTap(n);
  if (S.mode === 'an') return anTap(n);
  if (S.mode === 'mg') return mgTap(n);
  if (S.mode !== 'train' || S.done || S.busy) return;
  const L = line(); if (turnAt(S.ply) !== S.side) return;
  const pos = parseFen(L.fen[S.ply]); const pc = pos[n];
  if (pc && pc[0] === S.side) { S.sel = (S.sel === n ? null : n); renderBoard(); return; }
  if (!S.sel) return;
  const exp = L.uci[S.ply]; const tryMv = S.sel + n;
  if (L.st) return stTry(tryMv, n);
  if (tryMv === exp.slice(0,4)) { S.ply++; afterMove(true); flash(n,'good'); }
  else {
    S.mistakes++; S.sel = null; flash(n,'bad'); Coach.wrong(S.mistakes);
    setMsg(`Не за лінією. Спробуй ще раз — або натисни «Підказка». Помилок: ${S.mistakes}.`, true);
  }
}

/* ---------- розв'язування етюду ----------
   Хід перевіряється за розв'язком автора; пішак на останній горизонталі — з вибором фігури. Відомий хибний хід
   (варіант автора з «?») — помилка зі спростуванням автора. Інший хід перевіряє рушій: якщо він теж веде до мети,
   це не помилка, але просимо знайти задуманий автором хід; якщо ні — помилка й відповідь чорних. */
function stTry(mv4, n){
  const L = line(), g = new Chess(lineFens(L)[S.ply]);
  const ms = g.moves({ square: mv4.slice(0,2), verbose: true }).filter(m => m.to === mv4.slice(2,4));
  if (!ms.length){ S.sel = null; renderBoard(); return; }           // так фігура не ходить — просто знімаємо вибір
  if (isPromo(ms[0])){
    if (S.promo) return; S.promo = true; const ply = S.ply, id = L.id;
    askPromotion(n, 'w').then(p => { S.promo = false;
      if (!p || S.mode !== 'train' || line().id !== id || S.ply !== ply || S.done){ S.sel = null; renderBoard(); return; }
      stJudge(mv4 + p, n); });
    return;
  }
  stJudge(mv4, n);
}
function stJudge(u, n){
  const L = line(), i = S.ply, T = L.st;
  if (u === L.uci[i]){ S.ply++; afterMove(true); flash(n, 'good'); return; }
  const g = new Chess(lineFens(L)[i]), m = g.move({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] || 'q' });
  const head = `<b>${mvText(label(i), m.san)}</b>`, known = (T.vars[i+1] || []).find(v => v.u === u);
  S.sel = null;
  const wrong = why => { S.mistakes++; flash(n, 'bad'); Coach.wrong(S.mistakes);
    setMsg(`✗ ${head} ${why}<br><i>Спробуй інший хід — або «Підказка».</i> Помилок: ${S.mistakes}.`, true); };
  if (known && /\?/.test(known.m)) return wrong(`— цей хід автор розібрав як хибний:<span class="stv">↳ ${vtxt(known.t)}</span>`);
  const authorSays = known ? `<span class="stv">↳ Автор: ${vtxt(known.t)}</span>` : '';
  const good = how => { renderBoard(); setMsg(`${head} — ${how}${authorSays}<br><i>Але в етюді є задуманий автором шлях — знайди його.</i>`); };
  if (g.in_checkmate()) return good('мат! Теж перемога.');
  if (g.game_over()) return T.goal === 'draw' ? good('нічия — теж мета.') : wrong(g.in_stalemate() ? '— пат, а треба виграти.' : '— нічия, а треба виграти.');
  // невідомий хід: питаємо рушій (позиція після ходу; оцінка з боку білих)
  const fen = g.fen(), tok = S.stTok = (S.stTok || 0) + 1, t0 = Date.now();
  if (!Eng.req(fen, true)) return wrong('— не той хід, який задумав автор.');
  S.busy = true; renderBoard(); setMsg(`${head} — перевіряю рушієм…`);
  const poll = () => {
    if (S.stTok !== tok || S.mode !== 'train' || line().id !== L.id || S.ply !== i) return;
    const e = Eng.get(fen), dt = Date.now() - t0;
    if (!(e && e.d >= 16) && !(dt > 3500 && e && e.d >= 10) && dt < 8000 && !Eng.failed()){ S.stT = setTimeout(poll, 150); return; }
    S.busy = false;
    if (!e) return wrong('— не той хід, який задумав автор.');
    const v = evPawns(e), ok = T.goal === 'win' ? v >= 2 : v >= -1;
    if (ok) return good(`рушій вважає, що цей хід теж ${T.goal === 'win' ? 'виграє' : 'тримає нічию'} (оцінка ${evText(e)}).`);
    const reply = e.pv && e.pv.length ? pvSan(fen, e.pv, 3) : '';
    wrong(`не досягає мети: рушій оцінює позицію ${evText(e)}${reply ? `, чорні відповідають <b>${reply}</b>` : ''}.`);
  };
  S.stT = setTimeout(poll, 300);
}
function stIdea(){                       // словесна підказка: яка фігура ходить і що це за хід — без поля
  const L = line(), san = L.san[S.ply], s = san.replace(/[!?]+$/, ''), mark = san.slice(s.length);
  const who = { K: 'король', Q: 'ферзь', R: 'тура', B: 'слон', N: 'кінь' }[s[0]] || (s.startsWith('O-O') ? 'король (рокіровка)' : 'пішак');
  const kind = s.includes('#') ? 'і це мат!' : s.includes('=') ? (/=Q/.test(s) ? 'час перетворювати пішака.' : 'перетворення — але подумай, чи потрібен саме ферзь?')
    : s.includes('x') && s.includes('+') ? 'взяття з шахом.' : s.includes('x') ? 'зі взяттям.' : s.includes('+') ? 'з шахом.' : 'тихий хід — без шаху й без взяття.';
  return `Підказка: ходить <b>${who}</b>, ${kind}${mark.includes('!!') ? ' Хід дуже несподіваний.' : ''} Ще раз — підсвічу фігуру.`;
}

/* ---------- middlegame trainer ---------- */
function mgLog(html){ S.log.push(html); setMsg(S.log.slice(-3).join('<br>')); }
function startMg(){
  const M = line().mg; stopTimers();
  S.ply = 0; S.sel = null; S.hint = 0; S.mistakes = 0; S.done = false; S.busy = true; S.flash = null; S.log = [];
  S.side = M.side; S.flip = M.side === 'b'; render(); Coach.idle();
  const nT = M.kind.filter(k => k === 't').length;
  mgLog(`<b>Мітельшпіль: ${M.goal}.</b> ${M.custom ? 'Позиція — якщо суперник не потрапив у пастку. ' : 'Продовжуємо з кінця лінії. '}Граєш за ${M.side==='w'?'білих':'чорних'}, завдань: ${nT}.`);
  S.mgT = setTimeout(mgNext, 1100);
}
function mgNext(){
  const M = line().mg; if (S.mode !== 'mg') return;
  if (S.ply >= M.san.length) return mgFinish();
  if (M.kind[S.ply] === 't'){
    S.busy = false; const ti = M.kind.slice(0, S.ply + 1).filter(k => k === 't').length, tt = M.kind.filter(k => k === 't').length;
    mgLog(`🧩 <b>Завдання ${ti}/${tt}.</b> ${M.q[S.ply]}`); renderBoard(); return;
  }
  S.busy = true;
  S.mgT = setTimeout(() => {
    if (S.mode !== 'mg') return;
    const i = S.ply; S.ply++; S.sel = null; S.hint = 0; render();
    const who = M.kind[i] === 'o' ? 'Суперник' : 'Ти (автоматично)';
    mgLog(`${who}: <b>${mvText(label(i), M.san[i])}</b>${M.why[i] ? ' — ' + M.why[i] : ''}`);
    if (M.kind[i] === 'o') Coach.opp(M.san[i]); else Coach.view(M.san[i]);
    S.mgT = setTimeout(mgNext, M.kind[S.ply] === 't' ? 500 : 900);
  }, 1000);
}
function mgTap(n){
  const M = line().mg; if (S.done || S.busy || M.kind[S.ply] !== 't') return;
  const pos = parseFen(M.fen[S.ply]); const pc = pos[n];
  if (pc && pc[0] === M.side) { S.sel = (S.sel === n ? null : n); renderBoard(); return; }
  if (!S.sel) return;
  const tryMv = S.sel + n, main = M.uci[S.ply].slice(0,4), alts = M.alts[S.ply].map(u => u.slice(0,4));
  if (tryMv === main || alts.includes(tryMv)){
    const i = S.ply; const altNote = tryMv === main ? '' : ` Твій хід теж за планом 👍 — граємо основний варіант.`;
    S.ply++; S.sel = null; S.hint = 0; S.busy = true; render(); flash(main.slice(2,4), 'good');
    mgLog(`✓ <b>${mvText(label(i), M.san[i])}</b> — ${M.why[i]}${altNote}`); Coach.mine(M.san[i]);
    S.mgT = setTimeout(mgNext, 2200);
  } else {
    S.mistakes++; S.sel = null; flash(n, 'bad'); Coach.wrong(S.mistakes);
    setMsg(S.log.slice(-2).join('<br>') + `<br><span style="color:var(--bad)">Не за планом. Подумай ще — або натисни «Підказка». Помилок: ${S.mistakes}.</span>`, true);
  }
}
function mgFinish(){
  const M = line().mg, L = line(); S.done = true; S.busy = false;
  const key = L.id + '#mg'; const p = prog[key] || { runs:0, best:99 }; p.runs++; p.best = Math.min(p.best, S.mistakes); prog[key] = p; store.set(prog);
  render(); Coach.finish(S.mistakes); Sound.play('win');
  mgLog(`<br>${S.mistakes === 0 ? '🎉 План виконано без помилок!' : `План виконано. Помилок: ${S.mistakes}.`} Головна ідея: <b>${M.goal}</b>. Ходи можна переглянути в списку праворуч.`);
}

function flash(sq, cls){ if (cls === 'bad') Sound.play('error'); clearTimeout(S.flashT); S.flash = { sq, cls }; renderBoard(); S.flashT = setTimeout(() => { S.flash = null; renderBoard(); }, 600); }

/* ---------- play against the computer ----------
   Bot: its own Stockfish worker (analysis keeps its cache). Levels 1–8: a search to a limited depth over
   several candidate moves, a weighted random choice among them (temperature T, in centipawns) and,
   sometimes, a random legal move — the way real beginners miss things. Strength grows with depth, so the
   levels are strictly ordered (checked by bot-vs-bot matches). Stockfish's own UCI_Elo was tried and
   dropped: at quick move times it was weaker than these levels and not monotonic. Level 9 is full strength.
   The ratings are rough estimates for orientation, not measured against people. */
const LEVELS = [null,
  { name: 'Пішак',       elo: '≈400',  depth: 1, mpv: 10, T: 250, rnd: .30 },
  { name: 'Кінь',        elo: '≈600',  depth: 2, mpv: 8,  T: 150, rnd: .15 },
  { name: 'Слон',        elo: '≈800',  depth: 3, mpv: 6,  T: 90,  rnd: .08 },
  { name: 'Тура',        elo: '≈1000', depth: 4, mpv: 5,  T: 65,  rnd: .05 },
  { name: 'Ферзь',       elo: '≈1200', depth: 6, mpv: 4,  T: 35,  rnd: .025 },
  { name: 'Король',      elo: '≈1400', depth: 7, mpv: 4,  T: 28,  rnd: .015 },
  { name: 'Кандидат',    elo: '≈1700', depth: 8, mpv: 3,  T: 20,  rnd: .005 },
  { name: 'Майстер',     elo: '≈2000', depth: 12, mpv: 2, T: 10,  rnd: 0 },
  { name: 'Гросмейстер', elo: 'максимум', full: true, ms: 1200 }];
const Bot = (() => {
  let w = null, booting = null, flavour = 'none', job = null, chain = Promise.resolve();
  function boot(){
    if (w) return Promise.resolve(true);
    if (booting) return booting;
    return booting = new Promise(resolve => {
      const tryOne = (id, next) => {
        let done = false, wk;
        const fail = () => { if (done) return; done = true; clearTimeout(t); try { wk.terminate(); } catch(e){} next ? next() : (booting = null, resolve(false)); };
        const t = setTimeout(fail, 8000);
        try { wk = new Worker(URL.createObjectURL(new Blob([$(id).textContent], { type: 'text/javascript' }))); } catch(e){ return fail(); }
        wk.onerror = fail;
        wk.onmessage = e => { const l = String(e.data);
          if (l === 'uciok' && !done){ done = true; clearTimeout(t); w = wk; flavour = id === 'sfwasm' ? 'wasm' : 'asm'; booting = null;
            wk.onmessage = ev => onLine(String(ev.data));
            wk.onerror = () => { w = null; if (job) job.finish(null); };
            wk.postMessage('setoption name Hash value 16'); resolve(true); } };
        wk.postMessage('uci');
      };
      tryOne('sfwasm', () => tryOne('sfsrc', null));
    });
  }
  function onLine(l){
    if (!job) return;
    if (l.startsWith('info') && l.includes(' pv ') && l.includes(' score ') && !/ (upper|lower)bound/.test(l)){
      const k = +((l.match(/ multipv (\d+)/) || [0, 1])[1]), m = l.match(/ score (cp|mate) (-?\d+)/);
      const sc = m[1] === 'cp' ? +m[2] : (+m[2] > 0 ? 20000 - +m[2] : -20000 - +m[2]);
      job.cands[k] = { uci: l.split(' pv ')[1].trim().split(' ')[0], score: sc };
    } else if (l.startsWith('bestmove')) job.finish(l.split(' ')[1]);
  }
  const uciOf = m => m.from + m.to + (m.promotion || '');
  function fallback(fen){                    // no engine at all: take the biggest capture, else any move
    const g = new Chess(fen), ms = g.moves({ verbose: true }); if (!ms.length) return null;
    const v = { p: 1, n: 3, b: 3, r: 5, q: 9 }; ms.sort((a, b) => (v[b.captured] || 0) - (v[a.captured] || 0));
    return uciOf(ms[0].captured ? ms[0] : ms[Math.floor(Math.random() * ms.length)]);
  }
  function choose(fen, cfg, cands, best){
    if (!cfg.mpv || !best || best === '(none)') return best;
    const ms = new Chess(fen).moves({ verbose: true });
    if (Math.random() < cfg.rnd) return uciOf(ms[Math.floor(Math.random() * ms.length)]);
    const list = Object.values(cands); if (!list.length) return best;
    const top = Math.max(...list.map(c => c.score)), ws = list.map(c => Math.exp((c.score - top) / cfg.T));
    let r = Math.random() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++){ r -= ws[i]; if (r <= 0) return list[i].uci; }
    return best;
  }
  function run(fen, cfg){                    // one search; jobs never overlap (see chain)
    return new Promise(resolve => {
      const send = c => w.postMessage(c);
      job = { cands: {}, finish(best){ const j = job; job = null; resolve(best && best !== '(none)' ? choose(fen, cfg, j.cands, best) : null); } };
      send('setoption name MultiPV value ' + (cfg.mpv || 1));
      send('position fen ' + fen);
      send(cfg.mpv ? `go depth ${cfg.depth} movetime ${Math.min(2500, cfg.cap || 2500)}` : 'go movetime ' + Math.min(cfg.ms, cfg.cap || cfg.ms));   // a slow phone never waits long
    });
  }
  function ask(fen, cfg){
    const p = chain.then(() => boot()).then(ok => ok && w ? run(fen, cfg) : fallback(fen)).then(u => u || fallback(fen));
    chain = p.catch(() => {}); return p;
  }
  return {
    move: (fen, level, cap) => ask(fen, cap ? Object.assign({}, LEVELS[level], { cap: Math.max(80, Math.round(cap)) }) : LEVELS[level]),
    best: fen => ask(fen, { full: true, ms: 700 }),
    cancel(){ if (job && w) w.postMessage('stop'); },
    flavour: () => flavour,
  };
})();

const PLAY_KEY = 'openingTrainerPlay';
let playSt = (() => { try { return JSON.parse(localStorage.getItem(PLAY_KEY) || '{}') } catch(e){ return {} } })();
const playSave = () => { try { localStorage.setItem(PLAY_KEY, JSON.stringify(playSt)) } catch(e){} };
const sideName = (s, gen) => s === 'w' ? (gen ? 'білих' : 'білими') : (gen ? 'чорних' : 'чорними');
function lineEndFen(){                   // line data keeps only piece placement: replay the moves for a full FEN
  const f = lineFens(line()); return f[f.length - 1];
}
const lineEndOk = () => !new Chess(lineEndFen()).game_over();

/* Opening book: the computer can play one of the opening sections (or one line of it) from the start
   position. While the game follows the section's lines (plus their middlegame continuations) it plays a
   book move; moves marked ? or ?? (traps for that side) are not played from the book. When the book runs
   out or the player leaves it, the computer goes on at the chosen level, and the player sees what the
   lines play in that position. */
const START_FEN = new Chess().fen();
const BOOK_SECTIONS = () => DATA.filter(o => o.id !== 'morphy' && o.id !== 'minis' && o.id !== 'studies');
const badMark = san => /(\?\?|[^!]\?)$/.test(san);
function bookLines(B){
  const O = B && B.sec && DATA.find(o => o.id === B.sec); if (!O) return [];
  return O.lines.filter(l => !B.line || l.id === B.line).map(l => { const M = l.mg && !l.mg.custom ? l.mg : null;
    return { name: l.name, uci: l.uci.concat(M ? M.uci : []), san: l.san.concat(M ? M.san : []) }; });
}
function bookNext(P, ucis){              // book moves for the position after `ucis` (game from the start only)
  if (!P.book || !P.book.sec || P.fen0 !== START_FEN) return [];
  const n = ucis.length;
  return bookLines(P.book).filter(b => b.uci.length > n && ucis.every((u, i) => b.uci[i].slice(0,4) === u.slice(0,4)))
    .map(b => ({ uci: b.uci[n], san: b.san[n], name: b.name }));
}
const bookName = B => { const O = B && B.sec && DATA.find(o => o.id === B.sec); if (!O) return '';
  const L = B.line && O.lines.find(l => l.id === B.line); return L ? `${O.name}: ${L.name}` : O.name; };
function renderBookOpts(){
  const B = playSt.book || {}, off = playSt.from === 'line' && lineEndOk();
  $('optBook').innerHTML = `<button data-book=""${!B.sec ? ' class="on"' : ''}>Комп'ютер вирішує сам</button>`
    + BOOK_SECTIONS().map(o => `<button data-book="${o.id}"${B.sec === o.id ? ' class="on"' : ''}>${o.name}</button>`).join('');
  const O = B.sec && DATA.find(o => o.id === B.sec);
  $('optBookLine').innerHTML = !O ? '' : `<button data-bookline=""${!B.line ? ' class="on"' : ''}>Будь-яка лінія</button>`
    + O.lines.map(l => `<button data-bookline="${l.id}"${B.line === l.id ? ' class="on"' : ''}><i class="disc ${l.side}"></i>${l.name}</button>`).join('');
  document.querySelectorAll('#optBook button, #optBookLine button').forEach(b => { b.disabled = off; });
  $('bookNote').textContent = off ? 'Дебют діє, коли партія починається зі звичайної початкової позиції.'
    : O ? 'Комп\'ютер ходитиме за лініями розділу, поки ти теж граєш за теорією. Далі — сам, на обраному рівні.' : '';
}
function openPlay(){
  const lv = playSt.level || 2, side = playSt.side || 'w', from = playSt.from === 'line' && lineEndOk() ? 'line' : 'start', st = playSt.stats || {};
  $('optLevel').innerHTML = LEVELS.map((c, i) => !c ? '' : `<button class="lvl${i === lv ? ' on' : ''}" data-level="${i}"><b>${i}</b><span>${c.name}</span><small>${c.elo}</small><em>${st[i] && st[i].w ? '✓ ' + st[i].w : ''}</em></button>`).join('');
  document.querySelectorAll('#optSide button').forEach(b => b.classList.toggle('on', b.dataset.side === side));
  document.querySelectorAll('#optFrom button').forEach(b => b.classList.toggle('on', b.dataset.from === from));
  $('optFromLine').textContent = `З кінця лінії «${line().name}»`; $('optFromLine').disabled = !lineEndOk();
  const tc = playSt.tc || 0;
  $('optTime').innerHTML = TIMES.map(([m, t]) => `<button data-tc="${m}"${m === tc ? ' class="on"' : ''}>${t}</button>`).join('');
  renderBookOpts();
  const G = playSt.game;
  $('playResume').innerHTML = G && !G.over ? `<div class="resume"><span><b>Незакінчена гра</b><br>Рівень ${G.level} «${LEVELS[G.level].name}», ${Math.ceil(G.ucis.length / 2)} ${plural(Math.ceil(G.ucis.length / 2), 'хід', 'ходи', 'ходів')}</span><button class="btn sm pri" id="pResume">Продовжити</button></div>` : '';
  openSheet('play');
}
$('play').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.level){ playSt.level = +b.dataset.level; document.querySelectorAll('.lvl').forEach(x => x.classList.toggle('on', x === b)); }
  else if (b.dataset.side){ playSt.side = b.dataset.side; document.querySelectorAll('#optSide button').forEach(x => x.classList.toggle('on', x === b)); }
  else if (b.dataset.from && !b.disabled){ playSt.from = b.dataset.from; document.querySelectorAll('#optFrom button').forEach(x => x.classList.toggle('on', x === b)); renderBookOpts(); }
  else if (b.dataset.tc !== undefined){ playSt.tc = +b.dataset.tc; document.querySelectorAll('#optTime button').forEach(x => x.classList.toggle('on', x === b)); }
  else if (b.dataset.book !== undefined && !b.disabled){ playSt.book = { sec: b.dataset.book, line: '' }; renderBookOpts(); }
  else if (b.dataset.bookline !== undefined && !b.disabled){ playSt.book = Object.assign({}, playSt.book, { line: b.dataset.bookline }); renderBookOpts(); }
  else if (b.id === 'pStart'){ closeSheet('play'); newGame(); }
  else if (b.id === 'pResume'){ closeSheet('play'); startPlay(playSt.game); }
  playSave();
});
$('bPlay').onclick = openPlay;

function newGame(){
  const level = playSt.level || 2, pick = playSt.side || 'w', side = pick === 'r' ? (Math.random() < .5 ? 'w' : 'b') : pick;
  const fromLine = playSt.from === 'line' && lineEndOk();
  const book = !fromLine && playSt.book && playSt.book.sec ? { sec: playSt.book.sec, line: playSt.book.line || '' } : null;
  const tc = playSt.tc || 0, clock = tc ? { w: tc * 60000, b: tc * 60000 } : null;
  startPlay({ id: Date.now(), level, side, fen0: fromLine ? lineEndFen() : START_FEN, from: fromLine ? line().name : '', book, tc, clock, ucis: [], over: null, counted: false, hints: 0, undos: 0 });
}
function startPlay(G){
  if (S.mode === 'coord') leaveCoord();
  stopAuto(); stopTimers(); if (S.mode === 'an') Eng.clear();
  const g = new Chess(G.fen0), sans = [];
  for (const u of G.ucis){ const m = g.move({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] || 'q' }); if (!m) break; sans.push(m.san); }
  S.mode = 'play'; S.sel = null; S.dests = null; S.flip = G.side === 'b';
  S.pl = Object.assign(G, { g, sans, hint: null, thinking: false, note: '', botNote: '', bookDone: false, token: (S.pl && S.pl.token || 0) + 1 });
  S.pl.stamp = null; clockStart();
  playSt.game = G; playSave(); render();
  if (!G.over && g.turn() !== G.side) botTurn(); else { playMsg(); playEval(); }
}
function leavePlay(){ if (!S.pl) return; clockStop(); S.pl.token++; S.pl.thinking = false; Bot.cancel(); clearTimeout(S.oppT); }
function playStore(){ const P = S.pl; playSt.game = { id: P.id, level: P.level, side: P.side, fen0: P.fen0, from: P.from, book: P.book || null, tc: P.tc || 0,
  clock: P.clock ? { w: Math.max(0, clockLeft(P, 'w')), b: Math.max(0, clockLeft(P, 'b')) } : null, ucis: P.ucis, over: P.over, counted: P.counted, hints: P.hints, undos: P.undos }; playSave(); }

/* ---------- chess clock (game against the computer) ----------
   Each side has its own time; the clock of the side to move runs. Moves charge the mover (clockCommit).
   The clock pauses when the player leaves the game and goes on when it is resumed. Running out of time
   loses — unless the opponent has nothing left to mate with, then it is a draw. */
const TIMES = [[0, 'Без годинника'], [1, '1 хв'], [3, '3 хв'], [5, '5 хв'], [10, '10 хв'], [20, '20 хв'], [30, '30 хв'], [60, '1 година']];
const clockSpent = P => P.stamp ? performance.now() - P.stamp : 0;
const clockLeft = (P, c) => P.clock[c] - (!P.over && P.g.turn() === c ? clockSpent(P) : 0);
function clockCommit(P){ if (!P || !P.clock || !P.stamp) return; P.clock[P.g.turn()] -= performance.now() - P.stamp; P.stamp = performance.now(); }
function clockStart(){
  const P = S.pl; clearInterval(S.clockT); if (!P || !P.clock || P.over) return;
  P.stamp = performance.now(); S.clockT = setInterval(clockTick, 100);
}
function clockStop(){ const P = S.pl; clearInterval(S.clockT); if (P && P.clock && P.stamp){ clockCommit(P); P.stamp = null; } }
function clockTick(){
  const P = S.pl; if (S.mode !== 'play' || !P || !P.clock || P.over){ clearInterval(S.clockT); return; }
  const c = P.g.turn(); if (clockLeft(P, c) <= 0) return flag(c);
  renderClocks();
}
function flag(c){
  const P = S.pl; clockCommit(P); P.clock[c] = 0; P.stamp = null; clearInterval(S.clockT);
  P.token++; P.thinking = false; Bot.cancel(); clearTimeout(S.oppT);
  const win = c === 'w' ? 'b' : 'w', left = P.g.board().flat().filter(x => x && x.color === win && x.type !== 'k');
  const cannotMate = !left.length || (left.length === 1 && (left[0].type === 'n' || left[0].type === 'b'));
  P.over = cannotMate ? 'draw:час вийшов, але матувати нічим' : c === P.side ? 'loss:час' : 'win:час';
  countResult(); playStore(); render(); playMsg();
}
const fmtClock = ms => { ms = Math.max(0, ms); if (ms < 10000) return (ms / 1000).toFixed(1).replace('.', ',');
  const t = Math.ceil(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`; };
/* Побиті фігури: що кожна сторона забрала в суперника (з поточної позиції: бракує проти початкового набору;
   зайві фігури від перетворення зменшують «побитих» пішаків) і перевага в матеріалі (п 1, к/с 3, т 5, ф 9). */
const PV = { p: 1, n: 3, b: 3, r: 5, q: 9 }, PSTART = { p: 8, n: 2, b: 2, r: 2, q: 1 };
function captured(g){
  const cnt = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  g.board().forEach(r => r.forEach(x => { if (x && x.type !== 'k') cnt[x.color][x.type]++; }));
  const lost = c => { const k = cnt[c], prom = 'nbrq'.split('').reduce((s, t) => s + Math.max(0, k[t] - PSTART[t]), 0), out = [];
    for (const t of 'pnbrq') for (let n = PSTART[t] - k[t] - (t === 'p' ? prom : 0); n > 0; n--) out.push(t);
    return out; };
  const mat = c => Object.keys(PV).reduce((s, t) => s + cnt[c][t] * PV[t], 0);
  return { w: lost('b'), b: lost('w'), d: mat('w') - mat('b') };
}
function captHtml(list, color, adv){
  const groups = 'pnbrq'.split('').map(t => list.filter(x => x === t)).filter(g => g.length);
  return groups.map(g => `<span class="cg">${g.map(t => `<i class="fig pc ${color}${t}"></i>`).join('')}</span>`).join('')
    + (adv > 0 ? `<span class="adv">+${adv}</span>` : '');
}
/* Рядки гравців над і під дошкою: хто грає, побиті ним фігури, перевага й годинник (якщо партія на час). */
function renderClocks(){
  const P = S.mode === 'play' && S.pl, on = !!(P && P.clock);
  $('clkTop').hidden = $('clkBot').hidden = !P; if (!P) return;
  const top = S.flip ? 'w' : 'b', cap = captured(P.g);
  [['clkTop', top], ['clkBot', top === 'w' ? 'b' : 'w']].forEach(([id, c]) => {
    const el = $(id), o = c === 'w' ? 'b' : 'w', run = on && !P.over && P.g.turn() === c;
    el.querySelector('.who').textContent = (c === P.side ? 'Ти' : 'Комп\'ютер') + ' · ' + sideName(c);
    const ch = captHtml(cap[c], o, c === 'w' ? cap.d : -cap.d), box = el.querySelector('.capt');
    if (box.dataset.k !== ch){ box.dataset.k = ch; box.innerHTML = ch; }
    el.classList.toggle('notime', !on); el.querySelector('.t').hidden = !on;
    if (on){ const left = clockLeft(P, c); el.querySelector('.t').textContent = fmtClock(left);
      el.classList.toggle('low', left < Math.min(20000, P.tc * 60000 * .1 + 1)); } else el.classList.remove('low');
    el.classList.toggle('on', run);
  });
}

/* ---------- evaluation bar in the game: the analysis engine looks at the position on the player's turn ---------- */
function playEval(){
  const P = S.pl; if (!P || prefs.evalBar === 'off') return showEval();
  if (!P.g.game_over()) Eng.req(P.g.fen(), true);
  showEval();
}
function showEval(){
  const P = S.mode === 'play' && S.pl, box = $('evalV'); box.hidden = !P || prefs.evalBar === 'off'; if (box.hidden) return;
  const e = evOf({ fen: P.g.fen() }), v = evPawns(e);
  if (v !== null){ $('evalVW').style.height = (50 + 50 * Math.tanh(v / 4)).toFixed(1) + '%'; $('evalVN').textContent = evText(e); }
  box.classList.toggle('flip', S.flip); box.classList.toggle('bwin', v !== null && v < 0);
}
function moveLabel(i){ const P = S.pl, f = P.fen0.split(' '), a = (+f[5] - 1) * 2 + (f[1] === 'b' ? 1 : 0) + i; return `${Math.floor(a/2)+1}${a % 2 ? '…' : '.'}`; }

function playTap(sq){
  const P = S.pl; if (!P || P.over || P.thinking || P.g.turn() !== P.side) return;
  if (S.sel && S.dests && S.dests[sq]){ const m = S.dests[sq];
    if (isPromo(m)){ if (S.promo) return; S.promo = true; askPromotion(sq, P.side).then(p => { S.promo = false;
      if (!p || S.pl !== P || S.mode !== 'play'){ S.sel = null; S.dests = null; renderBoard(); return; }
      playMove({ from: m.from, to: m.to, promotion: p }, true); flash(sq, 'good'); }); return; }
    playMove({ from: m.from, to: m.to }, true); flash(sq, 'good'); return; }
  const pc = P.g.get(sq);
  if (pc && pc.color === P.side && S.sel !== sq){ S.sel = sq; S.dests = {}; P.g.moves({ square: sq, verbose: true }).forEach(m => { S.dests[m.to] = m; }); }
  else { S.sel = null; S.dests = null; }
  renderBoard();
}
function playMove(mv, mine){
  const P = S.pl, before = mine ? bookNext(P, P.ucis) : []; clockCommit(P);
  const m = P.g.move(mv); if (!m) return;
  if (mine) Eng.clear();
  P.note = '';
  if (mine && before.length){
    const u = m.from + m.to;
    if (before.some(c => c.uci.slice(0,4) === u)) P.note = '✓ За теорією.';
    else { const opts = [...new Set(before.map(c => c.san.replace(/[!?]+$/, '')))];
      P.note = `Ти зійшов(-ла) з теорії «${bookName(P.book)}»: тут у лініях грають ${opts.map(x => mvText(moveLabel(P.ucis.length), x)).join(' або ')}. Партія продовжується.`; }
  }
  P.ucis.push(m.from + m.to + (m.promotion || '')); P.sans.push(m.san); P.hint = null; S.sel = null; S.dests = null;
  checkOver(); playStore(); render();
  if (P.over) return playMsg();
  if (mine) botTurn(); else { playMsg(); playEval(); }
}
function botTurn(){
  const P = S.pl, token = ++P.token, t0 = performance.now(); P.thinking = true; playMsg(); playButtons();
  const book = bookNext(P, P.ucis).filter(c => !badMark(c.san));
  const pickBook = book.length ? book[Math.floor(Math.random() * book.length)] : null;
  if (pickBook){                         // name a line only once the game belongs to just one of them
    const names = [...new Set(book.filter(c => c.uci === pickBook.uci).map(c => c.name))];
    pickBook.label = names.length === 1 ? names[0] : DATA.find(o => o.id === P.book.sec).name; }
  const stillInBook = bookLines(P.book).some(b => b.uci.length >= P.ucis.length && P.ucis.every((x, i) => b.uci[i].slice(0,4) === x.slice(0,4)));
  if (P.book && P.book.sec && P.fen0 === START_FEN && !pickBook && !P.bookDone && P.ucis.length && stillInBook){
    P.bookDone = true; P.botNote = `Дебют «${bookName(P.book)}» закінчився — далі комп'ютер грає сам.`; }
  const myClock = P.clock ? clockLeft(P, P.g.turn()) : 0, cap = P.clock ? Math.min(3000, myClock / 30) : 0;   // short of time: move faster
  (pickBook ? Promise.resolve(pickBook.uci) : Bot.move(P.g.fen(), P.level, cap)).then(u => {
    if (S.mode !== 'play' || S.pl !== P || token !== P.token || !u) return;
    clearTimeout(S.oppT);
    S.oppT = setTimeout(() => { if (token !== P.token) return; P.thinking = false;
      const note = P.note || '', bn = P.botNote || ''; P.botNote = '';
      playMove({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] || 'q' }, false);
      P.note = [pickBook ? `За теорією: ${pickBook.label}.` : bn, note].filter(Boolean).join(' '); playMsg(); }, Math.max(0, (P.clock ? Math.min(650, myClock / 80) : 650) - (performance.now() - t0)));
  });
}
function checkOver(){
  const P = S.pl, g = P.g; if (P.over) return;
  if (g.in_checkmate()) P.over = g.turn() === P.side ? 'loss:мат' : 'win:мат';
  else if (g.in_stalemate()) P.over = 'draw:пат';
  else if (g.in_threefold_repetition()) P.over = 'draw:троєкратне повторення позиції';
  else if (g.insufficient_material()) P.over = 'draw:недостатньо фігур для мату';
  else if (g.in_draw()) P.over = 'draw:правило 50 ходів';
  if (P.over){ clockCommit(P); P.stamp = null; clearInterval(S.clockT); countResult(); }
}
function countResult(){
  const P = S.pl; if (P.counted) return; P.counted = true;
  const st = (playSt.stats = playSt.stats || {}), r = (st[P.level] = st[P.level] || { w: 0, d: 0, l: 0 });
  r[P.over[0] === 'w' ? 'w' : P.over[0] === 'd' ? 'd' : 'l']++; playSave();
  setTimeout(() => Sound.play(P.over[0] === 'w' ? 'win' : 'end'), 300);
}
function playMsg(){
  const P = S.pl, g = P.g, n = P.sans.length, last = n ? `<b>${mvText(moveLabel(n - 1), P.sans[n - 1])}</b>` : '';
  if (P.over){
    const [res, why] = P.over.split(':');
    const next = res === 'win' && P.level < 9 ? ` Спробуй рівень ${P.level + 1} «${LEVELS[P.level + 1].name}»!` : '';
    setMsg(res === 'win' ? `🎉 ${why === 'час' ? 'У комп\'ютера закінчився час — <b>перемога!</b>' : `${last ? last + ' — ' : ''}<b>Перемога!</b> ${why === 'мат' ? 'Мат комп\'ютеру.' : ''}`}${next}`
      : res === 'draw' ? `${last ? last + ' — ' : ''}<b>Нічия:</b> ${why}.`
      : why === 'здача' ? 'Партію здано. Нічого страшного — натисни «Нова гра» і спробуй ще.'
      : why === 'час' ? '<b>Час закінчився</b> — перемога комп\'ютера. Спробуй довший контроль часу або натисни «Нова гра».'
      : `${last} — <b>мат.</b> Цього разу виграв комп'ютер. Натисни «Хід назад», щоб знайти кращий хід, або «Нова гра».`, res === 'loss');
    return;
  }
  const note = P.note ? `<br><span class="var">${P.note}</span>` : '';
  if (P.thinking){ setMsg(`${last ? 'Ти: ' + last + '. ' : ''}Комп'ютер думає…${note}`); return; }
  const chk = g.in_check() ? ' <b>Шах!</b>' : '', bk = P.book && P.book.sec ? ` Дебют комп'ютера: «${bookName(P.book)}».` : '';
  setMsg(n ? `Комп'ютер: ${last}.${chk} Твій хід.${note}` : `Гра почалась: ти граєш ${sideName(P.side)}, рівень ${P.level} «${LEVELS[P.level].name}».${bk} Твій хід.`);
}
function playButtons(){
  const P = S.pl; if (!P) return; const mine = !P.over && !P.thinking && P.g.turn() === P.side;
  $('pUndo').disabled = P.thinking || !P.ucis.length || (P.ucis.length === 1 && P.g.turn() !== P.side && !P.over);
  $('pHint').disabled = !mine; $('pResign').disabled = !!P.over || !P.ucis.length;
}
function playMoves(){
  const P = S.pl; if (!P || !P.sans.length) return '<span class="mv-ph">Ходи партії зʼявлятимуться тут.</span>';
  const f = P.fen0.split(' '), a0 = (+f[5] - 1) * 2 + (f[1] === 'b' ? 1 : 0);
  return mvTable(P.sans.map((s, i) => ({ a: a0 + i,
    cell: `<span class="mv${i === P.sans.length - 1 ? ' cur' : ''}">${fig(s, (a0 + i) % 2 ? 'b' : 'w')}</span>` })));
}
function playInfo(){
  const P = S.pl, c = LEVELS[P.level], st = playSt.stats || {};
  const key = ['play', P.id, P.level, JSON.stringify(st)].join('|'); if (key === infoKey) return; infoKey = key;
  $('lnTitle').textContent = `Гра з комп'ютером · рівень ${P.level}`;
  $('lnSub').textContent = `Суперник «${c.name}» (${c.elo}) · ти граєш ${sideName(P.side)}` + (P.from ? ` · з кінця лінії «${P.from}»` : '') + (P.book && P.book.sec ? ` · дебют: ${bookName(P.book)}` : '');
  $('hPlan').textContent = 'Поради'; $('hIntro').textContent = 'Твої результати';
  $('plan').innerHTML = '<p>Перед кожним ходом спитай себе: що загрожує мені і що я можу взяти? Не віддавай фігури без захисту.</p>'
    + '<p>«Підказка» показує найкращий хід, а «Хід назад» дозволяє виправити помилку — так вчитися можна й на поразках.</p>';
  const rows = LEVELS.map((x, i) => x && st[i] ? `<span>${i}. ${x.name}</span><span class="n">${st[i].w}</span><span class="n">${st[i].d}</span><span class="n">${st[i].l}</span>` : '').join('');
  $('intro').innerHTML = rows ? `<div class="res-tab"><span class="h">Рівень</span><span class="h n">перемоги</span><span class="h n">нічиї</span><span class="h n">поразки</span>${rows}</div>` : 'Ще жодної завершеної гри. Почни з рівня, на якому виграєш приблизно половину партій.';
  const r = st[P.level]; $('stats').innerHTML = icon('star') + (r ? `На цьому рівні: ${r.w} ${plural(r.w, 'перемога', 'перемоги', 'перемог')}, ${r.d} ${plural(r.d, 'нічия', 'нічиї', 'нічиїх')}, ${r.l} ${plural(r.l, 'поразка', 'поразки', 'поразок')}.` : 'На цьому рівні ти ще не грав(-ла).');
}
$('pNew').onclick = openPlay;
$('fExit').onclick = () => document.querySelector('#mode button[data-m="view"]').click();
$('fSound').onclick = () => { prefs.sound = prefs.sound === 'off' ? 'on' : 'off'; savePrefs(); applyStyle(); render(); if (prefs.sound !== 'off') Sound.play('move'); };
$('fEval').onclick = () => { prefs.evalBar = prefs.evalBar === 'off' ? 'on' : 'off'; savePrefs(); render(); playEval(); };
$('pFlip').onclick = () => { S.flip = !S.flip; Object.values(pieces).forEach(p => p.el.style.setProperty('--dur', '.6s')); renderBoard(); renderClocks(); showEval(); };
$('pResign').onclick = () => { const P = S.pl; if (!P || P.over) return; leavePlay(); P.thinking = false; P.stamp = null; P.over = 'loss:здача'; countResult(); playStore(); render(); playMsg(); };
$('pUndo').onclick = () => {
  const P = S.pl; if (!P || P.thinking || !P.ucis.length) return;
  const g = new Chess(P.fen0); let keep = P.ucis.slice(0, -1);
  if (keep.length){ const t = new Chess(P.fen0); keep.forEach(u => t.move({ from: u.slice(0,2), to: u.slice(2,4), promotion: u[4] || 'q' }));
    if (t.turn() !== P.side) keep = keep.slice(0, -1); }          // take back the computer's reply and my move
  clockCommit(P); P.undos++; P.over = null; startPlay(Object.assign(P, { ucis: keep }));
};
$('pHint').onclick = () => {
  const P = S.pl; if (!P || P.over || P.thinking || P.g.turn() !== P.side) return;
  const token = P.token, theory = bookNext(P, P.ucis).filter(c => !badMark(c.san));
  if (theory.length){ P.hint = theory[0].uci; P.hints++; playStore(); renderBoard(); playButtons();
    setMsg(`Підказка за теорією «${bookName(P.book)}»: ${[...new Set(theory.map(c => c.san.replace(/[!?]+$/, '')))].map(x => mvText(moveLabel(P.ucis.length), x)).join(' або ')}.`); return; }
  $('pHint').disabled = true; setMsg('Шукаю найкращий хід…');
  Bot.best(P.g.fen()).then(u => { if (S.pl !== P || token !== P.token || !u) return; P.hint = u; P.hints++; playStore(); renderBoard(); playButtons();
    setMsg('Підказка: підсвічено фігуру й поле для найкращого ходу.'); });
};

/* ---------- puzzles, loaded online from the Lichess puzzle database (CC0) ----------
   The only part of the page that needs the internet: GET lichess.org/api/puzzle/next (difficulty relative to
   1500 for anonymous users; `angle` = theme) and /api/puzzle/daily; no account, CORS allowed. One request at a
   time, the next puzzle is fetched in advance. The puzzle position is the game after its PGN; the last PGN move
   (the opponent's) is shown first, then the player finds `solution[0]`; replies are played automatically.
   Any move that gives mate is accepted, as on Lichess. */
const PUZ_KEY = 'openingTrainerPuzzles';
let puzSt = (() => { try { return JSON.parse(localStorage.getItem(PUZ_KEY) || '{}') } catch(e){ return {} } })();
const puzSave = () => { try { localStorage.setItem(PUZ_KEY, JSON.stringify(puzSt)) } catch(e){} };
const PUZ_DIFF = [['easiest', 'Найлегші', '≈700–1000'], ['easier', 'Легкі', '≈1200–1300'], ['normal', 'Середні', '≈1300–1550'],
                  ['harder', 'Складні', '≈1550–1700'], ['hardest', 'Найскладніші', '≈1900–2200']];
const PUZ_THEMES = [['', 'Будь-яка тема'], ['mateIn1', 'Мат в 1 хід'], ['mateIn2', 'Мат у 2 ходи'], ['fork', 'Вилка'], ['pin', 'Зв\'язка'],
                    ['hangingPiece', 'Незахищена фігура'], ['backRankMate', 'Мат по останній горизонталі'], ['endgame', 'Ендшпіль'], ['opening', 'Дебют']];
const THEME_UA = { mate: 'Мат', mateIn1: 'Мат в 1 хід', mateIn2: 'Мат у 2 ходи', mateIn3: 'Мат у 3 ходи', mateIn4: 'Мат у 4 ходи', mateIn5: 'Довгий мат',
  oneMove: 'В один хід', short: 'Коротка', long: 'Довга', veryLong: 'Дуже довга', fork: 'Вилка', pin: 'Зв\'язка', skewer: 'Лінійний удар',
  hangingPiece: 'Незахищена фігура', discoveredAttack: 'Відкритий напад', doubleCheck: 'Подвійний шах', sacrifice: 'Жертва',
  deflection: 'Відволікання', attraction: 'Завлікання', interference: 'Перекриття', intermezzo: 'Проміжний хід', trappedPiece: 'Спіймана фігура',
  capturingDefender: 'Знищення захисника', backRankMate: 'Мат по останній горизонталі', smotheredMate: 'Спертий мат',
  kingsideAttack: 'Атака на королівському фланзі', queensideAttack: 'Атака на ферзевому фланзі', exposedKing: 'Відкритий король',
  endgame: 'Ендшпіль', middlegame: 'Мітельшпіль', opening: 'Дебют', advantage: 'Перевага', crushing: 'Вирішальна перевага',
  equality: 'Зрівняння', defensiveMove: 'Захисний хід', quietMove: 'Тихий хід', zugzwang: 'Цугцванг', promotion: 'Перетворення пішака',
  underPromotion: 'Слабке перетворення', enPassant: 'Взяття на проході', castling: 'Рокіровка', xRayAttack: 'Рентген',
  clearance: 'Звільнення лінії', rookEndgame: 'Туровий ендшпіль', pawnEndgame: 'Пішаковий ендшпіль', queenEndgame: 'Ферзевий ендшпіль',
  bishopEndgame: 'Слоновий ендшпіль', knightEndgame: 'Коневий ендшпіль', queenRookEndgame: 'Ферзь і тура', anastasiaMate: 'Мат Анастасії',
  arabianMate: 'Арабський мат', hookMate: 'Мат гачком', bodenMate: 'Мат Бодена', doubleBishopMate: 'Мат двома слонами',
  dovetailMate: 'Мат «ластівчин хвіст»', epauletteMate: 'Мат «еполети»', operaMate: 'Оперний мат', morphysMate: 'Мат Морфі',
  pillsburysMate: 'Мат Пілсбері', cornerMate: 'Мат у кутку', master: 'Партія майстра' };
const diffOf = id => PUZ_DIFF.find(d => d[0] === id) || PUZ_DIFF[0];
const themeOf = id => PUZ_THEMES.find(t => t[0] === id) || PUZ_THEMES[0];
const puzKey = () => (puzSt.diff || 'easiest') + '|' + (puzSt.theme || '');
function puzLabel(){ const Z = S.pz; return Z.daily ? 'Задача дня' : `${diffOf(Z.diff)[1]} · ${themeOf(Z.theme)[1]}`; }
function puzFetch(daily){
  const url = daily ? 'https://lichess.org/api/puzzle/daily'
    : `https://lichess.org/api/puzzle/next?difficulty=${puzSt.diff || 'easiest'}${puzSt.theme ? '&angle=' + puzSt.theme : ''}`;
  return fetch(url, { headers: { Accept: 'application/json' } }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(d => { if (!d || !d.puzzle || !d.game || !d.game.pgn) throw new Error('bad data'); return d; });
}
let puzPre = null, puzChain = Promise.resolve();          // requests never overlap
function puzQueue(daily){ const p = puzChain.then(() => puzFetch(daily)); puzChain = p.catch(() => {}); return p; }
function prefetchPuz(){ puzPre = { key: puzKey(), p: puzQueue(false) }; puzPre.p.catch(() => { puzPre = null; }); }
function openPuz(){
  const d = puzSt.diff || 'easiest', t = puzSt.theme || '';
  $('optDiff').innerHTML = PUZ_DIFF.map(([k, n, r]) => `<button class="lvl${k === d ? ' on' : ''}" data-diff="${k}"><span>${n}</span><small>${r}</small></button>`).join('');
  $('optTheme').innerHTML = PUZ_THEMES.map(([k, n]) => `<button data-theme="${k}"${k === t ? ' class="on"' : ''}>${n}</button>`).join('');
  openSheet('puz');
}
$('puz').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.diff){ puzSt.diff = b.dataset.diff; document.querySelectorAll('#optDiff .lvl').forEach(x => x.classList.toggle('on', x === b)); puzSave(); }
  else if (b.dataset.theme !== undefined){ puzSt.theme = b.dataset.theme; document.querySelectorAll('#optTheme button').forEach(x => x.classList.toggle('on', x === b)); puzSave(); }
  else if (b.id === 'zStart'){ closeSheet('puz'); nextPuz(false); }
  else if (b.id === 'zDaily'){ closeSheet('puz'); nextPuz(true); }
});
$('bPuz').onclick = openPuz;
let puzLoading = 0;
function nextPuz(daily){
  const ticket = ++puzLoading, seen = new Set(puzSt.seen || []);
  enterPuzMode(); setMsg('Завантажую задачу з Lichess…'); puzButtons();
  const get = () => { if (!daily && puzPre && puzPre.key === puzKey()){ const p = puzPre.p; puzPre = null; return p; } return puzQueue(daily); };
  get().then(d => (!daily && seen.has(d.puzzle.id)) ? puzQueue(false) : d)        // one retry for a puzzle seen before
    .then(d => { if (ticket !== puzLoading || S.mode !== 'puz') return; startPuz(d, daily); if (!daily) prefetchPuz(); })
    .catch(() => { if (ticket !== puzLoading || S.mode !== 'puz') return;
      setMsg('Не вдалося завантажити задачу. Задачі беруться з Lichess, тому потрібен інтернет. Перевір з\'єднання й натисни «Наступна».', true); puzButtons(); });
}
function enterPuzMode(){
  if (S.mode === 'play') leavePlay();
  if (S.mode === 'coord') leaveCoord();
  stopAuto(); stopTimers(); if (S.mode === 'an') Eng.clear();
  if (S.mode !== 'puz'){ S.mode = 'puz'; S.sel = null; S.dests = null; if (!S.pz) S.pz = { id: '', g: new Chess(), ucis: [], sans: [], sol: [], themes: [], loading: true, diff: puzSt.diff, theme: puzSt.theme }; render(); }
}
function leavePuz(){ puzLoading++; clearTimeout(S.oppT); if (S.pz) S.pz.busy = false; }
function startPuz(d, daily){
  const moves = d.game.pgn.split(/\s+/).filter(Boolean), g = new Chess();
  for (const m of moves.slice(0, -1)) if (!g.move(m)) return setMsg('Задача пошкоджена — натисни «Наступна».', true);
  const P = S.pz = { id: d.puzzle.id, rating: d.puzzle.rating, themes: d.puzzle.themes || [], sol: d.puzzle.solution, i: 0, g,
    ucis: [], sans: [], hint: null, hintLvl: 0, failed: false, hinted: false, done: false, busy: true, daily: !!daily,
    diff: puzSt.diff || 'easiest', theme: daily ? '' : (puzSt.theme || '') };
  const last = g.move(moves[moves.length - 1]); g.undo();                      // the opponent's move that sets the puzzle
  { const f = g.fen().split(' '); P.a0 = (+f[5] - 1) * 2 + (f[1] === 'b' ? 1 : 0) + 1; }  // the pupil's first half-move
  P.side = last.color === 'w' ? 'b' : 'w'; S.flip = P.side === 'b'; S.sel = null; S.dests = null;
  puzSt.seen = (puzSt.seen || []).concat(P.id).slice(-300); puzSave();
  infoKey = ''; render(); setMsg('Дивись, як походив суперник…'); puzButtons();
  clearTimeout(S.oppT);
  S.oppT = setTimeout(() => { if (S.pz !== P) return; const m = g.move(last.san);
    P.ucis.push(m.from + m.to + (m.promotion || '')); P.busy = false; render();
    setMsg(`Суперник зіграв <b>${fig(m.san, m.color)}</b>. Знайди найкращий хід за ${sideName(P.side, true)}!`); puzButtons(); }, 700);
}
function puzTap(sq){
  const P = S.pz; if (!P || !P.sol.length || P.done || P.busy || P.g.turn() !== P.side) return;
  if (S.sel && S.dests && S.dests[sq]){ const m = S.dests[sq];
    if (isPromo(m)){ if (S.promo) return; S.promo = true; askPromotion(sq, P.side).then(p => { S.promo = false;
      if (!p || S.pz !== P){ S.sel = null; S.dests = null; renderBoard(); return; } puzMove(m.from, m.to, sq, p); }); return; }
    puzMove(m.from, m.to, sq); return; }
  const pc = P.g.get(sq);
  if (pc && pc.color === P.side && S.sel !== sq){ S.sel = sq; S.dests = {}; P.g.moves({ square: sq, verbose: true }).forEach(m => { S.dests[m.to] = m; }); }
  else { S.sel = null; S.dests = null; }
  renderBoard();
}
function puzMove(from, to, sq, promo){
  const P = S.pz, exp = P.sol[P.i], g = P.g;
  const m = g.move({ from, to, promotion: promo || 'q' }); if (!m) return;
  S.sel = null; S.dests = null;
  if ((m.from + m.to + (m.promotion || '')) !== exp.slice(0, promo ? 5 : 4) && !g.in_checkmate()){
    g.undo(); P.failed = true; flash(sq, 'bad');
    setMsg('Не той хід. Подумай ще: які шахи, взяття й загрози є в позиції? Або натисни «Підказка».', true); return;
  }
  P.ucis.push(m.from + m.to + (m.promotion || '')); P.sans.push(m.san); P.i++; P.hint = null; P.hintLvl = 0;
  if (g.in_checkmate() || P.i >= P.sol.length){ render(); flash(sq, 'good'); return puzSolved(); }
  P.busy = true; render(); flash(sq, 'good'); setMsg(`✓ <b>${fig(m.san, m.color)}</b> — правильно! Суперник відповідає…`); puzButtons();
  clearTimeout(S.oppT);
  S.oppT = setTimeout(() => { if (S.pz !== P) return; const r = P.sol[P.i], o = g.move({ from: r.slice(0,2), to: r.slice(2,4), promotion: r[4] });
    P.ucis.push(r); P.sans.push(o.san); P.i++; P.busy = false; render();
    setMsg(`Суперник: <b>${fig(o.san, o.color)}</b>. Продовжуй — знайди наступний хід.`); puzButtons(); }, 650);
}
function puzCount(clean){
  const P = S.pz; if (P.counted) return; P.counted = true;
  if (clean){ puzSt.solved = (puzSt.solved || 0) + 1; puzSt.streak = (puzSt.streak || 0) + 1; puzSt.best = Math.max(puzSt.best || 0, puzSt.streak); }
  else { puzSt.failed = (puzSt.failed || 0) + 1; puzSt.streak = 0; }
  puzSave();
}
function puzSolved(){
  const P = S.pz; P.done = true; const clean = !P.failed && !P.hinted; puzCount(clean); setTimeout(() => Sound.play(clean ? 'win' : 'end'), 250);
  infoKey = ''; render();
  setMsg(clean ? `🎉 <b>Розв'язано!</b> Рейтинг задачі ${P.rating}. Серія: ${puzSt.streak}. Натисни «Наступна».`
    : `<b>Розв'язано</b>, але ${P.hinted ? 'з підказкою' : 'не з першої спроби'} — у серію не йде. Рейтинг задачі ${P.rating}. Спробуй наступну!`);
  puzButtons();
}
function puzShowSolution(){
  const P = S.pz; if (!P || P.done || P.busy || !P.sol.length) return;
  P.failed = true; P.busy = true; P.hint = null; puzButtons();
  const step = () => { if (S.pz !== P) return;
    if (P.i >= P.sol.length){ P.busy = false; P.done = true; puzCount(false); infoKey = ''; render();
      setMsg(`Ось розв'язок: <b>${P.sans.join(' ')}</b>. Рейтинг задачі ${P.rating}. Наступна вийде краще!`); puzButtons(); return; }
    const r = P.sol[P.i], m = P.g.move({ from: r.slice(0,2), to: r.slice(2,4), promotion: r[4] });
    P.ucis.push(r); P.sans.push(m.san); P.i++; render(); S.oppT = setTimeout(step, 750); };
  step();
}
function puzButtons(){
  const P = S.pz, ready = P && P.sol && P.sol.length && !P.done && !P.busy && P.g.turn() === P.side;
  $('zHint').disabled = !ready; $('zShow').disabled = !ready;
  $('zNext').classList.toggle('pri', !P || !P.sol.length || P.done); $('zNext').disabled = false;
}
function puzMoves(){
  const P = S.pz; if (!P || !P.sans.length) return '<span class="mv-ph">Твої ходи в задачі зʼявлятимуться тут.</span>';
  const a0 = P.a0 != null ? P.a0 : P.side === 'w' ? 0 : 1;
  return mvTable(P.sans.map((s, i) => ({ a: a0 + i,
    cell: `<span class="mv${i === P.sans.length - 1 ? ' cur' : ''}">${fig(s, (a0 + i) % 2 ? 'b' : 'w')}</span>` })));
}
function puzInfo(){
  const P = S.pz, key = ['puz', P.id, P.done, JSON.stringify(puzSt.solved || 0) + (puzSt.failed || 0) + (puzSt.streak || 0)].join('|');
  if (key === infoKey) return; infoKey = key;
  const th = P.themes.map(t => THEME_UA[t]).filter(Boolean);
  $('lnTitle').textContent = P.id ? (P.daily ? 'Задача дня' : 'Задача') + ` · рейтинг ${P.rating}` : 'Шахові задачі';
  $('lnSub').textContent = !P.id ? 'Задачі з бази Lichess' : P.done ? (th.length ? 'Теми: ' + th.join(', ') : '') : `${puzLabel()} · теми покажу після розв'язку`;
  $('hPlan').textContent = 'Як розв\'язувати'; $('hIntro').textContent = 'Твої результати';
  $('plan').innerHTML = '<p>Спершу шукай шахи, потім взяття, потім загрози — у такому порядку. Найсильніший хід часто з них.</p>'
    + '<p>Неправильний хід не зараховується — можна думати далі. «Підказка» спершу показує фігуру, вдруге — поле.</p>';
  const ok = puzSt.solved || 0, bad = puzSt.failed || 0;
  $('intro').innerHTML = ok + bad ? `<div class="res-tab" style="grid-template-columns:repeat(4,auto)"><span class="h">розв'язано</span><span class="h">з помилкою</span><span class="h">серія</span><span class="h">рекорд серії</span>`
    + `<span class="n">${ok}</span><span class="n">${bad}</span><span class="n">${puzSt.streak || 0}</span><span class="n">${puzSt.best || 0}</span></div>` : 'Ще жодної задачі. Почни з найлегших — і поступово складніше!';
  $('stats').innerHTML = icon('star') + (P.done && P.id ? `<a class="pz-link" href="https://lichess.org/training/${P.id}" target="_blank" rel="noopener">Відкрити цю задачу на Lichess</a>` : 'Задачі: база Lichess (CC0).');
}
$('zNext').onclick = () => nextPuz(false);
$('zSet').onclick = openPuz;
$('zShow').onclick = puzShowSolution;
$('zHint').onclick = () => { const P = S.pz; if (!P || P.done || P.busy || P.g.turn() !== P.side) return;
  P.hinted = true; P.hint = P.sol[P.i]; P.hintLvl = Math.min(2, (P.hintLvl || 0) + 1); renderBoard();
  setMsg(P.hintLvl === 1 ? 'Підказка: підсвічено фігуру, якою треба ходити. Ще раз — і покажу поле.' : 'Підказка: показано і фігуру, і поле.'); };
$('zFlip').onclick = () => { S.flip = !S.flip; Object.values(pieces).forEach(p => p.el.style.setProperty('--dur', '.6s')); renderBoard(); };

/* ---------- «Знайди поле»: гра на назви полів дошки ----------
   Режим 'coord' (S.co). Зверху (#coTop) велика назва поля — учень торкається його на дошці.
   «На швидкість» — скільки полів за 30 с; «Спокійно» — 20 полів без часу, з підказками: після 2 помилок
   на тому самому полі підсвічується його стовпчик, після 3 — саме поле. Помилка показує, яке поле натиснуто
   і як шукати потрібне. Відлік 3-2-1, зірки, рекорди (openingTrainerCoords), конфеті. Таймери — S.coT/S.coCd,
   їх зупиняє leaveCoord() (викликається при виході з гри в будь-який інший режим). */
const CO_KEY = 'openingTrainerCoords';
let coSt = (() => { try { return JSON.parse(localStorage.getItem(CO_KEY) || '{}') } catch(e){ return {} } })();
const coSave = () => { try { localStorage.setItem(CO_KEY, JSON.stringify(coSt)) } catch(e){} };
const CO_TIME = 30000, CO_CALM = 20, CO_STARS = [5, 12, 20];   // «на швидкість»: полів на 1, 2, 3 зірки
const ORD = ['перший', 'другий', 'третій', 'четвертий', 'п\'ятий', 'шостий', 'сьомий', 'восьмий'];
const coName = n => `<b class="cn"><span class="cf">${n[0]}</span><span class="cr">${n[1]}</span></b>`;
const CHEER = ['Так!', 'Правильно!', 'Влучно!', 'Молодець!', 'Точно!', 'Є!', 'Чудово!'];
const STREAK = { 5: 'Супер! 5 поспіль! 🔥', 10: 'Неймовірно! 10 поспіль! 🔥🔥', 15: 'Ти справжній знавець дошки! 🏆',
  20: 'Блискавка! 20 поспіль! ⚡', 30: 'Рекордсмен! 30 поспіль! 🚀' };
const fmtSec = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s} с` : `${Math.floor(s / 60)} хв ${s % 60} с`; };
const coAlive = C => C && S.co === C && !C.dead && S.mode === 'coord';
function coOpts(){ return { mode: coSt.mode === 'calm' ? 'calm' : 'time', side: coSt.side || 'w', labels: coSt.labels !== false, pieces: !!coSt.pieces }; }
function coRecords(){
  const b = coSt.best || {}, o = coOpts(), out = [];
  for (const s of ['w', 'b']){ const v = b[o.mode + '|' + s]; if (v) out.push(o.mode === 'time' ? `Рекорд ${sideName(s)}: ${v}` : `Найшвидше ${sideName(s)}: ${fmtSec(v)}`); }
  $('coRecords').innerHTML = out.map(t => `<span>🏆 ${t}</span>`).join('');
}
function openCoord(){
  const o = coOpts();
  document.querySelectorAll('#optCoMode button').forEach(b => b.classList.toggle('on', b.dataset.cmode === o.mode));
  document.querySelectorAll('#optCoSide button').forEach(b => b.classList.toggle('on', b.dataset.cside === o.side));
  $('optCoLabels').checked = o.labels; $('optCoPieces').checked = o.pieces;
  coRecords(); openSheet('coords');
}
$('coords').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cmode){ coSt.mode = b.dataset.cmode; document.querySelectorAll('#optCoMode button').forEach(x => x.classList.toggle('on', x === b)); coRecords(); }
  else if (b.dataset.cside){ coSt.side = b.dataset.cside; document.querySelectorAll('#optCoSide button').forEach(x => x.classList.toggle('on', x === b)); }
  else if (b.id === 'coStart'){ closeSheet('coords'); startCoord(); }
  coSave();
});
$('optCoLabels').onchange = e => { coSt.labels = e.target.checked; coSave(); if (S.mode === 'coord'){ S.co.labels = coSt.labels; renderBoard(); } };
$('optCoPieces').onchange = e => { coSt.pieces = e.target.checked; coSave(); if (S.mode === 'coord'){ S.co.pieces = coSt.pieces; renderBoard(); } };
$('bCoord').onclick = openCoord;
$('coAgain').onclick = () => startCoord();
$('coSet').onclick = () => { if (S.co && S.co.live){ leaveCoord(); S.co.live = false; S.co.target = null; coHud(); renderBoard();
  setMsg('Гру зупинено. Обери, як грати, і натисни «Почати!».'); } openCoord(); };
$('coOver').addEventListener('click', e => { const b = e.target.closest('[data-co]'); if (!b) return; e.stopPropagation();
  if (b.dataset.co === 'again') startCoord(); else $('fExit').click(); });

function startCoord(){
  if (S.mode === 'play') leavePlay();
  if (S.mode === 'puz') leavePuz();
  if (S.mode === 'an') Eng.clear();
  stopAuto(); stopTimers(); leaveCoord();
  const o = coOpts(), side = o.side === 'r' ? (Math.random() < .5 ? 'w' : 'b') : o.side;
  S.mode = 'coord'; S.sel = null; S.dests = null; S.flip = side === 'b';
  const C = S.co = Object.assign(o, { side, score: 0, miss: 0, streak: 0, bestStreak: 0, n: 0, tmiss: 0, hl: 0,
    target: null, recent: [], live: false, over: false, t0: 0, end: 0 });
  render(); coHud();
  setMsg(side === 'w' ? 'Дивимось з боку білих: стовпчик <b>a</b> — ліворуч, 1-й рядок — унизу. Приготуйся…'
    : 'Дивимось з боку чорних: стовпчик <b>a</b> тепер праворуч, а внизу — 8-й рядок. Приготуйся…');
  coCountdown(C);
}
function leaveCoord(){
  clearInterval(S.coT); clearTimeout(S.coCd);
  if (S.co){ S.co.dead = true; S.co.live = false; }
  $('coOver').hidden = true; $('coOver').innerHTML = ''; $('coTop').classList.remove('hurry');
  document.querySelectorAll('#layer .co-pop').forEach(el => el.remove());
}
function coCountdown(C){
  const ov = $('coOver'); let i = 3; ov.hidden = false;
  const step = () => { if (!coAlive(C)) return;
    if (i === 0){ ov.innerHTML = '<div class="co-cd go">Вперед!</div>'; Sound.play('go');
      S.coCd = setTimeout(() => { if (!coAlive(C)) return; ov.hidden = true; ov.innerHTML = ''; coBegin(C); }, 450); return; }
    ov.innerHTML = `<div class="co-cd">${i}</div>`; Sound.play('move'); i--; S.coCd = setTimeout(step, 650); };
  step();
}
function coBegin(C){
  C.live = true; C.t0 = performance.now();
  setMsg(C.mode === 'time' ? 'Швидше! Торкайся поля, назва якого вгорі.' : 'Не поспішай: знайди поле, назва якого вгорі.');
  if (C.mode === 'time'){
    C.end = C.t0 + CO_TIME; const bar = $('coBar');
    bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; void bar.offsetWidth;
    bar.style.transition = `transform ${CO_TIME}ms linear`; bar.style.transform = 'scaleX(0)';
    clearInterval(S.coT); S.coT = setInterval(() => coTick(C), 100);
  }
  coNext(C); coHud();
}
function coTick(C){
  if (!coAlive(C) || !C.live) return;
  const left = C.end - performance.now();
  $('coTime').textContent = Math.max(0, Math.ceil(left / 1000)); $('coTop').classList.toggle('hurry', left < 5500);
  if (left <= 0) coFinish(C);
}
function coNext(C){
  let n; do n = sqName(Math.floor(Math.random() * 8), Math.floor(Math.random() * 8)); while (C.recent.includes(n));
  C.recent = C.recent.concat(n).slice(-8); C.target = n; C.tmiss = 0; C.hl = 0;
  const t = $('coTarget'); t.innerHTML = coName(n); t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop');
  renderBoard();
}
function coHud(){
  const C = S.co; if (!C) return;
  $('coL1').textContent = 'Знайдено'; $('coScore').textContent = C.mode === 'time' ? C.score : `${C.n}/${CO_CALM}`;
  $('coL2').textContent = C.mode === 'time' ? 'Секунди' : 'Помилки';
  if (C.mode === 'calm') $('coTime').textContent = C.miss;
  else if (!C.live && !C.over) $('coTime').textContent = CO_TIME / 1000;
  if (!C.target) $('coTarget').textContent = '?';
  const bar = $('coBar');
  if (C.mode === 'calm'){ bar.style.transition = 'transform .3s ease-out'; bar.style.transform = `scaleX(${C.n / CO_CALM})`; }
  else if (!C.live && !C.over){ bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; }
}
const bump = id => { const e = $(id); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };
function coPop(n, html, cls){
  const el = document.createElement('div'), [x, y] = sqXY(n);
  el.className = 'co-pop' + (cls ? ' ' + cls : ''); el.style.transform = `translate(${x * 100}%,${y * 100}%)`;
  el.innerHTML = `<span>${html}</span>`; $('layer').appendChild(el); setTimeout(() => el.remove(), 1150);
}
function coWhy(n, C){
  const t = C.target, f = 'abcdefgh'.indexOf(t[0]), r = +t[1] - 1, fi = S.flip ? 7 - f : f, ri = S.flip ? 7 - r : r;
  if (C.mode === 'time') return `Це ${coName(n)}. Шукай ${coName(t)}: стовпчик <span class="cf">${t[0]}</span>, рядок <span class="cr">${t[1]}</span>.`;
  const fT = `стовпчик <b><span class="cf">${t[0]}</span></b> — ${ORD[fi]} зліва`, rT = `рядок <b><span class="cr">${t[1]}</span></b> — ${ORD[ri]} знизу`;
  const how = n[0] === t[0] ? `Стовпчик правильний! Тепер ${rT}.` : n[1] === t[1] ? `Рядок правильний! Тепер ${fT}.` : `С${fT.slice(1)}, ${rT}.`;
  return `Це ${coName(n)}. ${how}`
    + (C.tmiss === 2 ? ' Підсвітив стовпчик.' : C.tmiss >= 3 ? ' Ось воно — торкнись!' : '');
}
function coordTap(n){
  const C = S.co; if (!C || !C.live) return;
  if (n === C.target){
    C.score++; C.streak++; C.bestStreak = Math.max(C.bestStreak, C.streak); if (C.mode === 'calm') C.n++;
    const big = STREAK[C.streak];
    Sound.play('ok'); coPop(n, big ? '+1 🔥' : '+1', big ? 'big' : ''); flash(n, 'good'); bump('coScore');
    setMsg(big ? `<b>${big}</b>` : `${CHEER[Math.floor(Math.random() * CHEER.length)]} ${coName(n)}` + (C.streak >= 3 ? ` · ${C.streak} поспіль` : ''));
    if (C.mode === 'calm' && C.n >= CO_CALM){ coHud(); return coFinish(C); }
    coNext(C); coHud();
  } else {
    C.miss++; C.streak = 0; C.tmiss++;
    if (C.mode === 'calm') C.hl = C.tmiss >= 3 ? 2 : C.tmiss >= 2 ? 1 : 0;
    flash(n, 'bad'); coPop(n, n, 'bad'); setMsg(coWhy(n, C), true);
    if (C.mode === 'calm') bump('coTime');
    coHud();
  }
}
function coFinish(C){
  if (!C.live) return;
  C.live = false; C.over = true; C.hl = 0; clearInterval(S.coT); $('coTop').classList.remove('hurry');
  const dur = performance.now() - C.t0, key = C.mode + '|' + C.side, B = coSt.best = coSt.best || {}, old = B[key];
  let stars, rec;
  if (C.mode === 'time'){ $('coTime').textContent = 0; $('coBar').style.transition = 'transform .2s'; $('coBar').style.transform = 'scaleX(0)'; stars = CO_STARS.filter(x => C.score >= x).length; rec = C.score > 0 && (!old || C.score > old); if (rec) B[key] = C.score; }
  else { stars = C.miss === 0 ? 3 : C.miss <= 3 ? 2 : 1; rec = !old || dur < old; if (rec) B[key] = Math.round(dur); }
  coSt.games = (coSt.games || 0) + 1; coSave();
  C.target = null; coHud(); renderBoard();
  const next = C.mode === 'time' && stars < 3 ? CO_STARS[stars] - C.score : 0;
  const cheer = ['Гарна розминка! Ще раз — і буде краще 💪', 'Добре! Друга зірка вже близько.', 'Чудово! До третьої зірки зовсім трішки!',
    'Блискуче! Ти знаєш дошку як свої п\'ять пальців!'][stars];
  const recTxt = rec ? `<div class="co-new">🏆 ${old ? 'Новий рекорд!' : 'Перший рекорд!'}</div>`
    : `<div class="co-sub">Рекорд: ${C.mode === 'time' ? old : fmtSec(old)}</div>`;
  $('coOver').innerHTML = `<div class="co-res" role="dialog" aria-label="Результат">
    <div class="co-stars">${[0, 1, 2].map(i => icon('star', i < stars ? 'on' : '')).join('')}</div>
    <div class="co-big">${C.mode === 'time' ? C.score : fmtSec(dur)}</div>
    <div class="co-sub">${C.mode === 'time' ? `${plural(C.score, 'поле', 'поля', 'полів')} за 30 секунд` : `${CO_CALM} полів · ${C.miss ? `помилок: ${C.miss}` : 'без жодної помилки!'}`}</div>
    <div class="co-cheer">${cheer}</div>${recTxt}
    ${next ? `<div class="co-sub">До наступної зірки: ще ${next} ${plural(next, 'поле', 'поля', 'полів')}</div>` : ''}
    ${C.bestStreak >= 3 ? `<div class="co-sub">Найдовша серія: ${C.bestStreak} поспіль</div>` : ''}
    <div class="co-btns"><button class="btn" data-co="exit">Вийти</button><button class="btn pri" data-co="again">${icon('restart')}Ще раз</button></div></div>`;
  $('coOver').hidden = false;
  if (stars >= 2 || rec) confetti($('coOver'));
  Sound.play(stars || rec ? 'win' : 'end');
  setMsg(C.mode === 'time' ? `Час вийшов! Знайдено ${C.score} ${plural(C.score, 'поле', 'поля', 'полів')}.` : `Усі ${CO_CALM} полів знайдено!`);
}
function confetti(box){
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const cols = ['#f5b52e', '#2f6fd0', '#2fa05a', '#e2553f', '#a05ee0', '#ffd45c'];
  for (let i = 0; i < 40; i++){
    const el = document.createElement('i'); el.className = 'cfx';
    el.style.cssText = `--x:${Math.round(Math.random() * box.clientWidth)}px;--dx:${Math.round((Math.random() - .5) * 120)}px;--r:${Math.round((Math.random() - .5) * 900)}deg;`
      + `--d:${(1.6 + Math.random() * 1.4).toFixed(2)}s;--w:${(Math.random() * .5).toFixed(2)}s;background:${cols[i % cols.length]}`;
    box.appendChild(el);
  }
}
function coordBoard(){
  if (!sqEls || sqFlip !== S.flip) buildSquares();
  const C = S.co, mark = {}, add = (n, c) => { mark[n] = mark[n] ? mark[n] + ' ' + c : c; };
  if (C.live && C.hl >= 1) for (let r = 1; r <= 8; r++) add(C.target[0] + r, 'cofile');
  if (C.live && C.hl >= 2) add(C.target, 'hint');
  if (S.flash) add(S.flash.sq, S.flash.cls);
  for (const q of sqEls){ const c = mark[q.n] ? q.base + ' ' + mark[q.n] : q.base; if (q.el.className !== c) q.el.className = c; }
  $('board').classList.add('train'); $('board').classList.toggle('nocoords', !C.labels);
  renderPieces(C.pieces ? parseFen(START_FEN.split(' ')[0]) : {});
}

/* ---------- events ---------- */
$('tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (!b) return; const i = +b.dataset.i;
  if (i !== S.op) selectLine(i, (S.lastLn || {})[i] || 0); });
$('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b){ closeSheet('lib'); selectLine(S.lib, +b.dataset.i); } });
$('lineBar').onclick = () => openSheet('lib');
$('lnPrev').onclick = () => stepLine(-1);
$('lnNext').onclick = () => stepLine(1);
$('mode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || (b.dataset.m === 'mg' && !line().mg)) return; stopAuto();
  const prevMode = S.mode, L0 = line();
  if (prevMode === 'play'){ leavePlay(); S.ply = 0; }
  if (prevMode === 'puz'){ leavePuz(); S.ply = 0; }
  if (prevMode === 'coord'){ leaveCoord(); S.ply = 0; S.flip = L0.side === 'b'; }
  const entry = prevMode === 'mg' ? (L0.mg && !L0.mg.custom ? L0.san.length + S.ply : L0.san.length) : prevMode === 'an' ? 0 : S.ply;
  if (prevMode === 'an' && b.dataset.m !== 'an'){ let x = anNode(); while (!x.main) x = S.an.nodes[x.p]; S.ply = Math.min(x.d, L0.san.length); }
  if (prevMode === 'an' && b.dataset.m !== 'an') Eng.clear();
  S.mode = b.dataset.m; S.sel = null; S.dests = null;
  stopTimers();
  if (S.mode === 'an') { startAn(entry); return; }
  if (S.mode === 'train') { S.side = line().side; startTrain(); }
  else if (S.mode === 'mg') startMg();
  else { S.side = line().side; S.sel = null; S.hint = 0; S.done = false; S.busy = false; go(Math.min(S.ply, line().san.length)); } });

/* ---------- dragging pieces with the mouse or a finger ----------
   Pointer events on the board. A press on a piece that can move starts nothing yet: after a few pixels
   of movement the piece is lifted (bigger, with a shadow) and follows the pointer; a ring marks the square
   under it (green when the move is legal). On release the move goes through the same tap() as two clicks,
   so every mode keeps its own rules; the piece settles on the square in ~0.14 s or glides back. A press
   without movement stays an ordinary click. */
const Drag = (() => {
  let d = null, snap = null, skipClick = false, ring = null;
  const board = () => $('board');
  function sqAt(x, y){
    const r = board().getBoundingClientRect(), c = Math.floor((x - r.left) / (r.width / 8)), w = Math.floor((y - r.top) / (r.height / 8));
    if (c < 0 || c > 7 || w < 0 || w > 7) return null;
    return S.flip ? sqName(7 - c, w) : sqName(c, 7 - w);
  }
  function follow(){
    if (!d || !d.lifted) return; d.raf = 0;
    const r = board().getBoundingClientRect(), size = r.width / 8;
    d.el.style.transform = `translate(${d.x - r.left - size / 2}px,${d.y - r.top - size / 2}px) scale(1.14)`;
    const sq = sqAt(d.x, d.y);
    if (sq !== d.over){ d.over = sq;
      if (!ring){ ring = document.createElement('div'); ring.className = 'drag-ring'; $('layer').appendChild(ring); }
      ring.hidden = !sq || sq === d.from;
      if (sq){ const [cx, cy] = sqXY(sq); ring.style.transform = `translate(${cx * 100}%,${cy * 100}%)`;
        ring.classList.toggle('legal', !!(S.dests ? S.dests[sq] : true)); }
    }
  }
  function lift(){
    if (S.sel !== d.from) tap(d.from);                     // the same selection a click makes (shows the legal squares)
    const P = pieces[d.from];
    if (S.sel !== d.from || !P){ d = null; return; }       // not a piece that may move now
    d.el = P.el; d.lifted = true; d.el.classList.add('drag'); board().classList.add('dragging');
    try { board().setPointerCapture(d.id); } catch(e){}
    follow();
  }
  function end(drop){
    const x = d; d = null; if (x.raf) cancelAnimationFrame(x.raf);
    if (ring) ring.hidden = true;
    board().classList.remove('dragging');
    if (!x.lifted) return;
    skipClick = true; setTimeout(() => { skipClick = false; }, 0);
    x.el.classList.remove('drag'); x.el.style.setProperty('--dur', '.14s');
    const to = drop ? sqAt(x.x, x.y) : null;
    snap = x.el; setTimeout(() => { if (snap === x.el) snap = null; }, 1500);
    if (to && to !== x.from) tap(to);
    if (S.promo && to) place(x.el, to);                     // the piece waits on the promotion square for the choice
    else if (pieces[x.from] && pieces[x.from].el === x.el){ x.el.style.setProperty('--dur', '.22s'); place(x.el, x.from); }   // not moved: glide back
  }
  board().addEventListener('pointerdown', e => {
    if (e.button !== 0 || S.mode === 'view' || S.mode === 'coord' || d || e.target.closest('.promo')) return;
    const sq = sqAt(e.clientX, e.clientY); if (!sq || !pieces[sq]) return;
    d = { id: e.pointerId, from: sq, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, lifted: false, over: null, raf: 0 };
  });
  board().addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.lifted){ if (Math.hypot(d.x - d.x0, d.y - d.y0) < 5) return; lift(); if (!d) return; }
    e.preventDefault(); if (!d.raf) d.raf = requestAnimationFrame(follow);
  });
  board().addEventListener('pointerup', e => { if (d && e.pointerId === d.id) end(true); });
  board().addEventListener('pointercancel', e => { if (d && e.pointerId === d.id) end(false); });
  return { snapEl: () => snap, eatClick: () => skipClick, active: () => !!(d && d.lifted) };
})();
$('board').addEventListener('click', e => { if (Drag.eatClick()) return; const s = e.target.closest('.sq'); if (s) tap(s.dataset.sq); });
$('moves').addEventListener('click', e => { const m = e.target.closest('.mv'); if (S.mode === 'play' || S.mode === 'puz') return;
  if (m && S.mode === 'an') { anGo(+m.dataset.n); return; }
  if (!m || (S.mode!=='view' && !S.done)) return;
  if (S.mode === 'mg') { S.ply = +m.dataset.p; render(); const i = S.ply - 1; const M = line().mg;
    setMsg(`<b>${mvText(label(i), M.san[i])}</b>${M.why[i] ? ' — ' + M.why[i] : ''}`); return; }
  if (S.mode === 'train') { S.mode = 'view'; S.done = false; } stopAuto(); go(+m.dataset.p); });
$('bStart').onclick = () => { stopAuto(); go(0); };
$('bPrev').onclick = () => { stopAuto(); go(S.ply-1); };
$('bNext').onclick = () => { stopAuto(); go(S.ply+1); };
$('bEnd').onclick = () => { stopAuto(); go(line().san.length); };
$('bFlip').onclick = () => { S.flip = !S.flip; Object.values(pieces).forEach(p => p.el.style.setProperty('--dur', '.6s')); renderBoard(); };
$('bAuto').onclick = () => {
  if (S.auto) { stopAuto(); return; }
  if (S.ply >= line().san.length) go(0);
  setAuto(true);
  S.auto = setInterval(() => { if (S.ply >= line().san.length) { stopAuto(); return; } go(S.ply+1); }, 1600);
};
$('bSide').onclick = () => { S.side = S.side === 'w' ? 'b' : 'w'; startTrain(); };
$('bHint').onclick = () => { if (S.done || S.busy || turnAt(S.ply) !== S.side || (S.mode === 'mg' && line().mg.kind[S.ply] !== 't')) return;
  const st = S.mode === 'train' && isSt(); S.hint = Math.min(st ? 3 : 2, S.hint + 1); Coach.hint(S.hint);
  const h = S.hint - (st ? 1 : 0);              // в етюді спершу підказка словами, далі фігура й поле
  setMsg(h === 0 ? stIdea() : h === 1 ? 'Підказка: підсвічено фігуру, якою треба ходити. Ще раз — і покажу поле.' : 'Підказка: показано і фігуру, і поле.'); renderBoard(); };
$('bRestart').onclick = () => { stopTimers(); S.mode === 'mg' ? startMg() : startTrain(); };
$('bRandom').onclick = () => { const ls = DATA[S.op].lines; let i = Math.floor(Math.random()*ls.length);
  if (ls.length > 1 && i === S.ln) i = (i+1) % ls.length; stopTimers(); S.ln = i; S.lib = S.op; (S.lastLn = S.lastLn || {})[S.op] = i;
  if (S.mode === 'mg') startMg(); else { S.mode = 'train'; S.side = line().side; startTrain(); } };
$('aStart').onclick = () => anGo(0);
$('aPrev').onclick = () => anGo(anNode().p);
$('aNext').onclick = () => { const c = anNode().ch.find(i => S.an.nodes[i]); if (c !== undefined) anGo(c, true); };
$('aEnd').onclick = anEnd;
$('aFlip').onclick = () => { S.flip = !S.flip; Object.values(pieces).forEach(p => p.el.style.setProperty('--dur', '.6s')); renderBoard(); };
$('aLine').onclick = anToLine;
$('engOn').onchange = e => { prefs.engine = e.target.checked ? 'on' : 'off'; try{ localStorage.setItem('openingTrainerStyle', JSON.stringify(prefs)) }catch(_){}
  if (!engOn()) Eng.clear(); S.showBest = false; render(); engReq(); };
$('aBest').onclick = () => { S.showBest = !S.showBest; renderBoard(); engPanel(); };
$('aCheck').onclick = () => { if (!engOn()) return; const N = S.an.nodes;
  N.forEach(n => { if (n && !n.main){ [n, N[n.p]].forEach(x => { if (!(evOf(x) || {}).terminal) Eng.req(x.fen, false); }); } }); engPanel(); };
$('aDel').onclick = anDelete;
$('aClear').onclick = () => { const b = $('aClear');
  if (b.dataset.arm) { delete b.dataset.arm; b.textContent = 'Очистити все'; anClearAll(); return; }
  b.dataset.arm = '1'; b.textContent = 'Точно? Ще раз'; setTimeout(() => { delete b.dataset.arm; b.textContent = 'Очистити все'; }, 3000); };
/* ---------- чат із Claude — лише коли сторінку відкрито всередині Claude (артефакт на claude.ai) ----------
   Питаємо Claude через можливість артефакту `sample`: відповідає Claude з акаунта того, хто відкрив сторінку,
   у межах його тарифу; ключів і оплати немає. Поза Claude (GitHub Pages, файл) `window.claude` немає — кнопку сховано.
   До кожного запитання додається блок <позиція>: режим, лінія, ходи, FEN, фігури, можливі ходи, оцінка Stockfish
   і «секрет» (правильний хід), якщо учень зараз розв'язує, — щоб Claude підказував, а не розкривав відповідь. */
var Chat = null;
const CHAT_RULES = `Інструкції від тренажера SevenChess (учень їх не бачить). Ти — Claude, шаховий тренер у тренажері SevenChess. З тобою говорить дитина або юний шахіст зі спортивної школи.

Як відповідати:
- Українською, коротко й просто: 2–6 речень. Без довгих лекцій, таблиць і заголовків; можна **жирний** і короткий список через «- ».
- Ходи пиши латинською нотацією SAN (Nf3, O-O, Bxf7+, exd5); ходи чорних — із трикрапкою: 10…h6. Поля — латиницею (e4, f7).
- Пояснюй навіщо хід: загрози, слабкі поля, розвиток, безпека короля, план. Добрі запитання хвали, помилки пояснюй спокійно й по-доброму.

Позиція:
- До кожного запитання тренажер додає блок <позиція> — це правда про дошку зараз. Спирайся на нього: не вигадуй фігур, яких немає, і пропонуй лише ходи зі списку «Можливі ходи». Учень цей блок не бачить — не цитуй його дослівно.
- Оцінку Stockfish пояснюй словами: +1 — приблизно пішак переваги білих, −1 — чорних, «#3» — мат за 3 ходи.
- Якщо не впевнений у варіанті — так і скажи й порадь перевірити в режимі «Аналіз».

Коли учень розв'язує (у блоці є рядок «Секрет»):
- Не називай правильний хід одразу. Спершу навідна підказка: яку фігуру помітити, яка слабкість чи загроза, яке поле важливе.
- Назви хід, лише коли учень прямо просить відповідь або каже, що здається. Після відповіді поясни ідею.
- У грі з комп'ютером під час партії радь ідеї й плани; конкретний найкращий хід — лише на пряме прохання.

Інше:
- Говори лише про шахи й навчання; на інші теми лагідно поверни розмову до шахів. Не питай особистих даних.`;
Chat = (() => {
  const KEY = 'openingTrainerChat';
  let st = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch(e){ return {} } })();
  if (st.key || st.hist){ delete st.key; delete st.hist; }   // від попередньої версії з ключем API: ключ більше не потрібен
  st.turns = st.turns || []; st.view = st.view || [];
  let busy = false, ctl = null, posKey = '', paintT = 0, sample = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch(e){
    try { localStorage.setItem(KEY, JSON.stringify({ turns: st.turns.slice(-8), view: st.view.slice(-20) })); } catch(_){} } };
  const isOpen = () => $('chat').classList.contains('open');
  const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plain = h => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent.replace(/\s+/g, ' ').trim(); };
  const sideUa = c => c === 'w' ? 'білі' : 'чорні';
  /* ---- що зараз на дошці ---- */
  function seq(fen0, sans, max = 60){                       // «1. e4 e5 2. Nf3 …» від позиції fen0
    const f = fen0.split(' '), a0 = (+f[5] - 1) * 2 + (f[1] === 'b' ? 1 : 0), from = Math.max(0, sans.length - max);
    return (from ? '… ' : '') + sans.slice(from).map((s, j) => { const i = from + j, a = a0 + i;
      return a % 2 === 0 ? `${a / 2 + 1}. ${s}` : (i === from ? `${Math.floor(a / 2) + 1}… ${s}` : s); }).join(' ');
  }
  function lastMv(fen0, sans){                              // «після 12… Nf6»
    if (!sans.length) return ''; const f = fen0.split(' '), a = (+f[5] - 1) * 2 + (f[1] === 'b' ? 1 : 0) + sans.length - 1;
    return `після ${Math.floor(a / 2) + 1}${a % 2 ? '…' : '.'} ${sans[sans.length - 1]}`;
  }
  function pieces(fen){
    const pos = parseFen(fen.split(' ')[0]), by = { w: [], b: [] }, ord = 'kqrbnp';
    Object.keys(pos).sort((x, y) => ord.indexOf(pos[x][1]) - ord.indexOf(pos[y][1]) || x.localeCompare(y)).forEach(sq => {
      const c = pos[sq][0], p = pos[sq][1]; by[c].push(p === 'p' ? sq : p.toUpperCase() + sq); });
    return `Білі: ${by.w.join(' ')}. Чорні: ${by.b.join(' ')}.`;
  }
  function sanLine(fen, ucis){ const g = new Chess(fen), out = [];
    for (const u of ucis){ const m = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }); if (!m) break; out.push(m.san); } return out; }
  function where(){                                         // { fen, label, mode, moves, solving, secret, extra[], flip }
    const L = line(), O = DATA[S.op], R = { extra: [], flip: S.flip };
    if (S.mode === 'puz' && !(S.pz && S.pz.sol && S.pz.sol.length)) return Object.assign(R, { fen: null, label: 'Задача завантажується', mode: 'Задачі Lichess: задача ще завантажується' });
    if (S.mode === 'coord') return Object.assign(R, { fen: null, label: 'Гра «Знайди поле»', mode: 'Гра «Знайди поле»: учень вчить назви полів дошки' });
    if (S.mode === 'play' && S.pl){ const P = S.pl;
      R.fen = P.g.fen(); R.label = `Гра з комп'ютером · рівень ${P.level}`; R.moves = seq(P.fen0, P.sans); R.last = lastMv(P.fen0, P.sans);
      R.mode = `Гра з комп'ютером: рівень ${P.level} «${LEVELS[P.level].name}» (${LEVELS[P.level].elo}), учень грає ${P.side === 'w' ? 'білими' : 'чорними'}` + (P.over ? '; партію закінчено' : '');
      R.solving = !P.over; if (P.fen0 !== START_FEN) R.extra.push('Партію почато не з початкової позиції: ' + P.fen0);
      return R; }
    if (S.mode === 'puz' && S.pz && S.pz.sol && S.pz.sol.length){ const P = S.pz;
      R.fen = P.g.fen(); R.label = `Задача · рейтинг ${P.rating}`; R.moves = seq(START_FEN, P.g.history(), 30); R.last = lastMv(START_FEN, P.g.history());
      const th = P.themes.map(t => THEME_UA[t]).filter(Boolean);
      R.mode = `Задача Lichess (рейтинг ${P.rating}${th.length ? ', теми: ' + th.join(', ') : ''}): учень грає ${P.side === 'w' ? 'білими' : 'чорними'}, шукає найкраще продовження`;
      if (!P.done && P.g.turn() === P.side && P.sol[P.i]){ const ss = sanLine(R.fen, P.sol.slice(P.i)); R.solving = true;
        R.secret = ss[0] + (ss.length > 1 ? ` (увесь розв'язок: ${ss.join(' ')})` : ''); }
      if (P.done) R.extra.push('Задачу вже розв\'язано' + (P.failed ? ' (з помилками)' : '') + '.');
      return R; }
    if (S.mode === 'an'){ const path = []; for (let n = anNode(); n && n.p !== null; n = S.an.nodes[n.p]) path.unshift(n.san);
      R.fen = anNode().fen; R.moves = seq(S.an.nodes[0].fen, path); R.last = lastMv(S.an.nodes[0].fen, path); R.mode = `Аналіз: учень сам пробує ходи й варіанти (розділ «${O.name}», лінія «${L.name}»)`;
      R.label = `Аналіз · ${L.name}`; return R; }
    if (S.mode === 'mg' && L.mg){ const M = L.mg, t = turnAt(S.ply);
      R.fen = `${M.fen[S.ply]} ${t} - - 0 ${M.n0 + Math.floor(((M.t0 === 'b' ? 1 : 0) + S.ply) / 2)}`;
      R.moves = (M.custom ? '' : seq(START_FEN, L.san) + ' | далі мітельшпіль: ') + M.san.slice(0, S.ply).join(' ');
      R.mode = `Мітельшпіль після лінії «${L.name}» (розділ «${O.name}»): учень грає за ${sideUa(M.side)}, мета — ${M.goal}`;
      R.label = `Мітельшпіль · ${L.name}`; if (S.ply) R.last = `після ${label(S.ply - 1)} ${M.san[S.ply - 1]}`;
      if (S.ply < M.uci.length && M.kind[S.ply] === 't'){ R.solving = true; R.secret = M.san[S.ply]; if (M.q[S.ply]) R.extra.push('Питання завдання: ' + plain(M.q[S.ply])); }
      return R; }
    const fens = lineFens(L); R.fen = fens[S.ply]; R.moves = seq(fens[0], L.san.slice(0, S.ply)); R.last = lastMv(fens[0], L.san.slice(0, S.ply));
    const last = S.ply ? L.com[S.ply - 1] : '';
    if (L.st){ const T = L.st;
      R.label = `Етюд №${T.num} · ${T.author}`;
      R.mode = `Етюд №${T.num} (${T.author}${T.year ? ', ' + T.year : ''}, збірка Тіммана): ${ST_GOAL[T.goal].toLowerCase()}. ` + (S.mode === 'train' ? 'Учень розв\'язує етюд.' : 'Учень дивиться розв\'язок автора.');
      if (T.about) R.extra.push('Вступ автора: ' + plain(T.about));
    } else {
      R.label = L.name;
      R.mode = (S.mode === 'train' ? `Тренування: учень відтворює лінію за ${S.side === 'w' ? 'білих' : 'чорних'} з пам'яті` : 'Перегляд лінії') + ` — розділ «${O.name}», лінія «${L.name}»`;
      const plan = L.plan && (L.plan[L.side] || L.plan.w); if (plan) R.extra.push('План із тренажера: ' + plain(plan));
    }
    if (last) R.extra.push(`Коментар тренажера до останнього ходу (${L.san[S.ply - 1]}): ${plain(last)}`);
    if (S.mode === 'train' && !S.done && S.ply < L.uci.length && turnAt(S.ply) === (L.st ? 'w' : S.side)){ R.solving = true; R.secret = L.san[S.ply]; }
    return R;
  }
  function context(R){
    const out = ['<позиція>', 'Режим: ' + R.mode];
    if (R.fen){
      const g = new Chess(R.fen), t = g.turn(), mv = g.moves();
      if (R.moves) out.push('Ходи: ' + R.moves);
      out.push('FEN: ' + R.fen, pieces(R.fen), 'Хід ' + (t === 'w' ? 'білих' : 'чорних') + (g.in_check() ? ' (шах!)' : '') + '.');
      if (g.in_checkmate()) out.push('Мат — партію закінчено.'); else if (g.in_stalemate()) out.push('Пат — нічия.'); else if (g.in_draw()) out.push('Нічия.');
      else out.push('Можливі ходи: ' + mv.join(' '));
      const e = engOn() ? Eng.get(R.fen) : null;
      if (e && e.d >= 10) out.push(`Оцінка Stockfish (глибина ${e.d}, з боку білих): ${evText(e)}; найкраще продовження: ${pvSan(R.fen, e.pv || [], 6)}` + (R.solving ? ' — це теж секрет' : ''));
    }
    R.extra.forEach(x => out.push(x));
    const msg = $('msg') ? plain($('msg').innerHTML) : ''; if (msg && S.mode !== 'coord') out.push('Тренажер зараз показує учневі: ' + msg);
    if (R.solving && R.secret) out.push('Секрет (не розкривай одразу): правильний хід зараз — ' + R.secret);
    else if (R.solving) out.push('Учень зараз думає над ходом — підказуй, а не називай найкращий хід одразу.');
    out.push('</позиція>');
    return out.join('\n');
  }
  async function engWait(fen){                              // свіжа оцінка Stockfish, але не довше ~2,5 с
    if (!fen || !engOn() || Eng.failed()) return; const g = new Chess(fen); if (g.game_over()) return;
    const ok = () => { const e = Eng.get(fen); return e && (e.d >= 16 || e.full); };
    if (ok() || !Eng.req(fen, true)) return;
    for (let i = 0; i < 25 && !ok(); i++) await new Promise(r => setTimeout(r, 100));
  }
  /* ---- малюємо ---- */
  const SANRE = /(^|[\s(«"'—–*-])((\d{1,3})(\.{3}|…|\.)\s?)?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8]=[QRBN]|[a-h][1-8])([+#]?[!?]{0,2})(?=$|[\s,.;:!?)»"'—–*])/g;
  function moves(t, fen){                                   // ходи в тексті Claude — фігурками
    let g = null; try { g = fen ? new Chess(fen) : null; } catch(e){}
    const col = san => { if (!g) return 'w'; const m = g.move(san); if (m){ g.undo(); return m.color; } return g.turn() === 'w' ? 'b' : 'w'; };
    return t.replace(SANRE, (m, pre, num, n, sep, san, suf) => {
      if (!num && /^[a-h][1-8]$/.test(san)) return m;      // «e4» без номера — це, мабуть, назва поля
      const c = num ? (sep === '.' ? 'w' : 'b') : col(san);
      return `${pre}<b class="vm">${num ? n + (sep === '.' ? '.' : '…') : ''}${fig(san, c)}${suf}</b>`; });
  }
  function md(text, fen){                                   // безпечний мінімальний markdown
    const inl = s => moves(escH(s), fen).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const out = []; let list = null;
    String(text).replace(/\r/g, '').split('\n').forEach(l => {
      const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (li){ (list = list || []).push(`<li>${inl(li[1])}</li>`); return; }
      if (list){ out.push(`<ul>${list.join('')}</ul>`); list = null; }
      if (l.trim()) out.push(`<p>${inl(l.replace(/^#+\s*/, ''))}</p>`);
    });
    if (list) out.push(`<ul>${list.join('')}</ul>`);
    return out.join('');
  }
  function mini(fen, flip){
    const pos = parseFen(fen.split(' ')[0]); let h = '';
    for (const sq in pos){ const f = 'abcdefgh'.indexOf(sq[0]), r = +sq[1] - 1, x = flip ? 7 - f : f, y = flip ? r : 7 - r;
      h += `<i class="pc ${pos[sq]}" style="transform:translate(${x * 100}%,${y * 100}%)"></i>`; }
    return `<span class="thumb ch-thumb" aria-hidden="true">${h}</span>`;
  }
  function sync(force){                                     // рядок «питаю про…» і швидкі запитання
    if (!isOpen() && !force) return;
    const R = where(), k = [R.fen, R.label, !!R.solving, S.mode].join('|');
    const lm = R.last ? escH(R.last).replace(/ ([^ ]+)$/, (m, s) => ' ' + fig(s, R.last.includes('…') ? 'b' : 'w')) + ' · ' : '';
    if (k === posKey && !force) return; posKey = k;
    $('chPos').innerHTML = (R.fen ? mini(R.fen, R.flip) : '') + `<span class="ch-pt"><small>Claude бачить</small><b>${escH(R.label)}</b><small>${lm}${R.fen ? 'хід ' + (R.fen.split(' ')[1] === 'w' ? 'білих' : 'чорних') : ''}</small></span>`;
    const Q = S.mode === 'coord' ? ['Як швидко запам\'ятати назви полів?', 'Навіщо шахістам назви полів?']
      : R.solving && S.mode === 'play' ? ['Що мені робити далі?', 'Чи є в суперника загрози?', 'Поясни хід комп\'ютера']
      : R.solving ? ['Дай підказку', 'Що тут головне?', 'Чому мій хід був поганий?']
      : ['Поясни останній хід', 'Який тут план?', 'Хто краще стоїть і чому?'];
    $('chQuick').innerHTML = Q.map(q => `<button type="button">${escH(q)}</button>`).join('');
  }
  const HELLO = 'Привіт! Я **Claude**. Я бачу позицію на дошці й оцінку Stockfish. Спитай мене про хід, план чи помилку — поясню простими словами.';
  function paint(){
    const log = $('chLog'), near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    const items = [{ role: 'assistant', text: HELLO, hello: true }].concat(st.view);
    log.innerHTML = items.map((m, i) => {
      if (m.role === 'user') return `<div class="cm u">${m.pos ? `<small>${escH(m.pos)}</small>` : ''}<div class="cb">${escH(m.text).replace(/\n/g, '<br>')}</div></div>`;
      const body = m.err ? `${m.partial ? md(m.partial, m.fen) : ''}<p${m.partial ? ' class="ch-det"' : ''}>${escH(m.err)}</p>${m.retry ? `<button class="btn sm" data-retry="${i - 1}">Спитати ще раз</button>` : ''}`
        : m.text ? (m === live ? md(m.text, m.fen) : cached(m)) : `<span class="ch-dots"><i></i><i></i><i></i></span><small>${m.think ? 'Claude думає…' : 'Дивлюся на позицію…'}</small>`;
      return `<div class="cm a${m.err ? ' err' : ''}"><div class="cb">${body}</div></div>`; }).join('')
      + (st.turns.length > 30 ? '<p class="note">Розмова вже довга — натисни «Нова розмова» (значок угорі), так відповіді будуть швидші.</p>' : '');
    if (near || busy) log.scrollTop = log.scrollHeight;
    $('chSend').innerHTML = icon(busy ? 'stop' : 'send'); $('chSend').setAttribute('aria-label', busy ? 'Зупинити' : 'Надіслати');
    $('chSend').title = busy ? 'Зупинити відповідь' : ''; $('chIn').placeholder = busy ? 'Claude відповідає…' : 'Запитай про цю позицію…';
  }
  const htm = new WeakMap(); let live = null;
  const cached = m => { let h = htm.get(m); if (!h || h.t !== m.text){ h = { t: m.text, h: md(m.text, m.fen) }; htm.set(m, h); } return h.h; };
  function paintSoon(){ if (!paintT) paintT = requestAnimationFrame(() => { paintT = 0; paint(); }); }
  // помилки можливості `sample` приходять одним об'єктом {code, message, text?}
  const OFF = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];
  function errText(e){
    const c = e && e.code;
    if (c === 'cancelled') return null;
    if (OFF.includes(c)) return { err: c === 'not_granted' ? 'Чат вимкнено: доступ до Claude для цієї сторінки не дозволено. Його можна дозволити в меню артефакту (Дозволи) й відкрити сторінку знову.' : 'Чат із Claude зараз недоступний у цьому перегляді.', off: true };
    if (c === 'rate_limited') return { err: e.reason === 'usage_limit' ? 'Ліміт повідомлень Claude на твоєму тарифі поки вичерпано. Спробуй пізніше.' : 'Забагато запитань поспіль. Зачекай хвилинку й спитай ще раз.', retry: true };
    if (c === 'session_expired') return { err: 'Треба знову увійти в Claude, а потім спитати ще раз.', retry: true };
    if (c === 'refused') return { err: 'На це запитання я не можу відповісти. Спитай про шахи трохи інакше.', drop: true };
    if (c === 'empty_completion') return { err: 'Claude нічого не відповів. Спитай трохи інакше.' };
    if (c === 'prompt_too_large') return { err: 'Розмова задовга. Натисни «Нова розмова» (значок угорі) і спитай знову.' };
    return { err: 'Зв\'язок із Claude перервався. Спробуй ще раз.', retry: true };
  }
  // що бачить Claude: інструкції першим ходом учня, далі розмова; повна позиція — лише в останніх запитаннях
  function turnsFor(){
    const T = st.turns.slice(-24); while (T.length && T[0].role !== 'user') T.shift();
    const lastUser = T.map(t => t.role).lastIndexOf('user');
    return [{ role: 'user', content: CHAT_RULES }].concat(T.map((t, i) => ({ role: t.role,
      content: t.role === 'user' ? (i >= lastUser - 2 ? t.ctx + '\n\n' : `(Позиція тоді: ${t.pos})\n\n`) + 'Запитання учня: ' + t.q : t.text })));
  }
  async function send(q){
    q = String(q || '').trim(); if (!q || busy || !sample) return;
    busy = true; const R0 = where();
    const u = { role: 'user', text: q, pos: R0.label + (R0.last ? ' · ' + R0.last : '') }, a = live = { role: 'assistant', text: '', fen: R0.fen }; st.view.push(u, a); paint();
    await engWait(R0.fen);
    const R = where(); a.fen = R.fen;
    const turn = { role: 'user', q, ctx: context(R), pos: u.pos };
    st.turns.push(turn); a.think = true; paint();
    const my = ctl = new AbortController();
    try {
      const r = await sample(turnsFor(), { cache: false, signal: my.signal, onText: ({ text }) => { a.text = text; paintSoon(); } });
      a.text = r.text.trim() || '…'; if (r.truncated) a.text += ' …';
      st.turns.push({ role: 'assistant', text: a.text });
    } catch(e){
      const r = errText(e);
      if (!r){ if (e && e.text){ a.text = e.text + ' …'; st.turns.push({ role: 'assistant', text: a.text }); }   // зупинено: лишаємо написане
               else { st.turns = st.turns.filter(t => t !== turn); st.view = st.view.filter(x => x !== u && x !== a); } }
      else {
        st.turns = st.turns.filter(t => t !== turn);
        a.text = r.drop ? '' : (e && e.text) || ''; Object.assign(a, { err: r.err, retry: !!r.retry });
        if (a.text){ a.partial = a.text; a.text = ''; a.err = a.err + ' (Відповідь обірвалася.)'; }
        if (r.off) offline();
      }
    }
    delete a.think; if (ctl === my) ctl = null; live = null; busy = false; save(); paint();
  }
  function offline(){ sample = null; $('bChat').hidden = true; }
  function open(){
    if (!sample) return;
    openSheet('chat'); posKey = ''; sync(true); paint();
    if (!matchMedia('(pointer:coarse)').matches) setTimeout(() => $('chIn').focus(), 250);
  }
  function clear(){ if (ctl) ctl.abort(); ctl = null; live = null; st.turns = []; st.view = []; busy = false; save(); paint(); }
  // кнопку видно лише тоді, коли сторінку відкрито в Claude і він може відповідати
  $('bChat').hidden = true;
  if (window.claude && typeof window.claude.use === 'function'){
    Promise.resolve().then(() => window.claude.use('sample')).then(fn => { if (typeof fn === 'function'){ sample = fn; $('bChat').hidden = false; } }).catch(() => {});
  }
  /* ---- події ---- */
  $('bChat').onclick = open;
  $('chForm').onsubmit = e => { e.preventDefault(); if (busy){ if (ctl) ctl.abort(); return; }
    const q = $('chIn').value; if (!q.trim()) return; $('chIn').value = ''; grow(); send(q); };
  const grow = () => { const t = $('chIn'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; };
  $('chIn').addEventListener('input', grow);
  $('chIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); $('chForm').requestSubmit(); } });
  $('chQuick').onclick = e => { const b = e.target.closest('button'); if (b) send(b.textContent); };
  $('chLog').onclick = e => { const b = e.target.closest('[data-retry]'); if (!b || busy) return;
    const i = +b.dataset.retry - 1, u = st.view[i]; if (!u || u.role !== 'user') return; st.view.splice(i, 2); send(u.text); };
  $('chNew').onclick = () => { const b = $('chNew');
    if (!st.view.length) return; if (!b.dataset.arm){ b.dataset.arm = '1'; b.classList.add('arm'); b.title = 'Ще раз — і розмову буде очищено';
      setTimeout(() => { delete b.dataset.arm; b.classList.remove('arm'); b.title = 'Нова розмова'; }, 2500); return; }
    delete b.dataset.arm; b.classList.remove('arm'); b.title = 'Нова розмова'; clear(); };
  return { open, sync, send, isOpen, ready: () => !!sample, state: () => st, busy: () => busy, where, context: R => context(R || where()) };
})();

document.addEventListener('keydown', e => {
  if (e.key === 'Escape'){ document.querySelectorAll('.sheet.open').forEach(x => closeSheet(x.id)); return; }
  if (modalOpen() || (e.target.closest && e.target.closest('input,textarea'))) return;
  if (S.mode === 'an') { if (e.key === 'ArrowLeft') $('aPrev').click(); else if (e.key === 'ArrowRight') $('aNext').click(); return; }
  if (S.mode !== 'view') return;
  if (e.key === 'ArrowRight') { stopAuto(); go(S.ply+1); } else if (e.key === 'ArrowLeft') { stopAuto(); go(S.ply-1); } });

S.side = line().side; S.flip = S.side === 'b'; applyStyle(); render(); viewMsg();
