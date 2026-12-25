/** The music box: src/shell/games.ts loads this file with the game, and keeps it for a round without a network. */
import { flat, over } from './music2d';
import { depth, hidden, mover, room } from './music3d';
import { music } from './music';
import { LATER, type Later } from './part';

const later: Later = { level: music, room, mover, depth, hidden, flat, over };
export default LATER.file = later;
