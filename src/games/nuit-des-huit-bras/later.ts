/** What a round in 3D does not wait for, in a file of its own: the flat view and the last picture. Kept offline with the game from the start. */
import { drawAfar } from './afar3d';
import { LATER } from './beam';
import { drawFlat } from './flat';

export default Object.assign(LATER, { afar: drawAfar, flat: drawFlat });
