import { compile } from '../../physics';
import table from '../../tables/odyssey';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('odyssey', world);
testClassicMultiball('odyssey', world, 19);
