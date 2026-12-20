import type { Square } from '@sevenchess/board';
import { forAudience, type Line, type Section } from '@sevenchess/content';
import { moveNumberLabel, replayUcis, START_FEN } from '@sevenchess/core';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { activeProfile, audienceOf, useProfiles } from '../../app/profiles';
import { useContent, useProgress } from '../../app/services';
import { Board } from '../../components/Board';
import { Icon } from '../../components/Icon';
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

/**
 * «Дебюти»: a line is always on the board — the last one looked at, or the first one. The list of sections and
 * lines sits beside it (under it on a phone, with a bar to step between lines). The kids profile sees 1.e4 only.
 */
export function LibraryScreen() {
  const lib = useContent((s) => s.library);
  const profile = useProfiles(activeProfile);
  const shown = useMemo(() => (lib ? forAudience(lib, audienceOf(profile)) : []), [lib, profile]);
  const { sectionId, lineId, mode, anPly, openLine, setMode } = useLibraryNav();
  const section = shown.find((s) => s.id === sectionId) ?? shown[0] ?? null;
  const line = section?.lines.find((l) => l.id === lineId) ?? section?.lines[0] ?? null;

  if (!lib) return <p className="card">{t('app.loading')}</p>;
  if (!section || !line) return null;
  const toView = () => setMode('view');
  let stage: ReactNode;
  if (mode === 'train' && trainable(line)) {
    const at = section.lines.indexOf(line);
    const next = section.lines.slice(at + 1).find(trainable) ?? null;
    stage = (
      <LineTrainer
        key={line.id}
        section={section}
        line={line}
        next={next}
        back={toView}
        onView={toView}
        onNext={() => next && openLine(next.id, 'train')}
      />
    );
  } else if (mode === 'train' && isStudy(line))
    stage = <StudySolver key={line.id} section={section} line={line} back={toView} onView={toView} />;
  else if (mode === 'an')
    stage = (
      <AnalysisBoard key={`${line.id}#an`} section={section} line={line} startPly={anPly} back={toView} />
    );
  else if (mode === 'mg' && line.mg && hasMiddlegame(line))
    stage = (
      <MiddlegameTrainer
        key={`${line.id}#mg`}
        section={section}
        line={{ ...line, mg: line.mg }}
        back={toView}
        onView={toView}
      />
    );
  else
    stage = (
      <LineViewer
        key={line.id}
        section={section}
        line={line}
        train={() => setMode('train')}
        middlegame={() => setMode('mg')}
        analyse={(ply) => setMode('an', ply)}
      />
    );
  return (
    <section className="libwrap">
      <LineBar shown={shown} section={section} line={line} />
      <div className="lib-stage">{stage}</div>
      <LinePicker shown={shown} section={section} line={line} kids={profile.kind === 'kid'} />
    </section>
  );
}

const flat = (shown: Section[]) => shown.flatMap((s) => s.lines.map((l) => ({ s, l })));

/** Phone: the current line with arrows to the previous and next one; the name jumps to the list. */
function LineBar({ shown, section, line }: { shown: Section[]; section: Section; line: Line }) {
  const all = flat(shown);
  const at = all.findIndex((x) => x.l.id === line.id);
  const step = (d: number) => {
    const x = all[at + d];
    if (!x) return;
    useLibraryNav.setState({ sectionId: x.s.id, lineId: x.l.id, mode: 'view' });
  };
  return (
    <div className="lib-bar">
      <button type="button" onClick={() => step(-1)} disabled={at <= 0} aria-label={t('library.prevLine')}>
        <Icon name="chev-l" />
      </button>
      <button
        type="button"
        className="lib-bar-name"
        aria-label={t('library.all')}
        onClick={() => document.getElementById('lib-picker')?.scrollIntoView({ behavior: 'smooth' })}
      >
        <span className="lb-ic">
          <Icon name="book" />
        </span>
        <span className="lb-t">
          <small>{section.name}</small>
          <b>{line.name}</b>
        </span>
        <Icon name="chev-d" className="lb-more" />
      </button>
      <button
        type="button"
        onClick={() => step(1)}
        disabled={at >= all.length - 1}
        aria-label={t('library.nextLine')}
      >
        <Icon name="chev-r" />
      </button>
    </div>
  );
}

/** Sections and their lines; the open section is the one on the board. One tap puts a line on the board. */
function LinePicker({
  shown,
  section,
  line,
  kids,
}: {
  shown: Section[];
  section: Section;
  line: Line;
  kids: boolean;
}) {
  const runs = useProgress((s) => s.snap?.stats.lines);
  return (
    <aside className="lib-side" id="lib-picker">
      <h2>{t('library.title')}</h2>
      {kids && <p className="muted small">{t('library.kids')}</p>}
      <ul className="lib-secs">
        {shown.map((s) => {
          const open = s.id === section.id;
          const done = s.lines.filter((l) => runs?.[l.id]).length;
          return (
            <li key={s.id}>
              <button
                type="button"
                className={s.id === section.id ? 'lib-sec on' : 'lib-sec'}
                aria-expanded={open}
                onClick={() => {
                  if (s.id !== section.id) useLibraryNav.getState().openSection(s.id);
                }}
              >
                <b>{s.name}</b>
                <small>
                  {done}/{s.lines.length}
                </small>
              </button>
              {open && (
                <ul className="lib-lines">
                  {s.lines.map((l) => {
                    const r = runs?.[l.id];
                    return (
                      <li key={l.id}>
                        <button
                          type="button"
                          className={`lib-line${l.id === line.id ? ' on' : ''}${r ? (r.best === 0 ? ' clean' : ' trained') : ''}`}
                          aria-current={l.id === line.id ? 'true' : undefined}
                          onClick={() => useLibraryNav.getState().openLine(l.id)}
                        >
                          <span className={`dot ${l.side}`} aria-hidden="true" />
                          <span className="lib-line-tx">
                            {l.name}
                            {r && (
                              <small className="runs">
                                {r.best === 0
                                  ? t('library.runsClean', { n: r.runs })
                                  : t('library.runs', { n: r.runs, best: r.best })}
                              </small>
                            )}
                          </span>
                          {r && (
                            <Icon
                              name={r.best === 0 ? 'star' : 'check'}
                              className={r.best === 0 ? 'mark gold' : 'mark'}
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

function LineViewer({
  section,
  line,
  train,
  middlegame,
  analyse,
}: {
  section: Section;
  line: Line;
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
            <Icon name="first" />
          </button>
          <button type="button" onClick={() => go(ply - 1)} aria-label={t('library.prev')}>
            <Icon name="prev" />
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => go(ply + 1)}
            aria-label={t('library.next')}
          >
            <Icon name="next" />
          </button>
        </div>
      </div>
      <div className="side-col">
        <h1>{line.name}</h1>
        {trainable(line) && (
          <button type="button" className="primary wide" onClick={train}>
            <Icon name="target" />
            {t('library.train')}
          </button>
        )}
        {isStudy(line) && (
          <button type="button" className="primary wide" onClick={train}>
            <Icon name="puzzle" />
            {t('library.solve')}
          </button>
        )}
        {hasMiddlegame(line) && (
          <button type="button" className="wide" onClick={middlegame}>
            <Icon name="puzzle" />
            {t('library.mg')}: {line.mg?.goal}
          </button>
        )}
        <button type="button" className="wide" onClick={() => analyse(ply)}>
          <Icon name="search" />
          {t('library.analysis')}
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
