import { signal } from '@preact/signals';
import { settle } from './settle';
import { solo } from './solo';

export type Route = { page: 'catalogue' } | { page: 'search' } | { page: 'parents' } | { page: 'game'; id: string };

/** Hash routes work on any static host: `#/`, `#/recherche`, `#/parents` and `#/jeu/<id>`. */
export function parseRoute(hash: string): Route {
  if (/^#\/parents\/?$/.test(hash)) return { page: 'parents' };
  if (/^#\/recherche\/?$/.test(hash)) return { page: 'search' };
  const match = /^#\/jeu\/([a-z0-9-]+)\/?$/.exec(hash);
  if (!match) return { page: 'catalogue' };
  return { page: 'game', id: match[1] === 'course' ? 'degringolade' : match[1] };
}

export const gameHref = (id: string) => `#/jeu/${id}`;
export const catalogueHref = '#/';
export const searchHref = '#/recherche';
export const parentsHref = '#/parents';

/** Where the back and home links lead: the catalogue, or the one game of an app of one game. */
export function homeHref(): string {
  const alone = solo.peek();
  return alone === null ? catalogueHref : gameHref(alone);
}

export const route = signal<Route>({ page: 'catalogue' });
/** Where a game leads back to: the list that the player comes from, with its search. */
export const listHref = signal(catalogueHref);

export function followHash() {
  const read = () => {
    let next = parseRoute(location.hash);
    const alone = solo.peek();
    // In an app of one game, every road but the settings leads back to this game. The road not
    // taken replaces the current entry instead of adding one: the back button leaves the app.
    if (alone !== null && next.page !== 'parents' && (next.page !== 'game' || next.id !== alone)) {
      history.replaceState(null, '', gameHref(alone));
      next = { page: 'game', id: alone };
    }
    if (next.page === 'catalogue') listHref.value = catalogueHref;
    if (next.page === 'search') listHref.value = searchHref;
    route.value = next;
  };
  read();
  // A visit that begins on a game, by a link or a page loaded again: a second tap must not leave it. The catalogue takes the place of nothing.
  if (route.peek().page === 'game') settle();
  window.addEventListener('hashchange', () => {
    read();
    // A second tap on the link would open what the new page has at the same place, such as a card of the catalogue.
    settle();
    window.scrollTo(0, 0);
  });
}
