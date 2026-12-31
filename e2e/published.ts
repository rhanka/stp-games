// Finds the last published version that a release can compare itself with, for release.yml. Usage: `node e2e/published.ts`, in a whole copy of the repository
// with its tags. COMMIT: the commit to release. Writes its commit and its tag in the outputs `base` and `since`, or nothing: then every game counts as changed.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import type { Run } from './proof.ts';
import { currentRepository, releaseWorkflow } from '../scripts/deploy/publisher/scripts/repository.mjs';

export interface Release {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  /** ISO date; null for a draft. */
  published_at: string | null;
}
export interface Repository {
  name: string;
  /** The commit of a tag, or null. */
  commitOf(tag: string): string | null;
  /** Whether the first commit is a true ancestor of the one to release. */
  isBefore(commit: string): boolean;
  /** The runs of the workflow Release for a commit. */
  runs(commit: string): readonly Run[];
}

/**
 * The last published version whose own release checked it, by its date: the numbers went back from 0.24.5 to 0.2.1. The games that have
 * not changed since then were played for it, or for a version before it, in the same way.
 * A release made by hand proves nothing, so it is passed over.
 */
export function lastPublished(releases: readonly Release[], repository: Repository): { tag: string; commit: string } | null {
  currentRepository(repository.name);
  const dated = releases.filter(({ published_at: date }) => date !== null && !Number.isNaN(Date.parse(date)));
  dated.sort((a, b) => Date.parse(b.published_at!) - Date.parse(a.published_at!));
  for (const { tag_name: tag, draft, prerelease } of dated) {
    if (draft || prerelease || !/^v\d+\.\d+\.\d+$/.test(tag)) continue;
    const commit = repository.commitOf(tag);
    if (!commit || !repository.isBefore(commit)) continue;
    const checked = repository.runs(commit).some((run) => run.head_sha === commit && run.path === releaseWorkflow && run.conclusion === 'success'
      && run.repository.full_name === repository.name && run.head_repository?.full_name === repository.name
      && ((run.event === 'workflow_dispatch' && run.head_branch === 'main') || (run.event === 'push' && run.head_branch === tag)));
    if (checked) return { tag, commit };
  }
  return null;
}

/** Every page of a list: `get` reads one of them, from 1. */
export function everyPage<T>(get: (page: number) => T[], size = 100): T[] {
  const all: T[] = [];
  for (let page = 1; ; page++) {
    const some = get(page);
    if (!Array.isArray(some)) throw new Error('Not a list');
    all.push(...some);
    if (some.length < size) return all;
  }
}

if (process.argv[1] === import.meta.filename) {
  const { COMMIT = '', GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const name = currentRepository();
  const command = (file: string, ...args: string[]) => execFileSync(file, args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const get = (path: string) => JSON.parse(command('gh', 'api', `repos/${name}/${path}`));
  const succeeds = (...args: string[]) => {
    try {
      return command('git', ...args) || 'yes';
    } catch {
      return null;
    }
  };
  let found: ReturnType<typeof lastPublished> = null;
  let why = 'no version before this one was checked by its own release';
  try {
    if (!/^[0-9a-f]{40}$/.test(COMMIT)) throw new Error('COMMIT is not a full commit');
    found = lastPublished(everyPage((page) => get(`releases?per_page=100&page=${page}`)), {
      name,
      commitOf: (tag) => succeeds('rev-parse', '--quiet', '--verify', `refs/tags/${tag}^{commit}`),
      isBefore: (commit) => commit !== COMMIT && succeeds('merge-base', '--is-ancestor', commit, COMMIT) !== null,
      runs: (commit) => get(`actions/workflows/release.yml/runs?head_sha=${commit}&per_page=100`).workflow_runs,
    });
  } catch (error) {
    why = String(error).split('\n')[0];
  }
  const text = found ? `Compared with ${found.tag}, commit \`${found.commit}\`: a game that has not changed since then is not played again.` : `Every game counts as changed: ${why}.`;
  console.log(text);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `base=${found?.commit ?? ''}\nsince=${found?.tag ?? ''}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${text}\n\n`);
}
