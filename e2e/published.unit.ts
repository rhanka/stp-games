import { expect, test } from 'vitest';
import type { Run } from './proof';
import { everyPage, lastPublished, type Release, type Repository } from './published';

const name = 'rhanka/stp-games';
const release = (tag: string, more: Partial<Release> = {}): Release => ({ tag_name: tag, draft: false, prerelease: false, published_at: '2026-12-23T12:00:00Z', ...more });
const run = (tag: string, more: Partial<Run> = {}): Run => ({
  id: 1, html_url: '', path: '.github/workflows/release.yml', event: 'workflow_dispatch', head_branch: 'main', head_sha: `commit of ${tag}`, run_attempt: 1,
  conclusion: 'success', repository: { full_name: name }, head_repository: { full_name: name }, ...more,
});
const find = (releases: Release[], runs: Run[], more: Partial<Repository> = {}) =>
  lastPublished(releases, { name, commitOf: (tag) => `commit of ${tag}`, isBefore: () => true, runs: () => runs, ...more })?.tag ?? null;

test('the newest version that its own release checked', () => {
  const releases = [release('v1.2.0', { published_at: '2026-12-23T13:00:00Z' }), release('v1.1.0')];
  expect(find(releases, [run('v1.2.0'), run('v1.1.0')])).toBe('v1.2.0');
  expect(find(releases, [run('v1.1.0')])).toBe('v1.1.0'); // the other one was made by hand
  expect(find(releases, [run('v1.2.0', { event: 'push', head_branch: 'v1.2.0' })])).toBe('v1.2.0');
  expect(find([], [run('v1.2.0')])).toBeNull();
});

test('a past Release run must use the current name in the API after the transfer', () => {
  const tag = 'v1.2.0';
  const transferred = 'stp-platform/stp-games';
  const repo = { full_name: transferred };
  expect(find([release(tag)], [run(tag, { repository: repo, head_repository: repo })], { name: transferred })).toBe(tag);
  expect(find([release(tag)], [run(tag)], { name: transferred })).toBeNull();
});

test('the date decides, never the number or the order of the list: 0.2.1 came after 0.24.5', () => {
  const old = release('v0.24.5', { published_at: '2026-12-23T17:38:16Z' });
  const last = release('v0.2.1', { published_at: '2026-12-23T18:05:00Z' });
  for (const releases of [[old, last], [last, old]]) expect(find(releases, [run('v0.24.5'), run('v0.2.1')])).toBe('v0.2.1');
});

test('every page of the list is read', () => {
  const list = Array.from({ length: 250 }, (_, i) => i);
  const page = (items: number[]) => (n: number) => items.slice((n - 1) * 100, n * 100);
  expect(everyPage(page(list))).toEqual(list);
  expect(everyPage(page(list.slice(0, 200)))).toHaveLength(200);
  expect(everyPage(page([]))).toEqual([]);
  expect(() => everyPage(() => ({ message: 'Not Found' }) as never)).toThrow('Not a list');
});

test.each<[string, Partial<Release>, Partial<Run>, Partial<Repository>]>([
  ['a draft', { draft: true }, {}, {}],
  ['a version without a date', { published_at: null }, {}, {}],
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
