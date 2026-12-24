import type { TablePart } from '../part';
import { earthToMoon } from '../scenes/earth-to-moon';
import { earthToMoonFlat } from '../scenes/earth-to-moon.flat';
import { story } from '../stories/earth-to-moon';
import table from '../tables/earth-to-moon';

const part: TablePart = {
  table, story, scene: earthToMoon, flat: earthToMoonFlat,
  // The iron doors of the furnaces, the deep note of the gun, and craters of dust.
  sounds: { forge1: 'bell', forge2: 'bell', forge3: 'bell', forge4: 'bell', gun: 'low', crater1: 'thud', crater2: 'thud', crater3: 'thud' },
  // The furnace on the left.
  aim: { ball: { x: 0.228, z: 19.094, vx: -6.483, vz: 3.447 }, target: { x: 72, y: 161, width: 92, height: 92 } },
};
export default part;
