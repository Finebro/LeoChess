import { useProgress } from '../../app/services';
import { Icon } from '../../components/Icon';
import { plural, t } from '../../i18n';
import { CARDS, linesPassed } from './animals';
import './adventure.css';

/** «Колекція»: real photos of animals with a true fact each. A card opens for lines passed; a locked one is a riddle. */
export function CollectionScreen() {
  const passed = linesPassed(useProgress((s) => s.snap?.stats));
  const got = CARDS.filter((c) => c.need <= passed).length;
  return (
    <section className="collection">
      <header className="col-head">
        <h1>{t('col.title')}</h1>
        <p className="muted">{t('col.about')}</p>
        <p className="col-got" data-testid="col-got">
          {t('col.got', { n: got, total: CARDS.length })}
        </p>
      </header>
      <ul className="col-grid">
        {CARDS.map((c) => {
          const open = c.need <= passed;
          const left = c.need - passed;
          return (
            <li key={c.id} className={open ? 'col-card card open' : 'col-card card locked'}>
              <span className="col-ph">
                <img src={c.photo} alt={open ? c.name : ''} loading="lazy" />
                {!open && (
                  <span className="lock">
                    <Icon name="lock" />
                  </span>
                )}
              </span>
              <b>{open ? c.name : t('col.locked')}</b>
              <p className="muted small">{open ? c.fact : c.riddle}</p>
              {!open && (
                <p className="col-need">
                  {t('col.need', { n: left, word: plural(left, t('lines.plural')) })}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
