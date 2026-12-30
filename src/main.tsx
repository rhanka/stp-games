import { render } from 'preact';
import { followInput } from './core/input';
import { followInstall } from './pwa/install';
import { language } from './core/i18n';
import { readShare, readShares } from './pwa/pack';
import { keepSeenBoxes, stops } from './pwa/update';
import { App } from './shell/App';
import { keepUpToDate } from './shell/autoUpdate';
import { takeAge } from './shell/catalogue/age';
import { cardsAsked, catalogue, loadCards } from './shell/catalogue/cards';
import { loadPictures } from './shell/catalogue/pictures';
import { takePlace } from './shell/catalogue/place';
import { texts as catalogueTexts } from './shell/catalogue/texts';
import { followAge } from './shell/ageLook';
import { followColorMode } from './shell/colorMode';
import { library } from './shell/library';
import { whenBack } from './shell/loading/connection';
import { prepareEarly, whenQuiet } from './shell/loading/early';
import { texts } from './shell/pageTexts';
import { followHash, route } from './shell/router';
import { placeIcons } from './shell/theme/Icon';
import { tieTexts } from './shell/typography';

const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;

document.documentElement.dataset.start = 'draw'; // every file has come: a fault from here on is one of the page itself
followColorMode();
takeAge();
followAge();
followInput();
tieTexts();
placeIcons();
followHash();
// Before anything is awaited: the browser offers the installation only once.
followInstall();
document.title = catalogueTexts.home;
document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content = texts.description;
void loadPictures();
const shares = readShares(meta('packs'));
if (shares) {
  library.openShares({ files: shares, read: (text) => readShare(text, language) }, {
    base: new URL('./', location.href).href,
    fetch: (url, init) => fetch(url, init),
    caches: window.caches,
    storage: navigator.storage,
    stops: () => stops.peek(),
  });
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
const version = meta('version');
function Site() {
  const { cards, rows } = catalogue.value;
  return <App games={cards} outline={rows} version={version} />;
}
const scrollBack = takePlace();
const place = document.getElementById('app')!;
const notice = place.firstElementChild!; // of index.html, which Preact would leave there: src/shell/firstLoad.ts takes its absence for a drawn page
place.replaceChildren();
try {
  render(<Site />, place);
} catch (error) {
  place.replaceChildren(notice);
  throw error;
}
scrollBack();
if (debug === 'kart-machines') {
  // Catalogue builds with a reduced set of games can omit the kart workshop entirely.
  const [open] = Object.values(import.meta.glob<(place: HTMLElement) => void>(
    './games/degringolade/kartMachinesDebug.ts', { import: 'openKartMachines' },
  ));
  void open?.().then(openKartMachines => {
    render(null, place);
    openKartMachines(place);
  }).catch(console.error);
}
if (debug === 'spaces') {
  void import('./core/profileSpaces').then(({ openProfileDebug }) => openProfileDebug(
    () => render(null, place), () => render(<Site />, place),
  )).catch(console.error);
}
// The other cards, right after the first display. Whatever cut them, they are asked for again at the next occasion.
let asked = Promise.resolve();
const completeCards = () => void (asked = loadCards().catch(console.error));
completeCards();
// An attempt under way can have begun without the connection, and be about to fail: another one follows it. On the first page only: another page that needs
// the cards asks by itself (Awaited), a round does not need them, and the way back from it asks for them below.
const again = whenBack((begun) => void asked.then(() => {
  if (route.peek().page !== 'catalogue') return;
  begun();
  completeCards();
}));
cardsAsked.subscribe(again.asked);
window.addEventListener('hashchange', completeCards);
// Then the lists of files, what is stored, and what the first game needs.
if (shares) whenQuiet(() => void library.look().then(() => prepareEarly(library)));
// The service worker exists only in a build.
if (import.meta.env.PROD) keepUpToDate(import.meta.url);
