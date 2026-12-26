import { roundOfTwo } from '../../boards/play.e2e';
import { SIZE } from './rules';

export default roundOfTwo(
  SIZE,
  '56-24 0-8 63-31 8-9 24-0 7-15 57-17 15-14 31-7 18-20 0-1',
  'Obsidienne gagne : adversaire réduit à trois pierres.',
  ['Obsidienne', 'Albâtre'],
);
