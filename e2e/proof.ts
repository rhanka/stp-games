// Looks for the run of CI that already played the games of a release, on the very same tree, for release.yml. Usage: `node e2e/proof.ts`, Node, git and `gh` only.
// COMMIT: the commit to release. GAMES: the games that must have been played; empty for every game. SITE: what scripts/site.mjs says of the build
// to release; without it, on a computer, the builds are not compared. Writes the address of the run in the output `run`, or nothing: then the release
// checks everything itself. docs/RELEASE.md says what is trusted.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { ids } from './catalogue.ts';
import { requested } from './selection.ts';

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
export interface GitHub {
  /** The runs of CI for a head commit. */
  runs(head: string): readonly Run[];
  jobs(run: Run): readonly Job[];
  log(job: Job): string;
  commit(sha: string): Commit;
}

export interface Wanted {
  commit: string;
  tree: string;
  parents: readonly string[];
  repository: string;
  games: readonly string[];
  /** Null: not compared. */
  site: string | null;
}
export interface Proof {
  run: Run;
  /** The commit that the run checked out: for a pull request, its merge made by GitHub, never the commit of main. */
  tested: string;
}

const CI = '.github/workflows/ci.yml';
const ON_MAIN = ['push', 'schedule', 'workflow_dispatch'];

/** The commit that actions/checkout took, from its own lines. The first ones: no code of the repository has run before them. */
export function checkedOut(log: string): string | null {
  const lines = linesOf(log);
  const asked = lines.indexOf('[command]/usr/bin/git log -1 --format=%H');
  return asked >= 0 && /^[0-9a-f]{40}$/.test(lines[asked + 1] ?? '') ? lines[asked + 1] : null;
}

/** The build that the job played: the line of scripts/site.mjs. Null when there is none, or several. */
export function siteOf(log: string): string | null {
  const found = linesOf(log).flatMap((line) => /^Site ([0-9a-f]{64})$/.exec(line)?.[1] ?? []);
  return found.length === 1 ? found[0] : null;
}

/** Without the time that GitHub writes before each line. */
const linesOf = (log: string) => log.split(/\r?\n/).map((line) => line.replace(/^\uFEFF?\S+Z /, ''));

/** The run that proves the tree, or why there is none. A single red or repeated run is enough to refuse the others. */
export function provedBy(wanted: Wanted, github: GitHub): Proof | string {
  const own = (run: Run) => run.repository.full_name === wanted.repository && run.head_repository?.full_name === wanted.repository && run.path === CI;
  const onMain = github.runs(wanted.commit).filter((run) =>
    own(run) && run.head_sha === wanted.commit && run.head_branch === 'main' && ON_MAIN.includes(run.event));
  // Main received the head of the pull request as the second parent of its merge. With a squash or a rebase, there is no such link: no proof.
  const head = wanted.parents.length === 2 ? wanted.parents[1] : null;
  const ofPull = head ? github.runs(head).filter((run) => own(run) && run.head_sha === head && run.event === 'pull_request') : [];
  const runs = [...onMain, ...ofPull];
  if (runs.length === 0) return 'no run of CI for this commit or for the pull request that it merges';
  // Null: still running. A cancelled run says nothing.
  const red = runs.find(({ conclusion, run_attempt: attempt }) => attempt !== 1 || (conclusion !== null && !['success', 'cancelled'].includes(conclusion)));
  if (red) return `run ${red.id}: ${red.run_attempt === 1 ? red.conclusion : `attempt ${red.run_attempt}`}`;

  const refused: string[] = [];
  for (const run of runs) {
    const proof = run.conclusion === 'success' ? tested(run, wanted, github) : `${run.conclusion ?? 'not over'}`;
    if (typeof proof !== 'string') return proof;
    refused.push(`run ${run.id}: ${proof}`);
  }
  return refused.join('; ');
}

