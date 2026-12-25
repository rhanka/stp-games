import { creature } from '../art/giants/village';
import { obstacles } from '../obstacles/village';
import { village } from '../worlds/village';
import type { PlayWorld } from '../worlds/world';

const part: PlayWorld = { ...village, obstacles, creature };
export default part;
