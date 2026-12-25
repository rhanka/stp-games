/** The flat view, in a file of its own: a round in 3D does not wait for it. Kept offline with the game from the start. */
import { drawFlat } from './flat';
import { LATER } from './part';

export default LATER.flat = drawFlat;
