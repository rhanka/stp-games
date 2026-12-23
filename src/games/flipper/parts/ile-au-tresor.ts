import { spoken } from '../../../core/i18n';
import type { TablePart } from '../part';
import { treasureIsland } from '../scenes/treasure-island';
import { treasureIslandFlat } from '../scenes/treasure-island.flat';
import { EN, FR } from '../stories/treasure-island';
import table from '../tables/treasure-island';

const part: TablePart = { table, story: spoken({ fr: FR, en: EN }), scene: treasureIsland, flat: treasureIslandFlat };
export default part;
