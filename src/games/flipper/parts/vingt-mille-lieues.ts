import type { TablePart } from '../part';
import { twentyThousandLeagues } from '../scenes/twenty-thousand-leagues';
import { twentyThousandLeaguesFlat } from '../scenes/twenty-thousand-leagues.flat';
import { FR } from '../stories/twenty-thousand-leagues';
import table from '../tables/twenty-thousand-leagues';

const part: TablePart = {
  table, story: FR, scene: twentyThousandLeagues, flat: twentyThousandLeaguesFlat,
  aim: { ball: { x: 1.007, z: 18.63, vx: 7.62, vz: 3.99 }, target: { x: 128, y: 92, width: 92, height: 92 } },
};
export default part;
