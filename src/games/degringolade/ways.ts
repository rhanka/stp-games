import { signal } from '@preact/signals';
import type { kartModels } from './kartModels';
import type { SculptedPilot } from './kartSeats';
import type { KartId } from './state';

// The garage needs the default pairings immediately. Load the seat
// transforms only with the optional models, from the same game pack.
export const ownerOf: Record<KartId, SculptedPilot> = { comete: 'remi', lame: 'nox', frelon: 'croc', bulldog: 'bison' };
export const loadKarts = () => import('./kartModels');
export const KART_MODELS = signal<typeof kartModels>();
/** What later.ts brings: the other ways to drive, the ghost, the podium and what is heard of the motor. Empty until it has come: a race with the thumb begins and ends without it. */
import type { Wheel } from './controls';
import type { followGhost } from './ghost';
import type { drawEnd, drawPodium, stepPodium } from './podium';
import type { createHum } from './sounds';
import type { machineEffects } from './machineEffects';

export const LATER: {
  drives?: Readonly<Record<string, () => Wheel>>;
  ghost?: typeof followGhost;
  podium?: { drawEnd: typeof drawEnd; drawPodium: typeof drawPodium; stepPodium: typeof stepPodium };
  hum?: typeof createHum;
  machineEffects?: typeof machineEffects;
} = {};
