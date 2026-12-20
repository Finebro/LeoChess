import type { Square } from '@sevenchess/board';
import type { Line, Section } from '@sevenchess/content';
import { formatScore, gameStatus, legalUcis, sideToMove, ucisToSan } from '@sevenchess/core';
import { type Evaluation, MIN_JUDGE_DEPTH, terminalScore } from '@sevenchess/engine';
import { Chess } from 'chess.js';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { activeProfile, useProfiles } from '../../app/profiles';
import { analyzer } from '../../app/services';
import { Board } from '../../components/Board';
import { checkSquare } from '../../components/check';
import { Icon } from '../../components/Icon';
import type { PromoPiece } from '../../components/Promotion';
import { t } from '../../i18n';
import { analysisScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import { type EvalLike, type Explanation, explainMove, markOf, type Reason } from './explain';
import { loadVariations, saveVariations } from './saved';
import {
  type AnNode,
  type AnTree,
  buildTree,
  deletable,
  lineEnd,
  liveChildren,
  mainAncestor,
  mainMoveInstead,
  moveLabel,
  nodeAt,
  pathTo,
  play as playMove,
  remove,
  rows,
  userPaths,
} from './tree';

interface Props {
  section: Section;
  line: Line;
  /** Main-line ply to start from (the viewer's position). */
  startPly: number;
  back(): void;
}

/** A score the explanation may trust: deep enough, or a finished game. */
function scoreOf(fen: string, minDepth: number): EvalLike | null {
  const term = terminalScore(fen);
  if (term) return { score: term, pv: [] };
  const e: Evaluation | undefined = analyzer.get(fen);
  return e && (e.full || e.depth >= minDepth) ? e : null;
}

/** Explanation of a node's move, or null while the engine is still counting (or there is no engine). */
function explanationOf(tree: AnTree, n: AnNode): Explanation | null {
  const p = nodeAt(tree, n.parent);
  if (!p) return null;
  const before = scoreOf(p.fen, Math.min(analyzer.deepDepth(), MIN_JUDGE_DEPTH + 2));
  const after = scoreOf(n.fen, MIN_JUDGE_DEPTH);
  return before && after ? explainMove(p.fen, n.uci, before, after) : null;
}

function reasonText(r: Reason): string {
  switch (r.kind) {
    case 'hangs':
      return t(`an.why.hangs.${r.piece}`, { square: r.square, line: r.line });
    case 'losesPiece':
    case 'missedPiece':
      return t(`an.why.${r.kind}`, { piece: t(`an.piece.${r.piece}`), line: r.line });
    case 'inaccuracy':
      return t('an.why.inaccuracy', { best: r.best, before: r.before, after: r.after });
    case 'worse':
      return t('an.why.worse', { before: r.before, after: r.after, reply: r.reply });
    default:
      return t(`an.why.${r.kind}`, { line: r.line });
  }
}

function explanationText(e: Explanation): { text: string; tone: 'ok' | 'soft' | 'mid' | 'bad' } {
  if (e.kind === 'mate') return { text: t('an.why.mate'), tone: 'ok' };
  if (e.kind === 'best') return { text: t('an.why.best'), tone: 'ok' };
  if (e.kind === 'fine') return { text: t('an.why.fine', { best: e.best }), tone: 'ok' };
  const tail =
    e.reason.kind === 'missedMate' ||
    e.reason.kind === 'missedPiece' ||
    e.reason.kind === 'missedPawn' ||
    e.reason.kind === 'inaccuracy'
      ? ''
      : ` ${t('an.why.better', { best: e.best })}`;
  return {
    text: reasonText(e.reason) + tail,
    tone: e.label === 'blunder' ? 'bad' : e.label === 'mistake' ? 'mid' : 'soft',
  };
}

/**
 * Free analysis of a line: both sides move freely, every new move becomes a variation (saved per profile),
 * the engine scores the position and explains moves off the line in plain words.
 */
export function AnalysisBoard({ section, line, startPly, back }: Props) {
  const profileId = useProfiles((s) => activeProfile(s).id);
  const [tree, setTree] = useState<AnTree>(() =>
    buildTree(line, loadVariations(profileId, line.id), t('an.mgTag')),
  );
  const [cur, setCur] = useState<number>(() => {
    const ids = buildTree(line).mainIds;
    return ids[Math.max(0, Math.min(startPly, ids.length - 1))] ?? 0;
  });
  const [selected, setSelected] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [showBest, setShowBest] = useState(false);
  const [, setTick] = useState(0);

  const node = nodeAt(tree, cur) ?? (tree.nodes[0] as AnNode);
  const parent = nodeAt(tree, node.parent);
  const legal = useMemo(() => legalUcis(node.fen), [node.fen]);
  useChatScene(
    useMemo(
      () =>
        analysisScene({
          section,
          line,
          start: (tree.nodes[0] as AnNode).fen,
          sans: pathTo(tree, node.id).map((n) => n.san),
          fen: node.fen,
        }),
      [section, line, tree, node],
    ),
  );

  // The engine looks at the position on screen; for a variation also at the position before it (to explain).
  useEffect(() => {
    if (!terminalScore(node.fen)) analyzer.request(node.fen, true);
    if (parent && !node.main && !terminalScore(parent.fen)) analyzer.request(parent.fen);
  }, [node, parent]);

  // Redraw when the engine has something new about these positions (at most every 250 ms).
  useEffect(() => {
    let timer: number | null = null;
    const watch = new Set(
      [node.fen, parent?.fen].filter(Boolean).map((f) => (f as string).split(' ').slice(0, 4).join(' ')),
    );
    const off = analyzer.subscribe((fen) => {
      if (!watch.has(fen.split(' ').slice(0, 4).join(' ')) || timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setTick((x) => x + 1);
      }, 250);
    });
    return () => {
      off();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [node.fen, parent?.fen]);

  /** Shows node `id` of `inTree` (the current tree unless a move has just changed it). */
  const go = (id: number | null | undefined, inTree: AnTree = tree) => {
    if (id === null || id === undefined || !nodeAt(inTree, id)) return;
    setCur(id);
    setSelected(null);
    setPromo(null);
    setShowBest(false);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft' && node.parent !== null) go(node.parent);
      if (e.key === 'ArrowRight') go(liveChildren(tree, node)[0]?.id);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const commit = (uci: string) => {
    const r = playMove(tree, node.id, uci);
    if (!r) return;
    if (r.tree !== tree) {
      setTree(r.tree);
      saveVariations(profileId, line.id, userPaths(r.tree));
    }
    go(r.id, r.tree);
  };

  const move = (from: Square, to: Square) => {
    setSelected(null);
    if (!legal.some((u) => u.startsWith(from + to))) return;
    if (legal.includes(`${from + to}q`)) setPromo({ from, to });
    else commit(from + to);
  };

  const onSquare = (sq: Square) => {
    if (selected && selected !== sq && legal.some((u) => u.startsWith(selected + sq)))
      return move(selected, sq);
    setSelected(selected === sq || !legal.some((u) => u.startsWith(sq)) ? null : sq);
  };

  const del = () => {
    const r = remove(tree, node.id);
    if (!r) return;
    setTree(r.tree);
    saveVariations(profileId, line.id, userPaths(r.tree));
    go(r.id, r.tree);
  };

  const clearAll = () => {
    const fresh = buildTree(line, [], t('an.mgTag'));
    saveVariations(profileId, line.id, []);
    setTree(fresh);
    go(mainAncestor(tree, node.id).id, fresh);
  };

  // What the engine says about the position on screen.
  const ev = analyzer.get(node.fen);
  const term = terminalScore(node.fen);
  const engineOn = analyzer.flavour() !== 'none';
  const bestUci = !term && ev?.pv[0] ? ev.pv[0] : null;
  const bestLine = bestUci && ev ? ucisToSan(node.fen, ev.pv.slice(0, 5)).join(' ') : '';

  const g = new Chess(node.fen);
  const status = gameStatus(g);
  const turn = t(sideToMove(node.fen) === 'w' ? 'an.turn.w' : 'an.turn.b');
  const stateText = status.over
    ? t(
        status.reason === 'checkmate'
          ? 'an.mate'
          : status.reason === 'stalemate'
            ? 'an.stalemate'
            : 'an.draw',
      )
    : g.inCheck()
      ? `${t('an.check')} ${turn}`
      : turn;

  // About the move that led here.
  let about: React.ReactNode = null;
  if (node.parent === null) about = t('an.start');
  else if (node.main) about = node.comment || null;
  else if (node.book)
    about = (
      <>
        <span className="chip">{t('an.authorVar')}</span> {node.comment}
      </>
    );
  else {
    const instead = mainMoveInstead(tree, node.id);
    about = (
      <>
        <span className="chip">{t('an.var')}</span>{' '}
        {instead
          ? t(line.st ? 'an.insteadStudy' : 'an.instead', {
              move: `${moveLabel(tree, instead)}${instead.san}`,
            })
          : t('an.outside')}
      </>
    );
  }
  const why = !node.main && node.parent !== null && engineOn ? explanationOf(tree, node) : null;
  const whyShown = why ? explanationText(why) : null;

  const markFor = (n: AnNode): string => {
    if (n.main || n.book || !engineOn) return '';
    const e = explanationOf(tree, n);
    return e?.kind === 'weak' ? markOf(e.label) : '';
  };

  const moveBtn = (n: AnNode, label: string) => (
    <button
      type="button"
      key={n.id}
      className={`anmv${n.id === node.id ? ' on' : ''}${n.main ? '' : n.book ? ' book' : ' alt'}`}
      onClick={() => go(n.id)}
      data-testid={n.id === node.id ? 'an-cur' : undefined}
    >
      {label}
      {n.san}
      {markFor(n)}
    </button>
  );

  const allRows = rows(tree);
  const last = node.uci ? ([node.uci.slice(0, 2), node.uci.slice(2, 4)] as [Square, Square]) : null;
  const dests = selected
    ? legal.filter((u) => u.startsWith(selected)).map((u) => u.slice(2, 4) as Square)
    : [];

  return (
    <section className="play analysis">
      <div className="board-col">
        <Board
          fen={node.fen}
          orientation={line.side}
          interactive={!promo}
          selected={selected}
          dests={dests}
          lastMove={last}
          check={checkSquare(node.fen)}
          arrows={
            showBest && bestUci
              ? [{ from: bestUci.slice(0, 2) as Square, to: bestUci.slice(2, 4) as Square, brush: 'best' }]
              : []
          }
          onSquare={onSquare}
          onDrop={move}
          canDrag={(_sq, piece) => piece[0] === sideToMove(node.fen)}
          promotion={
            promo
              ? {
                  to: promo.to,
                  color: sideToMove(node.fen),
                  onPick: (p: PromoPiece | null) => {
                    setPromo(null);
                    if (p) commit(promo.from + promo.to + p);
                  },
                }
              : null
          }
          label={t('an.board')}
        />
        <div className="row nav">
          <button
            type="button"
            onClick={() => go(0)}
            disabled={node.parent === null}
            aria-label={t('library.start')}
          >
            <Icon name="first" />
          </button>
          <button
            type="button"
            onClick={() => go(node.parent)}
            disabled={node.parent === null}
            aria-label={t('library.prev')}
          >
            <Icon name="prev" />
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => go(liveChildren(tree, node)[0]?.id)}
            disabled={!liveChildren(tree, node).length}
            aria-label={t('library.next')}
          >
            <Icon name="next" />
          </button>
          <button
            type="button"
            onClick={() => go(lineEnd(tree, node.id))}
            disabled={!liveChildren(tree, node).length}
            aria-label={t('an.end')}
          >
            <Icon name="last" />
          </button>
        </div>
        <p className="status-line" role="status" data-testid="an-status">
          {stateText}
        </p>
      </div>
      <div className="side-col">
        <button type="button" className="ghost back" onClick={back}>
          <Icon name="chev-l" />
          {line.name}
        </button>
        <h1>{t('an.title')}</h1>
        <p className="muted">{t('an.howto')}</p>
        <div className="card comment" aria-live="polite" data-testid="an-about">
          {node.parent !== null && (
            <b className="last-san">
              {moveLabel(tree, node)}
              {node.san}{' '}
            </b>
          )}
          {about}
          {whyShown && (
            <p className={`why ${whyShown.tone}`} data-testid="an-why">
              <Icon name="bulb" />
              {whyShown.text}
            </p>
          )}
          {!node.main && node.parent !== null && engineOn && !why && (
            <p className="why muted">{t('an.counting')}</p>
          )}
        </div>
        <div className="card eval" data-testid="an-eval">
          {!engineOn ? (
            t('an.noEngine')
          ) : term ? (
            t('an.over')
          ) : ev ? (
            <>
              <b>{formatScore(ev.score)}</b> <small className="muted">{t('an.depth', { d: ev.depth })}</small>{' '}
              {showBest ? (
                <span data-testid="an-best">
                  {t('an.bestLine')}: {bestLine}
                </span>
              ) : (
                <button type="button" className="ghost" onClick={() => setShowBest(true)}>
                  <Icon name="bulb" />
                  {t('an.showBest')}
                </button>
              )}
            </>
          ) : (
            t('an.thinking')
          )}
        </div>
        <div className="row">
          {deletable(node) && (
            <button type="button" onClick={del}>
              <Icon name="trash" />
              {t('an.delete')}
            </button>
          )}
          {!node.main && (
            <button type="button" onClick={() => go(mainAncestor(tree, node.id).id)}>
              <Icon name="back" />
              {t('an.toLine')}
            </button>
          )}
          {userPaths(tree).length > 0 && (
            <button type="button" className="ghost" onClick={clearAll}>
              {t('an.clearAll')}
            </button>
          )}
        </div>
        <div className="an-moves" data-testid="an-moves">
          {allRows.map((r, i) =>
            r.kind === 'main' ? (
              moveBtn(
                r.node,
                r.label.endsWith('.') || i === 0 || allRows[i - 1]?.kind === 'var' ? r.label : '',
              )
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows are rebuilt from the tree each time
              <div className="an-var" key={`v${i}`}>
                {r.tokens.map((tk, j) =>
                  tk.kind === 'move' ? (
                    moveBtn(tk.node, tk.label)
                  ) : (
                    // biome-ignore lint/suspicious/noArrayIndexKey: brackets have no identity
                    <Fragment key={`b${j}`}>{tk.kind === 'open' ? '(' : ')'}</Fragment>
                  ),
                )}
              </div>
            ),
          )}
        </div>
        <p className="muted small">{section.name}</p>
      </div>
    </section>
  );
}
