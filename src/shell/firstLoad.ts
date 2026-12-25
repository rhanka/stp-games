// A script apart from the page, asked for by index.html on its own: it needs no other file. When a file of the first page does not come, it asks for the page
// again, a few times, then shows the notice that index.html holds. Without this script, that notice comes by itself. See docs/LOADING.md.

/** Milliseconds before each new try. After the last one, only the player asks again. */
export const WAITS = [500, 2000, 5000];
/** The notice then comes with nothing refused: a request can stay without an answer. */
export const LONG_MS = 20_000;
/** For all the files asked again, together. */
const ANSWER_MS = 8000;

const root = document.documentElement;
const notice = document.getElementById('notice');
const styles = () => [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
/** For a sheet that has not come, Chromium gives an empty one, whose rules it may refuse to show; another browser gives none. */
function hasRules(link: HTMLLinkElement): boolean {
  try {
    return !!link.sheet && link.sheet.cssRules.length > 0;
  } catch {
    return false;
  }
}
/** src/main.tsx takes the notice away when it draws the page. */
const isWaiting = () => !!notice?.isConnected;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The tries go with this entry of the history: a reload keeps them, another visit begins anew, and the browser keeps them as long as the entry. */
const tries = (): number => (history.state as { tries?: number } | null)?.tries ?? 0;
function setTries(count: number) {
  try {
    history.replaceState(count > 0 ? { tries: count } : null, '', location.href); // before 18, Safari takes '' for the address without its game
  } catch {
    // A browser that refuses it: what is read back then says so, and the page is not loaded again.
  }
}

/** Only once the browser has an answer for each file of index.html. src/start.ts says when it runs, and when a file that it asks for is missed. */
const isMissed = () => styles().some((link) => !hasRules(link)) || (isWaiting() && !['run', 'draw'].includes(root.dataset.start!));

function askStyles() {
  for (const link of styles()) if (!hasRules(link)) link.replaceWith(link.cloneNode());
}

function tell() {
  if (!isWaiting()) return;
  // The first language of the browser that the site speaks, as in src/shell/language.ts. Without this script, <switch> asks the browser.
  const spoken = navigator.languages.map((language) => language.slice(0, 2).toLowerCase()).find((language) => language === 'fr' || language === 'en');
  const french = notice!.querySelector('[systemLanguage]');
  if (spoken === 'fr') {
    // <switch> chooses once: the other one goes, or both would be drawn.
    french?.nextElementSibling?.remove();
    french?.removeAttribute('systemLanguage');
  } else french?.remove();
  notice!.setAttribute('visibility', 'visible');
  [...notice!.querySelectorAll('a')].find((link) => link.getClientRects().length > 0)?.focus();
}

/** Any answer counts: a file that is gone from the site is in no new page. A script that failed stays failed in its page, so the page has to be loaded again. */
async function comes(): Promise<boolean> {
  const files = [...document.querySelectorAll('link[rel="modulepreload"], link[rel="stylesheet"], script[src]')].map((file) => file.getAttribute('href') ?? file.getAttribute('src')!);
  const late = new AbortController(); // not AbortSignal.timeout, which Safari has since 16.4 only
  const timer = setTimeout(() => late.abort(), ANSWER_MS);
  const ask = (address: string, cache: RequestCache) => fetch(address, { cache, signal: late.signal }).then((answer) => answer.arrayBuffer());
  const came = await Promise.all([ask(location.href, 'no-cache'), ...files.map((file) => ask(file, 'default'))]).then(() => true, () => false);
  clearTimeout(timer);
  return came;
}

let isTrying = false;
async function tryAgain() {
  if (isTrying || document.readyState !== 'complete') return;
  if (root.dataset.start === 'broken') return tell(); // a fault of the page itself, which the same page would have again
  if (!isMissed()) {
    // Once the page is there, the next failure has all its tries again.
    if (tries() > 0) setTimeout(() => !isWaiting() && setTries(0), 5000);
    return;
  }
  isTrying = true;
  for (let count = tries(); count < WAITS.length; count++) {
    await wait(WAITS[count]);
    if (!isMissed()) {
      isTrying = false;
      return;
    }
    // Without the network, the page of the browser would take the place of this one.
    const hasCome = await comes();
    if (isWaiting()) {
      setTries(count + 1);
      if (tries() !== count + 1) break;
      if (hasCome) return location.reload();
    } else if (hasCome) {
      // A page that is drawn is never loaded again: a round can be under way. A style sheet can be asked for anew in its page.
      askStyles();
    }
  }
  tell();
}

/** Nothing is drawn while a style sheet or the first script is awaited: the notice could not be seen. */
function tellLong() {
  if (!isWaiting() || isTrying) return;
  stop(); // of the loading: without it, the page could be drawn under the notice without its style
  document.querySelector('script[blocking]')?.removeAttribute('blocking');
  tell();
}

notice?.querySelector('set')?.remove(); // from here on, this script says when
notice?.addEventListener('click', (event) => {
  if (!(event.target as Element).closest('a')) return;
  event.preventDefault();
  setTries(0);
  location.reload(); // the link alone would lose the game in the address
});
addEventListener('startmissed', () => void tryAgain());
if (document.readyState === 'complete') void tryAgain();
else addEventListener('load', () => void tryAgain());
setTimeout(tellLong, Math.max(0, LONG_MS - performance.now()));
