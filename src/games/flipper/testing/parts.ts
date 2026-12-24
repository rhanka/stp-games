/** The game with all its parts, and the drawing of each table, for the tests: the plain one where nobody has drawn it yet. */
import { withParts } from '../../../core/parts';
import module from '../index';
import '../later'; // no test waits for the flat view, but those of its coming
import type { TablePart } from '../part';
import type { Round } from '../rules';
import { plain } from '../scenes/plain';
import { createView2D } from '../view2d';
import { createView3D } from '../view3d';

const files = import.meta.glob<TablePart>('../parts/*.ts', { import: 'default', eager: true });
/** By the value of the option. */
export const PARTS: Readonly<Record<string, TablePart>> = Object.fromEntries(Object.entries(files).map(([path, part]) => [path.slice('../parts/'.length, -'.ts'.length), part]));
export const game = withParts(module, (value) => PARTS[value]);

export const flatView = (round: Round) => createView2D(round, PARTS[round.sim.world.table.id]?.flat());
export const solidView = (round: Round) => createView3D(round, PARTS[round.sim.world.table.id]?.scene ?? plain);
