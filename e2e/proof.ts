// Looks for the run of CI that already played every game of a commit on main, for release.yml. Usage: `node e2e/proof.ts`, Node and `gh` only.
// COMMIT: the commit to release. Writes the address of the run in the output `run`, or nothing: then the release plays every game itself.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { ids } from './catalogue.ts';

/** What is read from the API of GitHub. */
export interface Run {
  id: number;
  html_url: string;
  path: string;
  event: string;
  head_branch: string | null;
  head_sha: string;
  conclusion: string | null;
  repository: { full_name: string };
  head_repository: { full_name: string } | null;
}
export interface Job {
  name: string;
  conclusion: string | null;
}

const CI = '.github/workflows/ci.yml';
const EVENTS = ['push', 'schedule', 'workflow_dispatch'];

/** The run that proves the commit, or null. A single red run of the commit on main is enough to refuse the others. */
export function provedBy(runs: readonly Run[], jobsOf: (run: Run) => readonly Job[], wanted: { commit: string; repository: string; games: readonly string[] }): Run | null {
  const own = runs.filter((run) => run.head_sha === wanted.commit && run.repository.full_name === wanted.repository
    && run.head_repository?.full_name === wanted.repository && run.path === CI && run.head_branch === 'main' && EVENTS.includes(run.event));
  // Null: still running. A cancelled run says nothing.
  if (own.some(({ conclusion }) => conclusion !== null && !['success', 'cancelled'].includes(conclusion))) return null;
  return own.find((run) => run.conclusion === 'success' && playedEvery(jobsOf(run), wanted.games)) ?? null;
}

/** The names of the jobs `play` hold their games: a run on demand can have played only some of them. */
function playedEvery(jobs: readonly Job[], games: readonly string[]): boolean {
  const passed = jobs.filter(({ conclusion }) => conclusion === 'success').map(({ name }) => name);
  const played = new Set(passed.flatMap((name) => /^play \(\d+, ([a-z0-9,-]+)\)$/.exec(name)?.[1].split(',') ?? []));
  return games.length > 0 && passed.includes('check') && passed.includes('browser') && games.every((id) => played.has(id));
}

if (process.argv[1] === import.meta.filename) {
  const { COMMIT: commit = '', GITHUB_REPOSITORY: repository = '', GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const get = (path: string) => JSON.parse(execFileSync('gh', ['api', `repos/${repository}/actions/${path}`], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  let run: Run | null = null;
  try {
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('COMMIT is not a full commit');
    // One page each: what does not fit is not seen, so not proved.
    const { workflow_runs: runs } = get(`workflows/ci.yml/runs?head_sha=${commit}&per_page=100`) as { workflow_runs: Run[] };
    run = provedBy(runs, ({ id }) => (get(`runs/${id}/jobs?per_page=100`) as { jobs: Job[] }).jobs, { commit, repository, games: ids });
  } catch (error) {
    console.log(`::warning::No proof could be read: ${String(error).split('\n')[0]}`);
  }
  const text = run ? `Every game of ${commit} was already played by ${run.html_url}` : `No run of CI on main proves ${commit}: this release plays every game.`;
  console.log(text);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `run=${run?.html_url ?? ''}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${text}\n`);
}
