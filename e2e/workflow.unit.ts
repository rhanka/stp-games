// The rules that the CI workflow must keep: main requires its two statuses `check` and `browser`.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

test('only a pull request is compared, and a run on main goes to its end', () => {
  expect(jobs.get('plan')).toContain("BASE: ${{ github.event_name == 'pull_request' && 'HEAD^1' || '' }}\n");
  expect(ci).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n");
});

test('the publication on Pages waits for no browser', () => {
  const pages = readFileSync(join(directory, 'pages.yml'), 'utf8');
  expect(pages).not.toMatch(/workflow_run|e2e/);
  expect(pages).toContain('- run: npm run check\n');
});

test('a release is signed only after every part of its browser check, or a proof', () => {
  const parts = jobsOf(release);
  expect(parts.get('build')).toMatch(/run: node e2e\/plan\.ts\n {8}env:\n {10}STEPS: check\n/); // no BASE, no GAMES: every game
  expect(parts.get('proof')).toContain('COMMIT: ${{ needs.build.outputs.commit }}');
  expect(parts.get('browser')).toContain('include: ${{ fromJSON(needs.build.outputs.shards) }}');
  expect(parts.get('browser')).toContain('artifact-ids: ${{ needs.build.outputs.artifact }}');
  // A condition such as always() lets a job run after a failure: each one is written here.
  const conditions = [...parts].map(([id, text]) => [id, /^ {4}needs: (.*)$/m.exec(text)?.[1], /^ {4}if: (.*)$/m.exec(text)?.[1]]);
  expect(conditions.slice(1)).toEqual([
    ['proof', 'build', undefined],
    ['browser', '[build, proof]', "${{ needs.proof.outputs.run == '' }}"],
    ['played', '[build, proof, browser]', '${{ always() }}'],
    ['attest', '[build, played]', "${{ !cancelled() && needs.build.result == 'success' && needs.played.result == 'success' }}"],
    ['publish', '[build, proof, attest]', "${{ !cancelled() && needs.build.result == 'success' && needs.attest.result == 'success' }}"],
  ]);
  expect(release).not.toContain('continue-on-error');
});

const runs = 'https://github.com/rhanka/stp-games/actions/runs/';
test.each([
  ['success', 'success', '', 'success', true],
  ['success', 'success', `${runs}12`, 'skipped', true],
  ['success', 'success', '', 'skipped', false],
  ['success', 'success', undefined, 'skipped', false],
  ['success', 'success', '', 'failure', false],
  ['success', 'success', '', 'cancelled', false],
  ['success', 'success', `${runs}12`, 'failure', false],
  ['success', 'success', 'https://github.com/other/stp-games/actions/runs/12', 'skipped', false],
  ['success', 'success', `${runs}`, 'skipped', false],
  ['success', 'failure', '', 'skipped', false],
  ['success', 'failure', `${runs}12`, 'skipped', false],
  ['failure', 'skipped', undefined, 'skipped', false],
])('a release with build %s, proof %s (%s), browser %s: %s', (build, proof, run, browser, passes) => {
  const [, script] = /run: \|\n([\s\S]*?)\n {8}env:/.exec(jobsOf(release).get('played')!)!;
  const needs = { build: { result: build, outputs: {} }, proof: { result: proof, outputs: run === undefined ? {} : { run } }, browser: { result: browser, outputs: {} } };
  const check = () => execFileSync('bash', ['-e', '-c', script], { env: { ...process.env, NEEDS: JSON.stringify(needs, null, 2), RUNS: runs }, stdio: 'pipe' });
  if (passes) expect(check).not.toThrow();
  else expect(check).toThrow();
});

test('the lines for the host come first in the notes, as data; without them, no release', () => {
  const parts = jobsOf(release);
  expect(parts.get('build')).toMatch(/- id: notes\n {8}run: node scripts\/notes\.mjs\n {8}env:\n.*\n {6}- run: npm ci\n/);
  const [, script] = /run: \|\n([\s\S]*)$/.exec(parts.get('publish')!)!;
  const directory = mkdtempSync(join(tmpdir(), 'stp-games-publish-'));
  try {
    const bin = join(directory, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), '#!/bin/bash\nprintf "%s\\n" "$@" > called\n');
    chmodSync(join(bin, 'gh'), 0o755);
    const publish = (NOTES: string) => execFileSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
      cwd: directory, stdio: 'pipe',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, NOTES, VERSION: '1.2.3', COMMIT: 'abc', PLAYED: 'the-run', GITHUB_REPOSITORY: 'owner/name' },
    });
    for (const missing of ['', 'null', 'not JSON']) expect(() => publish(missing), missing).toThrow();
    expect(existsSync(join(directory, 'called'))).toBe(false);

    const lines = 'A game: $(touch hacked) `touch hacked` "; touch hacked; "\n--draft \\n %s $HOME\n\'EOF\' é';
    publish(JSON.stringify(lines));
    expect(readFileSync(join(directory, 'notes.md'), 'utf8'))
      .toBe(`${lines}\n\nHow to verify this version: https://github.com/owner/name/blob/abc/docs/RELEASE.md\n\nEvery game was played in a browser by the-run\n`);
    const args = readFileSync(join(directory, 'called'), 'utf8');
    expect(args).toContain('--notes-file\nnotes.md\n--generate-notes\n');
    expect(args).not.toContain('hacked');
    expect(existsSync(join(directory, 'hacked'))).toBe(false);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test('no workflow puts an expression inside a command', () => {
  for (const file of readdirSync(directory)) {
    const lines = readFileSync(join(directory, file), 'utf8').split('\n');
    // The steps of a job. The lines of a block are those further to the right than its key.
    const commands = lines.flatMap((line, i) => {
      const [, before] = /^( {6}- | {8})run: /.exec(line) ?? [];
      if (before === undefined) return [];
      const end = lines.findIndex((next, j) => j > i && next.trim() !== '' && /^ */.exec(next)![0].length <= before.length);
      return [lines.slice(i, end < 0 ? undefined : end).join('\n')];
    });
    expect(commands.length, file).toBeGreaterThan(0);
    for (const command of commands) expect(command, file).not.toContain('${{');
  }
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
