import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { type Commit, decide, ghArguments, gitHub, type GitHub, type Job, patient, type Pull, reasonOf, type Run, toldBy, type Wanted } from './proof';
import { onceParts } from './catalogue';
import { type Change, onceNames } from './selection';

const sha = (letter: string) => letter.repeat(40);
const [commit, base, head, merge, tree, other] = ['c', 'b', 'a', 'e', 'd', 'f'].map(sha);
const site = '1'.repeat(64);
const repository = 'rhanka/stp-games';
const wanted: Wanted = { commit, tree, parents: [base, head], repository, games: ['paires', 'petit-saut', 'serpent'], short: [], untested: (one) => (one === base ? [] : null), site, changes: [{ file: 'src/games/serpent/view.ts' }, { file: 'docs/releases/0.2.2.md' }] };

const run: Run = {
  id: 1, html_url: `https://github.com/${repository}/actions/runs/1`, path: '.github/workflows/ci.yml', event: 'pull_request', head_branch: 'feature',
  head_sha: head, run_attempt: 1, conclusion: 'success', repository: { full_name: repository }, head_repository: { full_name: repository },
};
const pull: Pull = {
  number: 7, merged_at: '2026-12-23T17:22:44Z', merge_commit_sha: commit, base: { ref: 'main', repo: { full_name: repository } },
  head: { ref: 'feature', sha: head, repo: { full_name: repository } },
};
const main: Run = { ...run, id: 2, event: 'push', head_branch: 'main', head_sha: commit };
const full = ['check', 'plan', 'play (1, petit-saut)', 'play (2, serpent,paires)', 'contact-sheet', 'browser', 'units (1 of 2)', 'units (2 of 2)', ...onceNames(onceParts.length)].map((name, id): Job => ({ id, name, conclusion: 'success' }));

/** The log of a job, as GitHub gives it. */
const time = '2026-12-23T15:17:25.0164824Z ';
const log = (tested: string, played = site, number = 7) => ['\uFEFF##[group]Runner Image', `[command]/usr/bin/git checkout --progress --force refs/remotes/pull/${number}/merge`,
  '[command]/usr/bin/git log -1 --format=%H', tested, 'Run node scripts/site.mjs', `Site ${played}`, '  12 passed (2.0m)', 'Post job cleanup.', 'Cleaning up orphan processes', '']
  .map((line, i) => (i === 0 ? line.replace('\uFEFF', `\uFEFF${time}`) : line && time + line)).join('\r\n');
const merged: Commit = { tree: { sha: tree }, parents: [{ sha: base }, { sha: head }], verification: { verified: true } };

interface World { runs?: Run[]; jobs?: Job[]; jobsOf?: Record<number, Job[]>; logs?: (job: Job) => string; merge?: Partial<Commit>; pulls?: Pull[]; twins?: Pull[] }
function proof({ runs = [run], jobs = full, jobsOf = {}, logs = () => log(merge), merge: change, pulls = [pull], twins = [pull] }: World = {}, more: Partial<Wanted> = {}) {
  const github: GitHub = {
    runs: (sha) => runs.filter((one) => one.head_sha === sha), jobs: ({ id }) => jobsOf[id] ?? (id === run.id ? jobs : []), log: logs,
    commit: (sha) => (sha === merge ? { ...merged, ...change } : { ...merged, tree: { sha: other } }),
    pullsOf: () => pulls, pullsFrom: () => twins,
  };
  const found = decide({ ...wanted, ...more }, github);
  return typeof found === 'string' ? found : found.run.id;
}

test('a green pull request that tested the tree of the commit is a proof, and says which commit it tested', () => {
  expect(proof()).toBe(1);
  expect(decide(wanted, { runs: () => [run], jobs: () => full, log: () => log(merge), commit: () => merged, pullsOf: () => [pull], pullsFrom: () => [pull] })).toEqual({ run, tested: merge });
});

