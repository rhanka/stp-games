// The rules that the CI workflow must keep: main requires its two statuses `check` and `browser`.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ids } from './catalogue';

const directory = join(import.meta.dirname, '../.github/workflows');
const ci = readFileSync(join(directory, 'ci.yml'), 'utf8');
/** The text of each job, by id. */
const jobs = new Map(ci.slice(ci.indexOf('\njobs:\n') + 7).split(/\n(?= {2}[\w-]+:\n)/).map((text) => [/^\s*([\w-]+):/.exec(text)![1], text]));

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

test('no workflow names a game: a new one needs no edit', () => {
  for (const id of ids) expect(ci, id).not.toMatch(new RegExp(`\\b${id}\\b`));
});

test('actions are pinned by commit, and CI only reads', () => {
  for (const file of readdirSync(directory)) {
    for (const [line] of readFileSync(join(directory, file), 'utf8').matchAll(/uses: .*/g)) expect(line, file).toMatch(/@[0-9a-f]{40} # v/);
  }
  expect(ci).toContain('\npermissions:\n  contents: read\n');
  expect(ci).not.toMatch(/: write\b/);
});
