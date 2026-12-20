import type { Square } from '@sevenchess/board';
import { START_FEN } from '@sevenchess/core';
import { useEffect, useState } from 'react';
import { useProgress } from '../../app/services';
import { Board } from '../../components/Board';
import { Icon } from '../../components/Icon';
import { plural, t } from '../../i18n';
import { recordOf, type SidePref, useCoords } from './game';
import {
  CALM_COUNT,
  type CoordsRound,
  fileSquares,
  hintSquares,
  STREAK_AT,
  stars,
  TIME_MS,
  toNextStar,
  why,
} from './rules';

const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1';

export const fmtTime = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? t('coords.sec', { n: s }) : t('coords.min', { m: Math.floor(s / 60), s: s % 60 });
};

/** A square's name with the file and the rank in different colours. */
const Name = ({ sq }: { sq: string }) => (
  <b className="sqname">
    <span className="cf">{sq[0]}</span>
    <span className="cr">{sq[1]}</span>
  </b>
);

export function CoordsScreen() {
  const phase = useCoords((s) => s.phase);
  const leave = useCoords((s) => s.leave);
  // Leaving the screen stops the round.
  useEffect(() => () => leave(), [leave]);
  return phase === 'setup' ? <Setup /> : <Game />;
}

function Setup() {
  const { prefs, setPrefs, start } = useCoords();
  const stats = useProgress((s) => s.snap?.stats);
  const records = (['w', 'b'] as const).flatMap((side) => {
    const v = recordOf(stats, prefs.mode, side);
    if (v === null) return [];
    const who = t(side === 'w' ? 'coords.white' : 'coords.black');
    return [
      prefs.mode === 'time'
        ? t('coords.recordTime', { side: who, n: v })
        : t('coords.recordCalm', { side: who, t: fmtTime(v) }),
    ];
  });
  const sides: [SidePref, string][] = [
    ['w', t('coords.white')],
    ['b', t('coords.black')],
    ['random', t('coords.random')],
  ];
  return (
    <section className="play coords-setup">
      <div className="board-col">
        {/* The board as the round will show it: the side, the letters and the pieces follow the choices. */}
        <Board
          fen={prefs.pieces ? START_FEN : EMPTY}
          orientation={prefs.side === 'b' ? 'b' : 'w'}
          coordinates={prefs.labels}
          interactive={false}
          canDrag={() => false}
          label={t('coords.title')}
        />
      </div>
      <div className="side-col">
        <h1>{t('coords.title')}</h1>
        <p className="muted">{t('coords.how')}</p>
        <h2>{t('coords.mode')}</h2>
        <div className="levels">
          {(['calm', 'time'] as const).map((m) => (
            <button
              type="button"
              key={m}
              className={`chip${prefs.mode === m ? ' on' : ''}`}
              aria-pressed={prefs.mode === m}
              onClick={() => setPrefs({ mode: m })}
            >
              <b>{t(m === 'calm' ? 'coords.calm' : 'coords.time')}</b>
              <small>{t(m === 'calm' ? 'coords.calmAbout' : 'coords.timeAbout')}</small>
            </button>
          ))}
        </div>
        <h2>{t('coords.side')}</h2>
        <div className="row seg">
          {sides.map(([v, label]) => (
            <button
              type="button"
              key={v}
              className={`chip${prefs.side === v ? ' on' : ''}`}
              aria-pressed={prefs.side === v}
              onClick={() => setPrefs({ side: v })}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={prefs.labels}
            onChange={(e) => setPrefs({ labels: e.target.checked })}
          />
          {t('coords.labels')}
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={prefs.pieces}
            onChange={(e) => setPrefs({ pieces: e.target.checked })}
          />
          {t('coords.pieces')}
        </label>
        {records.length > 0 && (
          <ul className="records">
            {records.map((r) => (
              <li key={r}>
                <Icon name="trophy" />
                {r}
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="primary big-btn" onClick={() => start()}>
          {t('coords.start')}
        </button>
      </div>
    </section>
  );
}

function message(round: CoordsRound, last: { sq: Square; result: string } | null, phase: string) {
  if (phase === 'countdown')
    return { text: t(round.side === 'w' ? 'coords.readyW' : 'coords.readyB'), bad: false };
  if (!last || last.result === 'ignored')
    return { text: t(round.mode === 'time' ? 'coords.liveTime' : 'coords.liveCalm'), bad: false };
  if (last.result === 'hit') {
    if ((STREAK_AT as readonly number[]).includes(round.streak))
      return { text: t(`coords.streak${round.streak}`), bad: false, big: true };
    const cheers = t('coords.cheers').split('|');
    const cheer = cheers[round.score % cheers.length] as string;
    return {
      text: `${cheer} ${last.sq}${round.streak >= 3 ? ` · ${t('coords.inRow', { n: round.streak })}` : ''}`,
      bad: false,
    };
  }
  const w = why(round, last.sq);
  const tg = round.target;
  const ords = t('coords.ords').split('|');
  const fo = ords[w.fileFromLeft - 1] as string;
  const ro = ords[w.rankFromBottom - 1] as string;
  let how: string;
  if (round.mode === 'time') how = t('coords.lookFor', { sq: tg, f: tg[0] as string, r: tg[1] as string });
  else if (w.fileOk) how = t('coords.fileOk', { r: tg[1] as string, ord: ro });
  else if (w.rankOk) how = t('coords.rankOk', { f: tg[0] as string, ord: fo });
  else how = t('coords.both', { f: tg[0] as string, fo, r: tg[1] as string, ro });
  const lit =
    round.mode === 'calm' && round.targetMisses === 2
      ? ` ${t('coords.litFile')}`
      : round.mode === 'calm' && round.targetMisses >= 3
        ? ` ${t('coords.litSquare')}`
        : '';
  return { text: `${t('coords.thisIs', { sq: last.sq })} ${how}${lit}`, bad: true };
}

function Game() {
  const s = useCoords();
  const round = s.round as CoordsRound;
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (s.phase !== 'live') return;
    const id = window.setInterval(() => {
      const n = performance.now();
      setNow(n);
      useCoords.getState().tick(n);
    }, 100);
    return () => window.clearInterval(id);
  }, [s.phase]);
  // The flash of the last tap lasts a moment.
  const [flashOn, setFlashOn] = useState(false);
  useEffect(() => {
    if (!s.last) return;
    setFlashOn(true);
    const id = window.setTimeout(() => setFlashOn(false), 700);
    return () => window.clearTimeout(id);
  }, [s.last]);

  const live = s.phase === 'live';
  const left =
    round.mode === 'time' ? (live ? Math.max(0, s.endsAt - now) : s.phase === 'over' ? 0 : TIME_MS) : 0;
  const hint = hintSquares(round);
  const hints: Square[] = hint.square ? [hint.square] : hint.file ? fileSquares(hint.file) : [];
  const msg = message(round, s.last, s.phase);
  const bar = round.mode === 'time' ? left / TIME_MS : round.score / CALM_COUNT;

  return (
    <section className="coords-game">
      <div className={`co-top${round.mode === 'time' && live && left < 5500 ? ' hurry' : ''}`}>
        <div className="co-stat">
          <small>{t('coords.found')}</small>
          <b data-testid="co-score">{round.mode === 'time' ? round.score : `${round.score}/${CALM_COUNT}`}</b>
        </div>
        <div className="co-target" data-testid="co-target" aria-live="polite">
          {live ? <Name key={`${round.target}${round.score}`} sq={round.target} /> : '?'}
        </div>
        <div className="co-stat">
          <small>{t(round.mode === 'time' ? 'coords.seconds' : 'coords.misses')}</small>
          <b data-testid="co-right">{round.mode === 'time' ? Math.ceil(left / 1000) : round.misses}</b>
        </div>
        <div className="co-bar" aria-hidden="true">
          <i style={{ transform: `scaleX(${bar})` }} />
        </div>
      </div>
      <div className="board-col">
        <div className="board-wrap">
          <Board
            fen={s.prefs.pieces ? START_FEN : EMPTY}
            orientation={round.side}
            coordinates={s.prefs.labels}
            interactive={live}
            hints={hints}
            badges={
              flashOn && s.last && s.last.result !== 'ignored'
                ? { [s.last.sq]: s.last.result === 'hit' ? '+1' : s.last.sq }
                : {}
            }
            canDrag={() => false}
            onSquare={(sq) => useCoords.getState().tap(sq)}
            label={t('coords.title')}
          />
          {s.phase === 'countdown' && (
            <div className="co-over" data-testid="co-countdown">
              <div className={`co-cd${s.count === 0 ? ' go' : ''}`} key={s.count}>
                {s.count === 0 ? t('coords.go') : s.count}
              </div>
            </div>
          )}
          {s.phase === 'over' && <Result />}
        </div>
      </div>
      {s.phase !== 'over' && (
        <p className={`status-line${msg.bad ? ' bad' : ''}${msg.big ? ' big' : ''}`} role="status">
          {msg.text}
        </p>
      )}
      {s.phase !== 'over' && (
        <div className="row nav">
          <button type="button" onClick={s.leave}>
            <Icon name="chev-l" />
            {t('coords.exit')}
          </button>
        </div>
      )}
    </section>
  );
}

function Result() {
  const s = useCoords();
  const round = s.round as CoordsRound;
  const st = stars(round);
  const dur = s.finishedAt - s.startedAt;
  const old = s.recordBefore;
  const record =
    round.mode === 'time'
      ? round.score > 0 && (old === null || round.score > old)
      : old === null || dur < old;
  const next = toNextStar(round);
  return (
    <div className="co-over" role="dialog" aria-label="Результат">
      <div className="co-res" data-testid="co-result">
        <div className="co-stars" role="img" aria-label={`${st} / 3`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < st ? 'on' : ''}>
              ★
            </span>
          ))}
        </div>
        <div className="co-big">{round.mode === 'time' ? round.score : fmtTime(dur)}</div>
        <div className="co-sub">
          {round.mode === 'time'
            ? t('coords.in30', { n: round.score, w: plural(round.score, t('coords.squares')) })
            : round.misses
              ? t('coords.calmDone', { n: round.misses })
              : t('coords.calmClean')}
        </div>
        <div className="co-cheer">{t(`coords.cheer${st}`)}</div>
        {record ? (
          <div className="co-new">{t(old === null ? 'coords.firstRecord' : 'coords.newRecord')}</div>
        ) : (
          old !== null && (
            <div className="co-sub">
              {t('coords.record', { v: round.mode === 'time' ? old : fmtTime(old) })}
            </div>
          )
        )}
        {next > 0 && (
          <div className="co-sub">
            {t('coords.nextStar', { n: next, w: plural(next, t('coords.squares')) })}
          </div>
        )}
        {round.bestStreak >= 3 && (
          <div className="co-sub">{t('coords.bestStreak', { n: round.bestStreak })}</div>
        )}
        <div className="row">
          <button type="button" onClick={s.leave}>
            {t('coords.exit')}
          </button>
          <button type="button" className="primary" onClick={() => s.start()}>
            <Icon name="restart" />
            {t('coords.again')}
          </button>
        </div>
      </div>
    </div>
  );
}
