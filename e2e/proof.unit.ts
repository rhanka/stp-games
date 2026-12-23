import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { type Job, provedBy, type Run } from './proof';

const wanted = { commit: 'a'.repeat(40), repository: 'rhanka/stp-games', games: ['paires', 'petit-saut', 'serpent'] };
const green: Run = {
  id: 1, html_url: 'https://github.com/rhanka/stp-games/actions/runs/1', path: '.github/workflows/ci.yml', event: 'push', head_branch: 'main',
  head_sha: wanted.commit, conclusion: 'success', repository: { full_name: wanted.repository }, head_repository: { full_name: wanted.repository },
};
const job = (name: string, conclusion: string | null = 'success'): Job => ({ name, conclusion });
const full = [job('check'), job('plan'), job('play (1, petit-saut)'), job('play (2, serpent,paires)'), job('contact-sheet'), job('browser')];
const proof = (runs: Run[], jobs: Job[] = full) => provedBy(runs, () => jobs, wanted)?.id ?? null;

test('a green run of CI on main for the commit, with every game, is a proof', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch']) expect(proof([{ ...green, event }]), event).toBe(1);
});

test.each<[string, Partial<Run>]>([
  ['of another commit', { head_sha: 'b'.repeat(40) }],
  ['of another repository', { repository: { full_name: 'other/stp-games' } }],
  ['from a fork', { head_repository: { full_name: 'other/stp-games' } }],
  ['from a deleted fork', { head_repository: null }],
  ['of another workflow', { path: '.github/workflows/release.yml' }],
  ['of another branch', { head_branch: 'feature' }],
  ['of a pull request', { event: 'pull_request' }],
  ['that failed', { conclusion: 'failure' }],
  ['that was cancelled', { conclusion: 'cancelled' }],
  ['that is not over', { conclusion: null }],
])('a run %s proves nothing', (_, change) => {
  expect(proof([{ ...green, ...change }])).toBeNull();
});

test('a red run of the commit refuses the green one; a cancelled one or one that is not over does not', () => {
  for (const conclusion of ['failure', 'timed_out', 'startup_failure', 'action_required']) expect(proof([green, { ...green, id: 2, conclusion }]), conclusion).toBeNull();
  for (const conclusion of ['cancelled', null]) expect(proof([{ ...green, id: 2, conclusion }, green])).toBe(1);
  expect(proof([])).toBeNull();
});

test('a run that did not play every game proves nothing', () => {
  for (const missing of full.filter(({ name }) => /^(check|browser|play)/.test(name))) {
    expect(proof([green], full.filter((one) => one !== missing)), missing.name).toBeNull();
    expect(proof([green], full.map((one) => (one === missing ? job(one.name, 'skipped') : one))), missing.name).toBeNull();
  }
  // A name that GitHub would cut.
  expect(proof([green], full.map((one) => (one.name.includes('paires') ? job('play (2, serpent,pai...') : one)))).toBeNull();
  expect(provedBy([green], () => full, { ...wanted, games: [] })).toBeNull();
});

test('the names of the jobs of CI are the ones that are read', () => {
  expect(readFileSync(join(import.meta.dirname, '../.github/workflows/ci.yml'), 'utf8')).toContain('name: play (${{ matrix.shard }}, ${{ matrix.games }})\n');
});
