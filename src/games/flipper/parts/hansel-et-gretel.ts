import type { TablePart } from '../part';
import { hanselAndGretel } from '../scenes/hansel-and-gretel';
import { hanselAndGretelFlat } from '../scenes/hansel-and-gretel.flat';
import { story } from '../stories/hansel-and-gretel';
import table from '../tables/hansel-and-gretel';

const part: TablePart = {
  table, story, scene: hanselAndGretel, flat: hanselAndGretelFlat,
  // The white duck splashes across the stream, and the songbird flutters on the right kickback.
  sounds: { duck: 'splash', bird: 'gust' },
};
export default part;
