// The first script: it finds the language, then loads the texts of that one and the page together.
import '@sentropic/design-system-themes/css/sent-tech.css';
import './shell/shell.css';
import './shell/theme/games.css';
import './shell/theme/scenery.css';
import './shell/theme/round.css';
import { takeLanguage } from './shell/language';

const words = { fr: () => import('virtual:language-fr'), en: () => import('virtual:language-en') };
// The page reads its texts as soon as it runs. index.html already asks for its script: src/shell/build/languages.ts.
void words[takeLanguage()]().then(() => import('./main'));
