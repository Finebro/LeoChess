import type { PieceCode, Square } from '@sevenchess/board';
import type { Line, Middlegame, Section } from '@sevenchess/content';
import { bareSan } from '@sevenchess/content';
import { legalUcis } from '@sevenchess/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import { Board } from '../../components/Board';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { mgScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import {
  autoMove,
  hint,
  hintSquares,
  learnersTurn,
  type MgResult,
  type MgSession,
  mgFens,
  moveLabel,
  startMg,
  taskIndex,
  taskTotal,
  tryMove,
} from './session';

/** Pause before an automatic move (the opponent's answer or the learner's own), and before the first step. */
const AUTO_DELAY_MS = 1000;

type Note = 'task' | 'wrong' | 'alt' | 'hint1' | 'hint2';

interface Props {
  section: Section;
  line: Line & { mg: Middlegame };
  onView(): void;
  back(): void;
}

/**
 * Middlegame training: after the line, a short plan. The learner solves its tasks (with a question each);
 * the opponent's answers and automatic moves come by themselves, and every played move is explained.
 * The finished run is recorded as `middlegame.done` — path tasks and rewards follow from that event.
 */
export function MiddlegameTrainer({ section, line, onView, back }: Props) {
  const mg = line.mg;
  const fens = useMemo(() => mgFens(line), [line]);
  const [s, setS] = useState<MgSession>(() => startMg(line));
  const [selected, setSelected] = useState<Square | null>(null);
  const [flash, setFlash] = useState<{ sq: Square; good: boolean } | null>(null);
  const [note, setNote] = useState<Note>('task');
  const [gain, setGain] = useState<number | null>(null);
  const crystalsAtStart = useRef(useProgress.getState().snap?.wallet.crystals ?? 0);
  const recorded = useRef(false);

  const fen = fens[s.ply] as string;
  const myTurn = learnersTurn(mg, s);
  useChatScene(
    useMemo(
      () => mgScene({ section, line, mg, ply: s.ply, fen, myTurn }),
      [section, line, mg, s.ply, fen, myTurn],
    ),
  );
  const legal = useMemo(() => (myTurn ? legalUcis(fen) : []), [fen, myTurn]);

  // The opponent's answers and automatic moves, after a pause.
  useEffect(() => {
    if (s.done || myTurn) return;
    const id = window.setTimeout(() => setS((cur) => autoMove(mg, cur)), AUTO_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [s, myTurn, mg]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);

  useEffect(() => {
    if (!s.done || recorded.current) return;
    recorded.current = true;
    window.setTimeout(() => sound.play('win'), 250);
    const service = useProgress.getState().service;
    if (!service) return;
    void service
      .record('middlegame.done', { lineId: line.id, mistakes: s.mistakes })
      .then((snap) => setGain(snap.wallet.crystals - crystalsAtStart.current));
  }, [s, line.id]);

  const restart = () => {
    recorded.current = false;
    crystalsAtStart.current = useProgress.getState().snap?.wallet.crystals ?? 0;
    setS(startMg(line));
    setSelected(null);
    setFlash(null);
    setNote('task');
    setGain(null);
  };

  const play = (from: Square, to: Square) => {
    setSelected(null);
    if (!legal.some((u) => u.startsWith(from + to))) return; // not a chess move: no mistake
    const r: { s: MgSession; result: MgResult } = tryMove(mg, s, from + to);
    setS(r.s);
    setFlash({ sq: to, good: r.result !== 'wrong' });
    setNote(r.result === 'wrong' ? 'wrong' : r.result === 'alt' ? 'alt' : 'task');
    if (r.result === 'wrong') sound.play('error');
  };

  const onSquare = (sq: Square) => {
    if (!myTurn) return;
    if (selected && selected !== sq && legal.some((u) => u.startsWith(selected + sq)))
      return play(selected, sq);
    setSelected(selected === sq || !legal.some((u) => u.startsWith(sq)) ? null : sq);
  };

  const askHint = () => {
    const h = hint(mg, s);
    setS(h);
    if (h.hintLevel) setNote(h.hintLevel === 1 ? 'hint1' : 'hint2');
  };

  const last = s.ply > 0 ? mg.uci[s.ply - 1] : undefined;
  const dests = selected
    ? legal.filter((u) => u.startsWith(selected)).map((u) => u.slice(2, 4) as Square)
    : [];
  const total = taskTotal(mg);

  let status = '';
  if (s.done) status = s.mistakes ? t('mg.doneWith', { n: s.mistakes }) : t('mg.doneClean');
  else if (!myTurn) status = s.ply === 0 ? t('mg.intro') : t('mg.wait');
  else if (note === 'wrong') status = t('mg.wrong', { n: s.mistakes });
  else if (note === 'hint1') status = t('train.hint1');
  else if (note === 'hint2') status = t('train.hint2');
  else status = t('mg.task', { i: taskIndex(mg, s), n: total, q: mg.q[s.ply] ?? '' });

  // Explanations of the moves played so far, the latest first.
  const log = Array.from({ length: s.ply }, (_, i) => i).reverse();

  return (
    <section className="play train mg">
      <div className="board-col">
        <Board
          fen={fen}
          orientation={mg.side}
          interactive={myTurn}
          selected={selected}
          dests={dests}
          hints={hintSquares(mg, s) as Square[]}
          badges={flash ? { [flash.sq]: flash.good ? '✓' : '✗' } : {}}
          lastMove={last ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square] : null}
          onSquare={onSquare}
          onDrop={play}
          canDrag={(_sq: Square, piece: PieceCode) => myTurn && piece[0] === mg.side}
          label={t('mg.board')}
        />
        <div className="row nav">
          <button type="button" onClick={askHint} disabled={!myTurn || s.hintLevel === 2}>
            <Icon name="bulb" />
            {t('train.hint')}
          </button>
          <button type="button" onClick={restart}>
            <Icon name="restart" />
            {t('train.restart')}
          </button>
        </div>
        {!s.done && (
          <p className={`status-line ${note === 'wrong' && myTurn ? 'bad' : ''}`} role="status">
            {status}
            {note === 'alt' && !s.done && <span className="note"> {t('mg.alt')}</span>}
          </p>
        )}
      </div>
      <div className="side-col">
        <button type="button" className="ghost back" onClick={back}>
          <Icon name="chev-l" />
          {section.name}
        </button>
        <h1>{line.name}</h1>
        <div className="row train-meta">
          <span className="chip">{t('mg.mode')}</span>
          <span data-testid="mg-progress">
            {t('mg.progress', { done: Math.min(taskIndex(mg, s) - (myTurn ? 1 : 0), total), total })}
          </span>
          <span data-testid="mg-mistakes" className={s.mistakes ? 'bad' : ''}>
            {t('train.mistakes', { n: s.mistakes })}
          </span>
        </div>
        <div className="card comment">
          <b>{t('mg.goal')}</b> {mg.goal}. {mg.custom ? t('mg.custom') : t('mg.fromLine')}{' '}
          {t(mg.side === 'w' ? 'mg.asWhite' : 'mg.asBlack')}
        </div>
        {s.done && (
          <div className={`card summary${s.mistakes ? '' : ' clean'}`} data-testid="mg-done">
            <p className="big">
              <Icon name={s.mistakes ? 'check' : 'trophy'} className="in" /> {status}
            </p>
            {gain !== null && gain > 0 && <p className="gain">{t('train.gain', { n: gain })}</p>}
            <div className="row">
              <button type="button" className="primary" onClick={restart}>
                {t('train.again')}
              </button>
              <button type="button" className="ghost" onClick={onView}>
                {t('train.view')}
              </button>
            </div>
          </div>
        )}
        <ol className="mg-log" aria-live="polite" data-testid="mg-log">
          {log.map((i) => (
            <li key={i} className={mg.kind[i] === 'o' ? 'opp' : 'mine'}>
              <b>
                {moveLabel(mg, i)}
                {bareSan(mg.san[i] as string)}
              </b>{' '}
              {mg.kind[i] === 'o' ? t('mg.opp') : mg.kind[i] === 'a' ? t('mg.auto') : '✓'}
              {mg.why[i] ? ` — ${mg.why[i]}` : ''}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
