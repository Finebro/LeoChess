"""Chat with Claude, with the Anthropic API mocked (no key, no network): key setup, the request the page sends
(model, server-side fallbacks, effort, caching, the position block with a «secret» while the pupil is solving),
streamed answer with figurine moves, history passed back whole, refusal, wrong key, no internet and retry,
saved conversation, «Нова розмова», mobile widths and the side panel on a wide screen."""
import json
from playwright.sync_api import sync_playwright
from conftest_helpers import OUT, open_page, pick, tap

API = 'https://api.anthropic.com/v1/messages**'
CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS'}
reqs, queue = [], []                       # requests the page sent; what the mocked API answers next


def sse(text, stop='end_turn', sig='SIG'):
    ev = [('message_start', {'type': 'message_start', 'message': {'id': 'msg_1', 'type': 'message', 'role': 'assistant', 'model': 'claude-opus-5-5',
           'content': [], 'stop_reason': None, 'stop_sequence': None, 'usage': {'input_tokens': 900, 'output_tokens': 1}}}),
          ('content_block_start', {'type': 'content_block_start', 'index': 0, 'content_block': {'type': 'thinking', 'thinking': '', 'signature': ''}}),
          ('content_block_delta', {'type': 'content_block_delta', 'index': 0, 'delta': {'type': 'signature_delta', 'signature': sig}}),
          ('content_block_stop', {'type': 'content_block_stop', 'index': 0})]
    if text:
        ev.append(('content_block_start', {'type': 'content_block_start', 'index': 1, 'content_block': {'type': 'text', 'text': ''}}))
        for i in range(0, len(text), 12):
            ev.append(('content_block_delta', {'type': 'content_block_delta', 'index': 1, 'delta': {'type': 'text_delta', 'text': text[i:i + 12]}}))
        ev.append(('content_block_stop', {'type': 'content_block_stop', 'index': 1}))
    ev += [('message_delta', {'type': 'message_delta', 'delta': {'stop_reason': stop, 'stop_sequence': None}, 'usage': {'output_tokens': 40}}),
           ('message_stop', {'type': 'message_stop'})]
    return ''.join(f'event: {e}\ndata: {json.dumps(d, ensure_ascii=False)}\n\n' for e, d in ev)


def api(route):
    if route.request.method == 'OPTIONS': return route.fulfill(status=204, headers=CORS)
    reqs.append({'body': json.loads(route.request.post_data), 'headers': route.request.headers})
    item = queue.pop(0) if queue else ('ok', 'Добре!')
    if item[0] == 'offline': return route.abort()
    if item[0] == 'auth':
        return route.fulfill(status=401, content_type='application/json', headers=CORS,
                             body=json.dumps({'type': 'error', 'error': {'type': 'authentication_error', 'message': 'invalid x-api-key'}}))
    stop = 'refusal' if item[0] == 'refusal' else 'end_turn'
    route.fulfill(status=200, content_type='text/event-stream', headers=CORS, body=sse(item[1], stop, item[2] if len(item) > 2 else 'SIG'))


def ask(pg, q, n_answers):
    pg.fill('#chIn', q); pg.press('#chIn', 'Enter')
    pg.wait_for_function(f"!Chat.busy() && document.querySelectorAll('#chLog .cm.a').length === {n_answers + 1}", timeout=30000)


def last_answer(pg): return pg.locator('#chLog .cm.a').last


