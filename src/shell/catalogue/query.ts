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

/** The games of an age that has an order of ours come in it, until the player chooses another sort. It lasts for the visit: nothing of it is written on the device. */
export const ourOrder = signal(true);

export function resetSearch() {
  query.value = '';
  educationalOnly.value = false;
  category.value = null;
  onlyAge.value = undefined;
}
