// Chooses the games whose unit tests a pull request runs, by the same graph as the games of the browser (graph.ts). Every other unit test always runs.
// Usage: `node e2e/units.ts`, Node only. BASE: commit to compare with; empty for every game. Writes the output `games`, for TEST_GAMES in the next step:
// vite.config.ts, the hand tests and plays.unit.ts read it.
import { appendFileSync } from 'node:fs';
import { ids } from './catalogue.ts';
import { compare } from './changes.ts';
import { gameOf, graphOf, isList, isTest, listFiles, type Graph, readText, UNSEEN, usersOf } from './graph.ts';
import { type Change, onlyVersion, WITNESS } from './selection.ts';

/** The unit tests that go through all the games, one after the other. Without their directory here, or this file would seem to use them. */
const THROUGH = ['e2e/hands-1.unit.ts', 'e2e/hands-2.unit.ts', 'e2e/plays.unit.ts'];

export interface Tests {
  games: string[];
  reason: string;
}

/** The files behind the unit tests of each game: all those of its directory, and what they use. */
export function testsOf(graph: Graph, ids: readonly string[]) {
  // A pattern over all the games is the catalogue, not a use of each one.
  const stop = (file: string, by: string, how: 'name' | 'pattern') => how === 'pattern' && gameOf(file) !== undefined && gameOf(by) !== gameOf(file) && isList(by);
  const files = [...graph.uses.keys()];
  return {
    games: new Map(ids.map((id) => [id, graph.reach(files.filter((file) => gameOf(file) === id), stop)])),
    through: graph.reach(THROUGH, stop),
  };
}

/**
 * The games to test for these changes, and the witness, so that the list is never empty:
 * - a game whose own files changed, or that uses a changed file, in its code or in its tests;
 * - every game, when the change is in what goes through all of them, in what chooses, in a dependency or a configuration, when the graph does not reach the
 *   file, or without a comparison.
 * `graph` holds the uses before the changes and after them: see compare in changes.ts.
 */
export function testedBy(ids: readonly string[], changes: readonly Change[] | null, graph: Graph): Tests {
  if (!changes?.length) return { games: [...ids], reason: 'every game: no comparison' };
  const { choosing, everywhere, once, games: played } = usersOf(graph, ids);
  const { games, through } = testsOf(graph, ids);
  /** Its place is known, although no unit test of a game uses it. */
  const elsewhere = (file: string) => [everywhere, once, UNSEEN, ...played.values()].some((files) => files.has(file));
  const found = new Set([WITNESS]);
  const why = new Set<string>();
  for (const change of changes) {
    const { file } = change;
    if (onlyVersion(change)) continue;
    const id = gameOf(file);
    const own = ids.filter((game) => game === id || games.get(game)!.has(file));
    const known = own.length > 0 || isTest(file) || /^docs\/|^[^/]+\.md$|^public\//.test(file) || (/^(src|e2e)\//.test(file) && elsewhere(file));
    if (!known || choosing.has(file) || through.has(file)) return { games: [...ids], reason: `every game: ${file} changed` };
    for (const game of own) found.add(game);
    if (own.length > 0) why.add(id && own.length === 1 ? id : `${file} for ${own.length} games`);
  }
  return { games: ids.filter((id) => found.has(id)), reason: `changed: ${[...why].join('; ') || 'no game'}; and the witness` };
}

/** For scripts/test-game.mjs: the unit tests of a game, those that lie beside the files that it uses, and those of its family, such as src/tiles/tiles.test.ts. */
export function filesFor(id: string, graph: Graph = readGraph()): string[] {
  const used = testsOf(graph, [id]).games.get(id)!;
  const beside = (file: string) => ['.ts', '.tsx'].some((end) => used.has(file.replace(/\.test\.tsx?$/, end)));
  const family = (file: string) => {
    const directory = /^(src\/(?:.+\/)?([^/]+)\/)\2\.test\.tsx?$/.exec(file)?.[1];
    return directory !== undefined && [...used].some((one) => one.startsWith(directory));
  };
  return [...graph.uses.keys()].filter((file) => isTest(file) && (gameOf(file) === id || (gameOf(file) === undefined && (beside(file) || family(file)))))
    .concat(THROUGH);
}

export const readGraph = () => graphOf(listFiles(), readText);

if (process.argv[1] === import.meta.filename) {
  const { changes, graph } = compare(process.env.BASE);
  const { games, reason } = testedBy(ids, changes, graph);
  const text = `Unit tests of ${games.length} of ${ids.length} games, and all the others (${reason}).`;
  console.log(text);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `games=${games.join(',')}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}