function tested(run: Run, wanted: Wanted, github: GitHub): Proof | string {
  const jobs = github.jobs(run);
  const red = jobs.find(({ conclusion }) => conclusion !== 'success');
  if (red) return `the job ${red.name} is ${red.conclusion}`;
  for (const name of ['check', 'browser']) if (!jobs.some((job) => job.name === name)) return `no job ${name}`;

  // The names of the jobs `play` hold their games: a run can have played only some of them.
  const plays = jobs.flatMap((job) => {
    const games = /^play \(\d+, ([a-z0-9,-]+)\)$/.exec(job.name)?.[1].split(',');
    return games ? [{ job, games }] : [];
  });
  const missing = wanted.games.filter((id) => !plays.some(({ games }) => games.includes(id)));
  if (wanted.games.length === 0 || missing.length > 0) return `did not play ${missing.join(', ') || 'any game'}`;

  // All the jobs of a run take the same commit. Each one that counts says it, and none may differ.
  const logs = plays.map(({ job }) => github.log(job));
  const commits = new Set([...logs, github.log(jobs.find(({ name }) => name === 'check')!)].map(checkedOut));
  const [commit] = commits;
  if (commits.size !== 1 || !commit) return 'the tested commit cannot be read';
  if (run.event !== 'pull_request') {
    if (commit !== wanted.commit) return `tested another commit, ${commit}`;
  } else {
    const merge = github.commit(commit);
    if (!merge.verification.verified || merge.parents.length !== 2 || merge.parents[1].sha !== run.head_sha) return `${commit} is not the merge that GitHub made of ${run.head_sha}`;
    if (merge.tree.sha !== wanted.tree) return `tested another tree, ${merge.tree.sha}`;
  }
  if (wanted.site !== null && logs.some((log) => siteOf(log) !== wanted.site)) return 'did not play the same build';
  return { run, tested: commit };
}

if (process.argv[1] === import.meta.filename) {
  const { COMMIT: commit = '', GAMES, SITE, GITHUB_ACTIONS, GITHUB_REPOSITORY: repository = 'rhanka/stp-games', GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const read = (path: string) => execFileSync('gh', ['api', `repos/${repository}/${path}`], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  // One page each: what does not fit is not seen, so not proved. A list that is cut could hide a red run or job.
  const list = <T>(path: string, key: string): T[] => {
    const answer = JSON.parse(read(`${path}per_page=100`));
    if (answer.total_count !== answer[key].length) throw new Error(`More than one page of ${key}`);
    return answer[key];
  };
  const github: GitHub = {
    runs: (head) => list<Run>(`actions/workflows/ci.yml/runs?head_sha=${head}&`, 'workflow_runs'),
    jobs: ({ id }) => list<Job>(`actions/runs/${id}/jobs?`, 'jobs'),
    log: ({ id }) => read(`actions/jobs/${id}/logs`),
    commit: (sha) => JSON.parse(read(`git/commits/${sha}`)),
  };
  let tree = 'unknown';
  let proof: Proof | string;
  const games = requested(GAMES, ids) ?? ids;
  try {
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('COMMIT is not a full commit');
    if (SITE ? !/^[0-9a-f]{64}$/.test(SITE) : GITHUB_ACTIONS) throw new Error('SITE is missing');
    // The object itself: a shallow copy hides the parents from the other commands.
    const [header] = execFileSync('git', ['cat-file', 'commit', commit], { encoding: 'utf8' }).split('\n\n');
    tree = /^tree ([0-9a-f]{40})$/m.exec(header)![1];
    const parents = [...header.matchAll(/^parent ([0-9a-f]{40})$/gm)].map(([, sha]) => sha);
    proof = provedBy({ commit, tree, parents, repository, games, site: SITE || null }, github);
  } catch (error) {
    proof = `no proof could be read: ${String(error).split('\n')[0]}`;
  }
  const run = typeof proof === 'string' ? null : proof.run;
  const text = typeof proof === 'string' ? `This release checks everything itself: ${proof}.\n\nCommit \`${commit}\`, tree \`${tree}\`.`
    : `CI already checked this very tree: the types, the unit tests and ${games.length} games.\n\n${[
      '| | |', '| --- | --- |', `| Run | [${proof.run.id}](${proof.run.html_url}), ${proof.run.event} |`, `| Commit to release | \`${commit}\` |`,
      `| Commit tested | \`${proof.tested}\` |`, `| Tree of both | \`${tree}\` |`, `| Build of both | ${SITE ? `\`${SITE}\`` : 'not compared'} |`,
    ].join('\n')}`;
  console.log(text);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `run=${run?.html_url ?? ''}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${text}\n`);
}
