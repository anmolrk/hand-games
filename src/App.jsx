import { useEffect, useState } from 'react';
import Home from './components/Home.jsx';
import GameScreen from './components/GameScreen.jsx';
import HowItWorks from './components/HowItWorks.jsx';
import SiteFooter from './components/SiteFooter.jsx';
import Icon from './components/Icon.jsx';
import { REPO_URL } from './site.js';
import { watchTheme } from './theme.js';
import { GAME_IDS } from './game/catalog.js';
import { unlock } from './audio/sound.js';
import Gallery from './components/Gallery.jsx';
import HandTest from './components/HandTest.jsx';

const GALLERY = import.meta.env.DEV && new URLSearchParams(location.search).has('gallery');
// the hand test: on the dev server only, at /?debug (with a game, ?debug only adds "Copy hand points")
const HAND_TEST = import.meta.env.DEV && new URLSearchParams(location.search).has('debug');

// the game in the address (?play=cricket), so Back works; the # stays for the theme
const gameFromUrl = () => {
  const g = new URLSearchParams(location.search).get('play');
  return GAME_IDS.includes(g) ? g : null;
};

export default function App() {
  const [embed, setEmbed] = useState(() => document.documentElement.dataset.embed === '1');
  const [game, setGame] = useState(gameFromUrl);

  useEffect(() => watchTheme(setEmbed), []);
  useEffect(() => {
    const onPop = () => setGame(gameFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // loops stop while the tab is hidden
  useEffect(() => {
    const vis = () => document.documentElement.classList.toggle('is-hidden', document.hidden);
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);
  // sound may start only after a tap or a key
  useEffect(() => {
    const wake = () => unlock();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); };
  }, []);

  const open = (g) => {
    const url = new URL(location.href);
    if (g) url.searchParams.set('play', g);
    else url.searchParams.delete('play');
    history.pushState(null, '', url);
    setGame(g);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to the game</a>
      {!embed && (
        <header className="top">
          <a className="brand" href="./" onClick={(e) => { e.preventDefault(); open(null); }}>
            <span className="brand-mark" aria-hidden="true"><Icon name="hand" /></span>
            Hand Games
          </a>
          <nav className="top-nav" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href={REPO_URL} className="top-code"><Icon name="github" /><span>Code</span></a>
          </nav>
        </header>
      )}
      <main id="main" tabIndex={-1}>
        {GALLERY ? <Gallery /> : HAND_TEST && !game ? <HandTest /> : game ? <GameScreen key={game} game={game} onBack={() => open(null)} /> : <Home onPlay={open} />}
        {!(HAND_TEST && !game) && <HowItWorks embed={embed} />}
      </main>
      {!embed && <SiteFooter />}
    </div>
  );
}
