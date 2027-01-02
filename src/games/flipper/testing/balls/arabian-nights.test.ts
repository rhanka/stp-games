import { compile } from '../../physics';
import table from '../../tables/arabian-nights';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('arabian-nights', world);
testClassicMultiball('arabian-nights', world, 18);
