import { Icon, type IconName } from '../../components/Icon';
import { t } from '../../i18n';
import { CoordsScreen } from '../coords/CoordsScreen';
import { useCoords } from '../coords/game';
import { Coach } from '../mascot/Coach';
import { usePlay } from '../play/game';
import { PlayScreen } from '../play/PlayScreen';
import { PuzzlesScreen } from '../puzzles/PuzzlesScreen';
import { ACTIVITIES, type Activity, useHome } from './activity';

/** The same signs as the old header buttons: «Задачі» a bolt, «Поля» a board. */
const ICON: Record<Activity, IconName> = { play: 'knight', puzzles: 'bolt', coords: 'grid' };

/** What Leo says beside the board: the one next thing to do, in a child's words. */
function useAdvice(a: Activity): string {
  const inGame = usePlay((s) => !!s.game && !s.game.result);
  const coordsOn = useCoords((s) => s.phase !== 'setup');
  if (a === 'play') return t(inGame ? 'coach.playing' : 'coach.play');
  if (a === 'coords') return t(coordsOn ? 'coach.coordsOn' : 'coach.coords');
  return t('coach.puzzles');
}

/**
 * «Грати»: the first screen. The board is ready at once (a game to start, a puzzle to solve, squares to find);
 * Leo and the choice of what to do sit beside it — one tap changes the board, nothing to dig through.
 */
export function HomeScreen() {
  const { activity, open } = useHome();
  const say = useAdvice(activity);
  return (
    <section className={`home act-${activity}`}>
      <aside className="home-side">
        <p className="side-title" aria-hidden="true">
          {t('home.choose')}
        </p>
        <fieldset className="acts">
          <legend className="sr">{t('home.choose')}</legend>
          {ACTIVITIES.map((a) => (
            <button
              type="button"
              key={a}
              className={activity === a ? 'act on' : 'act'}
              aria-pressed={activity === a}
              onClick={() => open(a)}
            >
              <span className="act-ic">
                <Icon name={ICON[a]} />
              </span>
              <span className="act-tx">
                <b>{t(`home.${a}`)}</b>
                <small>{t(`home.${a}.about`)}</small>
              </span>
            </button>
          ))}
        </fieldset>
        <Coach say={say} size={80} />
      </aside>
      <div className="home-stage">
        {activity === 'play' && <PlayScreen />}
        {activity === 'puzzles' && <PuzzlesScreen />}
        {activity === 'coords' && <CoordsScreen />}
      </div>
    </section>
  );
}
