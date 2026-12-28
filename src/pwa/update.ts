import { deviceKey, tabStore } from '../core/storage';
import { signal } from '@preact/signals';

/** A new version is downloaded, or already applied from another tab: this page is an old one until it is loaded again. */
export const updateReady = signal(false);

/**
 * How many times this page has stopped its own downloads, to give a reload up. A browser does not ask again for what was cut: a file, a
 * script and an <img> fail, a CSS picture stays empty. Whoever asked compares this number, then asks again. A font is not asked again:
 * `font-display: optional` already lets a page do without it.
 */
export const stops = signal(0);

/** Runs `load` again when this page has cut it itself. */
export async function insist<T>(load: () => Promise<T>): Promise<T> {
  for (;;) {
    const before = stops.peek();
    try {
      return await load();
    } catch (error) {
      if (stops.peek() === before) throw error;
    }
  }
}

/** Time between two looks for a new version, in milliseconds. */
export const LOOK_EVERY = 60_000;
/** The version of the last automatic reload of this tab, kept by the tab only. */
export const RELOADED_KEY = deviceKey('reloaded');
const ANSWER_TIME = 5000;
/** Time before the files of the older versions can go, in milliseconds: a tab that is only starting is not counted as open yet. */
export const CLEAN_AFTER = 10_000;

export interface UpdateHooks {
  /** Whether the page can be loaded again by itself without disturbing the player. */
  mayReload(): boolean;
  /** Called just before this page is loaded again, by itself or by the player. */
  beforeReload?(): void;
  /** Address of the main script of this page: it tells the worker which version the page is. */
  script?: string;
}

let hooks: UpdateHooks = { mayReload: () => false };
let registration: ServiceWorkerRegistration | undefined;
/** The active worker when the page started: another one means that another tab applied a new version. */
let own: ServiceWorker | null = null;
let lastLook = -Infinity;
interface Leaving {
  /** Stops following it, without stopping it. */
  forget(): void;
  onGivenUp?: () => void;
}
/** Set between the call that loads this page again and the moment when it goes, which a slow device or network can make long. */
let leaving: Leaving | null = null;
/** The older files can go, and no worker has said yet that it is done. */
let cleanDue = false;

/** Registers the service worker (src/pwa/sw.js), which keeps the page and the small games offline. */
export async function followUpdates(given: UpdateHooks = hooks) {
  hooks = given;
  const current = await register();
  if (!current) return;
  registration = current;
  const watch = () => current.installing?.addEventListener('statechange', tryUpdate);
  watch();
  current.addEventListener('updatefound', watch);
  lookForUpdate();
  if (!hooks.script) return;
  setTimeout(() => {
    cleanDue = true;
    void askToClean();
  }, CLEAN_AFTER);
}

/** Undefined without a worker: the games still work online. */
async function register(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined;
  try {
    // Relative to the page, hence valid in a sub-directory and at a domain root.
    // What blocks the workers can also replace `register` with a function that gives nothing: Playwright does, and so can an extension.
    return await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  } catch (error) {
    console.warn('The games are not kept for offline play: the browser refuses the service worker.', error); // private browsing, storage turned off
    return undefined;
  }
}

/** The worker refuses while another window is open or a version is on its way: asked again at the next looks, until it is done. */
async function askToClean() {
  const worker = registration?.active;
  if (!cleanDue || !worker) return;
  if ((await ask(worker, { clean: hooks.script })) === true) cleanDue = false;
}

/** Applies a version that is ready, if the player can be left undisturbed. Otherwise the notice of the catalogue stays. */
export function tryUpdate() {
  if (!registration) return;
  // Without an active version, this is the first install and not an update.
  own ??= registration.active;
  if (own && (registration.waiting || (registration.active && registration.active !== own))) updateReady.value = true;
  if (updateReady.peek()) void applyAlone();
}

/** Applies a version that is ready, and asks the server for a newer one, at most once a minute. */
export function lookForUpdate() {
  tryUpdate();
  if (!registration?.active || Math.abs(Date.now() - lastLook) < LOOK_EVERY) return;
  lastLook = Date.now();
  // Offline, or a deployment in progress: the next look will tell.
  // The cleanup comes after: the worker then knows whether a version is on its way.
  void registration.update().catch(() => {}).then(askToClean);
}

/** Asks the server at once: a file of this version is no longer there. */
export function lookNow() {
  lastLook = -Infinity;
  lookForUpdate();
}

const newest = () => registration?.waiting ?? registration?.active ?? null;

/** The player has opened a game: its files are here, and the worker may now take the boxes of all the shelves, for later without a connection. */
export function keepBoxes() {
  const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
  workers?.controller?.postMessage('boxes');
}

/** The addresses of the shelves whose boxes this page has loaded. */
const shelves: string[] = [];

/** Names them to the worker: at a first visit, they come before it, and it has not seen them pass. */
export function keepSeenBoxes() {
  const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
  workers?.controller?.postMessage({ seen: shelves });
}

