// The games, read from their directories. plan.ts and visual/make-sheet.ts run it without any dependency installed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { KnownDefects } from '../src/ergo/summary';
import { readChecks } from './checks.ts';
import { type GameShape, LONG_ROUND, NEW_SPEC, ONCE, type View } from './cost.ts';
import { PLAYERS } from './graph.ts';
import { requested, runsOnce, toPlay } from './selection.ts';

export type { View };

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
/** Seconds of the look at every step of a still picture, for the games that keep one. */
export const KEPT: Readonly<Record<string, number>> = Object.fromEntries(checks.flatMap(({ id, kept }) => (kept ? [[id, kept.seconds]] : [])));
/** A defect listed by its game stays in every report, marked as known; any other is reported as new. */
export const KNOWN: KnownDefects = Object.fromEntries(checks.flatMap(({ id, known }) => (known ? [[id, known]] : [])));

/** The games with places: the stories. */
export const stories = ids.filter((id) => placesOf(id).length > 0);

/** What this job plays: see `toPlay`. */
export const played = toPlay(process.env, ids, viewsOf, stories);

/** The games whose unit tests run: see units.ts. */
export const tested = requested(process.env.TEST_GAMES, ids) ?? ids;

/** The files of the game check. All of them but games.spec.ts run once, whatever the games: a new one needs no edit. */
export const checkSpecs = readdirSync(import.meta.dirname).filter((file) => file.endsWith('.spec.ts') && (file === 'games.spec.ts' || !PLAYERS.includes(`e2e/${file}`))).sort();

const once = checkSpecs.flatMap((file) => ONCE[file] ?? [NEW_SPEC]);

/** What this job runs. Every file of shared tests is in one job only: the one that plays the witness of selection.ts. */
export const specsOf = ({ games, short }: Pick<typeof played, 'games' | 'short'> = played): string[] => [
  ...(runsOnce(games) ? checkSpecs : games.length > 0 ? ['games.spec.ts'] : []), ...(short.length > 0 ? ['short.spec.ts'] : []), 'words.spec.ts',
];

/**
 * The places of a story where something is done: words.spec.ts has one test for each, per language. None for the other games. A bench is not one of them: it shows the steps
 * of one face at a time, and the tests of the title turn it (its benches/bench.test.ts for the room of a finger, its play.e2e.ts for the touches).
 */
export function placesOf(id: string): string[] {
  const path = join(directory, id, 'scenario.json');
  if (!existsSync(path)) return [];
  const { scenes, play } = JSON.parse(readFileSync(path, 'utf8')) as { scenes: { id: string; steps?: unknown[] }[]; play?: { benches?: Record<string, unknown> } };
  return scenes.filter(({ id: place, steps }) => steps?.length && !play?.benches?.[place]).map((scene) => scene.id);
}

export function shapeOf(id: string): GameShape {
  const script = existsSync(scriptOf(id));
  const places = placesOf(id).length;
  const long = script ? LONG_ROUNDS[id] ?? (/\bsetTimeout\(/.test(readFileSync(scriptOf(id), 'utf8')) ? LONG_ROUND : undefined) : undefined;
  return { id, views: viewsOf(id).length, script, ...(long && { long }), ...(KEPT[id] && { kept: KEPT[id] }), ...(places && { places }), ...(runsOnce([id]) && { once }) };
}
