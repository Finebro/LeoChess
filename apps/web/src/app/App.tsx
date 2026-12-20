import { useEffect, useState } from 'react';
import { ChatPanel } from '../features/chat/ChatPanel';
import { detectClaude } from '../features/chat/store';
import { useCoords } from '../features/coords/game';
import { DrillsScreen } from '../features/drills/DrillsScreen';
import { useDrills } from '../features/drills/drills';
import { LibraryScreen } from '../features/library/LibraryScreen';
import { PathScreen } from '../features/path/PathScreen';
import { usePlay } from '../features/play/game';
import { PlayScreen } from '../features/play/PlayScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { Avatar } from '../features/shop/Avatar';
import { ShopScreen } from '../features/shop/ShopScreen';
import { t } from '../i18n';
import { activeProfile, useProfiles } from './profiles';
import { loadContent, openProfile, useContent, useProgress } from './services';

type Tab = 'path' | 'play' | 'library' | 'drills' | 'profile' | 'shop';
const TABS: { id: Tab; icon: string; label: Parameters<typeof t>[0] }[] = [
  { id: 'path', icon: '🗺️', label: 'nav.path' },
  { id: 'play', icon: '♞', label: 'nav.play' },
  { id: 'library', icon: '📚', label: 'nav.library' },
  { id: 'drills', icon: '🎯', label: 'nav.drills' },
  { id: 'profile', icon: '🙂', label: 'nav.profile' },
];

const tabFromHash = (): Tab | null => {
  const h = location.hash.slice(1);
  // The shop has no tab of its own: it opens from the crystals in the header and from the profile.
  return TABS.some((x) => x.id === h) || h === 'shop' ? (h as Tab) : null;
};

export function App() {
  const profile = useProfiles(activeProfile);
  const theme = useProfiles((s) => s.theme);
  const snap = useProgress((s) => s.snap);
  const contentError = useContent((s) => s.error);
  const inGame = usePlay((s) => !!s.game);
  const playing = usePlay((s) => !!s.game && !s.game.result && !s.paused);
  const [tab, setTab] = useState<Tab>(() => tabFromHash() ?? (profile.kind === 'kid' ? 'path' : 'play'));
  const coordsOn = useCoords((s) => s.phase !== 'setup');
  const drill = useDrills((s) => s.drill);
  // A drill in progress takes the whole screen: no header, tabs or footer to tap by mistake.
  // So does a game against the computer while it goes on; «Вийти» puts it on hold.
  const focus = (tab === 'drills' && drill === 'coords' && coordsOn) || (tab === 'play' && playing);
  // Leaving the game screen any other way (the back button, a link) puts the game on hold too.
  useEffect(() => {
    if (tab !== 'play' && playing) usePlay.getState().pause();
  }, [tab, playing]);

  useEffect(() => {
    void loadContent();
    detectClaude();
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
    <div className={`app tab-${tab}${inGame && tab === 'play' ? ' in-game' : ''}${focus ? ' focus' : ''}`}>
      <header className="top">
        <span className="brand">
          Seven<b>Chess</b>
        </span>
        {snap && <Avatar equipped={snap.wallet.equipped} size={30} />}
        <span className="who">{profile.name}</span>
        {snap && (
          <button
            type="button"
            className="wallet"
            title={t('wallet.crystals')}
            aria-label={`${t('wallet.crystals')}: ${snap.wallet.crystals}. ${t('shop.title')}`}
            onClick={() => go('shop')}
          >
            💎 <b data-testid="crystals">{snap.wallet.crystals}</b>
          </button>
        )}
      </header>
      <main>
        {contentError && <p className="card error">{contentError}</p>}
        {tab === 'path' && <PathScreen />}
        {tab === 'play' && <PlayScreen />}
        {tab === 'library' && <LibraryScreen />}
        {tab === 'drills' && <DrillsScreen />}
        {tab === 'profile' && <ProfileScreen openShop={() => go('shop')} />}
        {tab === 'shop' && <ShopScreen back={() => go('profile')} />}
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
      <ChatPanel hidden={tab === 'drills' && drill === 'coords' && coordsOn} />
      <footer className="foot">
        {t('app.preview')} · <a href="../">{t('app.legacy')}</a> · Stockfish — GPL v3
      </footer>
    </div>
  );
}
