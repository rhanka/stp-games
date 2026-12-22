import '@sentropic/design-system-themes/css/sent-tech.css';
import './shell/shell.css';
import { render } from 'preact';
import { followInstall } from './pwa/install';
import { App } from './shell/App';
import { keepUpToDate } from './shell/autoUpdate';
import { loadPictures } from './shell/catalogue/pictures';
import { takePlace } from './shell/catalogue/place';
import { followColorMode } from './shell/colorMode';
import { loadGames } from './shell/games';
import { followHash } from './shell/router';

followColorMode();
followHash();
followInstall();
void loadPictures();
const version = document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content;
const scrollBack = takePlace();
render(<App games={await loadGames()} version={version} />, document.getElementById('app')!);
scrollBack();
// The service worker exists only in a build.
if (import.meta.env.PROD) keepUpToDate(import.meta.url);
