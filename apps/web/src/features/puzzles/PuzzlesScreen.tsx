import type { PieceCode, Square } from '@sevenchess/board';
import { legalUcis, moveNumberLabel, ucisToSan } from '@sevenchess/core';
import { useEffect, useMemo, useState } from 'react';
import { useProgress } from '../../app/services';
import { Board } from '../../components/Board';
import { checkSquare } from '../../components/check';
import { t } from '../../i18n';
import { puzzleScene } from '../chat/scenes';
import { useChatScene } from '../chat/store';
import { DIFFICULTIES, DIFFICULTY_RANGE, THEMES } from './lichess';
import { current, hintSquares, learnersTurn, type Puzzle, type Solving } from './puzzle';
import { usePuzzles } from './store';

const themeName = (th: string) => (th ? t(`theme.${th}`) : t('puz.anyTheme'));
/** Theme names the app knows (unknown Lichess tags are not shown). */
const knownThemes = (themes: string[]) =>
  themes.map((th) => t(`theme.${th}`)).filter((name, i) => name !== `theme.${themes[i]}`);

export function PuzzlesScreen({ back }: { back(): void }) {
  const phase = usePuzzles((s) => s.phase);
  const leave = usePuzzles((s) => s.leave);
  useEffect(() => () => leave(), [leave]);
  return phase === 'setup' ? <Setup back={back} /> : <Solve />;
}

function Setup({ back }: { back(): void }) {
  const { prefs, setPrefs, next } = usePuzzles();
  const st = useProgress((s) => s.snap?.stats.puzzles);
  return (
    <section className="coords-setup">
      <button type="button" className="ghost back" onClick={back}>
        ← {t('drills.title')}
      </button>
      <h1>{t('puz.title')}</h1>
      <p className="muted">{t('puz.how')}</p>
      <h2>{t('puz.difficulty')}</h2>
      <div className="levels">
        {DIFFICULTIES.map((d) => (
          <button
            type="button"
            key={d}
            className={`chip${prefs.difficulty === d ? ' on' : ''}`}
            aria-pressed={prefs.difficulty === d}
            onClick={() => setPrefs({ difficulty: d })}
          >
            <b>{t(`puz.${d}`)}</b>
            <small>{DIFFICULTY_RANGE[d]}</small>
          </button>
        ))}
      </div>
      <h2>{t('puz.theme')}</h2>
      <div className="row seg">
        {THEMES.map((th) => (
          <button
            type="button"
            key={th}
            className={`chip${prefs.theme === th ? ' on' : ''}`}
            aria-pressed={prefs.theme === th}
            onClick={() => setPrefs({ theme: th })}
          >
            {themeName(th)}
          </button>
        ))}
      </div>
      {st && st.attempted > 0 && (
        <p className="records">
          {t('puz.stats', { solved: st.solved, clean: st.clean, streak: st.streak, best: st.bestStreak })}
        </p>
      )}
      <button type="button" className="primary big-btn" onClick={() => void next()}>
        {t('puz.start')}
      </button>
      <button type="button" className="wide" onClick={() => void next(true)}>
        ⭐ {t('puz.daily')}
      </button>
      <p className="muted small">{t('puz.source')}</p>
    </section>
  );
}

function status(p: Puzzle | null, s: Solving | null, phase: string, note: string, streak: number): string {
  if (phase === 'loading') return t('puz.loading');
  if (phase === 'error') return t('puz.offline');
  if (!p || !s) return '';
  const lastSan = s.sans.at(-1) ?? '';
  switch (note) {
    case 'watch':
      return t('puz.watch');
    case 'find':
      return t('puz.find', {
        san: ucisToSan(p.fen0, [p.lastMove])[0] ?? '',
        side: t(p.side === 'w' ? 'puz.forWhite' : 'puz.forBlack'),
      });
    case 'right':
      return t('puz.right', { san: lastSan });
    case 'goOn':
      return t('puz.goOn', { san: lastSan });
    case 'wrong':
      return t('puz.wrong');
    case 'hint1':
      return t('puz.hint1');
    case 'hint2':
      return t('puz.hint2');
    case 'shown':
      return t('puz.shown', { sans: s.sans.join(' ') });
    default:
      return s.failed
        ? t(s.hinted ? 'puz.solvedHint' : 'puz.solvedRetry')
        : s.hinted
          ? t('puz.solvedHint')
          : t('puz.solvedClean', { streak });
  }
}

