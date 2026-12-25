// The rest of the shell and the 3D part are not in the first load. They come once the page is quiet, so that the first game does not wait for them.
import type { Library } from '../../pwa/library';
import { stops } from '../../pwa/update';

/** Without `requestIdleCallback` (Safari), the time left to the first display, in milliseconds. */
const LATER = 1000;

/**
 * Runs once the page and what it shows first are loaded, and the browser has nothing better to do. A page that has cut its own downloads
 * before the end of its load may never hear of that end.
 */
export function whenQuiet(run: () => void) {
  const wait = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run);
    else setTimeout(run, LATER);
  };
  if (document.readyState === 'complete') wait();
  else {
    const before = stops.peek();
    const go = () => {
      window.removeEventListener('load', go);
      unfollow();
      wait();
    };
    window.addEventListener('load', go);
    const unfollow = stops.subscribe((now) => {
      if (now !== before) go();
    });
  }
}

/** Has the browser read a script without running it, and again when this page has cut it. */
function readAhead(address: string) {
  const before = stops.peek();
  const link = document.createElement('link');
  link.rel = 'modulepreload';
  link.crossOrigin = '';
  link.href = address;
  link.onerror = () => {
    link.remove();
    if (stops.peek() !== before) readAhead(address);
  };
  document.head.append(link);
}

/**
 * Downloads the rest of the shell and the 3D part, then has the browser read their code, without running it: the first game finds them in
 * memory. A failure says nothing to the player, who has asked for nothing: a game has the same files in its list, and gives the usual message with the
 * usual button.
 * The code is read only once a worker answers this page, from the caches: before that, at a first visit, or without a worker, the browser
 * would download them a second time.
 */
export async function prepareEarly(library: Pick<Library, 'ensureEarly'>): Promise<void> {
  const addresses = await library.ensureEarly();
  const read = () => addresses.filter((address) => address.endsWith('.js')).forEach(readAhead);
  const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
  if (workers?.controller) read();
  else workers?.addEventListener('controllerchange', read, { once: true });
}
