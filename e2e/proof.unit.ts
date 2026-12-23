import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { checkedOut, type Commit, type GitHub, type Job, provedBy, type Run, siteOf, type Wanted } from './proof';

const sha = (letter: string) => letter.repeat(40);
const [commit, base, head, merge, tree, other] = ['c', 'b', 'a', 'e', 'd', 'f'].map(sha);
const site = '1'.repeat(64);
const repository = 'rhanka/stp-games';
const wanted: Wanted = { commit, tree, parents: [base, head], repository, games: ['paires', 'petit-saut', 'serpent'], site };

const pull: Run = {
  id: 1, html_url: `https://github.com/${repository}/actions/runs/1`, path: '.github/workflows/ci.yml', event: 'pull_request', head_branch: 'feature',
  head_sha: head, run_attempt: 1, conclusion: 'success', repository: { full_name: repository }, head_repository: { full_name: repository },
};
const main: Run = { ...pull, id: 2, event: 'push', head_branch: 'main', head_sha: commit };
const full = ['check', 'plan', 'play (1, petit-saut)', 'play (2, serpent,paires)', 'contact-sheet', 'browser'].map((name, id): Job => ({ id, name, conclusion: 'success' }));

/** The log of a job, as GitHub gives it. */
const time = '2026-12-23T15:17:25.0164824Z ';
const log = (tested: string, played = site) => ['\uFEFF##[group]Runner Image', '[command]/usr/bin/git log -1 --format=%H', tested, 'Run node scripts/site.mjs', `Site ${played}`, '']
  .map((line, i) => (i === 0 ? line.replace('\uFEFF', `\uFEFF${time}`) : time + line)).join('\r\n');
const merged: Commit = { tree: { sha: tree }, parents: [{ sha: base }, { sha: head }], verification: { verified: true } };

interface World { runs?: Run[]; jobs?: Job[]; logs?: (job: Job) => string; merge?: Partial<Commit> }
function proof({ runs = [pull], jobs = full, logs = () => log(merge), merge: change }: World = {}, more: Partial<Wanted> = {}) {
  const github: GitHub = {
    runs: (sha) => runs.filter((run) => run.head_sha === sha), jobs: () => jobs, log: logs,
    commit: (sha) => (sha === merge ? { ...merged, ...change } : { ...merged, tree: { sha: other } }),
  };
  const found = provedBy({ ...wanted, ...more }, github);
  return typeof found === 'string' ? found : found.run.id;
}

test('a green pull request that tested the tree of the commit is a proof, and says which commit it tested', () => {
  expect(proof()).toBe(1);
  expect(provedBy(wanted, { runs: () => [pull], jobs: () => full, log: () => log(merge), commit: () => merged })).toEqual({ run: pull, tested: merge });
});

test('a green run of main for the commit is a proof', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch']) expect(proof({ runs: [{ ...main, event }], logs: () => log(commit) }), event).toBe(2);
  expect(proof({ runs: [main], logs: () => log(merge) })).toContain('tested another commit');
});

test('trees are compared, not commits: main that moved after the test, or a merge changed by hand, proves nothing', () => {
  expect(proof({ merge: { tree: { sha: other } } })).toContain('tested another tree');
  expect(proof({}, { tree: other })).toContain('tested another tree');
  // Another base with the same tree in the end is the same thing to test.
  expect(proof({ merge: { parents: [{ sha: other }, { sha: head }] } })).toBe(1);
});

test('the tested commit is the merge that GitHub made of this pull request', () => {
  expect(proof({ merge: { verification: { verified: false } } })).toContain('is not the merge');
  expect(proof({ merge: { parents: [{ sha: base }, { sha: other }] } })).toContain('is not the merge');
  expect(proof({ merge: { parents: [{ sha: head }] } })).toContain('is not the merge');
});

test('only the pull request that the commit merges counts', () => {
  expect(proof({}, { parents: [base] })).toContain('no run of CI'); // squashed, or pushed directly
  expect(proof({}, { parents: [head, base] })).toContain('no run of CI');
  expect(proof({}, { parents: [base, head, other] })).toContain('no run of CI');
});

