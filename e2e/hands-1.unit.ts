import { tested } from './catalogue';
import { LAST_GAME_IN_PART_ONE, testHands } from './hands';

await testHands(tested.filter((id) => id <= LAST_GAME_IN_PART_ONE), tested);
