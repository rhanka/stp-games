import { expect, test } from 'vitest';
import type { Run } from './proof';
import { lastPublished, type Release, type Repository } from './published';

const name = 'rhanka/stp-games';
const release = (tag: string, more: Partial<Release> = {}): Release => ({ tag_name: tag, draft: false, prerelease: false, ...more });
const run = (tag: string, more: Partial<Run> = {}): Run => ({
  id: 1, html_url: '', path: '.github/workflows/release.yml', event: 'workflow_dispatch', head_branch: 'main', head_sha: `commit of ${tag}`, run_attempt: 1,
  conclusion: 'success', repository: { full_name: name }, head_repository: { full_name: name }, ...more,
});
const find = (releases: Release[], runs: Run[], more: Partial<Repository> = {}) =>
  lastPublished(releases, { name, commitOf: (tag) => `commit of ${tag}`, isBefore: () => true, runs: () => runs, ...more })?.tag ?? null;

test('the newest version that its own release checked', () => {
  const releases = [release('v1.2.0'), release('v1.1.0')];
  expect(find(releases, [run('v1.2.0'), run('v1.1.0')])).toBe('v1.2.0');
  expect(find(releases, [run('v1.1.0')])).toBe('v1.1.0'); // the other one was made by hand
  expect(find(releases, [run('v1.2.0', { event: 'push', head_branch: 'v1.2.0' })])).toBe('v1.2.0');
  expect(find([], [run('v1.2.0')])).toBeNull();
});

test.each<[string, Partial<Release>, Partial<Run>, Partial<Repository>]>([
  ['a draft', { draft: true }, {}, {}],
  ['a version that is not final', { prerelease: true }, {}, {}],
  ['another kind of tag', { tag_name: 'nightly' }, {}, {}],
  ['a tag that is missing', {}, {}, { commitOf: () => null }],
  ['a version of another branch, or this very commit', {}, {}, { isBefore: () => false }],
  ['a release that failed', {}, { conclusion: 'failure' }, {}],
  ['a release that is not over', {}, { conclusion: null }, {}],
  ['a run of another commit: the tag was moved', {}, { head_sha: 'other' }, {}],
  ['a run of CI', {}, { path: '.github/workflows/ci.yml' }, {}],
  ['a run of another branch', {}, { head_branch: 'feature' }, {}],
  ['a run of another tag', {}, { event: 'push', head_branch: 'v1.0.0' }, {}],
  ['a run of a pull request', {}, { event: 'pull_request' }, {}],
  ['a run of another repository', {}, { repository: { full_name: 'other/stp-games' } }, {}],
  ['a run of a fork', {}, { head_repository: { full_name: 'other/stp-games' } }, {}],
])('%s is no base', (_, change, ofRun, repository) => {
  expect(find([release('v1.2.0', change)], [run('v1.2.0', ofRun)], repository)).toBeNull();
});