function Solve() {
  const st = usePuzzles();
  const streak = useProgress((s) => s.snap?.stats.puzzles.streak ?? 0);
  const { puzzle: p, s, phase } = st;
  const [selected, setSelected] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!st.last) return;
    setFlash(true);
    const id = window.setTimeout(() => setFlash(false), 900);
    return () => window.clearTimeout(id);
  }, [st.last]);

  const fen = p && s ? (phase === 'intro' ? p.fen0 : current(s)) : '8/8/8/8/8/8/8/8 w - - 0 1';
  const myTurn = !!p && !!s && phase === 'solve' && learnersTurn(p, s);
  const legal = useMemo(() => (myTurn ? legalUcis(fen) : []), [fen, myTurn]);
  useChatScene(
    useMemo(
      () =>
        p && s
          ? puzzleScene({
              rating: p.rating,
              themes: knownThemes(p.themes),
              side: p.side,
              start: p.fen0,
              ucis: phase === 'intro' ? [] : [p.lastMove, ...s.ucis],
              fen,
              rest: myTurn ? p.solution.slice(s.ucis.length) : null,
              done: s.done,
              failed: s.failed,
            })
          : null,
      [p, s, phase, fen, myTurn],
    ),
  );
  const lastUci = p && s ? (phase === 'intro' ? null : (s.ucis.at(-1) ?? p.lastMove)) : null;

  const play = (from: Square, to: Square) => {
    setSelected(null);
    if (!legal.some((u) => u.startsWith(from + to))) return;
    // A pawn to the last rank: the learner chooses the piece (it must match the solution, unless it mates).
    if (legal.includes(`${from + to}q`)) setPromo({ from, to });
    else st.move(from + to);
  };
  const onSquare = (sq: Square) => {
    if (!myTurn) return;
    if (selected && selected !== sq && legal.some((u) => u.startsWith(selected + sq)))
      return play(selected, sq);
    setSelected(selected === sq || !legal.some((u) => u.startsWith(sq)) ? null : sq);
  };
  const dests = selected
    ? legal.filter((u) => u.startsWith(selected)).map((u) => u.slice(2, 4) as Square)
    : [];
  const done = phase === 'done';
  const msg = status(p, s, phase, st.note, streak);
  const themes = p ? knownThemes(p.themes) : [];

  return (
    <section className="play puzzle">
      <div className="board-col">
        <Board
          fen={fen}
          orientation={p?.side ?? 'w'}
          interactive={myTurn}
          selected={selected}
          dests={dests}
          check={checkSquare(fen)}
          hints={p && s ? (hintSquares(p, s) as Square[]) : []}
          badges={flash && st.last ? { [st.last.sq]: st.last.result === 'right' ? '✓' : '✗' } : {}}
          lastMove={lastUci ? [lastUci.slice(0, 2) as Square, lastUci.slice(2, 4) as Square] : null}
          onSquare={onSquare}
          onDrop={play}
          promotion={
            promo && p && myTurn
              ? {
                  to: promo.to,
                  color: p.side,
                  onPick: (piece) => {
                    setPromo(null);
                    if (piece) st.move(promo.from + promo.to + piece);
                  },
                }
              : null
          }
          canDrag={(_sq: Square, piece: PieceCode) => myTurn && piece[0] === p?.side}
          label={t('puz.board')}
        />
        <p className={`status-line${st.note === 'wrong' && !done ? ' bad' : ''}`} role="status">
          {msg}
        </p>
        <div className="row nav">
          <button type="button" onClick={st.askHint} disabled={!myTurn || s?.hintLevel === 2}>
            💡 {t('puz.hint')}
          </button>
          <button type="button" onClick={st.showSolution} disabled={!myTurn}>
            👁 {t('puz.show')}
          </button>
          <button
            type="button"
            className={done || phase === 'error' ? 'primary' : ''}
            onClick={() => void st.next(false)}
            disabled={phase === 'loading'}
          >
            {t('puz.next')} →
          </button>
        </div>
      </div>
      <div className="side-col">
        <button type="button" className="ghost back" onClick={st.leave}>
          ← {t('puz.settings')}
        </button>
        <h1>{st.daily ? t('puz.daily') : t('puz.title')}</h1>
        {p && (
          <p className="muted" data-testid="puz-info">
            {t('puz.rating', { n: p.rating })} ·{' '}
            {done
              ? themes.length
                ? t('puz.themes', { list: themes.join(', ') })
                : ''
              : t('puz.themesLater')}
          </p>
        )}
        {p && s && s.sans.length > 0 && (
          <ol className="moves inline" data-testid="puz-moves">
            {s.sans.map((san, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a ply is its index; the list never reorders
              <li key={i}>
                <span className="mv">
                  {i === 0 || (p.ply + i) % 2 === 0 ? `${moveNumberLabel(p.ply + i)} ` : ''}
                  {san}
                </span>
              </li>
            ))}
          </ol>
        )}
        {done && p && (
          <p>
            <a href={`https://lichess.org/training/${p.id}`} target="_blank" rel="noopener noreferrer">
              {t('puz.onLichess')} ↗
            </a>
          </p>
        )}
      </div>
    </section>
  );
}