with sync_playwright() as p:
    br, pg, errs = open_page(p)
    pg.route(API, api)
    pg.evaluate('localStorage.clear()'); pg.reload()
    assert pg.evaluate('!window.AnthropicSDK'), 'the SDK must start only when the chat is used'

    # 1. no key yet: the sheet explains how to get one; a wrong-looking key is refused
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chSetup', state='visible')
    assert pg.is_hidden('#chForm') and 'console.anthropic.com' in pg.inner_text('#chSetup')
    pg.fill('#chKey', 'hello'); pg.click('#chKeySave'); assert 'sk-ant-' in pg.inner_text('#chKeyMsg')
    pg.fill('#chKey', 'sk-ant-test-key-0001'); pg.click('#chKeySave')
    pg.wait_for_selector('#chForm', state='visible'); assert 'Привіт' in pg.inner_text('#chLog')
    assert pg.evaluate("JSON.parse(localStorage.getItem('openingTrainerChat')).key") == 'sk-ant-test-key-0001'
    pg.click('#chat [data-close="chat"]'); pg.wait_for_timeout(350)

    # 2. a line in «Перегляд», a few moves in: the request and the streamed answer
    pick(pg, 0, 0); pg.click('#bNext'); pg.click('#bNext'); pg.click('#bNext')
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible')
    assert pg.locator('#chPos .thumb .pc').count() > 20 and 'Claude бачить' in pg.inner_text('#chPos')
    assert pg.locator('#chQuick button').count() == 3
    queue[:] = [('ok', 'Хід **Nf3** розвиває коня й нападає на e5. Після 2…Nc6 білі грають 3.Bb5.', 'SIG-ONE')]
    ask(pg, 'Навіщо цей хід?', 1)
    r = reqs[-1]; b, h = r['body'], r['headers']
    assert b['model'] == 'claude-opus-5-5' and b['fallbacks'] == 'default' and b['stream'] is True, b
    assert b['output_config'] == {'effort': 'medium'} and b['cache_control'] == {'type': 'ephemeral'} and 'thinking' not in b, b
    assert 'server-side-fallback-2026-07-01' in h.get('anthropic-beta', ''), h
    assert 'sk-ant-test-key-0001' in (h.get('x-api-key', '') + h.get('authorization', '')) and h.get('anthropic-dangerous-direct-browser-access') == 'true', h
    assert 'шаховий тренер' in b['system'] and len(b['messages']) == 1
    ctx, q = [c['text'] for c in b['messages'][0]['content']]
    fen = pg.evaluate('lineFens(line())[S.ply]')
    assert q == 'Навіщо цей хід?' and 'FEN: ' + fen in ctx and 'Можливі ходи:' in ctx and 'Ходи: 1. ' in ctx, ctx
    assert 'Перегляд лінії' in ctx and 'Секрет' not in ctx, ctx
    assert 'Оцінка Stockfish' in ctx, 'the engine score should be ready within 2.5 s: ' + ctx
    a = last_answer(pg)
    assert 'розвиває коня' in a.inner_text() and a.locator('.fig').count() >= 3 and a.locator('b.vm').count() >= 3
    assert pg.locator('#chLog .cm.u small').first.inner_text().startswith(pg.evaluate('line().name'))

    # 3. «Тренування»: the expected move goes in as a secret; the whole first answer (thinking too) goes back
    pg.click('#chat [data-close="chat"]'); pg.wait_for_timeout(350)
    pg.click('#mode button[data-m="train"]'); pg.wait_for_function('S.mode === "train" && !S.busy')
    pg.wait_for_timeout(1200)
    exp = pg.evaluate('line().san[S.ply]')
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible')
    assert 'Дай підказку' in pg.inner_text('#chQuick')
    queue[:] = [('ok', 'Подивись, яка фігура ще не розвинута.')]
    pg.click('#chQuick button >> nth=0')
    pg.wait_for_function("!Chat.busy() && document.querySelectorAll('#chLog .cm.a').length === 3", timeout=30000)
    m = reqs[-1]['body']['messages']
    assert [x['role'] for x in m] == ['user', 'assistant', 'user'], m
    assert m[1]['content'][0] == {'type': 'thinking', 'thinking': '', 'signature': 'SIG-ONE'} and m[1]['content'][1]['type'] == 'text', m[1]
    ctx2 = m[2]['content'][0]['text']
    assert 'Тренування' in ctx2 and f'Секрет (не розкривай одразу): правильний хід зараз — {exp}' in ctx2, ctx2
    assert m[2]['content'][1]['text'] == 'Дай підказку'

    # 4. a refusal: a kind message, the question is not kept in the history
    queue[:] = [('refusal', '')]; ask(pg, 'Щось дивне', 3)
    assert 'не можу відповісти' in last_answer(pg).inner_text() and len(pg.evaluate('Chat.state().hist')) == 4

    # 5. no internet: a clear message and «Спитати ще раз», which then works
    queue[:] = [('offline',)] * 3 + [('ok', 'Тепер працює.')]
    ask(pg, 'Ти тут?', 4)
    t = last_answer(pg).inner_text(); assert 'зв\'язатися' in t or 'інтернет' in t, t
    pg.click('#chLog [data-retry]')
    pg.wait_for_function("!Chat.busy() && document.querySelector('#chLog .cm.a:last-child') && document.querySelector('#chLog .cm.a:last-child').textContent.includes('Тепер працює')", timeout=30000)
    hist = pg.evaluate('Chat.state().hist'); assert len(hist) == 6 and [x['role'] for x in hist][-2:] == ['user', 'assistant']
    assert pg.locator('#chLog .cm.err').count() == 1                           # the refusal stays, the failed try is gone

    # 6. wrong key: the key settings open with an explanation
    queue[:] = [('auth',)]; pg.fill('#chIn', 'Привіт'); pg.press('#chIn', 'Enter')
    pg.wait_for_selector('#chSetup', state='visible', timeout=30000); pg.wait_for_function('!Chat.busy()')
    assert pg.evaluate('Chat.state().view.slice(-1)[0].err').startswith('Ключ API не підходить')
    pg.click('#chBack'); pg.wait_for_selector('#chForm', state='visible')

    # 7. the conversation survives a reload; «Нова розмова» (two taps) clears it
    n = pg.locator('#chLog .cm').count(); pg.reload(); pg.route(API, api)
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible')
    assert pg.locator('#chLog .cm').count() == n
    pg.click('#chNew'); assert pg.locator('#chLog .cm').count() == n
    pg.click('#chNew'); assert pg.locator('#chLog .cm').count() == 1 and pg.evaluate('Chat.state().hist.length') == 0
    pg.screenshot(path=f'{OUT}/chat_390.png')

    # 8. the phone layout fits from 320 px; studies and puzzles-in-progress are described too
    for w in (320, 390):
        pg.set_viewport_size({'width': w, 'height': 760}); pg.wait_for_timeout(200)
        assert pg.evaluate('document.documentElement.scrollWidth') <= w
        assert pg.evaluate("document.querySelector('#chat .sheet-panel').scrollWidth <= document.querySelector('#chat .sheet-panel').clientWidth")
    pg.click('#chat [data-close="chat"]'); pg.wait_for_timeout(350)
    sec = pg.evaluate("DATA.findIndex(o => o.id === 'studies')"); pick(pg, sec, 0)
    R = pg.evaluate('Chat.where()'); assert R['label'].startswith('Етюд №') and R['solving'] and R['secret'] == pg.evaluate('line().san[0]'), R
    assert 'Етюд №' in pg.evaluate('Chat.context()')

    # 9. a wide screen: the chat is a side panel, the board stays usable while it is open
    pg.set_viewport_size({'width': 1280, 'height': 820}); pick(pg, 0, 0); pg.click('#mode button[data-m="view"]')
    pg.click('#bChat'); pg.wait_for_selector('#chat.open #chForm', state='visible'); pg.wait_for_timeout(350)
    assert not pg.evaluate("document.body.classList.contains('lock')")
    box = pg.locator('#chat .sheet-panel').bounding_box(); assert box['x'] > 1280 - 420 and box['width'] <= 392, box
    pg.click('#bNext'); assert pg.evaluate('S.ply') == 1 and pg.evaluate('Chat.isOpen()')
    pg.wait_for_function("document.querySelector('#chPos small:last-child').textContent.includes('після 1.')")
    pg.screenshot(path=f'{OUT}/chat_1280.png')
    assert not errs, errs
    br.close()
    print('chat: passed')
