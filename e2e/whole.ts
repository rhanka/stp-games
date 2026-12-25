// The long proofs of a game: its test files that wait for `process.env.WHOLE`, too long for every run. On demand only, for the games asked for by name.
// Usage: `node e2e/whole.ts`, Node only. GAMES: ids separated by commas. Without PART, writes the output `parts`, the list of the parallel jobs. With PART and
// PARTS, runs the files of that part (after `npm ci`), says the time of each one, and fails when one of them did not run, ran nothing, or did not end in time.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { ids } from './catalogue.ts';
import { CODE, gameOf, type Graph, isTest, readText } from './graph.ts';
import { requested } from './selection.ts';
import { readGraph } from './units.ts';

/** Runners at once, at most: the limit of the account is shared with other projects. ci.yml has the same number. */
export const RUNNERS = 8;
/** Seconds for the tests of a part. With the installation before them, a job stays under its ten minutes, and it is this script that says what was cut. */
export const LIMIT = 510;

/** `process.env.WHOLE`, `process.env['WHOLE']` and `const { WHOLE } = process.env`. */
const WAITS = /\benv(\??\.|(\?\.)?\[\s*['"`])WHOLE\b|\{[^{}]*\bWHOLE\b[^{}]*\}\s*=\s*(process\.)?env\b/;

/** The test files of these games, in any directory of theirs, that wait for WHOLE in their own text or in that of a file of the game that they use, such as a common frame of proofs. */
export function wholeFiles(games: readonly string[], graph: Graph, read: (file: string) => string): string[] {
  const waits = (test: string) => [...graph.reach([test], (file) => gameOf(file) !== gameOf(test) || isTest(file))].some((file) => WAITS.test(read(file)));
  return [...graph.uses.keys()].filter((file) => isTest(file) && games.includes(gameOf(file) ?? '') && waits(file)).sort();
}

/** The conditions that `wholeFiles` would not find, so that nothing would ever run their tests: out of a game, or in a common file of a game that another one names. */
export const strayed = (graph: Graph, read: (file: string) => string): string[] => [...graph.uses.keys()].filter((file) => CODE.test(file) && !/^e2e\/whole\./.test(file) && WAITS.test(read(file))
  && (gameOf(file) === undefined || (!isTest(file) && [...graph.uses].some(([by, own]) => own.get(file) === 'name' && gameOf(by) !== gameOf(file))))).sort();

/** The files for these games: each of them must have some. */
export function asked(games: readonly string[] | null, graph: Graph, read: (file: string) => string): string[] {
  if (!games) throw new Error('The whole proofs are for the games asked for by name: none is');
  const files = wholeFiles(games, graph, read);
  const without = games.filter((id) => !files.some((file) => gameOf(file) === id));
  if (without.length > 0) throw new Error(`No test file waits for process.env.WHOLE in ${without.join(', ')}`);
  return files;
}

export const partsOf = (files: readonly string[]): number[] => Array.from({ length: Math.min(RUNNERS, files.length) }, (_, i) => i + 1);

/** The files of a part: the proofs of one room, whose names follow each other, go to different runners. */
export function dealt(files: readonly string[], part: number, parts: number): string[] {
  const count = partsOf(files).length;
  if (parts !== count || !partsOf(files).includes(part)) throw new Error(`No part ${part} of ${parts}: there are ${count}`);
  return files.filter((_, i) => i % count === part - 1);
}

/** What `vitest --reporter=json` writes. The times are in milliseconds. */
export interface Report { testResults: { name: string; status: string; startTime: number; endTime: number; assertionResults: { status: string }[] }[] }

const resultOf = (file: string, { testResults }: Report, root: string) => testResults.find(({ name }) => relative(root, name).replaceAll('\\', '/') === file);

/** What is wrong with this report for these files: empty when each of them ran and is green. */
export function faultsOf(files: readonly string[], report: Report, root: string): string[] {
  return files.flatMap((file) => {
    const own = resultOf(file, report, root);
    if (!own) return [`${file} did not run`];
    const count = (status: string) => own.assertionResults.filter((one) => one.status === status).length;
    if (own.status !== 'passed' || count('failed') > 0) return [`${file} is red`];
    return count('passed') === 0 ? [`${file} ran no test`] : [];
  });
}

/** The time of each file, to correct the split of the proofs. */
export function timesOf(files: readonly string[], report: Report, root: string): string[] {
  return files.flatMap((file) => {
    const own = resultOf(file, report, root);
    return own ? [`${file}: ${Math.round((own.endTime - own.startTime) / 1000)} s`] : [];
  });
}

const root = join(import.meta.dirname, '..');

/** Runs these files. `vitest` and `limit`, in seconds, are others in the test of this script. */
export function run(files: readonly string[], vitest = join(root, 'node_modules/vitest/vitest.mjs'), limit = LIMIT): { faults: string[]; times: string[] } {
  const directory = mkdtempSync(join(tmpdir(), 'stp-games-whole-'));
  const path = join(directory, 'report.json');
  try {
    // Vitest itself, and not npx before it: what is stopped at the limit is the program that runs the tests. The verbose list tells the tests that ended before a cut.
    const { status, error, signal } = spawnSync(process.execPath, [vitest, 'run', ...files, '--reporter=verbose', '--reporter=json', `--outputFile.json=${path}`],
      { cwd: root, stdio: 'inherit', timeout: limit * 1000, killSignal: 'SIGKILL', env: { ...process.env, WHOLE: '1', TEST_GAMES: '' } });
    if (error || signal) return { faults: [`cut, ${limit} s at most (${error?.message ?? signal}): ${files.join(', ')}`], times: [] };
    if (!existsSync(path)) return { faults: [`vitest ended with ${status} and without a report: ${files.join(', ')}`], times: [] };
    const report = JSON.parse(readFileSync(path, 'utf8')) as Report;
    const faults = faultsOf(files, report, root);
    return { faults: status === 0 || faults.length > 0 ? faults : [`vitest ended with ${status}`], times: timesOf(files, report, root) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] === import.meta.filename) {
  const files = asked(requested(process.env.GAMES, ids), readGraph(), readText);
  const parts = partsOf(files);
  const say = (text: string) => {
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n\n`);
  };
  if (!process.env.PART) {
    say(`${files.length} files of whole proofs in ${parts.length} jobs: ${files.join(', ')}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `parts=${JSON.stringify(parts)}\n`);
  } else {
    const part = Number(process.env.PART);
    const own = dealt(files, part, Number(process.env.PARTS));
    const start = Date.now();
    const { faults, times } = run(own);
    for (const time of times) say(time);
    say(`Part ${part} of ${parts.length}, ${Math.round((Date.now() - start) / 1000)} s, ${faults.length > 0 ? `RED: ${faults.join('; ')}` : 'green'}`);
    process.exitCode = faults.length > 0 ? 1 : 0;
  }
}