test('past runs and pull requests prove a release at the new repository address', () => {
  const name = 'stp-platform/stp-games';
  const repo = { full_name: name };
  // GitHub reports the new name for both the base and head of old PRs and runs.
  const newRun = { ...run, repository: repo, head_repository: repo };
  const newPull = { ...pull, base: { ...pull.base, repo }, head: { ...pull.head, repo } };
  const world = { runs: [newRun], pulls: [newPull], twins: [newPull] };
  expect(proof(world, { repository: name })).toBe(1);
  expect(proof({ ...world, runs: [run] }, { repository: name })).toContain('no run of CI');
  expect(proof({ ...world, pulls: [pull] }, { repository: name })).toContain('was not merged into main');
});

test('every part of the unit tests must be there, on the same commit', () => {
  const others = full.filter(({ name }) => !name.startsWith('units'));
  const units = (...names: string[]) => proof({ jobs: [...others, ...names.map((name, i): Job => ({ id: 20 + i, name, conclusion: 'success' }))] });
  expect(units('units (2 of 2)', 'units (1 of 2)')).toBe(1);
  expect(units('units (1 of 1)')).toBe(1);
  for (const names of [[], ['units (1 of 2)'], ['units (1 of 2)', 'units (1 of 2)'], ['units (1 of 3)', 'units (2 of 3)'], ['units (1 of 2)', 'units (3 of 2)'], ['units (1 of 2)', 'units (2 of 3)'], ['units (${{ matrix.part }} of 2)']]) {
    expect(units(...names), names.join()).toContain('not every part of the unit tests');
  }
  expect(proof({ logs: ({ name }) => log(name === 'units (2 of 2)' ? other : merge) })).toContain('in a whole log');
  expect(proof({ jobs: full.map((job) => (job.name === 'units (2 of 2)' ? { ...job, conclusion: 'failure' } : job)) })).toContain('units (2 of 2) is failure');
});

test('every shared browser part must be green on the same commit and build', () => {
  const part = full.find(({ name }) => name.startsWith('once ('))!;
  const remaining = full.filter((job) => job !== part);
  expect(proof({ jobs: remaining })).toContain('not every shared browser part');
  expect(proof({ jobs: [...remaining, remaining.at(-1)!] })).toContain('not every shared browser part');
  expect(proof({ jobs: [...remaining, { ...part, conclusion: 'skipped' }] })).toContain('is skipped');
  expect(proof({ logs: (job) => log(job === part ? other : merge) })).toContain('in a whole log');
  expect(proof({ logs: (job) => log(merge, job === part ? other : site) })).toContain('did not play the same build');
});

test('a run of main proves nothing by itself: it may have been asked for some games', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch']) expect(proof({ runs: [{ ...main, event }], logs: () => log(commit) }), event).toContain('no run of CI');
});

test('trees are compared, not commits: main that moved after the test, or a merge changed by hand, proves nothing', () => {
  expect(proof({ merge: { tree: { sha: other } } })).toContain('tested another tree');
  expect(proof({}, { tree: other })).toContain('tested another tree');
  expect(proof({ merge: { parents: [{ sha: other }, { sha: head }] } })).toContain('cannot be read');
});

test('the unit tests of a game that changed in an earlier pull request are not proved by this one', () => {
  expect(proof({}, { untested: () => ['paires'] })).toContain('did not run the unit tests of paires');
});

test('a branch that holds another one, merged before it: its run compared with an older commit of main, and tested the same tree', () => {
  // Pull request 88, on top of 87: the tree is the one of the release, so all depends on the unit tests that this comparison asked for.
  const older = { merge: { parents: [{ sha: other }, { sha: head }] } };
  expect(proof(older, { untested: (one) => (one === other ? [] : null) })).toBe(1);
  expect(proof(older, { untested: (one) => (one === other ? ['briques'] : []) })).toContain('did not run the unit tests of briques');
});

