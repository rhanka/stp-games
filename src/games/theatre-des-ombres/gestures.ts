/** The first wall of shadows, which opens the story. What the hand does further on: laterGestures.ts. */
import { shadowsOf } from '../../narrative/gestures/Shadow';
import type { Gestures } from '../../narrative/parts';
import { elephant } from './stages';

export const gestures: Gestures = { shadow: shadowsOf({ elephant }) };
