import { compile } from '../../physics';
import table from '../../tables/norse-myths';
import { testClassicMultiball, testRampLight } from './series';

const world = compile(table);
testRampLight('norse-myths', world);
testClassicMultiball('norse-myths', world, 20);
