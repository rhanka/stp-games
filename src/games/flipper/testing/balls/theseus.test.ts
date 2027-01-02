import { compile } from '../../physics';
import table from '../../tables/theseus';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('theseus', world);
testClassicMultiball('theseus', world, 18);
