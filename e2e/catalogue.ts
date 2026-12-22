// The games, read from their directories. plan.ts and visual/make-sheet.ts run it without any dependency installed.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { GameShape } from './cost.ts';

/** The label of a choice of the option `vue`. */
export type View = '2D' | '3D';

export const directory = join(import.meta.dirname, '../src/games');
export const ids = readdirSync(directory).filter((id) => existsSync(join(directory, id, 'index.ts'))).sort();

/** Games that offer a 3D view beside the 2D one, which is their default. catalogue.unit.ts compares this list with the option `vue`. */
export const idsIn3D = ids.filter((id) => existsSync(join(directory, id, 'view3d.ts')));

/** The views to film: null for a game with a single one. */
export const viewsOf = (id: string): (View | null)[] => (idsIn3D.includes(id) ? ['2D', '3D'] : [null]);

/** The full-round script of a game, which it may not have. */
export const scriptOf = (id: string) => join(directory, id, 'play.e2e.ts');

export const shapeOf = (id: string): GameShape => ({ id, views: viewsOf(id).length, script: existsSync(scriptOf(id)) });
