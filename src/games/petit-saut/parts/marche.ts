import { creature } from '../art/giants/marche';
import { obstacles } from '../obstacles/marche';
import { marche } from '../worlds/marche';
import type { PlayWorld } from '../worlds/world';

const part: PlayWorld = { ...marche, obstacles, creature };
export default part;
