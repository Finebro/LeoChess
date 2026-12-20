import type { Square } from '@sevenchess/board';
import { forAudience, type Line, type Section } from '@sevenchess/content';
import { moveNumberLabel, replayUcis, START_FEN } from '@sevenchess/core';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { activeProfile, audienceOf, useProfiles } from '../../app/profiles';
import { useContent } from '../../app/services';
import { Board } from '../../components/Board';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { useCoachSays } from '../adventure/coach';
import { AnalysisBoard } from '../analysis/AnalysisBoard';
import { lineScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import { MiddlegameTrainer } from '../middlegame/MiddlegameTrainer';
import { hasMiddlegame } from '../middlegame/session';
import { StudySolver } from '../studies/StudySolver';
import { isStudy } from '../studies/solve';
import { LineTrainer } from '../train/LineTrainer';
import { trainable } from '../train/session';
import { type LineMode, useLibraryNav } from './nav';

/** The library as the kids profile sees it (1.e4 only) or the full one; the open section and line. */
export function useShownLibrary(): { shown: Section[]; section: Section | null; line: Line | null } {
  const lib = useContent((s) => s.library);
  const profile = useProfiles(activeProfile);
  const shown = useMemo(() => (lib ? forAudience(lib, audienceOf(profile)) : []), [lib, profile]);
  const { sectionId, lineId } = useLibraryNav();
  const section = shown.find((s) => s.id === sectionId) ?? shown[0] ?? null;
  const line = section?.lines.find((l) => l.id === lineId) ?? section?.lines[0] ?? null;
  return { shown, section, line };
}

type ModeKey = Parameters<typeof t>[0];
/** The four things to do with a line, as tabs over the board: look, play it from memory, puzzles after it, explore. */
function ModeTabs({ line }: { line: Line }) {
  const { mode, setMode } = useLibraryNav();
  const study = isStudy(line);
  const tabs: { id: LineMode; label: ModeKey; about: ModeKey; off?: boolean }[] = [
    { id: 'view', label: study ? 'modes.solution' : 'modes.view', about: 'modes.view.about' },
    {
      id: 'train',
      label: study ? 'modes.solve' : 'modes.train',
      about: study ? 'modes.solve.about' : 'modes.train.about',
      off: !trainable(line) && !study,
    },
    { id: 'mg', label: 'modes.mg', about: 'modes.mg.about', off: !hasMiddlegame(line) },
    { id: 'an', label: 'modes.an', about: 'modes.an.about' },
  ];
  return (
    <div className="modes" role="tablist" aria-label={t('modes.label')}>
      {tabs.map((x) => (
        <button
          type="button"
          role="tab"
          key={x.id}
          aria-selected={mode === x.id}
          className={mode === x.id ? 'on' : ''}
          disabled={x.off}
          title={t(x.about)}
          onClick={() => setMode(x.id, x.id === 'an' ? useLibraryNav.getState().anPly : 0)}
        >
          {t(x.label)}
        </button>
      ))}
    </div>
  );
}

/**
 * A line of an adventure on the board: the tabs, then the board of the chosen mode. A line is always there —
 * the last one looked at, or the first one. The list of sections is beside it («Мої пригоди»).
 */
export function LinesBoard() {
  const lib = useContent((s) => s.library);
  const { section, line } = useShownLibrary();
  const { mode, anPly, openLine, setMode } = useLibraryNav();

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
  else stage = <LineViewer key={line.id} section={section} line={line} />;
  return (
    <div className={`lines-board mode-${mode}`}>
      <ModeTabs line={line} />
      {stage}
    </div>
  );
}

function LineViewer({ section, line }: { section: Section; line: Line }) {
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
  // «Досліджую» starts from the position on the board.
  useEffect(() => {
    useLibraryNav.setState({ anPly: ply });
  }, [ply]);
  const last = ply > 0 ? line.uci[ply - 1] : undefined;
  useChatScene(
    useMemo(
      () => lineScene({ section, line, ply, fen: fens[ply] as string, mode: 'view' }),
      [section, line, ply, fens],
    ),
  );
  // The comment to the last move goes to the coach beside the board; before the first move — the plan.
  useCoachSays(line.com[String(ply)] ?? (ply === 0 ? line.plan[line.side] || null : null));
  const offset = line.fen0
    ? Number(line.fen0.split(' ')[5] ?? 1) * 2 - (line.fen0.split(' ')[1] === 'w' ? 2 : 1)
    : 0;
  return (
    <section className="play viewer">
      <div className="board-col">
        <Board
          fen={fens[ply] as string}
          orientation={line.side}
          interactive={false}
          lastMove={last ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square] : null}
        />
      </div>
      <div className="side-col">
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
        <div className="row nav">
          <button type="button" onClick={() => go(ply - 1)} aria-label={t('library.prev')}>
            <Icon name="chev-l" />
          </button>
          <button type="button" onClick={() => go(0)}>
            <Icon name="restart" />
            {t('library.again')}
          </button>
          <button type="button" className="primary" onClick={() => go(ply + 1)}>
            {t('library.next')}
            <Icon name="chev-r" />
          </button>
        </div>
      </div>
    </section>
  );
}
