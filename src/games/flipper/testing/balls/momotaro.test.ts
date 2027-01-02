import { compile } from '../../physics';
import table from '../../tables/momotaro';
import { testRampLight, testShortStoryMultiball } from './series';

const world = compile(table);
testRampLight('momotaro', world);
testShortStoryMultiball('momotaro', world);
