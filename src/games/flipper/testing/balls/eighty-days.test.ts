import { compile } from '../../physics';
import table from '../../tables/eighty-days';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('eighty-days', world);
testClassicMultiball('eighty-days', world, 18);