test('the tested commit is the merge that GitHub made of this pull request', () => {
  expect(proof({ merge: { verification: { verified: false } } })).toContain('is not the merge');
  expect(proof({ merge: { parents: [{ sha: base }, { sha: other }] } })).toContain('is not the merge');
  expect(proof({ merge: { parents: [{ sha: head }] } })).toContain('is not the merge');
});

test('only the pull request that the commit merges counts', () => {
  expect(proof({}, { parents: [base] })).toContain('not the merge'); // squashed, or pushed directly
  expect(proof({}, { parents: [base, head, other] })).toContain('not the merge');
  expect(proof({}, { parents: [head, base] })).toContain('not what this commit merges');
  expect(proof({ pulls: [] })).toContain('0 pull requests');
  expect(proof({ pulls: [pull, { ...pull, number: 8 }] })).toContain('2 pull requests');
});

test.each<[string, Partial<Pull>]>([
  ['that made another commit', { merge_commit_sha: other }],
  ['that is not merged', { merged_at: null }],
  ['into another branch', { base: { ...pull.base, ref: 'next' } }],
  ['into another repository', { base: { ref: 'main', repo: { full_name: 'other/stp-games' } } }],
  ['with another head', { head: { ...pull.head, sha: other } }],
  ['from a fork', { head: { ...pull.head, repo: { full_name: 'other/stp-games' } } }],
  ['from a deleted fork', { head: { ...pull.head, repo: null } }],
])('a pull request %s proves nothing', (_, change) => {
  expect(proof({ pulls: [{ ...pull, ...change }] })).toBeTypeOf('string');
});

test('a second pull request with the same commit, and maybe another workflow, refuses the run', () => {
  const second: Pull = { ...pull, number: 8, base: { ...pull.base, ref: 'next' } };
  expect(proof({ twins: [pull, second] })).toContain('#8 has the same commit');
  expect(proof({ twins: [pull, { ...second, head: { ...pull.head, sha: other } }] })).toBe(1); // an older one of the same branch
  expect(proof({ logs: () => log(merge, site, 8) })).toContain('tested #8');
  expect(proof({ logs: ({ id }) => log(merge, site, id === 3 ? 8 : 7) })).toContain('cannot be read');
});

test.each([
  '.github/workflows/ci.yml', '.github/workflows/new.yml', 'e2e/selection.ts', 'e2e/proof.ts', 'e2e/whole.ts', 'e2e/games.spec.ts', 'e2e/driver.ts', 'scripts/site.mjs', 'scripts/chromium.sh',
  'playwright.config.ts', 'vite.config.ts', 'tsconfig.json', 'package.json', '.nvmrc', 'unknown',
])('a pull request that changes %s does not judge itself', (changed) => {
  expect(proof({}, { changes: [...wanted.changes!, { file: changed }] })).toContain(changed);
});

test('the site, the documents, the unit tests and the version can change; an unknown change cannot', () => {
  const changes: Change[] = ['src/core/input.ts', 'public/icons/icon.svg', 'index.html', 'docs/CORE_API.md', 'README.md', 'e2e/proof.unit.ts', 'scripts/site.test.ts'].map((name) => ({ file: name }));
  const text = readFileSync(join(import.meta.dirname, '../package.json'), 'utf8');
  const version = { file: 'package.json', before: text, after: text.replace(/("version": ")[^"]+/, '$199.0.0') };
  expect(proof({}, { changes: [...changes, version] })).toBe(1);
  expect(proof({}, { changes: null })).toContain('cannot be read');
});

test.each<[string, Partial<Run>]>([
  ['of another commit', { head_sha: other }],
  ['of another repository', { repository: { full_name: 'other/stp-games' } }],
  ['from a fork', { head_repository: { full_name: 'other/stp-games' } }],
  ['from a deleted fork', { head_repository: null }],
  ['of another workflow', { path: '.github/workflows/release.yml' }],
  ['of another event', { event: 'push' }],
  ['asked by hand', { event: 'workflow_dispatch' }],
  ['of another branch', { head_branch: 'other' }],
  ['that runs the code of main for a pull request', { event: 'pull_request_target' }],
  ['that failed', { conclusion: 'failure' }],
  ['that was cancelled', { conclusion: 'cancelled' }],
  ['that is not over', { conclusion: null }],
  ['that was repeated', { run_attempt: 2 }],
])('a run %s proves nothing', (_, change) => {
  expect(proof({ runs: [{ ...run, ...change }] })).toBeTypeOf('string');
});

