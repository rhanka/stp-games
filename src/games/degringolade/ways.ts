/** What later.ts brings: the other ways to drive, the ghost and the podium. Empty until it has come: a race with the thumb begins and ends without it. */
import type { Wheel } from './controls';
import type { followGhost } from './ghost';
import type { drawEnd, drawPodium, stepPodium } from './podium';

export const LATER: {
  drives?: Readonly<Record<string, () => Wheel>>;
  ghost?: typeof followGhost;
  podium?: { drawEnd: typeof drawEnd; drawPodium: typeof drawPodium; stepPodium: typeof stepPodium };
} = {};
