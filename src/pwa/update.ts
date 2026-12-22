import { signal } from '@preact/signals';

/** A new version is downloaded and waits for the next start, or for `applyUpdate`. */
export const updateReady = signal(false);

let registration: ServiceWorkerRegistration | undefined;

/** Registers the service worker (src/pwa/sw.js), which makes every game available offline from the second visit. */
export async function followUpdates() {
  if (!('serviceWorker' in navigator)) return;
  try {
    // Relative to the page, hence valid in a sub-directory and at a domain root.
    const current = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    registration = current;
    // Without an active version, this is the first install and not an update.
    const check = () => {
      if (current.active && current.waiting) updateReady.value = true;
    };
    const watch = () => current.installing?.addEventListener('statechange', check);
    check();
    watch();
    current.addEventListener('updatefound', watch);
  } catch (error) {
    // Private browsing or storage turned off: the games still work online.
    console.error(error);
  }
}

/**
 * Switches to the new version, then reloads this page only. Another tab keeps its round: its code is already loaded.
 * `mayReload` is asked at the last moment, in case a game was opened in the meantime.
 */
export function applyUpdate(mayReload: () => boolean) {
  const reload = () => {
    if (mayReload()) location.reload();
  };
  const worker = registration?.waiting;
  // Already applied from another tab.
  if (!worker) return reload();
  worker.addEventListener('statechange', () => {
    if (worker.state === 'activated') reload();
  });
  worker.postMessage('apply-update');
}
