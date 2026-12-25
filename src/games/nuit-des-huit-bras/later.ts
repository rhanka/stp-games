/** What a round in 3D does not wait for, in a file of its own: the flat view, the last picture, the sea that rises and the bridge of arms. Kept offline with the game from the start. */
import type { Renderer3D } from '../../gl3d/types';
import { drawAfar } from './afar3d';
import { LATER } from './beam';
import { drawBridge, startBridge, stepBridge } from './bridge';
import { drawFlat } from './flat';
import { drawTide, startTide, stepTide } from './tide';
import type { World } from './world';

export default Object.assign(LATER, { afar: drawAfar, flat: drawFlat, tide: {
  start: (world: World) => (world.index ? startTide : startBridge)(world),
  step: (world: World) => (!world.tide ? '' : (world.index ? stepTide : stepBridge)(world)),
  draw: (r3: Renderer3D, world: World) => { if (world.tide) (world.index ? drawTide : drawBridge)(r3, world); },
} });
