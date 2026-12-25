/** The flat view and what is heard, in a file of their own: a round in 3D does not wait for it. Kept offline with the game from the start. */
import { FLAT } from './part';
import { createSounds } from './sounds';
import { createView2D } from './view2d';

FLAT.sounds = createSounds;
export default FLAT.make = createView2D;
