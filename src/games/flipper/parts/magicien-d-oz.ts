import type { TablePart } from '../part';
import { ozTable } from '../scenes/magicien-d-oz';
import { ozFlat } from '../scenes/magicien-d-oz.flat';
import { story } from '../stories/magicien-d-oz';
import table from '../tables/magicien-d-oz';

const part: TablePart = {
  table, story, scene: ozTable, flat: ozFlat,
  aim: { ball: { x: -0.25, z: 19.05, vx: -6, vz: 2 }, target: { x: 139, y: 185, width: 92, height: 92 } },
};
export default part;
