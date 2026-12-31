// Looks for the run of CI that already played the games of a release, or of a commit of main, on the very same tree, for release.yml and ci.yml. Usage: `node e2e/proof.ts`, Node, git and `gh` only.
// COMMIT: the commit to release. GAMES: the games that must have been played whole; empty for every game. SHORT: those for which the short check is enough.
// BASE: the last published version; empty when there is none: then the unit tests of every game are needed. SITE: what scripts/site.mjs says of the build
// to release; without it, on a computer, the builds are not compared. Writes the address of the run in the output `run`, or nothing, on any doubt: then the
// release checks everything itself, with the whole catalogue. docs/RELEASE.md says what is trusted.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { ids, onceParts, stories } from './catalogue.ts';
import { compare } from './changes.ts';
import { type Change, onceNames, partsOf, playedBy, requested, trusted } from './selection.ts';
import { testedBy } from './units.ts';
import { currentRepository } from '../scripts/deploy/publisher/scripts/repository.mjs';

/** What is read from the API of GitHub. */
export interface Run {
  id: number;
  html_url: string;
  path: string;
  event: string;
  head_branch: string | null;
  head_sha: string;
  run_attempt: number;
  conclusion: string | null;
  repository: { full_name: string };
  head_repository: { full_name: string } | null;
}
export interface Job {
  id: number;
  name: string;
  conclusion: string | null;
  steps?: readonly { name: string; conclusion: string | null }[];
}
export interface Commit {
  tree: { sha: string };
  parents: { sha: string }[];
  verification: { verified: boolean };
}
export interface Pull {
  number: number;
  merged_at: string | null;
  merge_commit_sha: string | null;
  base: { ref: string; repo: { full_name: string } };
  head: { ref: string; sha: string; repo: { full_name: string } | null };
}
export interface GitHub {
  /** The runs of CI for a head commit. */
  runs(head: string): readonly Run[];
  jobs(run: Run): readonly Job[];
  log(job: Job): string;
  commit(sha: string): Commit;
  /** The pull requests of a commit of main. */
  pullsOf(commit: string): readonly Pull[];
  /** Those that a branch ever had. */
  pullsFrom(owner: string, branch: string): readonly Pull[];
}

export interface Wanted {
  commit: string;
  tree: string;
  parents: readonly string[];
  repository: string;
  /** To be played whole. */
  games: readonly string[];
  /** To be played whole, or by the short check. */
  short: readonly string[];
  /**
   * The games that need their unit tests since the last published version, and that a run does not ask for when it compares with this commit of `main`.
   * Null: this commit cannot be read.
   */
  untested(base: string): readonly string[] | null;
  /** Null: not compared. */
  site: string | null;
  /** What the commit changes in its first parent. Null: unknown. */
  changes: readonly Change[] | null;
}
export interface Proof {
  run: Run;
  /** The commit that the run checked out: the merge that GitHub made of the pull request, never the commit of main. */
  tested: string;
}

const CI = '.github/workflows/ci.yml';

/** What a job wrote in its log, in the order in which it did it. */
export interface Told {
  /** The commit that actions/checkout took, and its pull request. */
  commit: string;
  pull: number;
  /** The build that the job played: the line of scripts/site.mjs. Null when there is none, or several, or one before the checkout. */
  site: string | null;
}
/** The runner writes this line when the job is over, after everything else. It can then name the processes that it stops. */
const OVER = 'Cleaning up orphan processes';

/**
 * Null when the log is cut, or when its lines are not in their order: the checkout of a pull request, the commit that it gave, the build, the end. The checkout
 * is the first one, since no code of the repository has run before it.
 */
export function toldBy(log: string): Told | null {
  const lines = linesOf(log);
  while (lines.at(-1) === '') lines.pop();
  const over = lines.lastIndexOf(OVER);
  if (over < 0 || !lines.slice(over + 1).every((line) => /^Terminate orphan process: /.test(line))) return null;
  const git = lines.flatMap((line, at) => (/^\[command\]\/usr\/bin\/git (checkout|log) /.test(line) ? [at] : []));
  const [taken, asked] = git;
  const pull = /^\[command\]\/usr\/bin\/git checkout .*refs\/remotes\/pull\/(\d+)\/merge$/.exec(lines[taken] ?? '')?.[1];
  if (!pull || lines[asked] !== '[command]/usr/bin/git log -1 --format=%H') return null;
  const commit = lines[asked + 1] ?? '';
  if (!/^[0-9a-f]{40}$/.test(commit)) return null;
  const sites = lines.flatMap((line, at) => (/^Site [0-9a-f]{64}$/.test(line) ? [at] : []));
  return { commit, pull: Number(pull), site: sites.length === 1 && sites[0] > asked + 1 && sites[0] < over ? lines[sites[0]].slice('Site '.length) : null };
}

