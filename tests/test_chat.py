"""Chat with Claude through the artifact capability `sample` (the page asks Claude on the viewer's own plan when it
is opened inside Claude). The viewer runtime is faked: window.claude.use('sample') returns a function that records
what the page sends and answers from a queue. Checked: no button outside Claude, the turns sent (instructions,
the position block, a «secret» while the pupil is solving, older turns shortened), streamed answer with figurine
moves, Stop, refusal, usage limit, «not allowed» hides the chat, connection error and retry, saved conversation,
«Нова розмова», mobile widths and the side panel on a wide screen."""
from playwright.sync_api import sync_playwright
from conftest_helpers import OUT, open_page, pick

FAKE = r"""
window.__calls = []; window.__queue = [];
const fake = (input, opts = {}) => new Promise((resolve, reject) => {
  window.__calls.push({ input: JSON.parse(JSON.stringify(input)), opts: { cache: opts.cache, keys: Object.keys(opts) } });
  const it = window.__queue.shift() || { text: 'Добре!' };
  if (it.err && !it.text) return setTimeout(() => reject(it.err), 30);
  const parts = it.text.match(/[\s\S]{1,14}/g) || []; let i = 0, text = '';
  const step = () => {
    if (opts.signal && opts.signal.aborted) return reject({ code: 'cancelled', message: 'aborted', text: text || undefined });
    if (i < parts.length){ text += parts[i++]; if (opts.onText) opts.onText({ text, delta: parts[i - 1] }); return setTimeout(step, it.slow ? 150 : 15); }
    resolve({ text, truncated: false, modelTierApplied: 'default' });
  };
  setTimeout(step, 30);
});
window.claude = { use: name => Promise.resolve(name === 'sample' ? fake : null) };
"""


def ask(pg, q, n_answers):
    pg.fill('#chIn', q); pg.press('#chIn', 'Enter')
    pg.wait_for_function(f"!Chat.busy() && document.querySelectorAll('#chLog .cm.a').length === {n_answers + 1}", timeout=30000)


def queue(pg, *items): pg.evaluate('q => window.__queue.push(...q)', list(items))
def last_call(pg): return pg.evaluate('window.__calls[window.__calls.length - 1]')
def last_answer(pg): return pg.locator('#chLog .cm.a').last
def n_turns(pg): return pg.evaluate('Chat.state().turns.length')


