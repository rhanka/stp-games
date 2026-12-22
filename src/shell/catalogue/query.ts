import { signal } from '@preact/signals';

/** The search. Kept while the page is open, so that coming back from a game finds the same list. */
export const query = signal('');
