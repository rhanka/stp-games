/** The flat view and what is heard, in a file of their own: a round in 3D does not wait for it. Kept offline with the game from the start. */
import { createLamps, hold } from './lamps';
import { FLAT } from './part';
import { caveVeil, createDust, createShow, railLamps, smoke, snow, stars } from './show';
import { createSounds } from './sounds';
import { createView2D } from './view2d';

FLAT.sounds = createSounds;
FLAT.dust = createDust;
FLAT.show = createShow;
FLAT.caveVeil = caveVeil;
FLAT.railLamps = railLamps;
FLAT.smoke = smoke;
FLAT.snow = snow;
FLAT.stars = stars;
FLAT.lamps = createLamps;
FLAT.hold = hold;
export default FLAT.make = createView2D;
