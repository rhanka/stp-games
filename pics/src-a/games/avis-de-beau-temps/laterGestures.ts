/** What the hand does past the first rooms: loaded while the round goes, and kept offline with the game. */
import { Beats } from '../../narrative/gestures/Beats';
import { Dials } from '../../narrative/gestures/Dials';
import { Listen } from '../../narrative/gestures/Listen';
import { Trace } from '../../narrative/gestures/Trace';
import { Turn } from '../../narrative/gestures/Turn';
import { wipe } from '../../narrative/gestures/wipe';
import type { Gestures } from '../../narrative/parts';
import { Overlay } from './Overlay';

const gestures: Gestures = { turn: Turn, listen: Listen, wipe, dials: Dials, beats: Beats, trace: Trace, overlay: Overlay };
export default gestures;