/** The page has loaded the file of a shelf. The worker may have come while it was on its way. */
export function noteShelf(file: string) {
  shelves.push(file);
  keepSeenBoxes();
}

/** At most one reload for each version: a version that does not take over, or a tab without storage, keeps the notice. */
async function applyAlone() {
  const worker = newest();
  if (!worker || leaving || !hooks.mayReload()) return;
  const version = await versionOf(worker);
  // A newer version may have replaced this one meanwhile: it makes its own attempt.
  if (version === null || worker !== newest() || leaving || !hooks.mayReload() || !canReloadFor(version)) return;
  applyUpdate(() => hooks.mayReload() && noteReload(version), forgetReload);
}

/** Null without an answer: a retired worker gives none. */
function ask(worker: ServiceWorker, message: unknown): Promise<unknown> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = (answer: unknown) => {
      clearTimeout(timer);
      port1.close();
      resolve(answer);
    };
    const timer = setTimeout(finish, ANSWER_TIME, null);
    port1.onmessage = ({ data }) => finish(data);
    worker.postMessage(message, [port2]);
  });
}

async function versionOf(worker: ServiceWorker): Promise<string | null> {
  const version = await ask(worker, 'version');
  return typeof version === 'string' ? version : null;
}

function canReloadFor(version: string): boolean {
  try {
    return tabStore().getItem(RELOADED_KEY) !== version;
  } catch {
    return false;
  }
}

/** False when the reload cannot be noted, hence could happen again and again. */
function noteReload(version: string): boolean {
  try {
    if (tabStore().getItem(RELOADED_KEY) === version) return false;
    tabStore().setItem(RELOADED_KEY, version);
    return tabStore().getItem(RELOADED_KEY) === version;
  } catch {
    return false;
  }
}

/** The reload did not take place: this version can make another attempt. */
function forgetReload() {
  try {
    tabStore().removeItem(RELOADED_KEY);
  } catch {
    // Without storage, no reload was noted.
  }
}

/**
 * The player has gone on with this page: a reload that was asked for and has not taken place yet is given up, and would otherwise take
 * the round with it. The page stays an old one, as another tab can be, until the next return to the catalogue.
 * Nothing is stopped without such a reload: `window.stop` also cuts every download of the page, which `stops` tells.
 */
export function stayHere() {
  if (!leaving) return;
  const { onGivenUp } = leaving;
  leaving.forget();
  window.stop();
  stops.value++;
  onGivenUp?.();
}

/** Follows a reload that is about to be asked for, until this page goes or stays. */
function follow(onGivenUp?: () => void): Leaving {
  // Before the route changes: what the next page asks for is not cut.
  window.addEventListener('hashchange', stayHere, true);
  // Escape, for instance. The browser also says so when an address or another reload comes on top, and the first one can then still
  // take the page: a `navigate` follows at once. An answer without a page, or an older browser, tells nothing.
  const { navigation } = window as { navigation?: EventTarget };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onError = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      forget();
      // Not at the next gesture: by itself, the page tries again only once the player has been elsewhere.
      if (onGivenUp) window.addEventListener('hashchange', onGivenUp, { once: true });
    });
  };
  const onNavigate = () => clearTimeout(timer);
  navigation?.addEventListener('navigateerror', onError);
  navigation?.addEventListener('navigate', onNavigate);
  const forget = () => {
    clearTimeout(timer);
    window.removeEventListener('hashchange', stayHere, true);
    navigation?.removeEventListener('navigateerror', onError);
    navigation?.removeEventListener('navigate', onNavigate);
    leaving = null;
  };
  return { forget, onGivenUp };
}

/**
 * Switches to the new version, then reloads this page only. Another tab loses nothing:
 * - the code of its round or of its tutorial is in memory, whole, since before the game was shown (src/shell/loading/opening.ts);
 * - the files of its version stay in the caches as long as it is open, for the games that it has not loaded yet (src/pwa/sw.js).
 * src/shell/loading/versions.test.ts and src/pwa/lazy.test.ts hold this.
 * `mayReload` is asked at the last moment, in case a game was opened in the meantime. The page still answers after that, until the new
 * one comes: any change of address gives the reload up. `onGivenUp` is then called.
 * A reload that was already on its way is asked for again: the browser may have stopped it without a word.
 */
export function applyUpdate(mayReload: () => boolean, onGivenUp?: () => void) {
  const before = leaving;
  const reload = () => {
    // One that began since then is enough.
    if ((leaving && leaving !== before) || !mayReload()) return;
    const givenUp = onGivenUp ?? leaving?.onGivenUp;
    leaving?.forget();
    leaving = follow(givenUp);
    hooks.beforeReload?.();
    location.reload();
  };
  const worker = registration?.waiting;
  // Already applied from another tab.
  if (!worker) return reload();
  worker.addEventListener('statechange', () => {
    if (worker.state === 'activated') reload();
  });
  worker.postMessage('apply-update');
}