with sync_playwright() as p:
    # 0. outside Claude (GitHub Pages, a saved file) there is no chat at all
    br, pg, errs = open_page(p)
    pg.wait_for_timeout(500); assert pg.is_hidden('#bChat') and not pg.evaluate('Chat.ready()')
    br.close()

    br, pg, errs = open_page(p)
    pg.add_init_script(FAKE); pg.evaluate('localStorage.clear()')
    pg.evaluate("localStorage.setItem('openingTrainerChat', JSON.stringify({key: 'sk-ant-old', hist: [1]}))")   # left by the API-key version
    pg.reload(); pg.wait_for_selector('#bChat', state='visible')
    assert 'key' not in pg.evaluate('Chat.state()') and 'hist' not in pg.evaluate('Chat.state()')

    # 1. a line in «Перегляд», three moves in: what goes to Claude, and the streamed answer
    pick(pg, 0, 0); pg.click('#bNext'); pg.click('#bNext'); pg.click('#bNext')
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible')
    assert pg.locator('#chPos .thumb .pc').count() > 20 and 'Claude бачить' in pg.inner_text('#chPos') and 'Привіт' in pg.inner_text('#chLog')
    assert pg.locator('#chQuick button').count() == 3
    queue(pg, {'text': 'Хід **Nf3** розвиває коня й нападає на e5. Після 2…Nc6 білі грають 3.Bb5.'})
    ask(pg, 'Навіщо цей хід?', 1)
    c = last_call(pg); T = c['input']
    assert c['opts']['cache'] is False and 'signal' in c['opts']['keys'] and 'onText' in c['opts']['keys'], c['opts']
    assert [t['role'] for t in T] == ['user', 'user'] and 'шаховий тренер' in T[0]['content'], T
    ctx = T[1]['content']; fen = pg.evaluate('lineFens(line())[S.ply]')
    assert ctx.endswith('Запитання учня: Навіщо цей хід?') and 'FEN: ' + fen in ctx and 'Можливі ходи:' in ctx and 'Ходи: 1. ' in ctx, ctx
    assert 'Перегляд лінії' in ctx and 'Секрет' not in ctx and 'Оцінка Stockfish' in ctx, ctx
    a = last_answer(pg)
    assert 'розвиває коня' in a.inner_text() and a.locator('.fig').count() >= 3 and a.locator('b.vm').count() >= 3
    assert pg.locator('#chLog .cm.u small').first.inner_text().startswith(pg.evaluate('line().name'))

    # 2. «Тренування»: the expected move is a secret; earlier turns go along, older positions shortened
    pg.click('#chat [data-close="chat"]'); pg.wait_for_timeout(350)
    pg.click('#mode button[data-m="train"]'); pg.wait_for_function('S.mode === "train" && !S.busy'); pg.wait_for_timeout(1200)
    exp = pg.evaluate('line().san[S.ply]')
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible')
    assert 'Дай підказку' in pg.inner_text('#chQuick')
    queue(pg, {'text': 'Подивись, яка фігура ще не розвинута.'})
    pg.click('#chQuick button >> nth=0')
    pg.wait_for_function("!Chat.busy() && document.querySelectorAll('#chLog .cm.a').length === 3", timeout=30000)
    T = last_call(pg)['input']
    assert [t['role'] for t in T] == ['user', 'user', 'assistant', 'user'], T
    assert T[2]['content'].startswith('Хід **Nf3**') and 'FEN:' in T[1]['content']
    assert 'Тренування' in T[3]['content'] and f'Секрет (не розкривай одразу): правильний хід зараз — {exp}' in T[3]['content'], T[3]
    assert T[3]['content'].endswith('Запитання учня: Дай підказку')
    for i in range(3): queue(pg, {'text': f'Відповідь {i}.'}); ask(pg, f'Питання {i}', 3 + i)
    T = last_call(pg)['input']; users = [t['content'] for t in T[1:] if t['role'] == 'user']
    assert len(users) == 5 and users[0].startswith('(Позиція тоді:') and 'FEN:' not in users[0] and 'FEN:' in users[-1], users[0][:200]

    # 3. Stop keeps what was written; a refusal and a usage limit say so kindly and drop the question
    n = n_turns(pg)
    queue(pg, {'text': 'Дуже довга відповідь, яку зупинять на півдорозі, бо вона нескінченна і триває, триває…', 'slow': True})
    pg.fill('#chIn', 'Розкажи багато'); pg.press('#chIn', 'Enter')
    pg.wait_for_function("[...document.querySelectorAll('#chLog .cm.a')].pop().textContent.includes('Дуже')", timeout=10000)
    assert pg.get_attribute('#chSend', 'aria-label') == 'Зупинити'
    pg.click('#chSend'); pg.wait_for_function('!Chat.busy()', timeout=10000)
    assert last_answer(pg).inner_text().startswith('Дуже') and n_turns(pg) == n + 2
    assert pg.get_attribute('#chSend', 'aria-label') == 'Надіслати'
    queue(pg, {'err': {'code': 'refused', 'message': 'x'}}); ask(pg, 'Щось дивне', 7)
    assert 'не можу відповісти' in last_answer(pg).inner_text() and n_turns(pg) == n + 2
    queue(pg, {'err': {'code': 'rate_limited', 'reason': 'usage_limit', 'message': 'x'}}); ask(pg, 'Ще', 8)
    assert 'Ліміт повідомлень Claude' in last_answer(pg).inner_text() and n_turns(pg) == n + 2

    # 4. a broken connection: «Спитати ще раз» works and the failed try disappears
    queue(pg, {'err': {'code': 'upstream_error', 'message': 'x'}}, {'text': 'Тепер працює.'}); ask(pg, 'Ти тут?', 9)
    assert 'перервався' in last_answer(pg).inner_text()
    pg.click('#chLog [data-retry] >> nth=-1')
    pg.wait_for_function("!Chat.busy() && [...document.querySelectorAll('#chLog .cm.a')].pop().textContent.includes('Тепер працює')", timeout=10000)
    assert n_turns(pg) == n + 4 and pg.evaluate('Chat.state().turns.slice(-2).map(t => t.role).join()') == 'user,assistant'
    assert 'Ти тут?' in last_call(pg)['input'][-1]['content']

    # 5. the conversation survives a reload; «Нова розмова» (two taps) clears it
    n = pg.locator('#chLog .cm').count(); pg.reload(); pg.wait_for_selector('#bChat', state='visible')
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible')
    assert pg.locator('#chLog .cm').count() == n
    pg.click('#chNew'); assert pg.locator('#chLog .cm').count() == n
    pg.click('#chNew'); assert pg.locator('#chLog .cm').count() == 1 and n_turns(pg) == 0
    pg.screenshot(path=f'{OUT}/chat_390.png')

    # 6. phone widths fit; studies are described with the author's move as the secret
    for w in (320, 390):
        pg.set_viewport_size({'width': w, 'height': 760}); pg.wait_for_timeout(200)
        assert pg.evaluate('document.documentElement.scrollWidth') <= w
        assert pg.evaluate("document.querySelector('#chat .sheet-panel').scrollWidth <= document.querySelector('#chat .sheet-panel').clientWidth")
    pg.click('#chat [data-close="chat"]'); pg.wait_for_timeout(350)
    sec = pg.evaluate("DATA.findIndex(o => o.id === 'studies')"); pick(pg, sec, 0)
    R = pg.evaluate('Chat.where()'); assert R['label'].startswith('Етюд №') and R['solving'] and R['secret'] == pg.evaluate('line().san[0]'), R
    assert 'Етюд №' in pg.evaluate('Chat.context()')

    # 7. a wide screen: a side panel, the board stays usable while it is open
    pg.set_viewport_size({'width': 1280, 'height': 820}); pick(pg, 0, 0); pg.click('#mode button[data-m="view"]')
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible'); pg.wait_for_timeout(350)
    assert not pg.evaluate("document.body.classList.contains('lock')")
    box = pg.locator('#chat .sheet-panel').bounding_box(); assert box['x'] > 1280 - 420 and box['width'] <= 392, box
    pg.click('#bNext'); assert pg.evaluate('S.ply') == 1 and pg.evaluate('Chat.isOpen()')
    pg.wait_for_function("document.querySelector('#chPos small:last-child').textContent.includes('після 1.')")
    pg.screenshot(path=f'{OUT}/chat_1280.png')

    # 8. the viewer did not allow Claude for this page: a clear note, and the chat button goes away
    queue(pg, {'err': {'code': 'not_granted', 'message': 'x'}}); ask(pg, 'Привіт', 1)
    assert 'не дозволено' in last_answer(pg).inner_text() and pg.is_hidden('#bChat')
    assert not errs, errs
    br.close()
    print('chat: passed')
