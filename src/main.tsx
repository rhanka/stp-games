import '@sentropic/design-system-themes/css/sent-tech.css';
import './shell/shell.css';
import { render } from 'preact';
import { followInstall } from './pwa/install';
import { readPacks } from './pwa/pack';
import { App } from './shell/App';
import { keepUpToDate } from './shell/autoUpdate';
import { loadPictures } from './shell/catalogue/pictures';
import { takePlace } from './shell/catalogue/place';
import { followColorMode } from './shell/colorMode';
import { games } from './shell/games';
import { library } from './shell/library';
import { followHash } from './shell/router';

const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;

followColorMode();
followHash();
followInstall();
void loadPictures();
const packs = readPacks(meta('packs'));
if (packs) {
  void library.open(packs, {
    base: new URL('./', location.href).href,
    fetch: (url, init) => fetch(url, init),
    caches: window.caches,
    storage: navigator.storage,
  });
  const look = () => void library.look();
  // The worker has just stored the small games, or another tab a large one.
  navigator.serviceWorker?.addEventListener('controllerchange', look);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) look();
  });
}
const scrollBack = takePlace();
render(<App games={games} version={meta('version')} />, document.getElementById('app')!);
scrollBack();
// The service worker exists only in a build.
if (import.meta.env.PROD) keepUpToDate(import.meta.url);
