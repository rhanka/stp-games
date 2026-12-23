import type { TablePart } from '../part';
import { odyssey } from '../scenes/odyssey';
import { odysseyFlat } from '../scenes/odyssey.flat';
import { FR } from '../stories/odyssey';
import table from '../tables/odyssey';

const part: TablePart = {
  table, story: FR, scene: odyssey, flat: odysseyFlat,
  // The winds come out of their bag at each hit, and the ship goes back to the water when it has put its ball down.
  sounds: { bag: 'gust', ship: 'splash' },
};
export default part;
