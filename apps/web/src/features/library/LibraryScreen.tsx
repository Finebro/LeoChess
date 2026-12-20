import type { Square } from '@sevenchess/board';
import { forAudience, type Line, type Section } from '@sevenchess/content';
import { moveNumberLabel, replayUcis, START_FEN } from '@sevenchess/core';
import { useEffect, useMemo, useState } from 'react';
import { activeProfile, audienceOf, useProfiles } from '../../app/profiles';
import { useContent, useProgress } from '../../app/services';
import { Board } from '../../components/Board';
import { t } from '../../i18n';
import { AnalysisBoard } from '../analysis/AnalysisBoard';
import { lineScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import { MiddlegameTrainer } from '../middlegame/MiddlegameTrainer';
import { hasMiddlegame } from '../middlegame/session';
import { StudySolver } from '../studies/StudySolver';
import { isStudy } from '../studies/solve';
import { LineTrainer } from '../train/LineTrainer';
import { trainable } from '../train/session';
import { useLibraryNav } from './nav';

/** Opening library: sections → lines → a line viewer. The kids profile sees 1.e4 only. */
export function LibraryScreen() {
  const lib = useContent((s) => s.library);
  const profile = useProfiles(activeProfile);
  const shown = useMemo(() => (lib ? forAudience(lib, audienceOf(profile)) : []), [lib, profile]);
  const { sectionId, lineId, mode, anPly, openSection, openLine, setMode } = useLibraryNav();
  const runs = useProgress((s) => s.snap?.stats.lines);
  const section = shown.find((s) => s.id === sectionId) ?? null;
  const line = section?.lines.find((l) => l.id === lineId) ?? null;

  if (!lib) return <p className="card">{t('app.loading')}</p>;
  if (line && section) {
    const back = () => openLine(null);
    if (mode === 'train' && trainable(line)) {
      const at = section.lines.indexOf(line);
      const next = section.lines.slice(at + 1).find(trainable) ?? null;
      return (
        <LineTrainer
          key={line.id}
          section={section}
          line={line}
          next={next}
          back={back}
          onView={() => setMode('view')}
          onNext={() => next && openLine(next.id, 'train')}
        />
      );
    }
    if (mode === 'train' && isStudy(line))
      return (
        <StudySolver key={line.id} section={section} line={line} back={back} onView={() => setMode('view')} />
      );
    if (mode === 'an')
      return (
        <AnalysisBoard
          key={`${line.id}#an`}
          section={section}
          line={line}
          startPly={anPly}
          back={() => setMode('view')}
        />
      );
    if (mode === 'mg' && line.mg && hasMiddlegame(line))
      return (
        <MiddlegameTrainer
          key={`${line.id}#mg`}
          section={section}
          line={{ ...line, mg: line.mg }}
          back={back}
          onView={() => setMode('view')}
        />
      );
    return (
      <LineViewer
        key={line.id}
        section={section}
        line={line}
        back={back}
        train={() => setMode('train')}
        middlegame={() => setMode('mg')}
        analyse={(ply) => setMode('an', ply)}
      />
    );
  }
  if (section)
    return (
      <section className="library">
        <button type="button" className="ghost back" onClick={() => openSection(null)}>
          ← {t('library.back')}
        </button>
        <h1>{section.name}</h1>
        <p className="muted">{section.eco}</p>
        <ul className="cards">
          {section.lines.map((l) => {
            const r = runs?.[l.id];
            return (
              <li key={l.id}>
                <button
                  type="button"
                  className={`card line-card${r ? (r.best === 0 ? ' clean' : ' trained') : ''}`}
                  onClick={() => openLine(l.id)}
                >
                  <b>
                    {r && <span aria-hidden="true">{r.best === 0 ? '⭐ ' : '✓ '}</span>}
                    {l.name}
                  </b>
                  <small>
                    {t('library.side', { side: t(l.side === 'w' ? 'play.white' : 'play.black') })} ·{' '}
                    {l.san.length} ½
                  </small>
                  {r && (
                    <small className="runs">
                      {r.best === 0
                        ? t('library.runsClean', { n: r.runs })
                        : t('library.runs', { n: r.runs, best: r.best })}
                    </small>
                  )}
                </button>
              </li>
            );
          })}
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
            <button type="button" className="card section-card" onClick={() => openSection(s.id)}>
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

function LineViewer({
  section,
  line,
  back,
  train,
  middlegame,
  analyse,
}: {
  section: Section;
  line: Line;
  back: () => void;
  train: () => void;
  middlegame: () => void;
  analyse: (ply: number) => void;
}) {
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
  useChatScene(
    useMemo(
      () => lineScene({ section, line, ply, fen: fens[ply] as string, mode: 'view' }),
      [section, line, ply, fens],
    ),
  );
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
        {trainable(line) && (
          <button type="button" className="primary wide" onClick={train}>
            🎯 {t('library.train')}
          </button>
        )}
        {isStudy(line) && (
          <button type="button" className="primary wide" onClick={train}>
            🧩 {t('library.solve')}
          </button>
        )}
        {hasMiddlegame(line) && (
          <button type="button" className="wide" onClick={middlegame}>
            ♟ {t('library.mg')}: {line.mg?.goal}
          </button>
        )}
        <button type="button" className="wide" onClick={() => analyse(ply)}>
          🔍 {t('library.analysis')}
        </button>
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
