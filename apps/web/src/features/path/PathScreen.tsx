import { allLines, findLine, KIDS_PATH, type Library } from '@sevenchess/content';
import type { TaskSpec } from '@sevenchess/core';
import { type BotLevel, LEVELS } from '@sevenchess/engine';
import type { NodeStatus } from '@sevenchess/progress';
import { useEffect, useRef, useState } from 'react';
import { useContent, useProgress } from '../../app/services';
import { Icon, type IconName } from '../../components/Icon';
import { t } from '../../i18n';
import { useCoords } from '../coords/game';
import { useHome } from '../home/activity';
import { useLibraryNav } from '../library/nav';
import { Leopard } from '../mascot/Leopard';
import { usePlay } from '../play/game';
import { usePuzzles } from '../puzzles/store';
import './path.css';

/** Opens puzzles of the task's theme, the easiest first, and loads the first one. */
function solvePuzzles(task: TaskSpec) {
  const z = usePuzzles.getState();
  z.setPrefs({
    difficulty: 'easiest',
    theme: typeof task.params.theme === 'string' ? task.params.theme : '',
  });
  useHome.getState().open('puzzles');
  location.hash = 'play';
  void z.next();
}

/** Opens «Знайди поле» in the mode the task asks for. */
function playCoords(task: TaskSpec) {
  useCoords.getState().setPrefs({ mode: task.params.mode === 'time' ? 'time' : 'calm' });
  useHome.getState().open('coords');
  location.hash = 'play';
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

/** Opens a game against the computer at the level the task asks for. */
function playGame(task: TaskSpec) {
  const level = Number(task.params.minLevel ?? 1);
  if (level >= 1 && level <= 9) usePlay.getState().setLevel(level as BotLevel);
  useHome.getState().open('play');
  location.hash = 'play';
}

type MapNode = NodeStatus & { index: number };

/** What to do now with a node, and the buttons that open it. */
function NodeCard({ n, lib }: { n: MapNode; lib: Library | null }) {
  const snap = useProgress((s) => s.snap);
  const task = n.node.task;
  const open = n.state !== 'locked';
  return (
    <div className="node-card">
      <b>{t(n.node.title)}</b>
      {n.state === 'locked' ? (
        <small>{t('path.locked')}</small>
      ) : (
        <>
          <small>{howTo(task, lib)}</small>
          {n.state === 'done' ? (
            <small className="progress">{t('path.passed')}</small>
          ) : (
            <small className="progress">
              {t('path.progress', { done: n.progress.done, total: n.progress.total })}
            </small>
          )}
        </>
      )}
      {open && (
        <div className="node-acts">
          {task.type === 'puzzles' && (
            <button type="button" className="primary node-go" onClick={() => solvePuzzles(task)}>
              <Icon name="bolt" />
              {t('path.puzzles')}
            </button>
          )}
          {lib && task.type === 'middlegame' && (
            <button
              type="button"
              className="primary node-go"
              onClick={() => trainLine(lib, task.params.lineId as string, 'mg')}
            >
              <Icon name="puzzle" />
              {t('path.middlegame', { name: lineName(lib, task.params.lineId as string) })}
            </button>
          )}
          {task.type === 'coords' && (
            <button type="button" className="primary node-go" onClick={() => playCoords(task)}>
              <Icon name="grid" />
              {t('path.coords')}
            </button>
          )}
          {task.type === 'game' && (
            <button type="button" className="primary node-go" onClick={() => playGame(task)}>
              <Icon name="knight" />
              {t('path.game')}
            </button>
          )}
          {lib &&
            linesOf(task, snap?.stats.lines)
              .slice(0, 1)
              .map((id) => (
                <button type="button" key={id} className="primary node-go" onClick={() => trainLine(lib, id)}>
                  <Icon name="target" />
                  {t('path.train', { name: lineName(lib, id) })}
                </button>
              ))}
        </div>
      )}
      <span className="reward">
        <Icon name="gem" className="in" /> {n.node.reward.crystals}
      </span>
    </div>
  );
}

/** What a step asks, as one sign: the same signs as the buttons that open it. */
const TASK_ICON: Record<string, IconName> = {
  puzzles: 'bolt',
  coords: 'grid',
  line: 'target',
  lines: 'target',
  middlegame: 'puzzle',
  game: 'knight',
};
const iconOf = (n: MapNode): IconName =>
  n.state === 'locked' ? 'lock' : n.node.chest ? 'gift' : (TASK_ICON[n.node.task.type] ?? 'star');

/**
 * «Мій шлях»: islands one after another, each a card with its progress; in it the steps — the tasks — as rows.
 * Leo stands at the step to do now, and what to do is written right under it. A tap on another step shows what
 * it asks (done ones can be played again).
 */
export function PathScreen() {
  const snap = useProgress((s) => s.snap);
  const lib = useContent((s) => s.library);
  const path = snap?.path;
  const [sel, setSel] = useState<string | null>(null);
  const here = useRef<HTMLLIElement>(null);
  const scrolledTo = useRef<string | undefined>(undefined);
  const currentId = path && path.current >= 0 ? path.nodes[path.current]?.node.id : undefined;
  // Leo (the step to do now) comes into view when the map opens and whenever he moves on, unless he is on screen.
  useEffect(() => {
    const el = here.current;
    if (!el || scrolledTo.current === currentId) return;
    scrolledTo.current = currentId;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    }
  }, [currentId]);
  if (!path) return <p className="card">{t('path.howto.other')}</p>;
  const shown = sel ?? currentId;
  let i = 0;
  const islands: { title: string; nodes: MapNode[] }[] = [];
  for (const n of path.nodes) {
    // Islands are not in the status; group by the path definition order (nodes are flat there).
    const title = islandOf(n.node.id);
    if (islands.at(-1)?.title !== title) islands.push({ title, nodes: [] });
    (islands.at(-1) as (typeof islands)[number]).nodes.push({ ...n, index: i++ });
  }
  return (
    <section className="path">
      <header className="path-head card">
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
      {islands.map((isl, k) => {
        const done = isl.nodes.filter((n) => n.state === 'done').length;
        return (
          <div className="island card" key={isl.title}>
            <div className="isl-head">
              <span className={done === isl.nodes.length ? 'isl-no full' : 'isl-no'} aria-hidden="true">
                {done === isl.nodes.length ? <Icon name="star" /> : k + 1}
              </span>
              <div className="isl-title">
                <small>{t('path.island', { n: k + 1 })}</small>
                <h2>{t(isl.title)}</h2>
              </div>
              <span className="isl-count">{t('path.progress', { done, total: isl.nodes.length })}</span>
            </div>
            <div className="meter thin" aria-hidden="true">
              <i style={{ transform: `scaleX(${done / Math.max(1, isl.nodes.length)})` }} />
            </div>
            <ol className="nodes">
              {isl.nodes.map((n) => {
                const open = shown === n.node.id;
                const isHere = n.node.id === currentId;
                return (
                  <li
                    key={n.node.id}
                    ref={isHere ? here : undefined}
                    className={`node ${n.state}${n.node.chest ? ' chest' : ''}${open ? ' open' : ''}`}
                  >
                    <button
                      type="button"
                      className="stone"
                      aria-expanded={open}
                      aria-label={`${t(n.node.title)} — ${t(`path.state.${n.state}`)}`}
                      onClick={() => setSel(open && !isHere ? null : n.node.id)}
                    >
                      <span className="st-ic">
                        <Icon name={n.state === 'done' ? 'check' : iconOf(n)} />
                      </span>
                      <span className="st-name">{t(n.node.title)}</span>
                      {isHere ? (
                        <span className="stone-leo">
                          <Leopard mini size={46} />
                        </span>
                      ) : (
                        <span className="st-state">{t(`path.state.${n.state}`)}</span>
                      )}
                    </button>
                    {open && <NodeCard n={n} lib={lib} />}
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </section>
  );
}

const ISLAND_OF = new Map(
  KIDS_PATH.islands.flatMap((isl) => isl.nodes.map((n) => [n.id, isl.title] as const)),
);
const islandOf = (nodeId: string) => ISLAND_OF.get(nodeId) ?? '';
const lineName = (lib: Library, id: string) => findLine(lib, id)?.line.name ?? id;
