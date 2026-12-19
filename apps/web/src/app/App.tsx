import { useEffect, useState } from 'react';
import { LibraryScreen } from '../features/library/LibraryScreen';
import { PathScreen } from '../features/path/PathScreen';
import { usePlay } from '../features/play/game';
import { PlayScreen } from '../features/play/PlayScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { t } from '../i18n';
import { activeProfile, useProfiles } from './profiles';
import { loadContent, openProfile, useContent, useProgress } from './services';

type Tab = 'path' | 'play' | 'library' | 'profile';
const TABS: { id: Tab; icon: string; label: Parameters<typeof t>[0] }[] = [
  { id: 'path', icon: '🗺️', label: 'nav.path' },
  { id: 'play', icon: '♞', label: 'nav.play' },
  { id: 'library', icon: '📚', label: 'nav.library' },
  { id: 'profile', icon: '🙂', label: 'nav.profile' },
];

const tabFromHash = (): Tab | null => {
  const h = location.hash.slice(1);
  return TABS.some((x) => x.id === h) ? (h as Tab) : null;
};

export function App() {
  const profile = useProfiles(activeProfile);
  const theme = useProfiles((s) => s.theme);
  const snap = useProgress((s) => s.snap);
  const contentError = useContent((s) => s.error);
  const inGame = usePlay((s) => !!s.game);
  const [tab, setTab] = useState<Tab>(() => tabFromHash() ?? (profile.kind === 'kid' ? 'path' : 'play'));

  useEffect(() => {
    void loadContent();
    const onHash = () => {
      const h = tabFromHash();
      if (h) setTab(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    void openProfile(profile);
  }, [profile]);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
    root.dataset.profile = profile.kind;
  }, [theme, profile.kind]);

  const go = (id: Tab) => {
    setTab(id);
    history.replaceState(null, '', `#${id}`);
  };

  return (
    <div className={`app tab-${tab}${inGame && tab === 'play' ? ' in-game' : ''}`}>
      <header className="top">
        <span className="brand">
          Seven<b>Chess</b>
        </span>
        <span className="who">{profile.name}</span>
        {snap && (
          <span className="wallet" title={t('wallet.crystals')}>
            💎 <b data-testid="crystals">{snap.wallet.crystals}</b>
          </span>
        )}
      </header>
      <main>
        {contentError && <p className="card error">{contentError}</p>}
        {tab === 'path' && <PathScreen />}
        {tab === 'play' && <PlayScreen />}
        {tab === 'library' && <LibraryScreen />}
        {tab === 'profile' && <ProfileScreen />}
      </main>
      <nav className="tabs" aria-label="Розділи">
        {TABS.map((x) => (
          <button
            type="button"
            key={x.id}
            className={tab === x.id ? 'on' : ''}
            aria-current={tab === x.id ? 'page' : undefined}
            onClick={() => go(x.id)}
          >
            <span aria-hidden="true">{x.icon}</span>
            {t(x.label)}
          </button>
        ))}
      </nav>
      <footer className="foot">
        {t('app.preview')} · <a href="../">{t('app.legacy')}</a> · Stockfish — GPL v3
      </footer>
    </div>
  );
}
