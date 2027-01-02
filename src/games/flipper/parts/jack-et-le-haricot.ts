import type { TablePart } from '../part';
import { jackTable } from '../scenes/jack-et-le-haricot';
import { jackFlat } from '../scenes/jack-et-le-haricot.flat';
import { story } from '../stories/jack-et-le-haricot';
import table from '../tables/jack-et-le-haricot';

const part: TablePart = {
  table, story, scene: jackTable, flat: jackFlat,
  aim: { ball: { x: 0, z: 18.85, vx: -2, vz: 2 }, target: { x: 20, y: 296, width: 92, height: 92 } },
};
export default part;
