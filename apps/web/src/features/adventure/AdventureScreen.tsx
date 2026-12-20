import type { Line, Section } from '@sevenchess/content';
import { useEffect, useRef, useState } from 'react';
import { activeProfile, useProfiles } from '../../app/profiles';
import { useProgress } from '../../app/services';
import { Icon, type IconName } from '../../components/Icon';
import { plural, t } from '../../i18n';
import { CoordsScreen } from '../coords/CoordsScreen';
import { useCoords } from '../coords/game';
import { type Activity, useHome } from '../home/activity';
import { LinesBoard, useShownLibrary } from '../library/LinesBoard';
import { useLibraryNav } from '../library/nav';
import { freshBeat, MOMENT_MS, type Moment, useMascot } from '../mascot/mascot';
import { usePlay } from '../play/game';
import { PlayScreen } from '../play/PlayScreen';
import { PuzzlesScreen } from '../puzzles/PuzzlesScreen';
import { isStudy } from '../studies/solve';
import { ANIMALS, GOAL, LOOK, linesPassed, linesToday, nextCard, vocative } from './animals';
import { useCoachNote } from './coach';
import './adventure.css';

type Key = Parameters<typeof t>[0];

/**
 * «Граю» — the first screen. A photo banner says what is on the board now; under it three columns:
 * «Мої пригоди» (the sections of the library and the other games), the board, and the coach with today's goal
 * and the next secret card. On a phone: the banner, the board, the coach, then the rest.
 */
export function AdventureScreen() {
  const activity = useHome((s) => s.activity);
  return (
    <section className={`adv act-${activity}`}>
      <Banner />
      <div className="adv-grid">
        <Adventures />
        <div className="adv-center card">
          {activity === 'lines' && <LinesBoard />}
          {activity === 'play' && <PlayScreen />}
          {activity === 'puzzles' && <PuzzlesScreen />}
          {activity === 'coords' && <CoordsScreen />}
        </div>
        <aside className="adv-right">
          <TrainerCard />
          <GoalCard />
          <SecretCard />
        </aside>
      </div>
    </section>
  );
}

/** Moves the learner makes in a line (the other side's moves are played for her). */
function learnerMoves(line: Line): number {
  const first = (line.fen0?.split(' ')[1] ?? 'w') as 'w' | 'b';
  return line.uci.filter((_, i) => (i % 2 === 0 ? first : first === 'w' ? 'b' : 'w') === line.side).length;
}

/** The banner's words: where we are, what this is, what to do. */
function useBannerText(): { kick: string; title: string; sub: string } {
  const activity = useHome((s) => s.activity);
  const { section, line } = useShownLibrary();
  if (activity !== 'lines') {
    const a = activity as Exclude<Activity, 'lines'>;
    return { kick: t(`adv.kick.${a}`), title: t(`adv.title.${a}`), sub: t(`adv.sub.${a}`) };
  }
  if (!section || !line) return { kick: '', title: t('app.loading'), sub: '' };
  const i = section.lines.indexOf(line) + 1;
  const n = section.lines.length;
  if (isStudy(line))
    return {
      kick: t('adv.kick.study', { i, n }),
      title: line.name,
      sub: t('adv.sub.study', { goal: t(line.st?.goal === 'draw' ? 'adv.goal.draw' : 'adv.goal.win') }),
    };
  const mine = learnerMoves(line);
  return {
    kick: t('adv.kick.line', { section: section.name, i, n }),
    title: line.name,
    sub: t('adv.sub.line', {
      side: t(line.side === 'w' ? 'adv.white' : 'adv.black'),
      n: mine,
      moves: plural(mine, t('moves.plural')),
    }),
  };
}

function Banner() {
  const animal = useProfiles((s) => s.animal);
  const { kick, title, sub } = useBannerText();
  return (
    <header className={`banner banner-${animal}`}>
      <img className="banner-img" src={LOOK[animal].hero} alt="" />
      <div className="banner-card">
        {kick && <p className="kick">{kick}</p>}
        <h1 className="banner-title">{title}</h1>
        {sub && <p className="banner-sub">{sub}</p>}
      </div>
      <AnimalSwitch />
    </header>
  );
}

