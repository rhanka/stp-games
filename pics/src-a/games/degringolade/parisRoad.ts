/** The road of Paris, the same under each of its looks: a best time and its ghost are those of the road. */
import { PARIS } from '../../cities/places/paris';
import type { Circuit } from './track';

/** Real streets around an opera. Eleven bends, both ways; an avenue where one flies over a crossing. */
export const PARIS_ROAD: Circuit = {
  id: 'paris',
  knots: PARIS.knots,
  line: 250,
  ramps: [{ at: 0.248, long: 12, up: 1.9 }, { at: 0.87, long: 22, up: 3.6 }],
  cuts: [],
  pads: [[0.03, 0.5], [0.135, 0.6], [0.202, 0], [0.24, 0], [0.348, -0.5], [0.44, -0.6], [0.522, 0], [0.57, 0.6], [0.685, 0.2], [0.75, -0.6], [0.858, 0], [0.965, -0.5]],
  boxes: [0.06, 0.36, 0.59, 0.835],
  // Before each hard bend, from its outside to its inside: the line that a good slide takes.
  nuts: [[0.095, -0.5, -0.5], [0.143, 0.7, -0.6], [0.3, 0.7, -0.6], [0.38, -0.7, 0.6], [0.443, -0.6, 0.6], [0.51, 0.5, -0.5], [0.642, 0.7, -0.6], [0.704, 0.7, -0.6], [0.785, 0.6, -0.5], [0.94, 0.5, 0.5]],
  rivals: -0.006,
  danger: 0.555,
  lessons: { route: 0.93, virage: 0.148, cube: 0.555 },
};
