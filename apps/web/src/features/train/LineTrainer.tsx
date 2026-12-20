import type { PieceCode, Square } from '@sevenchess/board';
import type { Line, Section } from '@sevenchess/content';
import { bareSan } from '@sevenchess/content';
import { legalUcis, replayUcis, START_FEN } from '@sevenchess/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import { Board } from '../../components/Board';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { lineScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import {
  hint,
  hintSquares,
  learnersTurn,
  opponentMove,
  startSession,
  type TrainSession,
  tryMove,
} from './session';

/** Pause before the opponent's move, so the learner sees their own move land first. */
export const OPPONENT_DELAY_MS = 700;

type Flash = { sq: Square; kind: 'good' | 'bad' } | null;
type Note = 'turn' | 'wrong' | 'hint1' | 'hint2' | 'wait';

interface Props {
  section: Section;
  line: Line;
  /** The next line of the section, if any. */
  next: Line | null;
  onView(): void;
  onNext(): void;
  back(): void;
}

/**
 * Line training: the learner plays their side's moves from memory; the line plays the opponent.
 * A wrong move is counted and can be retried; «Підказка» shows the piece, then the square too.
 * The finished run is recorded as `line.trained` — path tasks and rewards follow from that event.
 */
export function LineTrainer({ section, line, next, onView, onNext, back }: Props) {
  const fens = useMemo(() => replayUcis(line.fen0 ?? START_FEN, line.uci), [line]);
  const [s, setS] = useState<TrainSession>(() => startSession(line));
  const [selected, setSelected] = useState<Square | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [note, setNote] = useState<Note>('turn');
  const [gain, setGain] = useState<number | null>(null);
  const crystalsAtStart = useRef(useProgress.getState().snap?.wallet.crystals ?? 0);
  const recorded = useRef(false);

  const fen = fens[s.ply] as string;
  const myTurn = learnersTurn(line, s);
  useChatScene(
    useMemo(
      () => lineScene({ section, line, ply: s.ply, fen, mode: 'train', myTurn }),
      [section, line, s.ply, fen, myTurn],
    ),
  );
  const legal = useMemo(() => (myTurn ? legalUcis(fen) : []), [fen, myTurn]);

  // The opponent's moves come from the line, after a short pause.
  useEffect(() => {
    if (s.done || myTurn) return;
    const id = window.setTimeout(() => setS((cur) => opponentMove(line, cur)), OPPONENT_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [s, myTurn, line]);

  // A flash on the board lasts a moment.
  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);

  // The finished run is recorded once.
  useEffect(() => {
    if (!s.done || recorded.current) return;
    recorded.current = true;
    window.setTimeout(() => sound.play('win'), 250);
    const service = useProgress.getState().service;
    if (!service) return;
    void service
      .record('line.trained', { lineId: line.id, mistakes: s.mistakes, hints: s.hints })
      .then((snap) => setGain(snap.wallet.crystals - crystalsAtStart.current));
  }, [s, line.id]);

  const restart = () => {
    recorded.current = false;
    crystalsAtStart.current = useProgress.getState().snap?.wallet.crystals ?? 0;
    setS(startSession(line));
    setSelected(null);
    setFlash(null);
    setNote('turn');
    setGain(null);
  };

  const play = (from: Square, to: Square) => {
    setSelected(null);
    if (!legal.some((u) => u.startsWith(from + to))) return; // not a chess move: no mistake, just drop it
    const r = tryMove(line, s, from + to);
    setS(r.session);
    setFlash({ sq: to, kind: r.result === 'right' ? 'good' : 'bad' });
    setNote(r.result === 'wrong' ? 'wrong' : 'turn');
    if (r.result === 'wrong') sound.play('error');
  };

  const onSquare = (sq: Square) => {
    if (!myTurn) return;
    if (selected && selected !== sq && legal.some((u) => u.startsWith(selected + sq))) {
      play(selected, sq);
      return;
    }
    setSelected(selected === sq || !legal.some((u) => u.startsWith(sq)) ? null : sq);
  };

  const askHint = () => {
    const h = hint(line, s);
    setS(h);
    if (h.hintLevel) setNote(h.hintLevel === 1 ? 'hint1' : 'hint2');
  };

  const last = s.ply > 0 ? line.uci[s.ply - 1] : undefined;
  const dests = selected
    ? legal.filter((u) => u.startsWith(selected)).map((u) => u.slice(2, 4) as Square)
    : [];
  const lastSan = s.ply > 0 ? bareSan(line.san[s.ply - 1] as string) : '';
  const comment = line.com[String(s.ply)];

  let status: string;
  if (s.done) status = s.mistakes ? t('train.doneWith', { n: s.mistakes }) : t('train.doneClean');
  else if (!myTurn) status = t('train.wait');
  else if (note === 'wrong') status = t('train.wrong', { n: s.mistakes });
  else if (note === 'hint1') status = t('train.hint1');
  else if (note === 'hint2') status = t('train.hint2');
  else status = s.ply === 0 ? t('train.first') : t('train.turn');

  return (
    <section className="play train">
      <div className="board-col">
        <Board
          fen={fen}
          orientation={line.side}
          interactive={myTurn}
          selected={selected}
          dests={dests}
          hints={hintSquares(line, s) as Square[]}
          badges={flash ? { [flash.sq]: flash.kind === 'good' ? '✓' : '✗' } : {}}
          lastMove={last ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square] : null}
          onSquare={onSquare}
          onDrop={play}
          canDrag={(_sq: Square, piece: PieceCode) => myTurn && piece[0] === line.side}
          label={t('train.board')}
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
          <p className={`status-line ${note === 'wrong' ? 'bad' : ''}`} role="status">
            {status}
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
          <span className="chip">{t('train.mode')}</span>
          <span data-testid="train-progress">
            {t('train.progress', { done: s.ply, total: line.uci.length })}
          </span>
          <span data-testid="train-mistakes" className={s.mistakes ? 'bad' : ''}>
            {t('train.mistakes', { n: s.mistakes })}
          </span>
        </div>
        <div className="meter" aria-hidden="true">
          <i style={{ transform: `scaleX(${s.ply / Math.max(1, line.uci.length)})` }} />
        </div>
        {s.done ? (
          <div className={`card summary${s.mistakes ? '' : ' clean'}`} data-testid="train-done">
            <p className="big">
              <Icon name={s.mistakes ? 'check' : 'trophy'} className="in" /> {status}
            </p>
            {gain !== null && gain > 0 && <p className="gain">{t('train.gain', { n: gain })}</p>}
            <div className="row">
              <button type="button" className="primary" onClick={restart}>
                {t('train.again')}
              </button>
              {next && (
                <button type="button" onClick={onNext}>
                  {t('train.next')}
                </button>
              )}
              <button type="button" className="ghost" onClick={onView}>
                {t('train.view')}
              </button>
            </div>
          </div>
        ) : (
          <div className="card comment" aria-live="polite">
            {s.ply > 0 && <b className="last-san">{lastSan} </b>}
            {comment ?? (s.ply === 0 ? line.plan[line.side] : '')}
          </div>
        )}
        {s.done && comment && <div className="card comment">{comment}</div>}
      </div>
    </section>
  );
}
