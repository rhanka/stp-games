import { checkPatience } from '../../patience/testing/family';
import { patience } from './index';

checkPatience(patience, { shortest: 70, longest: 140 });
