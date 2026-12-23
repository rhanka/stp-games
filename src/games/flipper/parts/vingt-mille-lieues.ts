import type { TablePart } from '../part';
import { twentyThousandLeagues } from '../scenes/twenty-thousand-leagues';
import { twentyThousandLeaguesFlat } from '../scenes/twenty-thousand-leagues.flat';
import { FR } from '../stories/twenty-thousand-leagues';
import table from '../tables/twenty-thousand-leagues';

const part: TablePart = { table, story: FR, scene: twentyThousandLeagues, flat: twentyThousandLeaguesFlat };
export default part;
