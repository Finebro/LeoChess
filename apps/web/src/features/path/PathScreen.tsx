import { allLines, KIDS_PATH, type Library } from '@sevenchess/content';
import type { TaskSpec } from '@sevenchess/core';
import { LEVELS } from '@sevenchess/engine';
import type { NodeStatus } from '@sevenchess/progress';
import { useContent, useProgress } from '../../app/services';
import { t } from '../../i18n';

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
    case 'coords':
      return t('path.howto.coords');
    case 'puzzles':
      return t('path.howto.puzzles');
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
