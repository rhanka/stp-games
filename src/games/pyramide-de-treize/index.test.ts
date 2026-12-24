import { checkPatience } from '../../patience/testing/family';
import { patience } from './index';

checkPatience(patience, { shortest: 35, longest: 90 });
