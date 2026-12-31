import { parentsHref, switchView } from '../router';

/** Set when an adult has just answered elsewhere, for the next opening of the settings only. Apart from their page, whose script may still be on its way. */
let answered = false;

export const wasAnswered = () => answered;
export const forgetAnswer = () => { answered = false; };

export function openSettings() {
  answered = true;
  switchView(parentsHref);
}
