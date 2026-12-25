/** What a round in 3D does not wait for, in a file of its own: the last picture. Kept offline with the game from the start. */
import { drawAfar } from './afar3d';
import { LATER } from './beam';

export default Object.assign(LATER, { afar: drawAfar });
