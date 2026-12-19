import type { Square } from '@sevenchess/board';
import { forAudience, type Line, type Section } from '@sevenchess/content';
import { moveNumberLabel, replayUcis, START_FEN } from '@sevenchess/core';
import { useEffect, useMemo, useState } from 'react';
import { activeProfile, audienceOf, useProfiles } from '../../app/profiles';
import { useContent } from '../../app/services';
import { Board } from '../../components/Board';
import { t } from '../../i18n';

/** Opening library: sections → lines → a line viewer. The kids profile sees 1.e4 only. */
export function LibraryScreen() {
  const lib = useContent((s) => s.library);
  const profile = useProfiles(activeProfile);
  const shown = useMemo(() => (lib ? forAudience(lib, audienceOf(profile)) : []), [lib, profile]);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [lineId, setLineId] = useState<string | null>(null);
  const section = shown.find((s) => s.id === sectionId) ?? null;
  const line = section?.lines.find((l) => l.id === lineId) ?? null;

  if (!lib) return <p className="card">{t('app.loading')}</p>;
  if (line && section)
    return <LineViewer key={line.id} section={section} line={line} back={() => setLineId(null)} />;
  if (section)
    return (
      <section className="library">
        <button type="button" className="ghost back" onClick={() => setSectionId(null)}>
          ← {t('library.back')}
        </button>
        <h1>{section.name}</h1>
        <p className="muted">{section.eco}</p>
        <ul className="cards">
          {section.lines.map((l) => (
            <li key={l.id}>
              <button type="button" className="card line-card" onClick={() => setLineId(l.id)}>
                <b>{l.name}</b>
                <small>
                  {t('library.side', { side: t(l.side === 'w' ? 'play.white' : 'play.black') })} ·{' '}
                  {l.san.length} ½
                </small>
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <section className="library">
      <h1>{t('library.title')}</h1>
      {profile.kind === 'kid' && <p className="muted">{t('library.kids')}</p>}
      <ul className="cards">
        {shown.map((s) => (
          <li key={s.id}>
            <button type="button" className="card section-card" onClick={() => setSectionId(s.id)}>
              <b>{s.name}</b>
              <small>
                {s.eco} · {t('library.lines', { n: s.lines.length })}
              </small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LineViewer({ section, line, back }: { section: Section; line: Line; back: () => void }) {
  const fens = useMemo(() => replayUcis(line.fen0 ?? START_FEN, line.uci), [line]);
  const [ply, setPly] = useState(0);
  const go = (p: number) => setPly(Math.max(0, Math.min(line.uci.length, p)));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setPly((p) => Math.min(line.uci.length, p + 1));
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(0, p - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [line]);
  const last = ply > 0 ? line.uci[ply - 1] : undefined;
  const comment = line.com[String(ply)];
  const offset = line.fen0
    ? Number(line.fen0.split(' ')[5] ?? 1) * 2 - (line.fen0.split(' ')[1] === 'w' ? 2 : 1)
    : 0;
  return (
    <section className="play">
      <div className="board-col">
        <Board
          fen={fens[ply] as string}
          orientation={line.side}
          interactive={false}
          lastMove={last ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square] : null}
        />
        <div className="row nav">
          <button type="button" onClick={() => go(0)} aria-label={t('library.start')}>
            ⏮
          </button>
          <button type="button" onClick={() => go(ply - 1)} aria-label={t('library.prev')}>
            ◀
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => go(ply + 1)}
            aria-label={t('library.next')}
          >
            ▶
          </button>
        </div>
      </div>
      <div className="side-col">
        <button type="button" className="ghost back" onClick={back}>
          ← {section.name}
        </button>
        <h1>{line.name}</h1>
        <div className="card comment" aria-live="polite">
          {comment ?? (ply === 0 ? line.plan[line.side] : '…')}
        </div>
        <ol className="moves inline">
          {line.san.map((san, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a ply is its index; the list never reorders
            <li key={i}>
              <button type="button" className={i + 1 === ply ? 'mv on' : 'mv'} onClick={() => go(i + 1)}>
                {(i + offset) % 2 === 0 || i === 0 ? `${moveNumberLabel(i + offset)} ` : ''}
                {san}
              </button>
            </li>
          ))}
        </ol>
        <details className="card">
          <summary>{t('library.plan')}</summary>
          <p>{line.plan[line.side]}</p>
        </details>
      </div>
    </section>
  );
}
