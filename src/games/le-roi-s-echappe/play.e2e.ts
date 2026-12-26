import { roundOfTwo } from '../../boards/play.e2e';
import { SIZE } from './rules';

export default roundOfTwo(SIZE, '10-12 17-16 3-2 24-3 38-37 3-6', 'Le roi gagne : un coin est atteint.', ['Les assiégeants', 'Le roi']);
