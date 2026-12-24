/** The flat view, in a file of its own: a round in 3D does not wait for it. Kept offline with the game from the start. */
import { FLAT } from './part';
import { createView2D } from './view2d';

export default FLAT.make = createView2D;
