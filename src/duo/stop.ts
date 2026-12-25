import type { FunctionComponent } from 'preact';

/**
 * The page where an adult of the operator's list closes the play between two devices, or opens it again: `#/arret`. No page leads to it. Null as long as no service is there: the site
 * then has neither the address nor any of the code behind it (src/duo/closed.test.ts, src/duo/published.test.ts). With one: as src/duo/trial/stop.ts does.
 */
export const stopPage: (() => Promise<{ StopPage: FunctionComponent }>) | null = null;
