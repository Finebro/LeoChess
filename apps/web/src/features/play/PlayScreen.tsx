import type { Arrow, Square } from '@sevenchess/board';
import { type Color, moveNumberLabel, START_FEN } from '@sevenchess/core';
import { BOT_LEVELS, LEVELS, type PlyReview } from '@sevenchess/engine';
import { useEffect, useMemo, useState } from 'react';
import { activeProfile, useProfiles } from '../../app/profiles';
import { analyzer } from '../../app/services';
import { Board } from '../../components/Board';
import { checkSquare } from '../../components/check';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { playScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import { Leopard } from '../mascot/Leopard';
import { fmtClock, left, TIMES } from './clock';
import { movesFrom, usePlay } from './game';
import { material, type Taken } from './material';

/** Short marks shown next to a move and on the board, like chess.com. */
export const LABEL_MARK: Record<PlyReview['label'], string> = {
  book: '📖',
  best: '★',
  excellent: '!',
  good: '✓',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};

export function PlayScreen() {
  const s = usePlay();
  const me = useProfiles(activeProfile);
  const g = s.game;
  useChatScene(
    useMemo(
      () =>
        g
          ? playScene({
              levelName: t(LEVELS[g.level].name),
              level: g.level,
              rating: LEVELS[g.level].rating,
              side: g.side,
              start: g.fens[0] as string,
              ucis: g.ucis,
              fen: g.fens.at(-1) as string,
              over: !!g.result,
            })
          : null,
      [g],
    ),
  );
  if (!g) return <Setup />;
  const fen = g.fens.at(-1) as string;
  const myTurn = !g.result && fen.split(' ')[1] === g.side;
  const last = g.ucis.at(-1);
  const lastReview = s.review.at(-1);
  const arrows: Arrow[] = [];
  if (s.hint) arrows.push({ from: s.hint[0], to: s.hint[1], brush: 'best' });
  // After a mistake of the learner, show what was better.
  if (
    lastReview &&
    lastReview.mover === g.side &&
    lastReview.best &&
    ['inaccuracy', 'mistake', 'blunder'].includes(lastReview.label)
  )
    arrows.push({
      from: lastReview.best.slice(0, 2) as Square,
      to: lastReview.best.slice(2, 4) as Square,
      brush: 'good',
    });

  return (
    <section className="play">
      <div className="board-col">
        <PlayerBar color={g.side === 'w' ? 'b' : 'w'} name={t(LEVELS[g.level].name)} />
        <Board
          fen={fen}
          orientation={g.side}
          interactive={myTurn && !s.paused}
          selected={s.selected}
          dests={s.selected ? movesFrom(fen, s.selected).map((m) => m.to) : []}
          lastMove={last ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square] : null}
          check={checkSquare(fen)}
          arrows={arrows}
          badges={last && lastReview ? { [last.slice(2, 4)]: LABEL_MARK[lastReview.label] } : {}}
          onSquare={s.tap}
          onDrop={s.drop}
          promotion={s.promo ? { to: s.promo.to, color: g.side, onPick: s.promote } : null}
          canDrag={(_sq, p) => myTurn && p[0] === g.side}
          label={t('play.title')}
        />
        <PlayerBar color={g.side} name={me.name} />
      </div>
      <div className="side-col">
        <Status />
        <div className="row">
          {g.result ? (
            <button type="button" className="primary" onClick={s.start}>
              {t('play.new')}
            </button>
          ) : s.paused ? (
            <>
              <button type="button" className="primary" onClick={s.resume}>
                <Icon name="play" />
                {t('play.resume')}
              </button>
              <button type="button" onClick={s.start}>
                {t('play.new')}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => void s.askHint()} disabled={!myTurn}>
                {t('play.hint')}
              </button>
              <button type="button" onClick={s.undo} disabled={!g.ucis.length || s.thinking}>
                {t('play.undo')}
              </button>
              <button type="button" onClick={s.resign}>
                {t('play.resign')}
              </button>
              <button type="button" className="ghost" onClick={s.pause}>
                <Icon name="pause" />
                {t('play.pause')}
              </button>
            </>
          )}
          {(g.result || s.paused) && (
            <button type="button" className="ghost" onClick={s.leave} aria-label={t('play.leave')}>
              <Icon name="x" />
            </button>
          )}
        </div>
        <MoveList sans={g.sans} review={s.review} />
        {g.result && <Summary />}
      </div>
    </section>
  );
}

function PlayerBar({ color, name }: { color: Color; name: string }) {
  const g = usePlay((s) => s.game);
  const tick = usePlay((s) => s.tick);
  const [now, setNow] = useState(() => performance.now());
  const clock = g?.clock;
  const running = !!clock?.running && !g?.result;
  // While a clock runs, both bars redraw every 100 ms; one of them also checks the flag.
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setNow(performance.now());
      if (color === 'w') tick();
    }, 100);
    return () => window.clearInterval(id);
  }, [running, color, tick]);
  const ms = clock ? left(clock, color, running ? now : clock.stamp) : 0;
  const fen = g?.fens.at(-1);
  const mat = useMemo(() => (fen ? material(fen) : null), [fen]);
  return (
    <div className="player-bar">
      <i className={`dot ${color}`} aria-hidden="true" />
      {name}
      {mat && <Captured taken={mat.taken[color]} plus={mat.plus[color]} color={color} />}
      {clock && (
        <span
          className={`clock${clock.running === color && !g?.result ? ' run' : ''}${ms < 10_000 ? ' low' : ''}`}
          data-testid={`clock-${color}`}
          role="timer"
          aria-label={t('play.clock', { who: name })}
        >
          {fmtClock(ms)}
        </span>
      )}
    </div>
  );
}

