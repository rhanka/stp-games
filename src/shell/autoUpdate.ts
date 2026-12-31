import { effect, signal } from '@preact/signals';
import { followUpdates, lookForUpdate, tryUpdate } from '../pwa/update';
import { keepPlace } from './catalogue/place';
import { query } from './catalogue/query';
import { isHeld } from './hold';
import { library } from './library';
import { parseRoute, route } from './router';
import { solo } from './solo';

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

/** True while the start screen of a game is on screen — no round, no help, no time-up. Set by the game page (src/shell/GamePage.tsx). */
export const startScreen = signal(false);

/** The explicit update can reload while the player is still on the solo start screen. */
export function soloStartIsShowing(): boolean {
  return solo.peek() !== null && startScreen.peek() && parseRoute(location.hash).page === 'game';
}

/** Offer the update once nothing on the solo start screen is in use. */
export function soloStartIsIdle(): boolean {
  const busy = library.busy.value;
  const held = isHeld();
  if (!startScreen.value || !soloStartIsShowing() || busy || held) return false;
  if (document.activeElement?.matches(FIELD)) return false;
  return document.querySelector(OPEN) === null;
}

/** Checks for new versions at launch, on visibility changes and on returns to the catalogue or solo start screen. */
export function keepUpToDate(script?: string) {
  void followUpdates({ mayReload: catalogueIsIdle, beforeReload: keepPlace, script });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lookForUpdate();
  });
  effect(() => {
    if (solo.peek() === null ? route.value.page === 'catalogue' : startScreen.value) setTimeout(lookForUpdate);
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
