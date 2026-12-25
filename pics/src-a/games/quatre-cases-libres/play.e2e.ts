import { knownRound } from '../../patience/play';
import module, { patience } from './index';

/** Follows the hints of an easy deal, then lets the cards sort themselves. index.test.ts does the same with every easy deal. */
export default knownRound(patience, module.meta);
