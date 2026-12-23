/** What the hand does in this story: each file comes with the game, and no other. */
import { Beats } from '../../narrative/gestures/Beats';
import { Dials } from '../../narrative/gestures/Dials';
import { light } from '../../narrative/gestures/light';
import { Order } from '../../narrative/gestures/Order';
import { Turn } from '../../narrative/gestures/Turn';
import type { Gestures } from '../../narrative/parts';

export const gestures: Gestures = { turn: Turn, light, dials: Dials, order: Order, beats: Beats };
