/** What the hand does further on in the story: loaded while the round goes, and kept offline with the game. */
import { Beats } from '../../narrative/gestures/Beats';
import { Discs } from '../../narrative/gestures/Discs';
import { Dials } from '../../narrative/gestures/Dials';
import { Order } from '../../narrative/gestures/Order';
import { throwing } from '../../narrative/gestures/throw';
import { Turn } from '../../narrative/gestures/Turn';
import type { Gestures } from '../../narrative/parts';

const gestures: Gestures = { throw: throwing, turn: Turn, dials: Dials, discs: Discs, order: Order, beats: Beats };
export default gestures;
