// Looks for the run of CI that already played the games of a release, on the very same tree, for release.yml. Usage: `node e2e/proof.ts`, Node, git and `gh` only.
// COMMIT: the commit to release. GAMES: the games that must have been played whole; empty for every game. SHORT: those for which the short check is enough.
// BASE: the last published version; empty when there is none: then the unit tests of every game are needed. SITE: what scripts/site.mjs says of the build
// to release; without it, on a computer, the builds are not compared. Writes the address of the run in the output `run`, or nothing, on any doubt: then the
// release checks everything itself, with the whole catalogue. docs/RELEASE.md says what is trusted.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { ids } from './catalogue.ts';
import { changesOf } from './changes.ts';
import { type Change, playedBy, requested, trusted } from './selection.ts';
import { readGraph, testedBy } from './units.ts';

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
  /** The games that need their unit tests since the last published version, and that the changes of the pull request do not ask for. */
  untested: readonly string[];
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

/** The commit that actions/checkout took, and its pull request, from its own lines. The first ones: no code of the repository has run before them. */
export function checkedOut(log: string): { commit: string; pull: number } | null {
  const lines = linesOf(log);
  const taken = lines.map((line) => /^\[command\]\/usr\/bin\/git checkout .*refs\/remotes\/pull\/(\d+)\/merge$/.exec(line)?.[1]).find(Boolean);
  const asked = lines.indexOf('[command]/usr/bin/git log -1 --format=%H');
  return taken && asked >= 0 && /^[0-9a-f]{40}$/.test(lines[asked + 1] ?? '') ? { commit: lines[asked + 1], pull: Number(taken) } : null;
}

/** The build that the job played: the line of scripts/site.mjs. Null when there is none, or several. */
export function siteOf(log: string): string | null {
  const found = linesOf(log).flatMap((line) => /^Site ([0-9a-f]{64})$/.exec(line)?.[1] ?? []);
  return found.length === 1 ? found[0] : null;
}

/** Without the time that GitHub writes before each line. */
const linesOf = (log: string) => log.split(/\r?\n/).map((line) => line.replace(/^\uFEFF?\S+Z /, ''));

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

