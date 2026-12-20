import { useEffect, useState } from 'react';
import { ChatPanel } from '../features/chat/ChatPanel';
import { detectClaude } from '../features/chat/store';
import { useCoords } from '../features/coords/game';
import { useHome } from '../features/home/activity';
import { HomeScreen } from '../features/home/HomeScreen';
import { LibraryScreen } from '../features/library/LibraryScreen';
import { reactToSound, useMascot } from '../features/mascot/mascot';
import { PathScreen } from '../features/path/PathScreen';
import { usePlay } from '../features/play/game';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { Avatar } from '../features/shop/Avatar';
import { ShopScreen } from '../features/shop/ShopScreen';
import { t } from '../i18n';
import { activeProfile, useProfiles } from './profiles';
import { loadContent, openProfile, useContent, useProgress } from './services';
import { sound } from './sound';

type Tab = 'play' | 'path' | 'library' | 'profile' | 'shop';
/** Four sections, always one tap away: on a phone at the bottom, on a wide screen at the top. */
const TABS: { id: Tab; icon: string; label: Parameters<typeof t>[0] }[] = [
  { id: 'play', icon: '♞', label: 'nav.play' },
  { id: 'path', icon: '🗺️', label: 'nav.path' },
  { id: 'library', icon: '📚', label: 'nav.library' },
  { id: 'profile', icon: '🐆', label: 'nav.profile' },
];

const tabFromHash = (): Tab | null => {
  const h = location.hash.slice(1);
  // Puzzles and «Знайди поле» live on the «Грати» screen now; old links to «Вправи» land there.
  if (h === 'drills') return 'play';
  // The shop has no tab of its own: it opens from the crystals in the header and from the profile.
  return TABS.some((x) => x.id === h) || h === 'shop' ? (h as Tab) : null;
};

export function App() {
  const profile = useProfiles(activeProfile);
  const theme = useProfiles((s) => s.theme);
  const skin = useProfiles((s) => s.skin);
  const snap = useProgress((s) => s.snap);
  const contentError = useContent((s) => s.error);
  const inGame = usePlay((s) => !!s.game);
  const playing = usePlay((s) => !!s.game && !s.game.result && !s.paused);
  // The board comes first: everyone lands on «Грати» with a game, a puzzle or squares ready.
  const [tab, setTab] = useState<Tab>(() => tabFromHash() ?? 'play');
  const coordsOn = useCoords((s) => s.phase !== 'setup');
  const activity = useHome((s) => s.activity);
  const coordsLive = tab === 'play' && activity === 'coords' && coordsOn;
  // A round of «Знайди поле» takes the whole screen: no header, tabs or footer to tap by mistake.
  // So does a game against the computer while it goes on; «Вийти» puts it on hold.
  const focus = coordsLive || (tab === 'play' && activity === 'play' && playing);
  // Leaving the game any other way (another section, another activity, a link) puts the game on hold too.
  useEffect(() => {
    if ((tab !== 'play' || activity !== 'play') && playing) usePlay.getState().pause();
  }, [tab, activity, playing]);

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
  // Leo reacts to the whole app: sad at a wrong move, thoughtful while the computer picks its move.
  useEffect(() => {
    const offSound = sound.onPlay(reactToSound);
    const offPlay = usePlay.subscribe((s) => useMascot.getState().setThinking(s.thinking));
    return () => {
      offSound();
      offPlay();
    };
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = theme;
    root.dataset.profile = profile.kind;
    root.dataset.skin = skin;
  }, [theme, profile.kind, skin]);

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
        <nav className="tabs" aria-label={t('nav.sections')}>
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
        <button type="button" className="me" onClick={() => go('profile')}>
          {snap && <Avatar equipped={snap.wallet.equipped} size={30} />}
          <span className="who">{profile.name}</span>
        </button>
      </header>
      <main>
        {contentError && <p className="card error">{contentError}</p>}
        {tab === 'play' && <HomeScreen />}
        {tab === 'path' && <PathScreen />}
        {tab === 'library' && <LibraryScreen />}
        {tab === 'profile' && <ProfileScreen openShop={() => go('shop')} />}
        {tab === 'shop' && <ShopScreen back={() => go('profile')} />}
      </main>
      <ChatPanel hidden={coordsLive} />
      <footer className="foot">
        {t('app.preview')} · <a href="../">{t('app.legacy')}</a> · Stockfish — GPL v3
      </footer>
    </div>
  );
}
