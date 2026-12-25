/** What both views show, and where it is in metres: x to the right, y up, z towards the player, from the middle of the mat. */
import type { Places } from './layout';
import { changeOf, comingOf, heightOf, isMoment, jumpersOf, type State, turnOf } from './rules';

export interface Shown {
  state: State;
  places: Places;
  /** On the paper. */
  text: string;
  /** Seconds since the round began, then since the last rope at the feet, the last note, and the last friend who came in. */
  time: number;
  tripped: number;
  played: number;
  came: number;
}

/** Of a friend, for one of its metres: smaller once they are many on the mat. */
export const sizeOf = (count: number): number => (count < 4 ? 0.74 : 0.6);
/** Metres of a jump. */
export const HIGH = 0.42;
/** Where the friends who turn it stand, and hold it. */
export const HOLDER = 2.05;
const HAND = { x: 1.76, y: 0.46 };

/** Where the friend who came `index`th stands among `count`: side by side, a little in front or behind once they are many. */
export function standOf(index: number, count: number): { x: number; z: number } {
  // The first one stays near the middle, the next ones come at its sides.
  let line = 0;
  for (let place = 0; ORDER[place] !== index; place++) if (ORDER[place] < count) line++;
  const step = Math.min(0.74, 2.75 / count);
  return { x: (line - (count - 1) / 2) * step, z: count > 3 ? (line % 2 ? 0.14 : -0.14) : 0 };
}
/** Who stands at each place from left to right: the friend who came `ORDER[place]`th. */
const ORDER = [4, 2, 0, 1, 3, 5];

/** Where the rope is in its turn. With reduced motion it does not go round: it is over the heads, or at the feet when it is time to jump. */
export const shownTurn = (state: State, still: boolean): number => (!still || state.step !== 'turn' ? turnOf(state) : isMoment(state) ? 0 : 0.5);

export const ROPE_POINTS = 24;
const points = new Float32Array((ROPE_POINTS + 1) * 3);
/** The points of the rope, x, y and z in turn. Written again at each call. */
export function ropeOf(turn: number, shake = 0): Float32Array {
  const angle = turn * 2 * Math.PI;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // Longer over the heads than at the feet: the arms give.
  const radius = 0.44 + 1.04 * ((1 - cos) / 2);
  for (let i = 0; i <= ROPE_POINTS; i++) {
    const share = i / ROPE_POINTS;
    const bulge = Math.sin(Math.PI * share) ** 0.75 * radius;
    points[i * 3] = (2 * share - 1) * HAND.x;
    points[i * 3 + 1] = Math.max(0.03, HAND.y - cos * bulge + (cos > 0.9 ? shake * Math.sin(share * 19) * 0.05 : 0));
    points[i * 3 + 2] = sin * bulge * 0.85 + 0.08;
  }
  return points;
}

/** How high the friend is, in metres. With reduced motion it is up or down, and nothing between. */
export function jumpOf(shown: Shown, still: boolean): number {
  const height = heightOf(shown.state);
  return still ? (height > 0 ? HIGH * 0.5 : 0) : height * HIGH;
}
/** A friend is glad in the air, when the tune is over, and when the rope is at the feet: everybody laughs. */
export const isGlad = ({ state, tripped, time }: Shown): boolean => heightOf(state) > 0 || state.step === 'sung' || state.step === 'done' || time - tripped < 1.2;
/** The arms of who turns the rope are up: the pace changes. */
export const isSignal = (shown: Shown): boolean => changeOf(shown.state) !== 0 || shown.state.step === 'sung' || shown.state.step === 'done';
/** From 0 to 1 while the last friend comes in. */
export const enteringOf = ({ time, came }: Shown, still: boolean): number => (still ? 1 : Math.min(1, (time - came) / 0.7));
export { comingOf, isMoment, jumpersOf };
