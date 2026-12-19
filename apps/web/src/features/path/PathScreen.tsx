import { allLines, findLine, KIDS_PATH, type Library } from '@sevenchess/content';
import type { TaskSpec } from '@sevenchess/core';
import { LEVELS } from '@sevenchess/engine';
import type { NodeStatus } from '@sevenchess/progress';
import { useContent, useProgress } from '../../app/services';
import { t } from '../../i18n';
import { useCoords } from '../coords/game';
import { useDrills } from '../drills/drills';
import { useLibraryNav } from '../library/nav';
import { usePuzzles } from '../puzzles/store';

/** Opens puzzles of the task's theme, the easiest first, and loads the first one. */
function solvePuzzles(task: TaskSpec) {
  const z = usePuzzles.getState();
  z.setPrefs({
    difficulty: 'easiest',
    theme: typeof task.params.theme === 'string' ? task.params.theme : '',
  });
  useDrills.getState().open('puzzles');
  location.hash = 'drills';
  void z.next();
}

/** Opens «Знайди поле» in the mode the task asks for. */
function playCoords(task: TaskSpec) {
  useCoords.getState().setPrefs({ mode: task.params.mode === 'time' ? 'time' : 'calm' });
  useDrills.getState().open('coords');
  location.hash = 'drills';
}

/** Lines a task asks to train that are not trained well enough yet (or all of them, if none is left). */
function linesOf(task: TaskSpec, stats: Record<string, { best: number }> | undefined): string[] {
  const p = task.params;
  const max = typeof p.maxMistakes === 'number' ? p.maxMistakes : Number.POSITIVE_INFINITY;
  const ids =
    task.type === 'line' ? [p.lineId as string] : task.type === 'lines' ? (p.lineIds as string[]) : [];
  const open = ids.filter((id) => !((stats?.[id]?.best ?? Number.POSITIVE_INFINITY) <= max));
  return open.length ? open : ids;
}

/** Opens a line's training (or its middlegame) in the library tab. */
function trainLine(lib: Library, lineId: string, mode: 'train' | 'mg' = 'train') {
  if (useLibraryNav.getState().reveal(lib, lineId, mode)) location.hash = 'library';
}

/** What to do for a node, in words a child understands. */
function howTo(task: TaskSpec, lib: Library | null): string {
  const name = (id: unknown) =>
    (lib && allLines(lib).find((r) => r.line.id === id)?.line.name) ?? String(id ?? '');
  const p = task.params;
  switch (task.type) {
    case 'line':
      return t('path.howto.line', { name: name(p.lineId) });
    case 'lines':
      return t('path.howto.lines', { names: (p.lineIds as string[]).map(name).join(', ') });
    case 'middlegame': {
      const l = lib && allLines(lib).find((r) => r.line.id === p.lineId)?.line;
      return t('path.howto.middlegame', { name: name(p.lineId), goal: l?.mg?.goal ?? '' });
    }
    case 'coords':
      return t('path.howto.coords', {
        what: t(p.mode === 'time' ? 'path.howto.coordsTime' : 'path.howto.coordsCalm', {
          n: Number(p.minScore ?? 0),
        }),
      });
    case 'puzzles':
      return p.theme
        ? t('path.howto.puzzles', { n: Number(p.count ?? 1), theme: t(`theme.${p.theme}`) })
        : t('path.howto.puzzlesAny', { n: Number(p.count ?? 1) });
    case 'game':
      return t('path.howto.game', { level: t(LEVELS[(p.minLevel as 1) ?? 1]?.name ?? '') });
    default:
      return t('path.howto.other');
  }
}

export function PathScreen() {
  const snap = useProgress((s) => s.snap);
  const lib = useContent((s) => s.library);
  const path = snap?.path;
  if (!path) return <p className="card">{t('path.howto.other')}</p>;
  let i = 0;
  const islands: { title: string; nodes: (NodeStatus & { index: number })[] }[] = [];
  for (const n of path.nodes) {
    const id = n.node.id;
    // Islands are not in the status; group by the path definition order (nodes are flat there).
    const island = islands.at(-1);
    const islandTitle = islandOf(id);
    if (!island || island.title !== islandTitle) islands.push({ title: islandTitle, nodes: [] });
    (islands.at(-1) as (typeof islands)[number]).nodes.push({ ...n, index: i++ });
  }
  return (
    <section className="path">
      <header className="path-head">
        <h1>{t('path.title')}</h1>
        <p>{t('path.done', { done: path.done, total: path.nodes.length })}</p>
        <div
          className="meter"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={path.nodes.length}
          aria-valuenow={path.done}
        >
          <i style={{ transform: `scaleX(${path.done / Math.max(1, path.nodes.length)})` }} />
        </div>
      </header>
      {path.current === -1 && <p className="card done">{t('path.all')}</p>}
      {islands.map((isl, k) => (
        <div className={`island i${k % 4}`} key={isl.title}>
          <h2>{t(isl.title)}</h2>
          <ol className="nodes">
            {isl.nodes.map((n) => (
              <li
                key={n.node.id}
                className={`node ${n.state}${n.node.chest ? ' chest' : ''}`}
                style={{ ['--k' as string]: n.index % 5 }}
              >
                <span className="bubble" aria-hidden="true">
                  {n.state === 'done' ? '✓' : n.node.chest ? '🎁' : n.state === 'locked' ? '🔒' : '★'}
                </span>
                <div className="node-text">
                  <b>{t(n.node.title)}</b>
                  {n.state === 'current' && (
                    <>
                      <small>{howTo(n.node.task, lib)}</small>
                      <small className="progress">
                        {t('path.progress', { done: n.progress.done, total: n.progress.total })}
                      </small>
                      {n.node.task.type === 'puzzles' && (
                        <button
                          type="button"
                          className="primary node-go"
                          onClick={() => solvePuzzles(n.node.task)}
                        >
                          🧩 {t('path.puzzles')}
                        </button>
                      )}
                      {lib && n.node.task.type === 'middlegame' && (
                        <button
                          type="button"
                          className="primary node-go"
                          onClick={() => trainLine(lib, n.node.task.params.lineId as string, 'mg')}
                        >
                          ♟{' '}
                          {t('path.middlegame', { name: lineName(lib, n.node.task.params.lineId as string) })}
                        </button>
                      )}
                      {n.node.task.type === 'coords' && (
                        <button
                          type="button"
                          className="primary node-go"
                          onClick={() => playCoords(n.node.task)}
                        >
                          🎯 {t('path.coords')}
                        </button>
                      )}
                      {lib &&
                        linesOf(n.node.task, snap?.stats.lines)
                          .slice(0, 1)
                          .map((id) => (
                            <button
                              type="button"
                              key={id}
                              className="primary node-go"
                              onClick={() => trainLine(lib, id)}
                            >
                              🎯 {t('path.train', { name: lineName(lib, id) })}
                            </button>
                          ))}
                    </>
                  )}
                  {n.state === 'locked' && <small>{t('path.locked')}</small>}
                </div>
                <span className="reward">💎 {n.node.reward.crystals}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}

const ISLAND_OF = new Map(
  KIDS_PATH.islands.flatMap((isl) => isl.nodes.map((n) => [n.id, isl.title] as const)),
);
const islandOf = (nodeId: string) => ISLAND_OF.get(nodeId) ?? '';
const lineName = (lib: Library, id: string) => findLine(lib, id)?.line.name ?? id;
