/** What a round in 3D does not wait for, in a file of its own: the flat view, the last picture and the sea that rises. Kept offline with the game from the start. */
import { drawAfar } from './afar3d';
import { LATER } from './beam';
import { drawFlat } from './flat';
import { drawTide, startTide, stepTide } from './tide';

export default Object.assign(LATER, { afar: drawAfar, flat: drawFlat, tide: { start: startTide, step: stepTide, draw: drawTide } });
