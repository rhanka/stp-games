/** What the hand does in the first places of this story: each file comes with the game. The others: laterGestures.ts. */
import { Listen } from '../../narrative/gestures/Listen';
import { reach } from '../../narrative/gestures/reach';
import { Turn } from '../../narrative/gestures/Turn';
import type { Gestures } from '../../narrative/parts';

export const gestures: Gestures = { turn: Turn, listen: Listen, reach };
