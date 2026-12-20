import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { type Inline, markdownBlocks, quickQuestions } from './context';
import { useChat, useScene, type ViewItem } from './store';

/** Moves in Claude's text («12…Nf6», «Bxf7+», «O-O») are drawn bold; a bare square like «e4» is left as it is. */
const MOVE =
  /(\d{1,3}(?:\.{3}|…|\.)\s?)?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8]=[QRBN]|[a-h][1-8])([+#]?[!?]{0,2})/g;

function Runs({ part }: { part: Inline }) {
  if (part.code) return <code>{part.text}</code>;
  if (part.bold) return <b>{part.text}</b>;
  const out: React.ReactNode[] = [];
  let at = 0;
  for (let m = MOVE.exec(part.text); m; m = MOVE.exec(part.text)) {
    const bare = !m[1] && /^[a-h][1-8]$/.test(m[2] as string);
    const before = part.text[m.index - 1];
    if (bare || (before && /[\w/]/.test(before))) continue;
    if (m.index > at) out.push(part.text.slice(at, m.index));
    out.push(
      <b className="vm" key={m.index}>
        {m[0]}
      </b>,
    );
    at = m.index + m[0].length;
  }
  if (at < part.text.length) out.push(part.text.slice(at));
  return <>{out}</>;
}

function Answer({ text }: { text: string }) {
  return (
    <>
      {markdownBlocks(text).map((b, i) =>
        b.kind === 'p' ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks of one fixed text
          <p key={i}>
            {b.parts.map((p, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: runs of one fixed text
              <Runs key={j} part={p} />
            ))}
          </p>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks of one fixed text
          <ul key={i}>
            {b.items.map((item, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: items of one fixed text
              <li key={j}>
                {item.map((p, k) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: runs of one fixed text
                  <Runs key={k} part={p} />
                ))}
              </li>
            ))}
          </ul>
        ),
      )}
    </>
  );
}

function Message({ m, index }: { m: ViewItem; index: number }) {
  const retry = useChat((s) => s.retry);
  if (m.role === 'user')
    return (
      <div className="cm u">
        {m.pos && <small>{m.pos}</small>}
        <div className="cb">{m.text}</div>
      </div>
    );
  return (
    <div className={`cm a${m.err ? ' err' : ''}`} data-testid="chat-answer">
      <div className="cb">
        {m.text ? (
          <Answer text={m.text} />
        ) : m.pending ? (
          <small className="muted">{t('chat.thinking')}</small>
        ) : null}
        {m.err && <p>{t(m.err)}</p>}
        {m.retry && (
          <button type="button" className="ghost" onClick={() => retry(index - 1)}>
            {t('chat.retry')}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * «Ask Claude»: a button that appears only inside Claude, and a panel with the conversation. Claude sees the
 * position on screen (the scene every board screen publishes) with Stockfish's score.
 */
export function ChatPanel({ hidden }: { hidden?: boolean }) {
  const { ready, open, busy, view, setOpen, send, stop, clear } = useChat();
  const scene = useScene((s) => s.scene);
  const [q, setQ] = useState('');
  const [arm, setArm] = useState(false);
  const log = useRef<HTMLDivElement>(null);

  // Keep the newest message in view while it is being written.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on every change of the conversation
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [view, open]);

  useEffect(() => {
    if (!arm) return;
    const id = window.setTimeout(() => setArm(false), 2500);
    return () => window.clearTimeout(id);
  }, [arm]);

  if (!ready || hidden) return null;
  if (!open)
    return (
      <button type="button" className="chat-fab primary" onClick={() => setOpen(true)}>
        <Icon name="chat" />
        {t('chat.ask')}
      </button>
    );

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return stop();
    if (!q.trim()) return;
    void send(q);
    setQ('');
  };

  return (
    <aside className="chat-panel" aria-label={t('chat.title')}>
      <header className="row chat-head">
        <b>{t('chat.title')}</b>
        <button
          type="button"
          className={`ghost${arm ? ' arm' : ''}`}
          onClick={() => {
            if (!view.length) return;
            if (!arm) return setArm(true);
            setArm(false);
            clear();
          }}
          title={arm ? t('chat.clearAgain') : t('chat.new')}
        >
          {arm ? (
            t('chat.clearAgain')
          ) : (
            <>
              <Icon name="trash" />
              {t('chat.new')}
            </>
          )}
        </button>
        <button type="button" className="ghost" onClick={() => setOpen(false)} aria-label={t('chat.close')}>
          <Icon name="x" />
        </button>
      </header>
      <p className="chat-sees muted small" data-testid="chat-sees">
        {t('chat.sees')}: <b>{scene?.label ?? t('chat.noBoard')}</b>
      </p>
      <div className="chat-log" ref={log}>
        <div className="cm a">
          <div className="cb">
            <Answer text={t('chat.hello')} />
          </div>
        </div>
        {view.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the conversation only grows or is cleared
          <Message key={i} m={m} index={i} />
        ))}
      </div>
      <div className="row chat-quick">
        {quickQuestions(scene).map((k) => (
          <button type="button" key={k} disabled={busy} onClick={() => void send(t(k))}>
            {t(k)}
          </button>
        ))}
      </div>
      <form className="chat-form" onSubmit={submit}>
        <textarea
          id="chat-input"
          rows={1}
          value={q}
          placeholder={busy ? t('chat.answering') : t('chat.placeholder')}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
          }}
        />
        <button type="submit" className="primary" aria-label={busy ? t('chat.stop') : t('chat.send')}>
          <Icon name={busy ? 'stop' : 'send'} />
        </button>
      </form>
    </aside>
  );
}
