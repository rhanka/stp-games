import type { Scenario } from '../../narrative/format';
import { checkPictures } from '../../narrative/testingPictures';
import { gestures } from './gestures';
import later from './later';
import more from './laterGestures';
import { icons, pictures } from './pictures';
import data from './scenario.json';

checkPictures(data as unknown as Scenario, { ...pictures, ...later }, icons, { ...gestures, ...more });