test('a red or repeated run, of main or of the pull request, refuses the green one; a cancelled one or one that is not over does not', () => {
  for (const one of [run, main]) {
    for (const conclusion of ['failure', 'timed_out', 'startup_failure', 'action_required']) expect(proof({ runs: [run, { ...one, id: 3, conclusion }] }), conclusion).toContain('run 3');
    expect(proof({ runs: [run, { ...one, id: 3, run_attempt: 2 }] })).toContain('attempt 2');
    for (const conclusion of ['cancelled', null]) expect(proof({ runs: [{ ...one, id: 3, conclusion }, run] })).toBe(1);
  }
  expect(proof({ runs: [] })).toBeTypeOf('string');
});

test('a failed job counts, even while its run goes on or once it was cancelled', () => {
  // The job `browser` sums up the others: it fails in every run that is cancelled, and says nothing more.
  for (const one of [run, main]) {
    for (const conclusion of [null, 'cancelled']) {
      const other = { ...one, id: 3, conclusion };
      const jobs = (last: string | null): Record<number, Job[]> => ({ 3: [{ id: 31, name: 'play (1, petit-saut)', conclusion: 'success' }, { id: 32, name: 'play (2, serpent,paires)', conclusion: last }, { id: 33, name: 'browser', conclusion: 'failure' }] });
      for (const red of ['failure', 'timed_out']) expect(proof({ runs: [run, other], jobsOf: jobs(red) }), `${conclusion} ${red}`).toBe(`run 3: the job play (2, serpent,paires) is ${red}`);
      for (const quiet of ['success', 'cancelled', 'skipped', null]) expect(proof({ runs: [run, other], jobsOf: jobs(quiet) }), `${conclusion} ${quiet}`).toBe(1);
    }
  }
});

test('a test that has failed refuses the proof before the end of its job, and in a job that was cancelled', () => {
  const step = (name: string, conclusion: string | null) => ({ name, conclusion });
  const going = (one: Job, conclusion: string | null = null) => proof({ runs: [run, { ...main, conclusion }], jobsOf: { [main.id]: [one] } });
  const steps = [step('Run npm run e2e', 'failure'), step('Run npm run visual', null)];
  for (const conclusion of [null, 'cancelled']) expect(going({ id: 9, name: 'play (1, serpent)', conclusion, steps }, conclusion)).toContain('the step Run npm run e2e of the job play (1, serpent) is failure');
  expect(going({ id: 9, name: 'check', conclusion: null, steps: [step('Run npm run check', 'timed_out')] })).toContain('timed_out');
  // Nothing has failed yet, or only what puts the runner away, or the sum of the others.
  expect(going({ id: 9, name: 'check', conclusion: null, steps: [step('Run npm ci', 'success'), step('Run npm run check', null)] })).toBe(1);
  expect(going({ id: 9, name: 'check', conclusion: 'cancelled', steps: [step('Run npm run check', 'cancelled'), step('Post Run actions/checkout', 'failure')] }, 'cancelled')).toBe(1);
  expect(going({ id: 9, name: 'browser', conclusion: null, steps: [step('Run jq', 'failure')] })).toBe(1);
});

test('the job that looks for a proof on main and the one of the long proofs are skipped in a pull request, and no other one can be', () => {
  for (const name of ['proof', 'whole']) {
    const own = (conclusion: string): Job => ({ id: 20, name, conclusion });
    expect(proof({ jobs: [...full, own('skipped')] }), name).toBe(1);
    expect(proof({ jobs: [...full, own('failure')] })).toContain(`${name} is failure`);
  }
});

