/** The bench with the things of the chapter, and the wheels of the toolbox. They come with the game, after it: a round has nothing left to load. */
import { Dials } from '../../narrative/gestures/Dials';
import type { Gestures } from '../../narrative/parts';
import { look } from './benches/inventory';
import { benchOf } from './index';

const gestures: Gestures = { bench: benchOf({ etabli: look }), dials: Dials };
export default gestures;