/** The colours that the tools write in a log, and any other sequence of a terminal: ESC [ … letter, ESC ] … BEL. */
const CODES = /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001B]*(?:\u0007|\u001B\\))/g;
/** Without the time that GitHub writes before each line, nor the colours. */
const linesOf = (log: string) => log.split(/\r?\n/).map((line) => line.replace(/^\uFEFF?\S+Z /, '').replace(CODES, ''));

/**
 * What `gh` is asked for one address. A recent one, such as 2.107 on the runners, refuses to write an answer that holds the sequences of a terminal, as every log does, unless it is told to.
 * An older one does not know this word and fails: then there is no proof, and the release checks everything itself.
 */
export const ghArguments = (repository: string, path: string) => ['api', ...(path.endsWith('/logs') ? ['--allow-escape-sequences'] : []), `repos/${repository}/${path}`];

/** Reads the API of GitHub. `read` gives the text of one address; it throws when there is none. */
export function gitHub(read: (path: string) => string): GitHub {
  // One page each: what does not fit is not seen, so not proved. A list that is cut could hide a red run or job.
  const list = <T>(path: string, key: string): T[] => {
    const answer = JSON.parse(read(`${path}per_page=100`));
    if (!Array.isArray(answer[key]) || answer.total_count !== answer[key].length) throw new Error(`The list of ${key} is not whole`);
    return answer[key];
  };
  const pulls = (path: string): Pull[] => {
    const answer = JSON.parse(read(path));
    if (!Array.isArray(answer) || answer.length >= 100) throw new Error('The list of pull requests is not whole');
    return answer;
  };
  return {
    runs: (head) => list<Run>(`actions/workflows/ci.yml/runs?head_sha=${head}&`, 'workflow_runs'),
    jobs: ({ id }) => list<Job>(`actions/runs/${id}/jobs?`, 'jobs'),
    log: ({ id }) => read(`actions/jobs/${id}/logs`),
    commit: (sha) => JSON.parse(read(`git/commits/${sha}`)),
    pullsOf: (commit) => pulls(`commits/${commit}/pulls?per_page=100`),
    pullsFrom: (owner, branch) => pulls(`pulls?state=all&per_page=100&head=${encodeURIComponent(`${owner}:${branch}`)}`),
  };
}

/** Why something could not be read, in one line. A command that fails says it in its own words, after the line that names it. */
export const reasonOf = (error: unknown) => String(error).split('\n').map((line) => line.trim()).filter(Boolean).join(' ').slice(0, 500);

/** Milliseconds before another try: GitHub can fail to answer for a moment, and a log is behind an address that lasts one minute. */
const AGAIN = [2000, 5000];
/** Asks again when it fails. `wait` stops everything for this time. */
export function patient<A extends unknown[], R>(ask: (...args: A) => R, wait: (milliseconds: number) => void): (...args: A) => R {
  return (...args) => {
    for (const pause of AGAIN) {
      try {
        return ask(...args);
      } catch {
        wait(pause);
      }
    }
    return ask(...args);
  };
}

/** The proof, or why there is none, whatever the reason: then the release plays every game. Never throws. */
export function decide(wanted: Wanted, github: GitHub): Proof | string {
  try {
    currentRepository(wanted.repository);
    return provedBy(wanted, github);
  } catch (error) {
    return `no proof could be read: ${reasonOf(error)}`;
  }
}

/** The pull request that made the commit to release, by the merge button and into main. */
function merged({ commit, parents, repository }: Wanted, github: GitHub): Pull | string {
  // Main received the head of the pull request as the second parent of its merge. With a squash or a rebase, there is no such link: no proof.
  if (parents.length !== 2) return 'this commit is not the merge of a pull request';
  const found = github.pullsOf(commit).filter((pull) => pull.merge_commit_sha === commit);
  if (found.length !== 1) return `${found.length} pull requests made this commit`;
  const [pull] = found;
  if (!pull.merged_at || pull.base.ref !== 'main' || pull.base.repo.full_name !== repository) return `#${pull.number} was not merged into main`;
  if (pull.head.sha !== parents[1] || pull.head.repo?.full_name !== repository) return `#${pull.number} is not what this commit merges`;
  // The API does not say of which pull request a run was, once it is merged. Another one from the same commit could have run another workflow.
  const twins = github.pullsFrom(repository.split('/')[0], pull.head.ref).filter(({ number, head }) => number !== pull.number && head.sha === pull.head.sha);
  return twins.length > 0 ? `#${twins[0].number} has the same commit as #${pull.number}` : pull;
}

