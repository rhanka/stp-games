import { creature } from '../art/giants/port';
import { obstacles } from '../obstacles/port';
import { port } from '../worlds/port';
import type { PlayWorld } from '../worlds/world';

const part: PlayWorld = { ...port, obstacles, creature };
export default part;
