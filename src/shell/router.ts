import { signal } from '@preact/signals';

export type Route = { page: 'catalogue' } | { page: 'parents' } | { page: 'game'; id: string };

/** Hash routes work on any static host: `#/`, `#/parents` and `#/jeu/<id>`. */
export function parseRoute(hash: string): Route {
  if (/^#\/parents\/?$/.test(hash)) return { page: 'parents' };
  const match = /^#\/jeu\/([a-z0-9-]+)\/?$/.exec(hash);
  return match ? { page: 'game', id: match[1] } : { page: 'catalogue' };
}

export const gameHref = (id: string) => `#/jeu/${id}`;
export const catalogueHref = '#/';
export const parentsHref = '#/parents';

export const route = signal<Route>({ page: 'catalogue' });

export function followHash() {
  const read = () => {
    route.value = parseRoute(location.hash);
  };
  read();
  window.addEventListener('hashchange', () => {
    read();
    window.scrollTo(0, 0);
  });
}