/** Null: still going on. */
const isRed = (conclusion: string | null) => conclusion !== null && !['success', 'cancelled', 'skipped', 'neutral'].includes(conclusion);

function provedBy(wanted: Wanted, github: GitHub): Proof | string {
  const pull = merged(wanted, github);
  if (typeof pull === 'string') return pull;
  // The run judged itself with the files of the pull request: those that choose, play and prove must be the ones of main.
  if (!wanted.changes) return `what #${pull.number} changes cannot be read`;
  const doubtful = wanted.changes.find((change) => !trusted(change));
  if (doubtful) return `#${pull.number} changes how the games are chosen, played or proved: ${doubtful.file}`;

  const own = (run: Run) => run.repository.full_name === wanted.repository && run.head_repository?.full_name === wanted.repository && run.path === CI;
  const runs = github.runs(pull.head.sha).filter((run) => own(run) && run.head_sha === pull.head.sha && run.event === 'pull_request' && run.head_branch === pull.head.ref);
  if (runs.length === 0) return `no run of CI for #${pull.number}`;
  // Main says nothing in favour of a release: a run there can have been asked for some games. A red one still counts against it.
  const onMain = github.runs(wanted.commit).filter((run) => own(run) && run.head_sha === wanted.commit && run.head_branch === 'main');
  for (const run of [...runs, ...onMain]) {
    if (run.run_attempt !== 1) return `run ${run.id}: attempt ${run.run_attempt}`;
    if (run.conclusion === 'success') continue;
    // Null: still running. Neither that nor a cancelled run says anything by itself, but one of its jobs can have failed already. Not
    // `browser`, which only sums up the others: it is red as soon as they are cancelled.
    if (run.conclusion !== null && run.conclusion !== 'cancelled') return `run ${run.id}: ${run.conclusion}`;
    for (const { name, conclusion, steps = [] } of github.jobs(run)) {
      if (name === 'browser') continue;
      if (isRed(conclusion)) return `run ${run.id}: the job ${name} is ${conclusion}`;
      // A job goes on after a test that failed, for its reports and its pictures, and says nothing until its end.
      const red = steps.find((step) => isRed(step.conclusion) && !/^(Post |Complete job$)/.test(step.name));
      if (red) return `run ${run.id}: the step ${red.name} of the job ${name} is ${red.conclusion}`;
    }
  }

  const refused: string[] = [];
  for (const run of runs) {
    const proof = run.conclusion === 'success' ? tested(run, pull, wanted, github) : `${run.conclusion ?? 'not over'}`;
    if (typeof proof !== 'string') return proof;
    refused.push(`run ${run.id}: ${proof}`);
  }
  return refused.join('; ');
}

function tested(run: Run, pull: Pull, wanted: Wanted, github: GitHub): Proof | string {
  const jobs = github.jobs(run);
  // The job `proof` of CI is for main, and `whole` is on demand: a pull request skips both.
  const red = jobs.find(({ name, conclusion }) => conclusion !== 'success' && !(['proof', 'whole'].includes(name) && conclusion === 'skipped'));
  if (red) return `the job ${red.name} is ${red.conclusion}`;
  for (const name of ['check', 'browser']) if (!jobs.some((job) => job.name === name)) return `no job ${name}`;
  const units = jobs.flatMap((job) => {
    const [, part, parts] = /^units \((\d+) of (\d+)\)$/.exec(job.name) ?? [];
    return part ? [{ job, part: Number(part), parts: Number(parts) }] : [];
  });
  const parts = units[0]?.parts ?? 0;
  if (parts < 1 || units.length !== parts || units.some((one) => one.parts !== parts || one.part < 1 || one.part > parts) || new Set(units.map(({ part }) => part)).size !== parts) return 'not every part of the unit tests';

  const shared = jobs.filter(({ name }) => name.startsWith('once ('));
  const expected = onceNames(onceParts.length);
  if (shared.length !== expected.length || expected.some((name) => !shared.some((job) => job.name === name))) return 'not every shared browser part';

  // The names of the jobs hold their games: a run can have played only some of them.
  const plays = jobs.flatMap((job) => {
    const played = playedBy(job.name);
    return played ? [{ job, ...played }] : [];
  });
  const missing = [
    ...wanted.games.filter((id) => !plays.some(({ games, short }) => !short && games.includes(id))),
    ...wanted.short.filter((id) => !plays.some(({ games }) => games.includes(id))),
    // The places of a story are in jobs of their own, for each language.
    ...[...wanted.games, ...wanted.short].filter((id) => stories.includes(id)).flatMap(partsOf).filter((part) => !plays.some(({ games }) => games.includes(part))),
  ];
  if (wanted.games.length === 0 || missing.length > 0) return `did not play ${missing.join(', ') || 'any game'}`;

  // All the jobs of a run take the same commit. Each one that counts says it, and none may differ.
  const played = [...plays.map(({ job }) => job), ...shared].map((job) => toldBy(github.log(job)));
  const taken = [...played, ...[jobs.find(({ name }) => name === 'check')!, ...units.map(({ job }) => job)].map((job) => toldBy(github.log(job)))];
  const [first] = taken;
  if (!first || taken.some((one) => one?.commit !== first.commit || one.pull !== first.pull)) return 'the tested commit cannot be read in a whole log';
  if (first.pull !== pull.number) return `tested #${first.pull}`;
  const merge = github.commit(first.commit);
  if (!merge.verification.verified || merge.parents.length !== 2 || merge.parents[1].sha !== run.head_sha) return `${first.commit} is not the merge that GitHub made of ${run.head_sha}`;
  // Its unit tests were chosen by comparison with that commit of main, which can be older than the merge: a branch can hold another one, merged before it.
  const untested = wanted.untested(merge.parents[0].sha);
  if (!untested) return `tested on a commit that cannot be read, ${merge.parents[0].sha}`;
  if (untested.length > 0) return `did not run the unit tests of ${untested.join(', ')}`;
  if (merge.tree.sha !== wanted.tree) return `tested another tree, ${merge.tree.sha}`;
  if (wanted.site !== null && played.some((one) => one!.site !== wanted.site)) return 'did not play the same build';
  return { run, tested: first.commit };
}

