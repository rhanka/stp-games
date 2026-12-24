import type { TablePart } from '../part';
import { norseMyths } from '../scenes/norse-myths';
import { norseMythsFlat } from '../scenes/norse-myths.flat';
import { story } from '../stories/norse-myths';
import table from '../tables/norse-myths';

const part: TablePart = {
  table, story, scene: norseMyths, flat: norseMythsFlat,
  // The iron of the anvil rings, and the coils of the serpent go back into the water.
  sounds: { anvil: 'bell', coil1: 'splash', coil2: 'splash' },
  // The rune in the middle of the three.
  aim: { ball: { x: 0.101, z: 19.161, vx: -7.727, vz: 1.604 }, target: { x: 109, y: 103, width: 92, height: 92 } },
};
export default part;