test('a run that did not play every game, or with a job that is not green, proves nothing', () => {
  for (const missing of full.filter(({ name }) => /^(check|browser|play)/.test(name))) expect(proof({ jobs: full.filter((one) => one !== missing) }), missing.name).toBeTypeOf('string');
  for (const one of full) for (const conclusion of ['skipped', 'failure', null]) expect(proof({ jobs: full.map((job) => (job === one ? { ...job, conclusion } : job)) }), one.name).toBeTypeOf('string');
  // A name that GitHub would cut.
  expect(proof({ jobs: full.map((one) => (one.name.includes('paires') ? { ...one, name: 'play (2, serpent,pai...' } : one)) })).toContain('did not play');
  expect(proof({}, { games: [] })).toBeTypeOf('string');
  expect(proof({}, { games: ['serpent'] })).toBe(1); // more games than needed
});

test('a story is played with its places in both languages, or it is not played', () => {
  const played = (...names: string[]) => proof({ jobs: [...full, ...names.map((name, i): Job => ({ id: 20 + i, name, conclusion: 'success' }))] }, { games: ['bac-endormi'] });
  expect(played('play (3, bac-endormi)', 'play (4, bac-endormi:fr,serpent)', 'play (5, bac-endormi:en)')).toBe(1);
  expect(played('play (3, bac-endormi)')).toContain('did not play bac-endormi:fr, bac-endormi:en');
  expect(played('play (3, bac-endormi)', 'play (4, bac-endormi:fr)')).toContain('did not play bac-endormi:en');
  expect(played('play (4, bac-endormi:fr,bac-endormi:en)')).toContain('did not play bac-endormi');
});

test('the short check is enough only for the games that need no more', () => {
  const jobs = [...full, { id: 9, name: 'short (3, briques,echecs)', conclusion: 'success' }];
  expect(proof({ jobs }, { short: ['briques', 'echecs'] })).toBe(1);
  expect(proof({ jobs }, { short: ['paires'] })).toBe(1); // played whole
  expect(proof({}, { short: ['briques'] })).toContain('did not play briques');
  expect(proof({ jobs }, { games: ['paires', 'briques'] })).toContain('did not play briques');
  expect(proof({ jobs, logs: ({ id }) => log(id === 9 ? other : merge) })).toContain('cannot be read');
});

test('every job must have played the same commit and the same build as the release', () => {
  const one = (changed: string) => (job: Job) => (job.id === 3 ? changed : log(merge));
  expect(proof({ logs: one(log(other)) })).toContain('cannot be read');
  expect(proof({ logs: one('') })).toContain('cannot be read');
  expect(proof({ logs: one(log(merge, '2'.repeat(64))) })).toContain('the same build');
  expect(proof({ logs: one(log(merge).replace(/.*Site .*/, '')) })).toContain('the same build');
  expect(proof({ logs: () => log(merge, '2'.repeat(64)) }, { site: null })).toBe(1);
});

test('a line written later in the log changes nothing to the commit; two builds are none', () => {
  expect(toldBy(log(merge))).toEqual({ commit: merge, pull: 7, site });
  expect(toldBy(log(merge) + log(other, site, 8))).toEqual({ commit: merge, pull: 7, site: null });
  expect(toldBy(log('not a commit') + log(other))).toBeNull();
  expect(toldBy(log(commit).replace('refs/remotes/pull/7/merge', 'refs/remotes/origin/main'))).toBeNull();
  expect(toldBy(log(merge) + log(merge, '2'.repeat(64)))!.site).toBeNull();
});

