import type { PieceCode, Square } from '@sevenchess/board';
import type { Section } from '@sevenchess/content';
import { bareSan } from '@sevenchess/content';
import { formatScore, legalUcis } from '@sevenchess/core';
import { MIN_JUDGE_DEPTH } from '@sevenchess/engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzer, useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import { Board } from '../../components/Board';
import { Icon } from '../../components/Icon';
import type { PromoPiece } from '../../components/Promotion';
import { t } from '../../i18n';
import { lineScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import {
  applyVerdict,
  engineVerdict,
  hint,
  hintSquares,
  idea,
  judge,
  learnersTurn,
  opponentMove,
  type StudyLine,
  type StudySession,
  startStudy,
  studyFens,
  type Verdict,
  variationParts,
  variationsAt,
} from './solve';

const OPPONENT_DELAY_MS = 900;
/** The engine gets this long to judge a move the author did not foresee. */
const ENGINE_TIMEOUT_MS = 8000;

interface Props {
  section: Section;
  line: StudyLine;
  onView(): void;
  back(): void;
}

/** An author's variation: words, with the moves in bold. */
function Variation({ text }: { text: string }) {
  return (
    <span className="stv">
      ↳{' '}
      {variationParts(text).map((p, i) =>
        'move' in p ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed text
          <b key={i}>{p.move}</b>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed text
          <span key={i}>{p.text}</span>
        ),
      )}
    </span>
  );
}

/**
 * Solving a study: the learner finds White's moves; Black answers from the author's solution. Moves the author
 * did not foresee are checked by the engine. The solved study is recorded as `study.solved`.
 */
