import { compile } from '../../physics';
import table from '../../tables/hansel-and-gretel';
import { testRampLight, testShortStoryMultiball } from './series';

const world = compile(table);
testRampLight('hansel-and-gretel', world);
testShortStoryMultiball('hansel-and-gretel', world);
