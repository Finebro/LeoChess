import type { PieceCode, Square } from '@sevenchess/board';
import { legalUcis, moveNumberLabel, ucisToSan } from '@sevenchess/core';
import { useEffect, useMemo, useState } from 'react';
import { useProgress } from '../../app/services';
import { Board } from '../../components/Board';
import { checkSquare } from '../../components/check';
import { Icon } from '../../components/Icon';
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

/**
 * Puzzles start at once: the board shows a puzzle as soon as the screen opens. Which puzzles — difficulty,
 * theme, the puzzle of the day — is chosen beside the board, and a change loads a fitting puzzle right away.
 */
export function PuzzlesScreen() {
  const phase = usePuzzles((s) => s.phase);
  const leave = usePuzzles((s) => s.leave);
  useEffect(() => {
    if (usePuzzles.getState().phase === 'setup') void usePuzzles.getState().next();
    return () => leave();
  }, [leave]);
  return phase === 'setup' ? null : <Solve />;
}

/** Which puzzles: chips beside the board. Choosing one loads a new puzzle of that kind. */
function Prefs() {
  const { prefs, setPrefs, next, daily } = usePuzzles();
  const st = useProgress((s) => s.snap?.stats.puzzles);
  const pick = (patch: Parameters<typeof setPrefs>[0]) => {
    setPrefs(patch);
    void next();
  };
  return (
    <div className="puz-prefs">
      <fieldset className="levels compact">
        <legend className="sr">{t('puz.difficulty')}</legend>
        {DIFFICULTIES.map((d) => (
          <button
            type="button"
            key={d}
            className={`chip${prefs.difficulty === d && !daily ? ' on' : ''}`}
            aria-pressed={prefs.difficulty === d && !daily}
            title={DIFFICULTY_RANGE[d]}
            onClick={() => pick({ difficulty: d })}
          >
            {t(`puz.${d}`)}
          </button>
        ))}
      </fieldset>
      <details className="puz-themes">
        <summary>
          {t('puz.theme')}: <b>{themeName(prefs.theme)}</b>
        </summary>
        <div className="row seg">
          {THEMES.map((th) => (
            <button
              type="button"
              key={th}
              className={`chip${prefs.theme === th ? ' on' : ''}`}
              aria-pressed={prefs.theme === th}
              onClick={() => pick({ theme: th })}
            >
              {themeName(th)}
            </button>
          ))}
        </div>
      </details>
      <button type="button" className={daily ? 'chip on' : 'chip'} onClick={() => void next(true)}>
        <Icon name="star" />
        {t('puz.daily')}
      </button>
      {st && st.attempted > 0 && (
        <p className="records small">
          {t('puz.stats', { solved: st.solved, clean: st.clean, streak: st.streak, best: st.bestStreak })}
        </p>
      )}
      <p className="muted small">{t('puz.source')}</p>
    </div>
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
            <Icon name="bulb" />
            {t('puz.hint')}
          </button>
          <button type="button" onClick={st.showSolution} disabled={!myTurn}>
            <Icon name="eye" />
            {t('puz.show')}
          </button>
          <button
            type="button"
            className={done || phase === 'error' ? 'primary' : ''}
            onClick={() => void st.next(false)}
            disabled={phase === 'loading'}
          >
            {t('puz.next')}
            <Icon name="chev-r" />
          </button>
        </div>
      </div>
      <div className="side-col">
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
        <Prefs />
      </div>
    </section>
  );
}
