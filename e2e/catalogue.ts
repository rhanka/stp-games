// The games, read from their directories. plan.ts and visual/make-sheet.ts run it without any dependency installed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { KnownDefects } from '../src/ergo/summary';
import { readChecks } from './checks.ts';
import { type GameShape, LONG_ROUND, splitOnce, type View } from './cost.ts';
import { PLAYERS } from './graph.ts';
import { requested, type Shard, toPlay, WITNESS } from './selection.ts';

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
export const played = { ...toPlay(process.env, ids, viewsOf, stories), once: process.env.E2E_ONCE };

/** The games whose unit tests run: see units.ts. */
export const tested = requested(process.env.TEST_GAMES, ids) ?? ids;

/** The files of the game check. All of them but games.spec.ts run once, whatever the games: a new one needs no edit. */
export const checkSpecs = readdirSync(import.meta.dirname).filter((file) => file.endsWith('.spec.ts') && (file === 'games.spec.ts' || !PLAYERS.includes(`e2e/${file}`))).sort();

export const onceParts = splitOnce(checkSpecs);

type Check = Pick<typeof played, 'games' | 'short'> & { once?: string };

function sharedSpecs({ games, once }: Pick<Check, 'games' | 'once'>): readonly string[] {
  // The local check and the release archive check still run without a matrix.
  if (once === undefined) return games.includes(WITNESS) ? checkSpecs : [];
  if (once === '') return [];
  const part = onceParts[Number(once) - 1];
  if (!/^[1-9]\d*$/.test(once) || !part) throw new Error(`Unknown shared browser part: ${once}`);
  return part.files;
}

/** games.spec.ts also contains two shared tests that run only in its assigned part. */
export const runsOnce = (file: string) => sharedSpecs(played).includes(file);

export function specsOf(job: Check = played): string[] {
  const shared = sharedSpecs(job);
  if (job.once) return [...shared];
  return [...new Set([...shared, ...(job.games.length > 0 ? ['games.spec.ts'] : []), ...(job.short.length > 0 ? ['short.spec.ts'] : []), 'words.spec.ts'])];
}

export function assertOnceCoverage(shards: readonly Shard[], files: readonly string[] = checkSpecs) {
  const assigned = shards.flatMap(({ once }) => sharedSpecs({ games: [], once }));
  for (const file of new Set([...files, ...assigned])) {
    const count = assigned.filter((spec) => spec === file).length;
    if (count !== Number(files.includes(file))) throw new Error(`Shared browser spec ${file} is assigned to ${count} jobs`);
  }
}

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
  return { id, views: viewsOf(id).length, script, ...(long && { long }), ...(KEPT[id] && { kept: KEPT[id] }), ...(places && { places }) };
}