/** The value of SITE in the run of main, which publishes nothing: it has no build to compare. */
const UNBUILT = 'unbuilt';

if (process.argv[1] === import.meta.filename) {
  const { COMMIT: commit = '', GAMES, SHORT, BASE, SITE, GITHUB_ACTIONS, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const repository = currentRepository();
  const ask = (path: string) => execFileSync('gh', ghArguments(repository, path), { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  const github = gitHub(patient(ask, (milliseconds) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds)));
  let tree = 'unknown';
  let proof: Proof | string;
  const site = SITE && SITE !== UNBUILT ? SITE : null;
  const games = requested(GAMES, ids) ?? ids;
  const short = requested(SHORT, ids) ?? [];
  try {
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('COMMIT is not a full commit');
    if (SITE ? SITE !== UNBUILT && !/^[0-9a-f]{64}$/.test(SITE) : GITHUB_ACTIONS) throw new Error('SITE is missing');
    // The object itself: a shallow copy hides the parents from the other commands.
    const [header] = execFileSync('git', ['cat-file', 'commit', commit], { encoding: 'utf8' }).split('\n\n');
    tree = /^tree ([0-9a-f]{40})$/m.exec(header)![1];
    const parents = [...header.matchAll(/^parent ([0-9a-f]{40})$/gm)].map(([, sha]) => sha);
    // The commit is the one that is checked out: compare reads its files.
    if (execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() !== commit) throw new Error('COMMIT is not checked out');
    const { changes } = compare(parents[0]);
    const since = compare(BASE);
    const needed = testedBy(ids, since.changes, since.graph).games;
    const untested = (base: string) => {
      const run = compare(base);
      return run.changes && needed.filter((id) => !testedBy(ids, run.changes, run.graph).games.includes(id));
    };
    proof = decide({ commit, tree, parents, repository, games, short, untested, site, changes }, github);
  } catch (error) {
    proof = reasonOf(error);
  }
  const run = typeof proof === 'string' ? null : proof.run;
  const runUrl = run ? `https://github.com/${repository}/actions/runs/${run.id}` : '';
  const text = typeof proof === 'string' ? `This run checks everything itself, with every game: ${proof}.\n\nCommit \`${commit}\`, tree \`${tree}\`.`
    : `CI already checked this very tree: the types, the unit tests of what has changed and ${games.length} games whole, ${short.length} by the short check.\n\n${[
      '| | |', '| --- | --- |', `| Run | [${proof.run.id}](${runUrl}), ${proof.run.event} |`, `| Commit to release | \`${commit}\` |`,
      `| Commit tested | \`${proof.tested}\` |`, `| Tree of both | \`${tree}\` |`, `| Build of both | ${site ? `\`${site}\`` : 'not compared'} |`,
    ].join('\n')}`;
  console.log(text);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `run=${runUrl}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${text}\n`);
}
