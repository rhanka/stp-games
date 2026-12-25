import { checkPatience } from '../../patience/testing/family';
import { patience } from './index';
import lampe from './parts/lampe';

checkPatience(patience, { shortest: 35, longest: 90 }, lampe);
