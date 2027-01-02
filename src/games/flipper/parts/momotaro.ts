import type { TablePart } from '../part';
import { momotaroTable } from '../scenes/momotaro';
import { momotaroFlat } from '../scenes/momotaro.flat';
import { story } from '../stories/momotaro';
import table from '../tables/momotaro';

const part: TablePart = {
  table, story, scene: momotaroTable, flat: momotaroFlat,
  aim: { ball: { x: 0, z: 18.85, vx: -2, vz: 2 }, target: { x: 20, y: 296, width: 92, height: 92 } },
};
export default part;
