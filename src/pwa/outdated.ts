import { updateReady } from './update';

/** Time for the site to say its version, in milliseconds: the player waits meanwhile. */
const ANSWER_TIME = 1000;

/**
 * Whether the site has another version than this page, whose own files can then be gone from it: only a reload helps. The search in the address keeps the
 * worker out of it, which would answer with the page of its own version. False when nobody can say: no connection, no answer in time, a page without a version.
 */
export async function isOutdated(): Promise<boolean> {
  if (updateReady.peek()) return true;
  const stop = new AbortController(); // not AbortSignal.timeout, which Safari has since 16.4 only
  const timer = setTimeout(() => stop.abort(), ANSWER_TIME);
  try {
    const own = document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content;
    if (!own) return false;
    const response = await fetch('./?version', { cache: 'no-store', signal: stop.signal });
    const there = response.ok && /<meta name="version" content="([^"]*)"/.exec(await response.text())?.[1];
    return !!there && there !== own;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