/** Leopard or wolf: the whole app takes the animal's colours, photos and coach. */
export function AnimalSwitch() {
  const { animal, setAnimal } = useProfiles();
  return (
    <fieldset className="animal-switch">
      <legend className="sr">{t('adv.animal')}</legend>
      {ANIMALS.map((a) => (
        <button
          type="button"
          key={a}
          className={animal === a ? 'on' : ''}
          aria-pressed={animal === a}
          aria-label={t(`animal.${a}`)}
          onClick={() => setAnimal(a)}
        >
          <img src={LOOK[a].face} alt="" />
          <span>{t(`animal.${a}`)}</span>
        </button>
      ))}
    </fieldset>
  );
}

/** Classic pieces as the signs of the sections. */
const PIECES = ['wn', 'wb', 'wr', 'wq', 'wk', 'wp'] as const;
const OTHER: { a: Exclude<Activity, 'lines'>; icon: IconName }[] = [
  { a: 'play', icon: 'knight' },
  { a: 'puzzles', icon: 'bolt' },
  { a: 'coords', icon: 'grid' },
];

/** «Мої пригоди»: the sections with how far she got; the open one lists its lines. Then the other games. */
function Adventures() {
  const { shown, section, line } = useShownLibrary();
  const kids = useProfiles(activeProfile).kind === 'kid';
  const runs = useProgress((s) => s.snap?.stats.lines);
  const { activity, open } = useHome();
  const lines = activity === 'lines';
  return (
    <aside className="adv-list card" id="lib-picker">
      <h2>{t('adv.title')}</h2>
      {kids && <p className="muted small">{t('adv.kids')}</p>}
      <ul className="advs">
        {shown.map((s, i) => {
          const on = lines && s.id === section?.id;
          const done = s.lines.filter((l) => runs?.[l.id]).length;
          return (
            <li key={s.id}>
              <button
                type="button"
                className={on ? 'adv-item on' : 'adv-item'}
                aria-expanded={on}
                onClick={() => {
                  if (s.id !== section?.id) useLibraryNav.getState().openSection(s.id);
                  open('lines');
                }}
              >
                <span className="adv-ic">
                  <i className={`pc ${PIECES[i % PIECES.length]}`} />
                </span>
                <span className="adv-tx">
                  <b>{s.name}</b>
                  <small>
                    {t('adv.lines', {
                      done,
                      n: s.lines.length,
                      word: s.lines.length === 1 ? 'лінії' : 'ліній',
                    })}
                  </small>
                  <span className="meter thin" aria-hidden="true">
                    <i style={{ transform: `scaleX(${s.lines.length ? done / s.lines.length : 0})` }} />
                  </span>
                </span>
              </button>
              {on && line && <LineList section={s} line={line} runs={runs} />}
            </li>
          );
        })}
      </ul>
      <p className="adv-more">{t('adv.more')}</p>
      <ul className="advs">
        {OTHER.map(({ a, icon }) => (
          <li key={a}>
            <button
              type="button"
              className={activity === a ? 'adv-item on' : 'adv-item'}
              aria-pressed={activity === a}
              onClick={() => open(a)}
            >
              <span className="adv-ic">
                <Icon name={icon} />
              </span>
              <span className="adv-tx">
                <b>{t(`home.${a}`)}</b>
                <small>{t(`home.${a}.about`)}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function LineList({
  section,
  line,
  runs,
}: {
  section: Section;
  line: Line;
  runs: Record<string, { runs: number; best: number }> | undefined;
}) {
  const here = useRef<HTMLButtonElement>(null);
  return (
    <ul className="lib-lines" aria-label={t('adv.lineList', { name: section.name })}>
      {section.lines.map((l) => {
        const r = runs?.[l.id];
        const cur = l.id === line.id;
        return (
          <li key={l.id}>
            <button
              type="button"
              ref={cur ? here : undefined}
              className={`lib-line${cur ? ' on' : ''}${r ? (r.best === 0 ? ' clean' : ' trained') : ''}`}
              aria-current={cur ? 'true' : undefined}
              onClick={() => useLibraryNav.getState().openLine(l.id)}
            >
              <span className={`dot ${l.side}`} aria-hidden="true" />
              <span className="lib-line-tx">
                {l.name}
                {r && (
                  <small className="runs">
                    {r.best === 0
                      ? t('library.runsClean', { n: r.runs })
                      : t('library.runs', { n: r.runs, best: r.best })}
                  </small>
                )}
              </span>
              {r && (
                <Icon
                  name={r.best === 0 ? 'star' : 'check'}
                  className={r.best === 0 ? 'mark gold' : 'mark'}
                />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** What the coach says after a moment: praise, joy, comfort. */
const WORDS: Partial<Record<Moment, readonly Key[]>> = {
  ok: ['coach.praise1', 'coach.praise2', 'coach.praise3', 'coach.praise4'],
  win: ['coach.win1', 'coach.win2', 'coach.win3'],
  sad: ['coach.comfort1', 'coach.comfort2', 'coach.comfort3', 'coach.comfort4'],
};

/** A word of praise or comfort for a few seconds after something happens anywhere in the app. */
function useMoment(): { text: string; kind: Moment } | null {
  const beat = useMascot((s) => s.beat);
  const [since] = useState(() => Date.now());
  const [note, setNote] = useState<{ text: string; kind: Moment; n: number } | null>(null);
  useEffect(() => {
    const b = freshBeat(beat, since);
    const words = b && WORDS[b.kind];
    if (!b || !words) return;
    setNote({ text: t(words[b.n % words.length] as Key), kind: b.kind, n: b.n });
  }, [beat, since]);
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), MOMENT_MS[note.kind] + 1400);
    return () => window.clearTimeout(timer);
  }, [note]);
  return note;
}

/** The one next thing to do, in a child's words. */
function useAdvice(): string {
  const activity = useHome((s) => s.activity);
  const mode = useLibraryNav((s) => s.mode);
  const { line } = useShownLibrary();
  const name = vocative(useProfiles(activeProfile).name);
  const inGame = usePlay((s) => !!s.game && !s.game.result);
  const coordsOn = useCoords((s) => s.phase !== 'setup');
  if (activity === 'play') return t(inGame ? 'coach.playing' : 'coach.play');
  if (activity === 'coords') return t(coordsOn ? 'coach.coordsOn' : 'coach.coords');
  if (activity === 'puzzles') return t('coach.puzzles');
  if (line && isStudy(line) && mode === 'train') return t('coach.study');
  if (mode === 'train') return t('coach.train', { name });
  if (mode === 'mg') return t('coach.mg');
  if (mode === 'an') return t('coach.an');
  return t('coach.view');
}

function TrainerCard() {
  const animal = useProfiles((s) => s.animal);
  const note = useCoachNote((s) => s.note);
  const advice = useAdvice();
  const moment = useMoment();
  const look = LOOK[animal];
  return (
    <section className="card trainer" aria-label={t('trainer.title')}>
      <p className="eyebrow">{t('trainer.title')}</p>
      <div className="trainer-who">
        <img className="face" src={look.face} alt="" />
        <b>{look.coach}</b>
      </div>
      <p
        className={moment ? `bubble ${moment.kind === 'sad' ? 'comfort' : 'praise'}` : 'bubble'}
        aria-live="polite"
        data-testid="coach-say"
      >
        {moment?.text ?? note ?? advice}
      </p>
    </section>
  );
}

function GoalCard() {
  const stats = useProgress((s) => s.snap?.stats);
  const today = Math.min(GOAL, linesToday(stats));
  const passed = linesPassed(stats);
  const next = nextCard(passed);
  const left = next ? next.need - passed : 0;
  return (
    <section className="card goal">
      <h2>{t('goal.title')}</h2>
      <ol className="slots" data-testid="goal">
        {Array.from({ length: GOAL }, (_, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: the slots are fixed
            key={i}
            className={i < today ? 'on' : ''}
            aria-label={t('goal.slot', {
              i: i + 1,
              state: t(i < today ? 'goal.slot.done' : 'goal.slot.todo'),
            })}
          >
            {i < today && <Icon name="check" />}
          </li>
        ))}
      </ol>
      <p className="muted small">
        {next
          ? t('goal.next', { n: left, word: plural(left, 'лінія|лінії|ліній') })
          : t('goal.all', { n: GOAL, word: plural(GOAL, t('lines.plural')) })}
      </p>
    </section>
  );
}

function SecretCard() {
  const passed = linesPassed(useProgress((s) => s.snap?.stats));
  const next = nextCard(passed);
  const animal = useProfiles((s) => s.animal);
  const photo = next?.photo ?? LOOK[animal].hero;
  return (
    <a className="card secret" href="#collection">
      <h2>{t('secret.title')}</h2>
      <span className={next ? 'secret-ph locked' : 'secret-ph'}>
        <img src={photo} alt="" />
        {next && (
          <span className="lock">
            <Icon name="lock" />
          </span>
        )}
      </span>
      <p className="muted small">{next ? next.riddle : t('secret.allOpen')}</p>
    </a>
  );
}
