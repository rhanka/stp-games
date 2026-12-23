import { signal } from '@preact/signals';

/** The search. Kept while the page is open, so that coming back from a game finds the same list. */
export const query = signal('');
/** Only the educational games. Kept like the search. */
export const educationalOnly = signal(false);
/** Only the games with this label, or null. Kept like the search. */
export const category = signal<string | null>(null);

export function resetSearch() {
  query.value = '';
  educationalOnly.value = false;
  category.value = null;
}
