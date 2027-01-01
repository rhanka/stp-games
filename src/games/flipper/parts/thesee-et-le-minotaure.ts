import type { TablePart } from '../part';
import { theseusTable } from '../scenes/theseus';
import { theseusFlat } from '../scenes/theseus.flat';
import { story } from '../stories/theseus';
import table from '../tables/theseus';

const part: TablePart = {
  table, story, scene: theseusTable, flat: theseusFlat,
  // The ball of thread rings softly, and the dolphin falls back into the water.
  sounds: { spool: 'bell', wave: 'splash' },
};
export default part;
