import '@sentropic/design-system-themes/css/sent-tech.css';
import './shell/shell.css';
import { render } from 'preact';
import { followInstall } from './pwa/install';
import { App } from './shell/App';
import { keepUpToDate } from './shell/autoUpdate';
import { followColorMode } from './shell/colorMode';
import { loadGames } from './shell/games';
import { followHash } from './shell/router';

followColorMode();
followHash();
followInstall();
render(<App games={await loadGames()} />, document.getElementById('app')!);
// The service worker exists only in a build.
if (import.meta.env.PROD) keepUpToDate();
