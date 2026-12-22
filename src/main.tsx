import '@sentropic/design-system-themes/css/sent-tech.css';
import './shell/shell.css';
import { render } from 'preact';
import { App } from './shell/App';
import { followColorMode } from './shell/colorMode';
import { loadGames } from './shell/games';
import { followHash } from './shell/router';

followColorMode();
followHash();
render(<App games={await loadGames()} />, document.getElementById('app')!);
