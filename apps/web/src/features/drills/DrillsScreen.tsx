import { t } from '../../i18n';
import { CoordsScreen } from '../coords/CoordsScreen';
import { PuzzlesScreen } from '../puzzles/PuzzlesScreen';
import { useDrills } from './drills';

/** The «Вправи» tab: short games that train one skill. */
export function DrillsScreen() {
  const { drill, open } = useDrills();
  if (drill === 'coords') return <CoordsScreen back={() => open(null)} />;
  if (drill === 'puzzles') return <PuzzlesScreen back={() => open(null)} />;
  return (
    <section className="library">
      <h1>{t('drills.title')}</h1>
      <ul className="cards">
        <li>
          <button type="button" className="card section-card" onClick={() => open('coords')}>
            <b>🎯 {t('drills.coords')}</b>
            <small>{t('drills.coordsAbout')}</small>
          </button>
        </li>
        <li>
          <button type="button" className="card section-card" onClick={() => open('puzzles')}>
            <b>🧩 {t('drills.puzzles')}</b>
            <small>{t('drills.puzzlesAbout')}</small>
          </button>
        </li>
      </ul>
    </section>
  );
}
