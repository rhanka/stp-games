// The first script: it finds the language, then loads the texts of that one and the page together, with all the cards when the first screen needs them.
import '@sentropic/design-system-themes/css/sent-tech.css';
import './shell/shell.css';
import './shell/theme/games.css';
import './shell/theme/scenery.css';
import './shell/theme/round.css';
import { fetchCards, needsAllCards } from './shell/catalogue/allCards';
import { dressPage } from './shell/keptAge';
import { takeLanguage } from './shell/language';
import { takeSolo } from './shell/solo';

/** For src/shell/firstLoad.ts, which asks for the page again. */
const { dataset } = document.documentElement;
dataset.start = 'run';
dressPage();
const words = { fr: () => import('virtual:language-fr'), en: () => import('virtual:language-en') };
const language = takeLanguage();
async function open() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('debug') === 'descent') {
    const { openDescent } = await import('./games/poudre-d-escampette/descent/page');
    openDescent(language);
    return;
  }
  // The mark of an app of one game, before the cards: the visit then needs them all.
  takeSolo();
  const told = words[language]();
  // At the same time, never one after the other. Without them, the page still has its first cards, and asks again.
  const cards = needsAllCards() ? fetchCards().catch(console.error) : undefined;
  await Promise.all([told, cards]);
  await import('./main');
}

open().catch((error: unknown) => {
  console.error(error);
  dataset.start = dataset.start === 'draw' ? 'broken' : 'missed'; // src/main.tsx writes 'draw' once every file has come
  dispatchEvent(new Event('startmissed'));
});
