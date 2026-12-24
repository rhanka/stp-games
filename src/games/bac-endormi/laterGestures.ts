/** What the hand does at the oven and at the stern: loaded while the round goes, and kept offline with the game. */
import { Beats } from '../../narrative/gestures/Beats';
import { Order } from '../../narrative/gestures/Order';
import type { Gestures } from '../../narrative/parts';

const gestures: Gestures = { order: Order, beats: Beats };
export default gestures;