/** The proof, or why there is none, whatever the reason: then the release plays every game. Never throws. */
export function decide(wanted: Wanted, github: GitHub): Proof | string {
  try {
    return provedBy(wanted, github);
  } catch (error) {
    return `no proof could be read: ${String(error).split('\n')[0]}`;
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

function provedBy(wanted: Wanted, github: GitHub): Proof | string {
  const pull = merged(wanted, github);
  if (typeof pull === 'string') return pull;
  // The run judged itself with the files of the pull request: those that choose, play and prove must be the ones of main.
  if (!wanted.changes) return `what #${pull.number} changes cannot be read`;
  const doubtful = wanted.changes.find((change) => !trusted(change));
  if (doubtful) return `#${pull.number} changes how the games are chosen, played or proved: ${doubtful.file}`;
  if (wanted.untested.length > 0) return `#${pull.number} did not run the unit tests of ${wanted.untested.join(', ')}`;

  const own = (run: Run) => run.repository.full_name === wanted.repository && run.head_repository?.full_name === wanted.repository && run.path === CI;
  const runs = github.runs(pull.head.sha).filter((run) => own(run) && run.head_sha === pull.head.sha && run.event === 'pull_request' && run.head_branch === pull.head.ref);
  if (runs.length === 0) return `no run of CI for #${pull.number}`;
  // Main says nothing in favour of a release: a run there can have been asked for some games. A red one still counts against it.
  const onMain = github.runs(wanted.commit).filter((run) => own(run) && run.head_sha === wanted.commit && run.head_branch === 'main');
  // Null: still running. A cancelled run says nothing.
  const red = [...runs, ...onMain].find(({ conclusion, run_attempt: attempt }) => attempt !== 1 || (conclusion !== null && !['success', 'cancelled'].includes(conclusion)));
  if (red) return `run ${red.id}: ${red.run_attempt === 1 ? red.conclusion : `attempt ${red.run_attempt}`}`;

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
  const red = jobs.find(({ conclusion }) => conclusion !== 'success');
  if (red) return `the job ${red.name} is ${red.conclusion}`;
  for (const name of ['check', 'browser']) if (!jobs.some((job) => job.name === name)) return `no job ${name}`;

  // The names of the jobs hold their games: a run can have played only some of them.
  const plays = jobs.flatMap((job) => {
    const played = playedBy(job.name);
    return played ? [{ job, ...played }] : [];
  });
  const missing = [
    ...wanted.games.filter((id) => !plays.some(({ games, short }) => !short && games.includes(id))),
    ...wanted.short.filter((id) => !plays.some(({ games }) => games.includes(id))),
  ];
  if (wanted.games.length === 0 || missing.length > 0) return `did not play ${missing.join(', ') || 'any game'}`;

  // All the jobs of a run take the same commit. Each one that counts says it, and none may differ.
  const logs = plays.map(({ job }) => github.log(job));
  const taken = [...logs, github.log(jobs.find(({ name }) => name === 'check')!)].map(checkedOut);
  const [first] = taken;
  if (!first || taken.some((one) => one?.commit !== first.commit || one.pull !== first.pull)) return 'the tested commit cannot be read';
  if (first.pull !== pull.number) return `tested #${first.pull}`;
  const merge = github.commit(first.commit);
  if (!merge.verification.verified || merge.parents.length !== 2 || merge.parents[1].sha !== run.head_sha) return `${first.commit} is not the merge that GitHub made of ${run.head_sha}`;
  // Its unit tests were chosen by comparison with that parent.
  if (merge.parents[0].sha !== wanted.parents[0]) return `tested on another commit of main, ${merge.parents[0].sha}`;
  if (merge.tree.sha !== wanted.tree) return `tested another tree, ${merge.tree.sha}`;
  if (wanted.site !== null && logs.some((log) => siteOf(log) !== wanted.site)) return 'did not play the same build';
  return { run, tested: first.commit };
}

if (process.argv[1] === import.meta.filename) {
  const { COMMIT: commit = '', GAMES, SHORT, BASE, SITE, GITHUB_ACTIONS, GITHUB_REPOSITORY: repository = 'rhanka/stp-games', GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const github = gitHub((path) => execFileSync('gh', ['api', `repos/${repository}/${path}`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }));
  let tree = 'unknown';
  let proof: Proof | string;
  const games = requested(GAMES, ids) ?? ids;
  const short = requested(SHORT, ids) ?? [];
  try {
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('COMMIT is not a full commit');
    if (SITE ? !/^[0-9a-f]{64}$/.test(SITE) : GITHUB_ACTIONS) throw new Error('SITE is missing');
    // The object itself: a shallow copy hides the parents from the other commands.
    const [header] = execFileSync('git', ['cat-file', 'commit', commit], { encoding: 'utf8' }).split('\n\n');
    tree = /^tree ([0-9a-f]{40})$/m.exec(header)![1];
    const parents = [...header.matchAll(/^parent ([0-9a-f]{40})$/gm)].map(([, sha]) => sha);
    const changes = changesOf(parents[0], commit);
    const graph = readGraph();
    const run = testedBy(ids, changes, graph).games;
    const untested = testedBy(ids, changesOf(BASE, commit), graph).games.filter((id) => !run.includes(id));
    proof = decide({ commit, tree, parents, repository, games, short, untested, site: SITE || null, changes }, github);
  } catch (error) {
    proof = String(error).split('\n')[0];
  }
  const run = typeof proof === 'string' ? null : proof.run;
  const text = typeof proof === 'string' ? `This release checks everything itself, with every game: ${proof}.\n\nCommit \`${commit}\`, tree \`${tree}\`.`
    : `CI already checked this very tree: the types, the unit tests of what has changed and ${games.length} games whole, ${short.length} by the short check.\n\n${[
      '| | |', '| --- | --- |', `| Run | [${proof.run.id}](${proof.run.html_url}), ${proof.run.event} |`, `| Commit to release | \`${commit}\` |`,
      `| Commit tested | \`${proof.tested}\` |`, `| Tree of both | \`${tree}\` |`, `| Build of both | ${SITE ? `\`${SITE}\`` : 'not compared'} |`,
    ].join('\n')}`;
  console.log(text);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `run=${run?.html_url ?? ''}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${text}\n`);
}
