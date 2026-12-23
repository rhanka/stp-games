/** What the hand does in the first places of this story: each file comes with the game. The others: laterGestures.ts. */
import { Beats } from '../../narrative/gestures/Beats';
import { Dials } from '../../narrative/gestures/Dials';
import { Listen } from '../../narrative/gestures/Listen';
import { Order } from '../../narrative/gestures/Order';
import { reach } from '../../narrative/gestures/reach';
import { Turn } from '../../narrative/gestures/Turn';
import type { Gestures } from '../../narrative/parts';

export const gestures: Gestures = { turn: Turn, listen: Listen, reach, dials: Dials, order: Order, beats: Beats };
