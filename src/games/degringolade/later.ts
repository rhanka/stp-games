/** What a race does not wait for, in a file of its own: the other ways to drive, the ghost, the podium and what is heard of the motor. Kept offline with the game from the start. */
import { createWheel } from './expert';
import { followGhost } from './ghost';
import { drawEnd, drawPodium, stepPodium } from './podium';
import { createHum } from './sounds';
import { createButtons } from './twoButtons';
import { machineDrawing } from './kartMachines';
import { machineEffects } from './machineEffects';
import { KART_MODELS, LATER, loadKarts } from './ways';

machineDrawing.effects = machineEffects;

export default Object.assign(LATER, { drives: { boutons: createButtons, expert: createWheel }, ghost: followGhost, podium: { drawEnd, drawPodium, stepPodium }, hum: createHum, machineEffects });

KART_MODELS.value = (await loadKarts()).kartModels;
