import { checkPatience } from '../../patience/testing/family';
import { patience } from './index';
import lampe from './parts/lampe';

// Most touches of the stock are the only move of their turn: the turns with a choice are measured in rules.test.ts.
checkPatience(patience, { shortest: 18, longest: 40, choices: 1.7 }, lampe);
