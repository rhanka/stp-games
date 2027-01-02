import { compile } from '../../physics';
import table from '../../tables/sleeping-beauty';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('sleeping-beauty', world);
testClassicMultiball('sleeping-beauty', world, 18);
