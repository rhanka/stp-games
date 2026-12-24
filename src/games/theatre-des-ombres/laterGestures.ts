/** What the hand does past the first wall: loaded while the round goes, and kept offline with the game. */
import { Beats } from '../../narrative/gestures/Beats';
import { Dials } from '../../narrative/gestures/Dials';
import { Discs } from '../../narrative/gestures/Discs';
import { Order } from '../../narrative/gestures/Order';
import { shadowsOf } from '../../narrative/gestures/Shadow';
import type { Gestures } from '../../narrative/parts';
import { walls } from './walls';

const gestures: Gestures = { beats: Beats, dials: Dials, discs: Discs, order: Order, walls: shadowsOf(walls) };
export default gestures;
