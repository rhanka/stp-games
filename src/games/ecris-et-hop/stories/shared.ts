/** What every story draws with: drops and puffs of steam. */
import type { Paint } from '../../../gl3d/toys/paints';
import { ball, createToy, type Part, type Toy } from '../../../gl3d/toys/toy';

/** A bead of one metre in each paint, around its middle: a drop, a crumb, a red nose. */
const PAINTS = ['red', 'orange', 'yellow', 'green', 'water', 'blue', 'purple', 'pink', 'white', 'grey', 'ink', 'walnut', 'brass'] as const;
export const DOT = Object.fromEntries(PAINTS.map((paint) => [paint, createToy(ball(paint, 0, 0, 0, 1))])) as Readonly<Record<(typeof PAINTS)[number], Toy>>;
/** Steam over a cup. */
export const steam = (x: number, y: number, paint: Paint = 'white'): readonly Part[] => [0, 1, 2].map((i) => ball(paint, x + (i % 2) * 0.15, y + i * 0.15, 0, 0.2 - i * 0.04));
