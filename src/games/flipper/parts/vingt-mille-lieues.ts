import { spoken } from '../../../core/i18n';
import type { TablePart } from '../part';
import { twentyThousandLeagues } from '../scenes/twenty-thousand-leagues';
import { twentyThousandLeaguesFlat } from '../scenes/twenty-thousand-leagues.flat';
import { EN, FR } from '../stories/twenty-thousand-leagues';
import table from '../tables/twenty-thousand-leagues';

const part: TablePart = {
  table, story: spoken({ fr: FR, en: EN }), scene: twentyThousandLeagues, flat: twentyThousandLeaguesFlat,
  // The end of the ramp is the door of the salon: the ball goes under with it.
  sounds: { hatch: 'dive', arm1: 'splash', arm2: 'splash', arm3: 'splash', arm4: 'splash' },
  aim: { ball: { x: 1.007, z: 18.63, vx: 7.62, vz: 3.99 }, target: { x: 128, y: 92, width: 92, height: 92 } },
};
export default part;
