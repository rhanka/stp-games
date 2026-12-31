import type { TablePart } from '../part';
import { arabianNights } from '../scenes/arabian-nights';
import { arabianNightsFlat } from '../scenes/arabian-nights.flat';
import { story } from '../stories/arabian-nights';
import table from '../tables/arabian-nights';

const part: TablePart = {
  table, story, scene: arabianNights, flat: arabianNightsFlat,
  // The hoard rings in the cave; smoke and wind whoosh from the lamp and the carpet.
  sounds: { cave: 'bell', lamp: 'gust', carpet: 'gust' },
  // The moon lane on the left, first of the three ordered signs.
  aim: { ball: { x: 0.2, z: 18.94, vx: -3, vz: 1 }, target: { x: 18, y: 138, width: 92, height: 92 } },
};
export default part;