test('a log that is cut proves nothing, wherever it is cut', () => {
  const whole = log(merge);
  const lines = whole.split('\r\n');
  expect(toldBy(`${whole}${time}Terminate orphan process: pid (2146) (node)\r\n`)).toEqual({ commit: merge, pull: 7, site });
  for (let count = 0; count < lines.length - 1; count++) {
    const cut = lines.slice(0, count).join('\r\n');
    expect(toldBy(cut), `${count} lines`).toBeNull();
    expect(proof({ logs: ({ id }) => (id === 3 ? cut : whole) }), `${count} lines`).toContain('in a whole log');
  }
  const after = lines.findIndex((line) => line.includes('Site ')); // right after the build
  expect(proof({ logs: () => lines.slice(0, after + 1).join('\r\n') })).toContain('in a whole log');
  expect(toldBy(`${whole}${time}another line\r\n`)).toBeNull();
});

test('the lines of a log count in their order only', () => {
  const lines = log(merge).split('\r\n');
  const at = (part: string) => lines.findIndex((line) => line.includes(part));
  const [checkout, asked, built, over] = [at('git checkout'), at('git log'), at('Site '), at('orphan')];
  const moved = (from: number, count: number, to: number) => {
    const rest = lines.toSpliced(from, count);
    return rest.toSpliced(to > from ? to - count : to, 0, ...lines.slice(from, from + count)).join('\r\n');
  };
  expect(toldBy(moved(asked, 2, checkout)), 'the commit before the checkout').toBeNull();
  expect(toldBy(moved(checkout, 1, over)), 'the checkout after the build').toBeNull();
  expect(toldBy(moved(built, 1, checkout))!.site, 'the build before the checkout').toBeNull();
  expect(proof({ logs: () => moved(asked, 2, checkout) })).toContain('in a whole log');
  expect(proof({ logs: () => moved(built, 1, checkout) })).toContain('the same build');
});

/** Lines of the job 158841142485, run 51406961855, as GitHub gives them, with their colours; the time of the last one is not the real one. */
const REAL = [
  '2026-12-23T18:29:11.5371365Z \u001B[36;1mecho "JOB_START=$(date +%s)" >> "$GITHUB_ENV"\u001B[0m',
  '2026-12-23T18:29:12.2513119Z [command]/usr/bin/git checkout --progress --force refs/remotes/pull/90/merge',
  '2026-12-23T18:29:12.3572587Z [command]/usr/bin/git log -1 --format=%H',
  '2026-12-23T18:29:12.3599484Z f008ac83571a4607d46cd133257ff7357effe7cd',
  '2026-12-23T18:29:15.9005653Z \u001B[36mvite v8.4.5 \u001B[32mbuilding client environment for production...\u001B[36m\u001B[39m',
  '2026-12-23T18:29:20.7257066Z \u001B[32m✓ built in 4.82s\u001B[39m',
  '2026-12-23T18:29:20.7895040Z \u001B[36;1mnode scripts/site.mjs\u001B[0m',
  '2026-12-23T18:29:20.8415936Z Site c09e01d791cc224f1e167a9888bc3e573e6b9ef795720034b63308e4996649d9',
  '2026-12-23T18:35:37.1000000Z Cleaning up orphan processes',
].join('\r\n');

test('a real log is read, and the colours that a tool can add change nothing', () => {
  const read = { commit: 'f008ac83571a4607d46cd133257ff7357effe7cd', pull: 90, site: 'c09e01d791cc224f1e167a9888bc3e573e6b9ef795720034b63308e4996649d9' };
  const painted = REAL.replace('Site ', '\u001B[1mSite \u001B[22m\u001B[36m').replace('49d9\r', '49d9\u001B[39m\r').replace('[command]/usr/bin/git log', '\u001B]0;title\u0007[command]/usr/bin/git log');
  for (const text of [REAL, painted]) expect(toldBy(text)).toEqual(read);
});

test('gh is told that a log holds colours, and only a log; one that does not know this word gives no proof', () => {
  expect(ghArguments(repository, 'actions/jobs/5/logs')).toEqual(['api', '--allow-escape-sequences', `repos/${repository}/actions/jobs/5/logs`]);
  expect(ghArguments(repository, 'actions/runs/5/jobs?per_page=100')).toEqual(['api', `repos/${repository}/actions/runs/5/jobs?per_page=100`]);
  const old = () => { throw new Error('Command failed: gh api\nunknown flag: --allow-escape-sequences'); };
  expect(decide(wanted, gitHub((path) => (path.endsWith('/logs') ? old() : answers.find(([part]) => path.includes(part))![1](path))))).toContain('no proof could be read');
});

