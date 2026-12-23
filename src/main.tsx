import { render } from 'preact';
import { followInput } from './core/input';
import { followInstall } from './pwa/install';
import { language } from './core/i18n';
import { readEarly, readPacks, readRest } from './pwa/pack';
import { keepSeenBoxes, stops } from './pwa/update';
import { App } from './shell/App';
import { keepUpToDate } from './shell/autoUpdate';
import { loadPictures } from './shell/catalogue/pictures';
import { takePlace } from './shell/catalogue/place';
import { texts as catalogueTexts } from './shell/catalogue/texts';
import { followColorMode } from './shell/colorMode';
import { games } from './shell/games';
import { library } from './shell/library';
import { prepareEarly, whenQuiet } from './shell/loading/early';
import { texts } from './shell/pageTexts';
import { followHash } from './shell/router';
import { placeIcons } from './shell/theme/Icon';
import { tieTexts } from './shell/typography';

const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;

followColorMode();
followInput();
tieTexts();
placeIcons();
followHash();
// Before anything is awaited: the browser offers the installation only once.
followInstall();
document.title = catalogueTexts.home;
document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content = texts.description;
void loadPictures();
const packs = readPacks(meta('packs'), language);
if (packs) {
  void library.open(packs, {
    base: new URL('./', location.href).href,
    fetch: (url, init) => fetch(url, init),
    caches: window.caches,
    storage: navigator.storage,
    stops: () => stops.peek(),
  }, readEarly(meta('packs')), readRest(meta('packs')));
  const look = () => void library.look();
  // The worker has just stored the small games, or another tab a large one.
  navigator.serviceWorker?.addEventListener('controllerchange', look);
  navigator.serviceWorker?.addEventListener('controllerchange', keepSeenBoxes);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) look();
  });
}
// The ergonomics debugger is a separate chunk that observes the drawn frames: see docs/ERGONOMICS.md.
const debug = new URLSearchParams(location.search).get('debug');
if (debug === 'ergo' || debug === 'ergo-data' || debug === 'images') {
  try {
    const [tools, { GLRenderer }] = await Promise.all([import('./ergo/ergo'), import('./gl/renderer')]);
    if (debug === 'images') tools.startCount(GLRenderer);
    else tools.start(GLRenderer, debug === 'ergo');
  } catch (error) {
    // It is not stored for offline play, so it can be missing. The games and the updates must still start.
    console.error(error);
  }
}
const scrollBack = takePlace();
render(<App games={games} version={meta('version')} />, document.getElementById('app')!);
scrollBack();
if (packs) whenQuiet(() => void prepareEarly(library));
// The service worker exists only in a build.
if (import.meta.env.PROD) keepUpToDate(import.meta.url);
