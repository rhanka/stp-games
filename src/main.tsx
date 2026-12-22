import '@sentropic/design-system-themes/css/sent-tech.css';
import './shell/shell.css';
import { render } from 'preact';
import { GLRenderer } from './gl/renderer';
import { App } from './shell/App';
import { followColorMode } from './shell/colorMode';
import { loadGames } from './shell/games';
import { followHash } from './shell/router';

followColorMode();
followHash();
// The ergonomics debugger is a separate chunk that observes the drawn frames: see docs/ERGONOMICS.md.
const debug = new URLSearchParams(location.search).get('debug');
if (debug === 'ergo' || debug === 'ergo-data') (await import('./ergo/ergo')).start(GLRenderer, debug === 'ergo');
render(<App games={await loadGames()} />, document.getElementById('app')!);
