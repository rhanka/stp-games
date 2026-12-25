import { checkPatience } from '../../patience/testing/family';
import { patience } from './index';

// Average solution length is around 98 moves with 6.4 choices per decision across the three levels.
checkPatience(patience, { shortest: 60, longest: 150, choices: 4 });