const GLYPH: Record<Taken, string> = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

/** Pieces this player has captured (in the opponent's colour) and the material advantage. */
function Captured({ taken, plus, color }: { taken: Taken[]; plus: number; color: Color }) {
  if (!taken.length && !plus) return null;
  return (
    <span className="capt" data-testid={`capt-${color}`}>
      <span
        className={`capt-pcs ${color === 'w' ? 'of-b' : 'of-w'}`}
        role="img"
        aria-label={t('play.captured', { n: taken.length })}
      >
        {taken.map((k) => GLYPH[k]).join('')}
      </span>
      {plus > 0 && <b className="capt-plus">+{plus}</b>}
    </span>
  );
}

function Status() {
  const { game: g, thinking, review, paused } = usePlay();
  if (!g) return null;
  const last = review.at(-1);
  let text = paused ? t('play.paused') : thinking ? t('play.thinking') : t('play.yourMove');
  if (g.result) {
    const won = (g.result === '1-0' && g.side === 'w') || (g.result === '0-1' && g.side === 'b');
    text = g.result === '1/2-1/2' ? t('play.draw') : won ? t('play.won') : t('play.lost');
    if (g.reason === 'time')
      text = g.result === '1/2-1/2' ? t('play.flagDraw') : won ? t('play.flagWon') : t('play.flagLost');
  }
  return (
    <div className="status" role="status" aria-live="polite">
      <Leopard mini size={54} />
      <b>{text}</b>
      {last && last.mover === g.side && (
        <span className={`label-chip ${last.label}`}>
          {LABEL_MARK[last.label]} {t(`label.${last.label}`)}
        </span>
      )}
      {analyzer.flavour() === 'none' && <small>{t('play.engine.none')}</small>}
    </div>
  );
}

function MoveList({ sans, review }: { sans: string[]; review: (PlyReview | null)[] }) {
  const rows = useMemo(() => {
    const out: { n: string; w?: number; b?: number }[] = [];
    sans.forEach((_, i) => {
      if (i % 2 === 0) out.push({ n: moveNumberLabel(i).replace('.', ''), w: i });
      else (out.at(-1) as { b?: number }).b = i;
    });
    return out;
  }, [sans]);
  const cell = (i?: number) => {
    if (i === undefined) return <span />;
    const r = review[i];
    return (
      <span className={`mv ${r?.label ?? ''}`} title={r ? t(`label.${r.label}`) : undefined}>
        {sans[i]}
        {r && <sup>{LABEL_MARK[r.label]}</sup>}
      </span>
    );
  };
  return (
    <ol className="moves" aria-label="Ходи">
      {rows.map((r) => (
        <li key={r.n}>
          <span className="mn">{r.n}.</span>
          {cell(r.w)}
          {cell(r.b)}
        </li>
      ))}
    </ol>
  );
}

function Summary() {
  const { game: g, review } = usePlay();
  if (!g) return null;
  const mine = review.filter((r): r is PlyReview => !!r && r.mover === g.side);
  const counts = new Map<string, number>();
  for (const r of mine) counts.set(r.label, (counts.get(r.label) ?? 0) + 1);
  const acc = mine.length ? Math.round(mine.reduce((a, r) => a + r.accuracy, 0) / mine.length) : null;
  return (
    <div className="card summary">
      {acc !== null ? (
        <p className="big">
          {t('play.accuracy')}: <b>{acc}%</b>
        </p>
      ) : (
        <p>{t('play.reviewing')}</p>
      )}
      <ul className="label-counts">
        {[...counts].map(([label, n]) => (
          <li key={label} className={`label-chip ${label}`}>
            {LABEL_MARK[label as PlyReview['label']]} {t(`label.${label}`)}: {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Before a game: the board is already set up; the choices sit beside it and one tap starts. */
function Setup() {
  const s = usePlay();
  return (
    <section className="play play-setup">
      <div className="board-col">
        <Board
          fen={START_FEN}
          orientation={s.sidePref === 'b' ? 'b' : 'w'}
          interactive={false}
          canDrag={() => false}
          label={t('play.title')}
        />
      </div>
      <div className="side-col setup">
        <h1>{t('play.title')}</h1>
        <h2>{t('play.level')}</h2>
        <div className="levels">
          {BOT_LEVELS.map((l) => (
            <button
              type="button"
              key={l}
              className={s.level === l ? 'chip on' : 'chip'}
              aria-pressed={s.level === l}
              onClick={() => s.setLevel(l)}
            >
              <b>{l}</b> {t(LEVELS[l].name)}
            </button>
          ))}
        </div>
        <h2>{t('play.side')}</h2>
        <div className="row">
          {(['w', 'b', 'random'] as const).map((c) => (
            <button
              type="button"
              key={c}
              className={s.sidePref === c ? 'chip on' : 'chip'}
              aria-pressed={s.sidePref === c}
              onClick={() => s.setSide(c)}
            >
              {t(c === 'w' ? 'play.white' : c === 'b' ? 'play.black' : 'play.random')}
            </button>
          ))}
        </div>
        <h2>{t('play.time')}</h2>
        <div className="row">
          {TIMES.map((m) => (
            <button
              type="button"
              key={m}
              className={s.minutes === m ? 'chip on' : 'chip'}
              aria-pressed={s.minutes === m}
              onClick={() => s.setMinutes(m)}
            >
              {m === 0 ? t('play.time.none') : m === 60 ? t('play.time.hour') : t('play.time.min', { n: m })}
            </button>
          ))}
        </div>
        <button type="button" className="primary big" onClick={s.start}>
          {t('play.start')}
        </button>
      </div>
    </section>
  );
}
