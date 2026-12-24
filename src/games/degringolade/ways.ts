/** What later.ts brings: the other ways to drive, and the podium. Empty until it has come; a race begins and ends without it. */
import type { Wheel } from './controls';
import type { drawEnd, drawPodium, stepPodium } from './podium';

export const LATER: {
  drives?: Readonly<Record<string, () => Wheel>>;
  podium?: { drawEnd: typeof drawEnd; drawPodium: typeof drawPodium; stepPodium: typeof stepPodium };
} = {};
