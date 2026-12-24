import type { TablePart } from '../part';
import { earthToMoon } from '../scenes/earth-to-moon';
import { earthToMoonFlat } from '../scenes/earth-to-moon.flat';
import { story } from '../stories/earth-to-moon';
import table from '../tables/earth-to-moon';

const part: TablePart = { table, story, scene: earthToMoon, flat: earthToMoonFlat };
export default part;
