// The games, read from their directories. plan.ts and visual/make-sheet.ts run it without any dependency installed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { KnownDefects } from '../src/ergo/summary';
import { readChecks } from './checks.ts';
import { type GameShape, LONG_ROUND, NEW_SPEC, ONCE } from './cost.ts';
import { runsOnce } from './selection.ts';

/** The label of a choice of the option `vue`. */
export type View = '2D' | '3D';

export const directory = join(import.meta.dirname, '../src/games');
export const ids = readdirSync(directory).filter((id) => existsSync(join(directory, id, 'index.ts'))).sort();

/** Games that offer a 3D view beside the 2D one. catalogue.unit.ts compares this list with the option `vue`. */
export const idsIn3D = ids.filter((id) => existsSync(join(directory, id, 'view3d.ts')));

/** The views to film: null for a game with a single one. */
export const viewsOf = (id: string): (View | null)[] => (idsIn3D.includes(id) ? ['2D', '3D'] : [null]);

/** The full-round script of a game, which it may not have. */
export const scriptOf = (id: string) => join(directory, id, 'play.e2e.ts');

const checks = ids.map((id) => ({ id, ...readChecks(join(directory, id, 'checks.json')) }));
/** Seconds of the full rounds that last longer than COST.check.script, for the games that say it. */
export const LONG_ROUNDS: Readonly<Record<string, number>> = Object.fromEntries(checks.flatMap(({ id, round }) => (round ? [[id, round.seconds]] : [])));
/** A defect listed by its game stays in every report, marked as known; any other is reported as new. */
export const KNOWN: KnownDefects = Object.fromEntries(checks.flatMap(({ id, known }) => (known ? [[id, known]] : [])));

/** The files of the game check. All of them but games.spec.ts run once, whatever the games: a new one needs no edit. */
export const checkSpecs = readdirSync(import.meta.dirname).filter((file) => file.endsWith('.spec.ts') && file !== 'ergonomics.spec.ts').sort();

const once = { check: checkSpecs.flatMap((file) => ONCE[file] ?? [NEW_SPEC]), ergonomics: ONCE['ergonomics.spec.ts'] };

export function shapeOf(id: string): GameShape {
  const script = existsSync(scriptOf(id));
  const long = script ? LONG_ROUNDS[id] ?? (/\bsetTimeout\(/.test(readFileSync(scriptOf(id), 'utf8')) ? LONG_ROUND : undefined) : undefined;
  return { id, views: viewsOf(id).length, script, ...(long && { long }), ...(runsOnce([id]) && { once }) };
}
