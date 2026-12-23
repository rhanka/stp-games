import { spoken } from '../../../core/i18n';
import type { TablePart } from '../part';
import { eightyDays } from '../scenes/eighty-days';
import { eightyDaysFlat } from '../scenes/eighty-days.flat';
import { EN, FR } from '../stories/eighty-days';
import table from '../tables/eighty-days';

const part: TablePart = {
  table, story: spoken({ fr: FR, en: EN }), scene: eightyDays, flat: eightyDaysFlat,
  // The train whistles as soon as the ball is in the station, then takes it.
  sounds: { station: 'whistle', gong: 'bell' },
  aim: { ball: { x: 0.21, z: 18.745, vx: -1.253, vz: 4.277 }, target: { x: 120, y: 113, width: 92, height: 92 } },
};
export default part;