export function StudySolver({ section, line, onView, back }: Props) {
  const st = line.st;
  const fens = useMemo(() => studyFens(line), [line]);
  const [s, setS] = useState<StudySession>(() => startStudy(line));
  const [selected, setSelected] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ sq: Square; good: boolean } | null>(null);
  const token = useRef(0);
  const recorded = useRef(false);

  const fen = fens[s.ply] as string;
  const myTurn = learnersTurn(line, s) && !checking;
  const legal = useMemo(() => (myTurn ? legalUcis(fen) : []), [fen, myTurn]);
  useChatScene(
    useMemo(
      () => lineScene({ section, line, ply: s.ply, fen, mode: 'train', myTurn: learnersTurn(line, s) }),
      [section, line, s, fen],
    ),
  );

  useEffect(() => {
    if (s.done || learnersTurn(line, s)) return;
    const id = window.setTimeout(() => setS((cur) => opponentMove(line, cur)), OPPONENT_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [s, line]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 900);
    return () => window.clearTimeout(id);
  }, [flash]);

  useEffect(() => {
    if (!s.done || recorded.current) return;
    recorded.current = true;
    window.setTimeout(() => sound.play('win'), 250);
    void useProgress
      .getState()
      .service?.record('study.solved', { studyId: line.id, mistakes: s.mistakes, hints: s.hints });
  }, [s, line.id]);

  // A pending engine check must not land on another position.
  useEffect(() => () => void token.current++, []);

  const show = (v: Verdict, sq: Square) => {
    setS((cur) => applyVerdict(line, cur, v));
    setVerdict(v.kind === 'right' ? null : v);
    setFlash({ sq, good: v.kind !== 'wrong' });
    if (v.kind === 'wrong') sound.play('error');
  };

  const submit = (uci: string) => {
    const v = judge(line, s, fen, uci);
    const sq = uci.slice(2, 4) as Square;
    if (!v) return;
    if (v.kind !== 'engine') return show(v, sq);
    const my = ++token.current;
    setChecking(v.san);
    setVerdict(null);
    const timeout = new Promise<undefined>((r) => window.setTimeout(() => r(undefined), ENGINE_TIMEOUT_MS));
    void Promise.race([analyzer.evaluate(v.fen, MIN_JUDGE_DEPTH), timeout]).then((ev) => {
      if (my !== token.current) return;
      setChecking(null);
      show(engineVerdict(line, v, ev ?? analyzer.get(v.fen)), sq);
    });
  };

  const play = (from: Square, to: Square) => {
    setSelected(null);
    if (!legal.some((u) => u.startsWith(from + to))) return; // not a chess move: just drop the selection
    if (legal.includes(`${from + to}q`)) setPromo({ from, to });
    else submit(from + to);
  };

  const onSquare = (sq: Square) => {
    if (!myTurn) return;
    if (selected && selected !== sq && legal.some((u) => u.startsWith(selected + sq)))
      return play(selected, sq);
    setSelected(selected === sq || !legal.some((u) => u.startsWith(sq)) ? null : sq);
  };

  const askHint = () => {
    setS(hint(line, s));
    setVerdict(null);
  };

  const restart = () => {
    token.current++;
    recorded.current = false;
    setS(startStudy(line));
    setSelected(null);
    setPromo(null);
    setVerdict(null);
    setChecking(null);
  };

  const last = s.ply > 0 ? line.uci[s.ply - 1] : undefined;
  const dests = selected
    ? legal.filter((u) => u.startsWith(selected)).map((u) => u.slice(2, 4) as Square)
    : [];

  // The status: what happened with the learner's move, or what to do now.
  let status: React.ReactNode;
  let bad = false;
  if (checking) status = t('st.checking', { san: checking });
  else if (s.done) status = s.mistakes ? t('st.doneWith', { n: s.mistakes }) : t('st.doneClean');
  else if (verdict?.kind === 'wrong') {
    bad = true;
    const why =
      verdict.why === 'engine'
        ? t('st.wrong.engine', { score: verdict.score ? formatScore(verdict.score) : '' }) +
          (verdict.reply?.length ? ` ${t('st.reply', { moves: verdict.reply.join(' ') })}` : '')
        : t(`st.wrong.${verdict.why}`);
    status = (
      <>
        ✗ <b>{verdict.san}</b> {why}
        {verdict.author && <Variation text={verdict.author.t} />}
        <br />
        <i>{t('st.tryAgain', { n: s.mistakes })}</i>
      </>
    );
  } else if (verdict?.kind === 'good') {
    const how =
      verdict.how === 'engine'
        ? t(st.goal === 'win' ? 'st.good.engineWin' : 'st.good.engineDraw', {
            score: verdict.score ? formatScore(verdict.score) : '',
          })
        : t(`st.good.${verdict.how}`);
    status = (
      <>
        <b>{verdict.san}</b> — {how}
        {verdict.author && (
          <>
            {' '}
            {t('st.author')} <Variation text={verdict.author.t} />
          </>
        )}
        <br />
        <i>{t('st.findAuthor')}</i>
      </>
    );
  } else if (!learnersTurn(line, s)) status = t('st.wait');
  else if (s.hintLevel === 1) {
    const h = idea(line.san[s.ply] as string);
    status = t('st.hint1', {
      piece: t(`st.piece.${h.piece}`),
      kind: t(`st.kind.${h.kind}`),
      surprise: h.surprising ? t('st.surprise') : '',
    });
  } else if (s.hintLevel === 2) status = t('st.hint2');
  else if (s.hintLevel === 3) status = t('st.hint3');
  else status = s.ply === 0 ? t('st.first') : t('st.turn');

  // After a move: its comment and the author's variations instead of it.
  const comment = s.ply > 0 ? line.com[String(s.ply)] : undefined;
  const vars = s.ply > 0 ? variationsAt(line, s.ply - 1) : [];

  return (
    <section className="play train study">
      <div className="board-col">
        <Board
          fen={fen}
          orientation={line.side}
          interactive={myTurn}
          selected={selected}
          dests={dests}
          hints={hintSquares(line, s) as Square[]}
          badges={flash ? { [flash.sq]: flash.good ? '✓' : '✗' } : {}}
          lastMove={last ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square] : null}
          onSquare={onSquare}
          onDrop={play}
          canDrag={(_sq: Square, piece: PieceCode) => myTurn && piece[0] === line.side}
          promotion={
            promo && myTurn
              ? {
                  to: promo.to,
                  color: line.side,
                  onPick: (p: PromoPiece | null) => {
                    setPromo(null);
                    if (p) submit(promo.from + promo.to + p);
                  },
                }
              : null
          }
          label={t('st.board')}
        />
        <div className="row nav">
          <button type="button" onClick={askHint} disabled={!myTurn || s.hintLevel === 3}>
            <Icon name="bulb" />
            {t('train.hint')}
          </button>
          <button type="button" onClick={restart}>
            <Icon name="restart" />
            {t('train.restart')}
          </button>
        </div>
        <p className={`status-line${bad ? ' bad' : ''}`} role="status">
          {status}
        </p>
      </div>
      <div className="side-col">
        <button type="button" className="ghost back" onClick={back}>
          <Icon name="chev-l" />
          {section.name}
        </button>
        <h1>{t('st.title', { num: st.num, author: st.author, year: st.year ? `, ${st.year}` : '' })}</h1>
        <div className="row train-meta">
          <span className="chip">{t(st.goal === 'win' ? 'st.goal.win' : 'st.goal.draw')}</span>
          <span data-testid="st-mistakes" className={s.mistakes ? 'bad' : ''}>
            {t('train.mistakes', { n: s.mistakes })}
          </span>
        </div>
        {st.about && s.ply === 0 && <div className="card comment">{st.about}</div>}
        {s.ply > 0 && (comment || vars.length > 0) && (
          <div className="card comment" aria-live="polite" data-testid="st-notes">
            <b className="last-san">{bareSan(line.san[s.ply - 1] as string)}</b>
            {comment ? ` — ${comment}` : ''}
            {vars.map((v) => (
              <Variation key={v.u} text={v.t} />
            ))}
          </div>
        )}
        {s.done && (
          <div className={`card summary${s.mistakes ? '' : ' clean'}`} data-testid="st-done">
            <p className="big">{s.mistakes ? t('st.doneWith', { n: s.mistakes }) : t('st.doneClean')}</p>
            <div className="row">
              <button type="button" className="primary" onClick={restart}>
                {t('train.again')}
              </button>
              <button type="button" className="ghost" onClick={onView}>
                {t('st.view')}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
