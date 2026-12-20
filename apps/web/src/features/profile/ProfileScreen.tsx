import { isProvisional } from '@sevenchess/core';
import { currentStreak, localDay } from '@sevenchess/progress';
import { useState } from 'react';
import { activeProfile, type ProfileKind, useProfiles } from '../../app/profiles';
import { analyzer, importLegacy, useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { AnimalSwitch } from '../adventure/AdventureScreen';
import { LOOK } from '../adventure/animals';
import { ProgressFile } from './ProgressFile';

export function ProfileScreen() {
  const p = useProfiles();
  const me = activeProfile(p);
  const snap = useProgress((s) => s.snap);
  const [legacyMsg, setLegacyMsg] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  const r = snap?.ratings;
  const st = snap?.stats;
  return (
    <section className="profile">
      <h1>{t('profile.title')}</h1>
      <div className="card hero">
        <img className="hero-face" src={LOOK[p.animal].face} alt="" />
        <div>
          <b className="hero-name">{me.name}</b>
          <p className="muted">{t('profile.coachSays', { coach: LOOK[p.animal].coach })}</p>
        </div>
      </div>
      <div className="card">
        <label className="field">
          {t('profile.name')}
          <input
            id="profile-name"
            value={me.name}
            onChange={(e) => p.update(me.id, { name: e.target.value })}
          />
        </label>
        <div className="field">
          {t('profile.kind')}
          <div className="row">
            {(['kid', 'adult'] as ProfileKind[]).map((k) => (
              <button
                type="button"
                key={k}
                className={me.kind === k ? 'chip on' : 'chip'}
                aria-pressed={me.kind === k}
                onClick={() => p.update(me.id, { kind: k })}
              >
                {t(k === 'kid' ? 'profile.kid' : 'profile.adult')}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          {t('profile.animal')}
          <AnimalSwitch />
        </div>
        <label className="toggle">
          <input
            id="profile-sound"
            type="checkbox"
            checked={p.sound}
            onChange={(e) => {
              p.setSound(e.target.checked);
              if (e.target.checked) sound.play('move');
            }}
          />
          {t('profile.sound')}
        </label>
      </div>

      {r && st && (
        <div className="card stats">
          <h2>{t('profile.stats')}</h2>
          <p>
            {t('profile.rating.game')}: <b>{Math.round(r.game.rating)}</b>
            {isProvisional(r.game) && <small> ({t('profile.provisional')})</small>}
          </p>
          <p>
            {t('profile.rating.puzzle')}: <b>{Math.round(r.puzzle.rating)}</b>
            {isProvisional(r.puzzle) && <small> ({t('profile.provisional')})</small>}
          </p>
          <p>
            {t('profile.games', { n: st.games.played, w: st.games.won, d: st.games.drawn, l: st.games.lost })}
          </p>
          <p>{t('profile.lines', { n: Object.keys(st.lines).length })}</p>
          <p>{t('profile.streak', { n: currentStreak(st.days, localDay(Date.now())) })}</p>
        </div>
      )}

      <div className="card">
        <button
          type="button"
          onClick={async () => {
            const n = await importLegacy();
            setLegacyMsg(n ? t('profile.legacy.done', { n }) : t('profile.legacy.none'));
          }}
        >
          {t('profile.legacy')}
        </button>
        {legacyMsg && <p role="status">{legacyMsg}</p>}
      </div>

      <ProgressFile me={me} />

      <div className="card">
        <h2>{t('profile.switch')}</h2>
        <div className="row">
          {p.profiles.map((x) => (
            <button
              type="button"
              key={x.id}
              className={x.id === me.id ? 'chip on' : 'chip'}
              aria-pressed={x.id === me.id}
              onClick={() => p.select(x.id)}
            >
              <Icon name={x.kind === 'kid' ? 'paw' : 'knight'} />
              {x.name}
            </button>
          ))}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            p.add(newName, 'kid');
            setNewName('');
          }}
        >
          <input
            id="new-profile"
            value={newName}
            placeholder={t('profile.name')}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit">{t('profile.add')}</button>
        </form>
      </div>
      <p className="muted small">{t('profile.engine', { flavour: analyzer.flavour() })}</p>
    </section>
  );
}
