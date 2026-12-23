/** What the hand does further on in the story: loaded while the round goes, and kept offline with the game. */
import { Beats } from '../../narrative/gestures/Beats';
import { Discs } from '../../narrative/gestures/Discs';
import { throwing } from '../../narrative/gestures/throw';
import type { Gestures } from '../../narrative/parts';

const gestures: Gestures = { throw: throwing, discs: Discs, beats: Beats };
export default gestures;
