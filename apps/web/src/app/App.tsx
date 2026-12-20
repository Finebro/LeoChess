import { useEffect, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { AdventureScreen } from '../features/adventure/AdventureScreen';
import { genitive, LOOK } from '../features/adventure/animals';
import { CollectionScreen } from '../features/adventure/CollectionScreen';
import { ChatPanel } from '../features/chat/ChatPanel';
import { detectClaude } from '../features/chat/store';
import { useCoords } from '../features/coords/game';
import { useHome } from '../features/home/activity';
import { reactToSound, useMascot } from '../features/mascot/mascot';
import { PathScreen } from '../features/path/PathScreen';
import { usePlay } from '../features/play/game';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { t } from '../i18n';
import { activeProfile, useProfiles } from './profiles';
import { loadContent, openProfile, useContent, useProgress } from './services';
import { sound } from './sound';

type Tab = 'play' | 'path' | 'collection' | 'profile';
/** Three sections, always one tap away: on a phone at the bottom, on a wide screen in the header. */
const TABS: { id: Tab; icon: IconName; label: Parameters<typeof t>[0] }[] = [
  { id: 'play', icon: 'play', label: 'nav.play' },
  { id: 'path', icon: 'map', label: 'nav.path' },
  { id: 'collection', icon: 'cards', label: 'nav.collection' },
];

const tabFromHash = (): Tab | null => {
  const h = location.hash.slice(1);
  // The library, puzzles and «Знайди поле» all live on «Граю» now; old links land there.
  if (h === 'library') {
    useHome.getState().open('lines');
    return 'play';
  }
  if (h === 'drills' || h === 'shop') return 'play';
  return TABS.some((x) => x.id === h) || h === 'profile' ? (h as Tab) : null;
};

export function App() {
  const profile = useProfiles(activeProfile);
  const animal = useProfiles((s) => s.animal);
  const snap = useProgress((s) => s.snap);
  const contentError = useContent((s) => s.error);
  const inGame = usePlay((s) => !!s.game);
  const playing = usePlay((s) => !!s.game && !s.game.result && !s.paused);
  // The board comes first: everyone lands on «Граю» with a line, a game, a puzzle or squares ready.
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
  // The coach reacts to the whole app: comfort after a wrong move anywhere.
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
    root.dataset.animal = animal;
    root.dataset.profile = profile.kind;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', animal === 'leo' ? '#f4ebda' : '#0c1524');
  }, [animal, profile.kind]);

  const go = (id: Tab) => {
    setTab(id);
    history.replaceState(null, '', `#${id}`);
  };
  const of = genitive(profile.name);

  return (
    <div className={`app tab-${tab}${inGame && tab === 'play' ? ' in-game' : ''}${focus ? ' focus' : ''}`}>
      <header className="top">
        <span className="brand">
          <span className="brand-ic" aria-hidden="true">
            <Icon name="paw" />
          </span>
          <span className="brand-t">
            <b>
              Seven<span>Chess</span>
            </b>
            <small>{of ? t('app.taglineOf', { name: of }) : t('app.tagline')}</small>
          </span>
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
              <Icon name={x.icon} />
              <span>{t(x.label)}</span>
            </button>
          ))}
        </nav>
        {snap && (
          <span
            className="stars"
            title={t('app.stars')}
            role="img"
            aria-label={`${t('app.stars')}: ${snap.wallet.crystals}`}
          >
            <Icon name="star" />
            <b data-testid="stars">{snap.wallet.crystals}</b>
          </span>
        )}
        <button
          type="button"
          className={tab === 'profile' ? 'me on' : 'me'}
          aria-label={`${t('nav.profile')}: ${profile.name}`}
          onClick={() => go('profile')}
        >
          <img className="avatar" src={LOOK[animal].face} alt="" />
          <span className="who">{profile.name}</span>
        </button>
      </header>
      <main>
        {contentError && <p className="card error">{contentError}</p>}
        {tab === 'play' && <AdventureScreen />}
        {tab === 'path' && <PathScreen />}
        {tab === 'collection' && <CollectionScreen />}
        {tab === 'profile' && <ProfileScreen />}
      </main>
      <ChatPanel hidden={coordsLive} />
      <footer className="foot">
        {t('app.preview')} · <a href="../">{t('app.legacy')}</a> · Stockfish — GPL v3
      </footer>
    </div>
  );
}
