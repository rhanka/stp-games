/** What the hand does in this story: each file comes with the game, and no other. */
import { Beats } from '../../narrative/gestures/Beats';
import { Dials } from '../../narrative/gestures/Dials';
import { Discs } from '../../narrative/gestures/Discs';
import { Listen } from '../../narrative/gestures/Listen';
import { Order } from '../../narrative/gestures/Order';
import { reach } from '../../narrative/gestures/reach';
import { throwing } from '../../narrative/gestures/throw';
import { Turn } from '../../narrative/gestures/Turn';
import type { Gestures } from '../../narrative/parts';

export const gestures: Gestures = { turn: Turn, listen: Listen, reach, throw: throwing, dials: Dials, discs: Discs, order: Order, beats: Beats };
