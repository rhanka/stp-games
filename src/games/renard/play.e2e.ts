import { roundOfTwo } from '../../boards/play.e2e';
import { SIZE } from './rules';

export default roundOfTwo(SIZE, '24-23 17-24 23-30 10-17 30-23 28-29 23-22 16-23', 'Les oies gagnent : le renard est enfermé.', ['Le renard', 'Les oies']);
