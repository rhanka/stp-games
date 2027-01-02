import { compile } from '../../physics';
import table from '../../tables/twenty-thousand-leagues';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('twenty-thousand-leagues', world);
testClassicMultiball('twenty-thousand-leagues', world, 19);
