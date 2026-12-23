/** What the hand does in the first places of this story: each file comes with the game. The others: laterGestures.ts. */
import { Dials } from '../../narrative/gestures/Dials';
import { light } from '../../narrative/gestures/light';
import { Turn } from '../../narrative/gestures/Turn';
import type { Gestures } from '../../narrative/parts';

export const gestures: Gestures = { turn: Turn, light, dials: Dials };
