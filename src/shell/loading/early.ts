// The 3D part is not in the page. It comes once the page is quiet, so that the first 3D game does not wait for it.
import type { Library } from '../../pwa/library';

/** Without `requestIdleCallback` (Safari), the time left to the first display, in milliseconds. */
const LATER = 1000;

/** Runs once the page and what it shows first are loaded, and the browser has nothing better to do. */
export function whenQuiet(run: () => void) {
  const wait = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run);
    else setTimeout(run, LATER);
  };
  if (document.readyState === 'complete') wait();
  else window.addEventListener('load', wait, { once: true });
}

/**
 * Downloads the 3D part, then has the browser read its code, without running it: the import of a 3D game finds it in memory. A failure
 * says nothing to the player, who has asked for nothing: a 3D game has the same files in its list, and gives the usual message with the
 * usual button.
 */
export async function prepareScene(library: Pick<Library, 'ensureScene'>): Promise<void> {
  for (const address of await library.ensureScene()) {
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.crossOrigin = '';
    link.href = address;
    document.head.append(link);
  }
}
