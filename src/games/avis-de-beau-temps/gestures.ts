/** What the hand does in this story: each file comes with the game, and no other. */
import { Airs } from '../../narrative/gestures/Airs';
import { Beats } from '../../narrative/gestures/Beats';
import { Dials } from '../../narrative/gestures/Dials';
import { Listen } from '../../narrative/gestures/Listen';
import { Turn } from '../../narrative/gestures/Turn';
import type { Gestures } from '../../narrative/parts';

export const gestures: Gestures = { airs: Airs, turn: Turn, listen: Listen, dials: Dials, beats: Beats };
