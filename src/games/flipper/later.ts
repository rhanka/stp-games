/** The flat view, sounds and shared 3D effects. The shell finishes this file before showing a pinball table. */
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
