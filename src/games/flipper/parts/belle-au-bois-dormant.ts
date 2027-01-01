import type { TablePart } from '../part';
import { sleepingBeauty } from '../scenes/sleeping-beauty';
import { sleepingBeautyFlat } from '../scenes/sleeping-beauty.flat';
import { story } from '../stories/sleeping-beauty';
import table from '../tables/sleeping-beauty';

const part: TablePart = {
  table, story, scene: sleepingBeauty, flat: sleepingBeautyFlat,
  // The castle key rings softly on the left target, and the rose-hedge gates brush gently as the ball passes through.
  sounds: { key: 'bell', wheel: 'gust' },
};
export default part;
