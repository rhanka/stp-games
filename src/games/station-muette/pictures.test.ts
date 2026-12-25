import type { Scenario } from '../../narrative/format';
import { checkPictures } from '../../narrative/testingPictures';
import later from './later';
import gestures from './laterGestures';
import { icons, pictures } from './pictures';
import data from './scenario.json';

checkPictures(data as unknown as Scenario, { ...pictures, ...later }, icons, gestures);
