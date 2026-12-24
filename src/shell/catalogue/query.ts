import { signal } from '@preact/signals';
import type { Age } from '../../core/ages';

/** The search. Kept while the page is open, so that coming back from a game finds the same list. */
export const query = signal('');
/** Only the educational games. Kept like the search. */
export const educationalOnly = signal(false);
/** Only the games with this label, or null. Kept like the search. */
export const category = signal<string | null>(null);
/** Only the games of this age, or undefined: from the end of its shelf on the first page. Kept like the search. */
export const onlyAge = signal<Age | undefined>(undefined);

/** Whether the player has asked for our order of an age, or for another sort, during this visit; null before. Never written on the device: organise.ts, `orderedAge`. */
export const ourOrder = signal<boolean | null>(null);

export function resetSearch() {
  query.value = '';
  educationalOnly.value = false;
  category.value = null;
  onlyAge.value = undefined;
}
