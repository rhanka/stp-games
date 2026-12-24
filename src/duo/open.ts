import type { Together } from './entry';

/**
 * To play with a friend who is elsewhere. Null as long as no real provider of accounts is there: the site then has neither the button nor any of the
 * code behind it (src/duo/closed.test.ts, src/duo/published.test.ts). The day there is one: `openTogether`, from ./entry, as src/duo/trial/open.ts does.
 */
export const together: Together | null = null;
