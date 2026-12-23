// The rules that the CI workflow must keep: main requires its two statuses `check` and `browser`.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ids } from './catalogue';

const directory = join(import.meta.dirname, '../.github/workflows');
const ci = readFileSync(join(directory, 'ci.yml'), 'utf8');
const release = readFileSync(join(directory, 'release.yml'), 'utf8');
/** The text of each job, by id. */
const jobsOf = (workflow: string) =>
  new Map(workflow.slice(workflow.indexOf('\njobs:\n') + 7).split(/\n(?= {2}[\w-]+:\n)/).map((text) => [/^\s*([\w-]+):/.exec(text)![1], text]));
const jobs = jobsOf(ci);

test('the two required statuses have their exact names', () => {
  for (const id of ['check', 'browser']) expect(jobs.get(id), id).not.toMatch(/^ {4}(name|strategy):/m);
  expect([...jobs.keys()].at(-1)).toBe('browser');
});

test('the last job waits for all the browser jobs and always runs', () => {
  const others = [...jobs.keys()].filter((id) => !['check', 'browser'].includes(id));
  expect(jobs.get('browser')).toContain(`needs: [${others.join(', ')}]\n`);
  expect(jobs.get('browser')).toContain('if: ${{ always() }}');
  expect(jobs.get('browser')).toContain(`length == ${others.length} and`);
});

test.each([
  [['success', 'success', 'success'], true],
  [['success', 'failure', 'success'], false],
  [['success', 'cancelled', 'success'], false],
  [['success', 'skipped', 'success'], false],
  [['failure', 'skipped', 'skipped'], false],
  [['success', 'success'], false],
  [[], false],
])('the last job on %j: %s', (results, passes) => {
  const [, script] = /run: \|\n([\s\S]*?)\n {8}env:/.exec(jobs.get('browser')!)!;
  const run = () => execFileSync('bash', ['-e', '-c', script], { env: { ...process.env, RESULTS: JSON.stringify(results, null, 2) }, stdio: 'pipe' });
  if (passes) expect(run).not.toThrow();
  else expect(run).toThrow();
});

test('a release is signed only after every part of its browser check', () => {
  const parts = jobsOf(release);
  expect(parts.get('build')).toMatch(/run: node e2e\/plan\.ts\n {8}env:\n {10}STEPS: check\n/); // no BASE, no GAMES: every game
  expect(parts.get('browser')).toContain('include: ${{ fromJSON(needs.build.outputs.shards) }}');
  expect(parts.get('browser')).toContain('artifact-ids: ${{ needs.build.outputs.artifact }}');
  expect(parts.get('attest')).toContain('needs: [build, browser]\n');
  expect(parts.get('publish')).toContain('needs: [build, attest]\n');
  // A condition such as always() would let a job run after a failure.
  for (const id of ['browser', 'attest', 'publish']) expect(parts.get(id), id).not.toMatch(/^ {4}if:/m);
  expect(release).not.toContain('continue-on-error');
});

test('every job that plays has its games, so its limit', () => {
  for (const workflow of [ci, release]) {
    for (const [id, text] of jobsOf(workflow)) if (text.includes('npm run e2e')) expect(text, id).toContain('E2E_GAMES: ${{ matrix.games }}');
  }
});

test('no workflow names a game: a new one needs no edit', () => {
  for (const id of ids) expect(ci + release, id).not.toMatch(new RegExp(`\\b${id}\\b`));
});

test('actions are pinned by commit, and CI only reads', () => {
  for (const file of readdirSync(directory)) {
    for (const [line] of readFileSync(join(directory, file), 'utf8').matchAll(/uses: .*/g)) expect(line, file).toMatch(/@[0-9a-f]{40} # v/);
  }
  expect(ci).toContain('\npermissions:\n  contents: read\n');
  expect(ci).not.toMatch(/: write\b/);
});
