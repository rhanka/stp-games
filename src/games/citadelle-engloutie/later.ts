/** All but the first room, and the flat view: asked for with the game, and kept offline with it. A round that begins in the first room in 3D does not wait for it. */
import { DEEPER } from './deeper';
import { deeperTexts } from './deeperTexts';
import { drawFlat } from './flat';
import { LATER, type Later } from './part';
import { drawAsleep, drawUrchins, drawWaterworks } from './waterworks3d';

const later: Later = { rooms: DEEPER, words: deeperTexts, flat: drawFlat, urchins: drawUrchins, asleep: drawAsleep, waterworks: drawWaterworks };
export default LATER.file = later;
