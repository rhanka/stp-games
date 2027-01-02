import { compile } from '../../physics';
import table from '../../tables/treasure-island';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('treasure-island', world);
testClassicMultiball('treasure-island', world, 20);