/** The answers of the API, by address: a function can throw. */
const answers: [part: string, answer: (path: string) => string][] = [
  ['/pulls?', () => JSON.stringify([pull])],
  ['pulls?state=all', () => JSON.stringify([pull])],
  ['workflows/ci.yml/runs', (path) => JSON.stringify(path.includes(head) ? { total_count: 1, workflow_runs: [run] } : { total_count: 0, workflow_runs: [] })],
  ['/logs', () => log(merge)],
  ['/jobs?', () => JSON.stringify({ total_count: full.length, jobs: full })],
  ['git/commits/', () => JSON.stringify(merged)],
];
const fromApi = (part?: string, change?: (text: string) => string) => decide(wanted, gitHub((path) => {
  const [name, answer] = answers.find(([one]) => path.includes(one))!;
  return name === part ? change!(answer(path)) : answer(path);
}));

test('the whole answers of the API are a proof; anything missing or cut is none, and never an error', () => {
  expect(fromApi()).toEqual({ run, tested: merge });
  const fail = (message: string) => () => { throw new Error(message); };
  for (const [part] of answers) {
    expect(fromApi(part, fail('HTTP 502')), part).toContain('HTTP 502');
    expect(fromApi(part, () => ''), part).toBeTypeOf('string');
    expect(fromApi(part, (text) => text.slice(0, text.length / 4)), part).toBeTypeOf('string'); // truncated
    if (part !== '/logs') expect(fromApi(part, () => '{"message":"Not Found"}'), part).toBeTypeOf('string');
  }
  expect(fromApi('/logs', fail('HTTP 410: the logs have expired'))).toContain('expired');
  // More jobs or runs than the page shows, and a page of pull requests that is full.
  for (const part of ['workflows/ci.yml/runs', '/jobs?']) expect(fromApi(part, (text) => text.replace('"total_count":', '"total_count":1')), part).toContain('not whole');
  expect(fromApi('pulls?state=all', () => JSON.stringify(Array(100).fill(pull)))).toContain('not whole');
});

test('an answer that fails is asked again, twice, and the reason of GitHub is told', () => {
  const waits: number[] = [];
  let asked = 0;
  const failing = (times: number) => patient((path: string) => {
    if (asked++ < times) throw new Error('Command failed: gh api repos/x/logs\ngh: Resource not accessible by integration (HTTP 403)\n');
    return path;
  }, (milliseconds) => void waits.push(milliseconds));
  expect(failing(2)('logs')).toBe('logs');
  expect([asked, waits]).toEqual([3, [2000, 5000]]);
  asked = 0;
  expect(() => failing(9)('logs')).toThrow('HTTP 403');
  expect(asked).toBe(3);
  // The first line alone hid it in Release 51414201445.
  asked = 0;
  expect(decide(wanted, gitHub(failing(99)))).toBe('no proof could be read: Error: Command failed: gh api repos/x/logs gh: Resource not accessible by integration (HTTP 403)');
  expect(reasonOf('x'.repeat(9999))).toHaveLength(500);
});

test('CI writes what is read here', () => {
  const ci = readFileSync(join(import.meta.dirname, '../.github/workflows/ci.yml'), 'utf8');
  expect(ci).toContain('    name: ${{ matrix.name }}\n');
  // The build that is named is the one that is played.
  expect(ci).toMatch(/- run: npm run build\n {6}#.*\n {6}- run: node scripts\/site\.mjs\n(?:(?!.*build).*\n)*? {6}- if: matrix\.games \|\| matrix\.short \|\| matrix\.once\n {8}run: npm run e2e\n/);
});
