import { compile } from '../../physics';
import table from '../../tables/jungle-book';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('jungle-book', world);
testClassicMultiball('jungle-book', world, 18);