test.each<[string, Partial<Run>]>([
  ['of another commit', { head_sha: other }],
  ['of another repository', { repository: { full_name: 'other/stp-games' } }],
  ['from a fork', { head_repository: { full_name: 'other/stp-games' } }],
  ['from a deleted fork', { head_repository: null }],
  ['of another workflow', { path: '.github/workflows/release.yml' }],
  ['of another event', { event: 'push' }],
  ['that runs the code of main for a pull request', { event: 'pull_request_target' }],
  ['that failed', { conclusion: 'failure' }],
  ['that was cancelled', { conclusion: 'cancelled' }],
  ['that is not over', { conclusion: null }],
  ['that was repeated', { run_attempt: 2 }],
])('a run %s proves nothing', (_, change) => {
  expect(proof({ runs: [{ ...pull, ...change }] })).toBeTypeOf('string');
});

test('a run of main on another branch, or for the head of the pull request, proves nothing', () => {
  expect(proof({ runs: [{ ...main, head_branch: 'feature' }], logs: () => log(commit) })).toBeTypeOf('string');
  expect(proof({ runs: [{ ...main, head_sha: head }], logs: () => log(commit) })).toBeTypeOf('string');
});

test('a red or repeated run, of main or of the pull request, refuses the green one; a cancelled one or one that is not over does not', () => {
  for (const one of [pull, main]) {
    for (const conclusion of ['failure', 'timed_out', 'startup_failure', 'action_required']) expect(proof({ runs: [pull, { ...one, id: 3, conclusion }] }), conclusion).toContain('run 3');
    expect(proof({ runs: [pull, { ...one, id: 3, run_attempt: 2 }] })).toContain('attempt 2');
    for (const conclusion of ['cancelled', null]) expect(proof({ runs: [{ ...one, id: 3, conclusion }, pull] })).toBe(1);
  }
  expect(proof({ runs: [] })).toBeTypeOf('string');
});

test('a run that did not play every game, or with a job that is not green, proves nothing', () => {
  for (const missing of full.filter(({ name }) => /^(check|browser|play)/.test(name))) expect(proof({ jobs: full.filter((one) => one !== missing) }), missing.name).toBeTypeOf('string');
  for (const one of full) for (const conclusion of ['skipped', 'failure', null]) expect(proof({ jobs: full.map((job) => (job === one ? { ...job, conclusion } : job)) }), one.name).toBeTypeOf('string');
  // A name that GitHub would cut.
  expect(proof({ jobs: full.map((one) => (one.name.includes('paires') ? { ...one, name: 'play (2, serpent,pai...' } : one)) })).toContain('did not play');
  expect(proof({}, { games: [] })).toBeTypeOf('string');
  expect(proof({}, { games: ['serpent'] })).toBe(1); // more games than needed
});

test('every job must have played the same commit and the same build as the release', () => {
  const one = (changed: string) => (job: Job) => (job.id === 3 ? changed : log(merge));
  expect(proof({ logs: one(log(other)) })).toContain('cannot be read');
  expect(proof({ logs: one('') })).toContain('cannot be read');
  expect(proof({ logs: one(log(merge, '2'.repeat(64))) })).toContain('the same build');
  expect(proof({ logs: one(log(merge).replace(/.*Site .*/, '')) })).toContain('the same build');
  expect(proof({ logs: () => { throw new Error('expired'); }, runs: [{ ...pull, conclusion: 'cancelled' }] })).toBeTypeOf('string');
  expect(() => proof({ logs: () => { throw new Error('expired'); } })).toThrow('expired'); // the command then plays everything
  expect(proof({ logs: () => log(merge, '2'.repeat(64)) }, { site: null })).toBe(1);
});

test('a line written later in the log changes nothing to the commit; two builds are none', () => {
  expect(checkedOut(log(merge) + log(other))).toBe(merge);
  expect(checkedOut(log('not a commit') + log(other))).toBeNull();
  expect(siteOf(log(merge))).toBe(site);
  expect(siteOf(log(merge) + log(merge, '2'.repeat(64)))).toBeNull();
});

test('CI writes what is read here', () => {
  const ci = readFileSync(join(import.meta.dirname, '../.github/workflows/ci.yml'), 'utf8');
  expect(ci).toContain('name: play (${{ matrix.shard }}, ${{ matrix.games }})\n');
  // The build that is named is the one that is played.
  expect(ci).toMatch(/- run: npm run build\n {6}#.*\n {6}- run: node scripts\/site\.mjs\n(?:(?!.*build).*\n)*? {6}- run: npm run e2e\n/);
});
