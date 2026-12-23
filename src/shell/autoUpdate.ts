import { effect } from '@preact/signals';
import { followUpdates, lookForUpdate, tryUpdate } from '../pwa/update';
import { keepPlace } from './catalogue/place';
import { query } from './catalogue/query';
import { isHeld } from './hold';
import { library } from './library';
import { parseRoute, route } from './router';

/** Time left to the player after the last gesture on the catalogue, in milliseconds. */
const QUIET = 2000;

/** What the player may be using on the catalogue: a field, a dialog, an open section, the order of the pins. */
const FIELD = 'input, textarea, select, [contenteditable]';
const OPEN = 'dialog[open], [role="dialog"], details[open], .pin-order';

/** Whether the catalogue is on screen with nothing in use: no other moment lets the page be loaded again by itself. */
export function catalogueIsIdle(): boolean {
  // The address changes before the route does: a game that is being opened counts as open.
  if (route.peek().page !== 'catalogue' || parseRoute(location.hash).page !== 'catalogue') return false;
  // A rating being written or that can be undone, the settings, the minutes, the question for adults.
  if (isHeld()) return false;
  // Loading the page again would cut the download of a game.
  if (library.busy.peek()) return false;
  if (query.peek() !== '' || document.activeElement?.matches(FIELD)) return false;
  return document.querySelector(OPEN) === null;
}

/** Follows new versions: when the page starts, when it is visible again, and at each return to the catalogue. */
export function keepUpToDate(script?: string) {
  void followUpdates({ mayReload: catalogueIsIdle, beforeReload: keepPlace, script });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lookForUpdate();
  });
  effect(() => {
    // Later, once the page of the game has left the screen.
    if (route.value.page === 'catalogue') setTimeout(lookForUpdate);
  });
  effect(() => {
    if (!library.busy.value) setTimeout(tryUpdate); // a download has just ended
  });
  // A field, a dialog or a section was in use: try again a little after the last gesture.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const afterGesture = () => {
    clearTimeout(timer);
    timer = setTimeout(tryUpdate, QUIET);
  };
  for (const type of ['focusout', 'input', 'click']) document.addEventListener(type, afterGesture);
}
