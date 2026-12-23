import type { TablePart } from '../part';
import { treasureIsland } from '../scenes/treasure-island';
import { treasureIslandFlat } from '../scenes/treasure-island.flat';
import { story } from '../stories/treasure-island';
import table from '../tables/treasure-island';

const part: TablePart = { table, story, scene: treasureIsland, flat: treasureIslandFlat };
export default part;
