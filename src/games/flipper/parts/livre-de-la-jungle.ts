import type { TablePart } from '../part';
import { jungleBook } from '../scenes/jungle-book';
import { jungleBookFlat } from '../scenes/jungle-book.flat';
import { story } from '../stories/jungle-book';
import table from '../tables/jungle-book';

const part: TablePart = {
  table, story, scene: jungleBook, flat: jungleBookFlat,
  // Embers whoosh from the fire pot, and the air rushes past as the monkeys toss the ball across the ruins.
  sounds: { pot: 'gust', toss: 'gust' },
  // The middle wolf on Council Rock.
  aim: { ball: { x: 0, z: 18.85, vx: -2, vz: 2 }, target: { x: 114, y: 141, width: 92, height: 92 } },
};
export default part;
