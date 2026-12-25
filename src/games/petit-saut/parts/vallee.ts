import { creature } from '../art/giants/vallee';
import { obstacles } from '../obstacles/vallee';
import { vallee } from '../worlds/vallee';
import type { PlayWorld } from '../worlds/world';

const part: PlayWorld = { ...vallee, obstacles, creature };
export default part;
