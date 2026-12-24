// The rules that the CI workflow must keep: main requires its two statuses `check` and `browser`.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ids } from './catalogue';
import { readUsers } from './graph';

const directory = join(import.meta.dirname, '../.github/workflows');
const ci = readFileSync(join(directory, 'ci.yml'), 'utf8');
const release = readFileSync(join(directory, 'release.yml'), 'utf8');
/** The text of each job, by id. */
const jobsOf = (workflow: string) =>
  new Map(workflow.slice(workflow.indexOf('\njobs:\n') + 7).split(/\n(?= {2}[\w-]+:\n)/).map((text) => [/^\s*([\w-]+):/.exec(text)![1], text]));
const jobs = jobsOf(ci);

test('the two required statuses have their exact names', () => {
  for (const id of ['check', 'browser']) expect(jobs.get(id), id).not.toMatch(/^ {4}(name|strategy):/m);
  expect([...jobs.keys()].at(-1)).toBe('browser');
});

test('the last job waits for all the browser jobs and always runs', () => {
  const others = [...jobs.keys()].filter((id) => !['check', 'browser'].includes(id));
  expect(others).toEqual(['proof', 'units', 'plan', 'play', 'contact-sheet']);
  expect(jobs.get('browser')).toContain(`needs: [${others.join(', ')}]\n`);
  expect(jobs.get('browser')).toContain('if: ${{ always() }}');
});

const tested = 'https://github.com/owner/name/actions/runs/12';
test.each<[proof: string, run: string | undefined, results: string[], passes: boolean]>([
  // A pull request, the daily run, a merge without a proof, and one whose proof has failed.
  ['skipped', undefined, ['success', 'success', 'success', 'success'], true],
  ['success', '', ['success', 'success', 'success', 'success'], true],
  ['failure', undefined, ['success', 'success', 'success', 'success'], true],
  ['skipped', undefined, ['success', 'success', 'failure', 'success'], false],
  ['skipped', undefined, ['success', 'success', 'cancelled', 'success'], false],
  ['skipped', undefined, ['success', 'success', 'skipped', 'success'], false],
  ['skipped', undefined, ['success', 'failure', 'skipped', 'skipped'], false],
  ['skipped', undefined, ['skipped', 'skipped', 'skipped', 'skipped'], false],
  ['success', '', ['skipped', 'skipped', 'skipped', 'skipped'], false],
  // The unit tests alone.
  ['skipped', undefined, ['failure', 'success', 'success', 'success'], false],
  ['skipped', undefined, ['skipped', 'success', 'success', 'success'], false],
  ['success', tested, ['failure', 'skipped', 'skipped', 'skipped'], false],
  // A merge whose pull request was played.
  ['success', tested, ['skipped', 'skipped', 'skipped', 'skipped'], true],
  ['failure', tested, ['skipped', 'skipped', 'skipped', 'skipped'], false],
  ['success', tested, ['success', 'success', 'failure', 'success'], false],
  ['success', tested, ['skipped', 'cancelled', 'skipped', 'skipped'], false],
])('the last job with proof %s (%s) and %j: %s', (proof, run, [units, plan, play, sheet], passes) => {
  const [, script] = /run: \|\n([\s\S]*?)\n {8}env:/.exec(jobs.get('browser')!)!;
  const directory = mkdtempSync(join(tmpdir(), 'stp-games-last-'));
  const summary = join(directory, 'summary');
  const needs = { proof: { result: proof, outputs: run === undefined ? {} : { run } }, units: { result: units, outputs: {} }, plan: { result: plan, outputs: {} }, play: { result: play, outputs: {} }, 'contact-sheet': { result: sheet, outputs: {} } };
  // As GitHub runs it, with the shell that the workflow asks for: the result of jq must not be lost in the pipe.
  const last = () => execFileSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], { env: { ...process.env, NEEDS: JSON.stringify(needs, null, 2), GITHUB_STEP_SUMMARY: summary }, stdio: 'pipe' });
  try {
    if (passes) expect(last).not.toThrow();
    else expect(last).toThrow();
    expect(readFileSync(summary, 'utf8').includes(tested)).toBe(passes && Boolean(run));
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test('after a merge, a proof takes the place of every job; a pull request and the daily run never look for one', () => {
  expect(ci).toContain('\ndefaults:\n  run:\n    shell: bash\n'); // with pipefail
  const proof = jobs.get('proof')!;
  expect(proof).toContain("    if: ${{ github.event_name == 'push' }}\n");
  expect(proof).toContain('fetch-depth: 0\n');
  expect(proof).toMatch(/- id: changed\n {8}run: node e2e\/plan\.ts\n {8}env:\n {10}BASE: HEAD\^1\n {10}STEPS: check\n {6}- id: proof\n {8}run: node e2e\/proof\.ts\n/);
  for (const line of ['COMMIT: @{{ github.sha }}', 'GAMES: @{{ steps.changed.outputs.games }}', 'SHORT: @{{ steps.changed.outputs.short }}', 'BASE: HEAD^1', 'SITE: unbuilt']) expect(proof).toContain(`          ${line.replace('@', '$')}\n`);
  for (const id of ['check', 'units', 'plan']) expect(jobs.get(id), id).toContain("    needs: proof\n    if: ${{ !cancelled() && needs.proof.outputs.run == '' }}\n");
  for (const id of ['play', 'contact-sheet']) expect(jobs.get(id), id).toContain("    if: ${{ !cancelled() && needs.plan.result == 'success' }}\n");
  // What the proof reads.
  for (const text of [proof, jobsOf(release).get('proof')!]) expect(text).toContain('    permissions:\n      contents: read\n      actions: read\n      pull-requests: read\n');
});

test('only a pull request is compared, and a run on main goes to its end', () => {
  for (const id of ['plan', 'units']) expect(jobs.get(id), id).toContain("BASE: ${{ github.event_name == 'pull_request' && 'HEAD^1' || '' }}\n");
  expect(jobs.get('units')).toContain('          TEST_GAMES: ${{ steps.units.outputs.games }}\n');
  expect(ci).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n");
});

test('the jobs `check` and `units` do together what `npm run check` does on a computer', () => {
  const { scripts } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'));
  expect(scripts.check).toBe('npm run types && npm run test && npm run build');
  for (const workflow of [jobs, jobsOf(release)]) {
    expect(workflow.get('check')).toMatch(/- run: npm ci\n {6}- run: npm run types\n {6}- run: npm run build\n/);
    const units = workflow.get('units')!;
    // The number of parts is the one of the matrix, so that none is forgotten.
    expect(units).toContain('    name: units (${{ matrix.part }} of ${{ strategy.job-total }})\n');
    expect(units).toContain('- run: npm run test -- --shard="$PART/$PARTS"\n        env:\n          PART: ${{ matrix.part }}\n          PARTS: ${{ strategy.job-total }}\n');
    const parts = /^ {8}part: \[(.*)\]$/m.exec(units)![1].split(', ').map(Number);
    expect(parts).toEqual(parts.map((_, i) => i + 1));
  }
});

test('a release is signed only after every part of its browser check, or a proof', () => {
  const parts = jobsOf(release);
  const proof = parts.get('proof')!;
  // What the proof must cover, the proof, then what is played here: the whole catalogue, without BASE or GAMES, on any doubt.
  expect(proof).toContain('- id: changed\n        run: node e2e/plan.ts\n        env:\n          BASE: ${{ steps.published.outputs.base }}\n          STEPS: check\n      - id: proof\n');
  expect(proof).toMatch(/- id: plan\n {8}if: \$\{\{ steps\.proof\.outputs\.run == '' \}\}\n {8}run: node e2e\/plan\.ts\n {8}env:\n {10}STEPS: check\n\n/);
  expect(proof).toContain('shards: ${{ steps.plan.outputs.shards }}\n');
  expect(parts.get('proof')).toContain('fetch-depth: 0\n'); // without the tags, every game
  for (const line of ['COMMIT: @{{ needs.build.outputs.commit }}', 'SITE: @{{ needs.build.outputs.site }}', 'GAMES: @{{ steps.changed.outputs.games }}', 'SHORT: @{{ steps.changed.outputs.short }}']) {
    expect(parts.get('proof')).toContain(line.replace('@', '$'));
  }
  expect(release).not.toContain('TEST_GAMES'); // the unit tests of every game
  expect(proof).toMatch(/- id: proof\n {8}run: node e2e\/proof\.ts\n {8}env:\n(?: {10}.*\n)*? {10}BASE: \$\{\{ steps\.published\.outputs\.base \}\}\n/);
  expect(parts.get('browser')).toContain('include: ${{ fromJSON(needs.proof.outputs.shards) }}');
  for (const id of ['archive', 'browser']) expect(parts.get(id), id).toContain('artifact-ids: ${{ needs.build.outputs.artifact }}');
  // A condition such as always() lets a job run after a failure: each one is written here.
  const conditions = [...parts].map(([id, text]) => [id, /^ {4}needs: (.*)$/m.exec(text)?.[1], /^ {4}if: (.*)$/m.exec(text)?.[1]]);
  expect(conditions.slice(1)).toEqual([
    ['proof', 'build', undefined],
    ['check', '[build, proof]', "${{ needs.proof.outputs.run == '' }}"],
    ['units', '[build, proof]', "${{ needs.proof.outputs.run == '' }}"],
    ['archive', 'build', undefined],
    ['browser', '[build, proof]', "${{ needs.proof.outputs.run == '' }}"],
    ['played', '[build, proof, check, units, archive, browser]', '${{ always() && !inputs.sign_again }}'],
    ['attest', '[build, played]', "${{ !cancelled() && needs.build.result == 'success' && needs.played.result == 'success' }}"],
    ['publish', '[build, proof, attest]', "${{ !cancelled() && needs.build.result == 'success' && needs.attest.result == 'success' }}"],
    ['sign-again', undefined, "github.repository == 'rhanka/stp-games' && github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.sign_again"],
  ]);
  // Either a release or a signature, never both. Always by hand and on main, as docs/RELEASE.md says: no tag starts it, and none is accepted.
  expect(conditions[0][2]).toBe("github.repository == 'rhanka/stp-games' && github.ref == 'refs/heads/main' && !inputs.sign_again");
  expect(/^on:\n((?: .*\n)+)/m.exec(release)![1]).toMatch(/^ {2}workflow_dispatch:\n(?: {4}.*\n)+$/);
  const verified = readFileSync(join(directory, '../../docs/RELEASE.md'), 'utf8');
  for (const text of [release, verified]) {
    expect(text.match(/release\\\.yml@\S*/g)!.map((end) => end.slice(13, -2))).toEqual(['refs/heads/main']);
    expect(text).not.toContain('tags/v[');
  }
  expect(release).not.toContain('continue-on-error');
});

const runs = 'https://github.com/rhanka/stp-games/actions/runs/';
test.each([
  // build, proof, its run, check, units, archive, browser
  ['success', 'success', '', 'success', 'success', 'success', 'success', true],
  ['success', 'success', `${runs}12`, 'skipped', 'skipped', 'success', 'skipped', true],
  ['success', 'success', '', 'skipped', 'skipped', 'success', 'skipped', false],
  ['success', 'success', undefined, 'skipped', 'skipped', 'success', 'skipped', false],
  ['success', 'success', '', 'success', 'success', 'success', 'failure', false],
  ['success', 'success', '', 'success', 'success', 'success', 'cancelled', false],
  ['success', 'success', '', 'failure', 'success', 'success', 'success', false],
  ['success', 'success', '', 'success', 'success', 'failure', 'success', false],
  ['success', 'success', `${runs}12`, 'skipped', 'skipped', 'failure', 'skipped', false],
  ['success', 'success', `${runs}12`, 'skipped', 'skipped', 'skipped', 'skipped', false],
  ['success', 'success', `${runs}12`, 'skipped', 'skipped', 'success', 'failure', false],
  ['success', 'success', `${runs}12`, 'failure', 'skipped', 'success', 'skipped', false],
  ['success', 'success', 'https://github.com/other/stp-games/actions/runs/12', 'skipped', 'skipped', 'success', 'skipped', false],
  ['success', 'success', `${runs}`, 'skipped', 'skipped', 'success', 'skipped', false],
  ['success', 'failure', '', 'skipped', 'skipped', 'success', 'skipped', false],
  ['success', 'failure', `${runs}12`, 'skipped', 'skipped', 'success', 'skipped', false],
  ['failure', 'skipped', undefined, 'skipped', 'skipped', 'skipped', 'skipped', false],
  ['success', 'success', '', 'success', 'failure', 'success', 'success', false],
  ['success', 'success', '', 'success', 'skipped', 'success', 'success', false],
  ['success', 'success', `${runs}12`, 'skipped', 'failure', 'success', 'skipped', false],
])('a release with build %s, proof %s (%s), check %s, units %s, archive %s, browser %s: %s', (build, proof, run, check, units, archive, browser, passes) => {
  const [, script] = /run: \|\n([\s\S]*?)\n {8}env:/.exec(jobsOf(release).get('played')!)!;
  const results = Object.entries({ build, proof, check, units, archive, browser }).map(([id, result]) => [id, { result, outputs: id === 'proof' && run !== undefined ? { run } : {} }]);
  const gate = () => execFileSync('bash', ['-e', '-c', script], { env: { ...process.env, NEEDS: JSON.stringify(Object.fromEntries(results), null, 2), RUNS: runs }, stdio: 'pipe' });
  if (passes) expect(gate).not.toThrow();
  else expect(gate).toThrow();
});

test('the lines for the host come first in the notes, as data; without them, no release', () => {
  const parts = jobsOf(release);
  expect(parts.get('build')).toMatch(/- id: notes\n {8}run: node scripts\/notes\.mjs\n {8}env:\n.*\n {6}- run: npm ci\n/);
  const [, script] = /run: \|\n([\s\S]*)$/.exec(parts.get('publish')!)!;
  const directory = mkdtempSync(join(tmpdir(), 'stp-games-publish-'));
  try {
    const bin = join(directory, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), '#!/bin/bash\nprintf "%s\\n" "$@" > called\n');
    chmodSync(join(bin, 'gh'), 0o755);
    const publish = (NOTES: string, more: Record<string, string> = {}) => execFileSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
      cwd: directory, stdio: 'pipe',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, NOTES, VERSION: '1.2.3', COMMIT: 'abc', PLAYED: 'the-run', GAMES: 'briques,serpent', SHORT: '', SINCE: 'v1.2.2', PROOF: 'the-run', GITHUB_REPOSITORY: 'owner/name', ...more },
    });
    for (const missing of ['', 'null', 'not JSON']) expect(() => publish(missing), missing).toThrow();
    expect(existsSync(join(directory, 'called'))).toBe(false);

    const lines = 'A game: $(touch hacked) `touch hacked` "; touch hacked; "\n--draft \\n %s $HOME\n\'EOF\' é';
    publish(JSON.stringify(lines));
    expect(readFileSync(join(directory, 'notes.md'), 'utf8'))
      .toBe(`${lines}\n\nHow to verify this version: https://github.com/owner/name/blob/abc/docs/RELEASE.md\n\nGames played in a browser by the-run: briques, serpent. The others have not changed since v1.2.2.\n`);
    const args = readFileSync(join(directory, 'called'), 'utf8');
    // By date: the numbers went back.
    expect(args).toContain('--notes-file\nnotes.md\n--latest\n--generate-notes\n--notes-start-tag\nv1.2.2\n');
    expect(args).not.toContain('hacked');
    expect(existsSync(join(directory, 'hacked'))).toBe(false);

    publish('"a"', { SHORT: 'dames,echecs' });
    expect(readFileSync(join(directory, 'notes.md'), 'utf8')).toContain('briques, serpent. By the short check: dames, echecs. The others');
    // Everything was played here, then no version to compare with.
    publish('"a"', { PROOF: '' });
    expect(readFileSync(join(directory, 'notes.md'), 'utf8')).toContain('by the-run: briques, serpent.\n');
    publish('"a"', { PROOF: '', SINCE: '' });
    expect(readFileSync(join(directory, 'called'), 'utf8')).toMatch(/--latest\n--generate-notes\n$/);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test('a version is signed again only from its own files, already signed for the commit of its tag, and nothing else changes', () => {
  const job = jobsOf(release).get('sign-again')!;
  expect(job).toContain('    permissions:\n      contents: read\n      id-token: write\n      attestations: write\n');
  expect(job).not.toMatch(/checkout|npm|node /); // no build, no code of the repository
  // The same signature as at the release, and the last step.
  const signature = /uses: (actions\/attest@.*\n {8}with:\n {10}subject-path: \|\n(?: {12}.*\n)+)/;
  expect(signature.exec(job)![1]).toBe(signature.exec(jobsOf(release).get('attest')!)![1]);
  expect(job.match(/^ {6}- /gm)).toHaveLength(2);
  // What tells it from a release: see e2e/published.ts.
  expect(jobsOf(release).get('build')).toContain('      - run: node scripts/release.mjs\n        env:\n          ALONE: ${{ inputs.alone }}\n');
  expect(release).toMatch(/ {6}alone:\n {8}description: .*\n {8}type: boolean\n {8}default: false\n/);
  expect(release).toContain("\nrun-name: ${{ inputs.sign_again && format('Sign {0} again', inputs.sign_again) || 'Release' }}\n");

  const [, script] = /run: \|\n([\s\S]*?)\n {6}#/.exec(job)!;
  const directory = mkdtempSync(join(tmpdir(), 'stp-games-again-'));
  const commit = 'c'.repeat(40);
  const manifest = 'stp-games-1.2.3.manifest.json';
  const archive = 'stp-games-1.2.3.tar.gz';
  // By date, never by number: 1.0.9 came last, at the same second as 1.2.4, and 9.9.9 before 1.2.3.
  const LIST = '2026-12-24T10:00:00Z v1.0.9\n2026-12-24T10:00:00Z v1.2.4\n2026-12-24T09:00:00Z v1.2.3\n2026-12-23T09:00:00Z v9.9.9\n';
  try {
    const bin = join(directory, 'bin');
    mkdirSync(bin);
    // It writes each call down, gives the files of `published`, and refuses the signature of the file named by REFUSED.
    writeFileSync(join(bin, 'gh'), `#!/bin/bash
printf '%s\\n' "$*" >> "$HERE/called"
case "$1 $2" in
  'api --paginate') cat "$HERE/releases" ;;
  api*) [[ -z $NO_TAG ]] && echo "$TAGGED" ;;
  'release download') if [[ $* == *--pattern* ]]; then mkdir -p later && cp "$HERE/lists/$7" later/; else cp -r "$HERE/published" release; fi ;;
  'attestation verify') [[ $3 != "$REFUSED" ]] ;;
  *) exit 1 ;;
esac
`);
    chmodSync(join(bin, 'gh'), 0o755);
    const again = (more: Record<string, string> = {}, change: (published: string) => void = () => {}, others: Record<string, string> = {}, releases = LIST) => {
      for (const old of ['called', 'published', 'release', 'later', 'lists']) rmSync(join(directory, old), { recursive: true, force: true });
      const published = join(directory, 'published');
      mkdirSync(published);
      writeFileSync(join(published, manifest), 'the list');
      writeFileSync(join(published, archive), 'the archive');
      writeFileSync(join(published, 'SHA256SUMS'), execFileSync('sha256sum', [manifest, archive], { cwd: published }));
      change(published);
      const lists = join(directory, 'lists');
      mkdirSync(lists);
      for (const [version, text] of Object.entries({ '1.2.4': '{"version":"1.2.4"}', '1.0.9': '{"version":"1.0.9"}', ...others })) {
        if (text) writeFileSync(join(lists, `stp-games-${version}.manifest.json`), text);
      }
      writeFileSync(join(directory, 'releases'), releases);
      execFileSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
        cwd: directory, stdio: 'pipe',
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HERE: directory, VERSION: '1.2.3', ALONE: 'false', TAGGED: commit, NO_TAG: '', REFUSED: '', GITHUB_REPOSITORY: 'owner/name', ...more },
      });
    };
    expect(again).not.toThrow();
    const calls = readFileSync(join(directory, 'called'), 'utf8').trim().split('\n');
    const proves = (version: string, file: string) => [`api repos/owner/name/commits/tags/v${version} --jq .sha`, `attestation verify ${file} --repo owner/name --source-digest ${commit} --deny-self-hosted-runners `
      + `--cert-identity-regex ^https://github\\.com/owner/name/\\.github/workflows/release\\.yml@refs/heads/main$`];
    const reads = (version: string) => [`release download v${version} --repo owner/name --pattern stp-games-${version}.manifest.json --dir later`, ...proves(version, `later/stp-games-${version}.manifest.json`)];
    expect(calls).toEqual([
      'release download v1.2.3 --repo owner/name --dir release', ...proves('1.2.3', manifest), ...proves('1.2.3', archive),
      'api --paginate repos/owner/name/releases?per_page=100 --jq .[] | "\\(.published_at) \\(.tag_name)"', ...reads('1.0.9'), ...reads('1.2.4'),
    ]);

    for (const VERSION of ['', ' ', 'v1.2.3', '1.2', '1.2.3\n4.5.6', '1.2.3 --clobber', '../1.2.3', '$(touch hacked)']) expect(() => again({ VERSION }), VERSION).toThrow();
    expect(existsSync(join(directory, 'called'))).toBe(false);
    expect(existsSync(join(directory, 'hacked'))).toBe(false);
    const refused: Record<string, string>[] = [{ NO_TAG: 'yes' }, { TAGGED: '' }, { TAGGED: 'null' }, { REFUSED: manifest }, { REFUSED: archive }];
    for (const more of refused) expect(() => again(more), JSON.stringify(more)).toThrow();
    const changes: Record<string, (published: string) => void> = {
      'a changed archive': (published) => writeFileSync(join(published, archive), 'another'),
      'a changed list': (published) => writeFileSync(join(published, manifest), 'another'),
      'a missing file': (published) => rmSync(join(published, manifest)),
      'one more file': (published) => writeFileSync(join(published, 'other.tar.gz'), 'another'),
      'sums without the archive': (published) => writeFileSync(join(published, 'SHA256SUMS'), execFileSync('sha256sum', [manifest], { cwd: published })),
      'no sums': (published) => writeFileSync(join(published, 'SHA256SUMS'), ''),
    };
    for (const [name, change] of Object.entries(changes)) expect(() => again({}, change), name).toThrow();

    // A later version that corrects a fault of security, or that cannot be read or proved.
    const none = () => {};
    for (const text of ['{"version":"1.2.4","alone":true}', '{"alone":false}', '{"alone":null}', '["alone"]', 'null', '', 'not JSON']) expect(() => again({}, none, { '1.2.4': text }), text).toThrow();
    expect(() => again({}, none, { '1.0.9': '{"alone":true}' }), 'the last one, with a lower number').toThrow();
    expect(() => again({ REFUSED: 'later/stp-games-1.2.4.manifest.json' }), 'a list that is not signed').toThrow();
    expect(() => again({ ALONE: 'true' }), 'both inputs').toThrow();
    for (const list of ['', LIST.replace('v1.2.3', 'v1.2.5'), LIST.replace('v1.2.4', 'nightly'), `null v1.3.0\n${LIST}`]) expect(() => again({}, none, {}, list), list).toThrow();
    // Nobody knows which one came first in the same second: it refuses too.
    expect(() => again({}, none, { '1.3.0': '{"alone":true}' }, `2026-12-24T09:00:00Z v1.3.0\n${LIST}`), 'the same second').toThrow();
    expect(() => again({}, none, { '1.3.0': '{}' }, `2026-12-24T09:00:00Z v1.3.0\n${LIST}`)).not.toThrow();
    // The version that corrects can be signed again itself, and one from before it does not count.
    expect(() => again({}, none, { '9.9.9': '{"alone":true}' })).not.toThrow();
    expect(() => again({}, (published) => {
      writeFileSync(join(published, manifest), '{"alone":true}');
      writeFileSync(join(published, 'SHA256SUMS'), execFileSync('sha256sum', [manifest, archive], { cwd: published }));
    })).not.toThrow();
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test('no workflow puts an expression inside a command', () => {
  for (const file of readdirSync(directory)) {
    const lines = readFileSync(join(directory, file), 'utf8').split('\n');
    // The steps of a job. The lines of a block are those further to the right than its key.
    const commands = lines.flatMap((line, i) => {
      const [, before] = /^( {6}- | {8})run: /.exec(line) ?? [];
      if (before === undefined) return [];
      const end = lines.findIndex((next, j) => j > i && next.trim() !== '' && /^ */.exec(next)![0].length <= before.length);
      return [lines.slice(i, end < 0 ? undefined : end).join('\n')];
    });
    expect(commands.length, file).toBeGreaterThan(0);
    for (const command of commands) expect(command, file).not.toContain('${{');
  }
});

test('a job of CI runs the parts that have something to play, and no other', () => {
  const play = jobs.get('play')!;
  for (const [name, value] of Object.entries({ GAMES: 'games', SHORT: 'short', ERGONOMICS: 'ergonomics', FILMS: 'films' })) expect(play).toContain(`E2E_${name}: \${{ matrix.${value} }}\n`);
  expect(play).toContain('- if: matrix.games || matrix.short\n        run: npm run e2e\n');
  expect(play).toContain('- if: (success() || failure()) && matrix.ergonomics\n        run: npm run ergonomics\n');
  expect(play).toContain('- if: (success() || failure()) && matrix.films\n        run: npm run visual\n');
});

test('every job that plays has its games, so its limit', () => {
  for (const workflow of [ci, release]) {
    for (const [id, text] of jobsOf(workflow)) if (text.includes('npm run e2e\n')) expect(text, id).toContain('E2E_GAMES: ${{ matrix.games }}');
  }
});

test('the short check of the archive has its tests, and the browser never waits for apt', () => {
  const { scripts } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'));
  expect(scripts['e2e:archive']).toContain('--grep @archive games.spec.ts');
  expect(readFileSync(join(import.meta.dirname, 'games.spec.ts'), 'utf8').match(/tag: '@archive'/g)).toHaveLength(2);
  expect(ci + release).not.toMatch(/playwright install|with-deps/);
});

test('what the workflows run to choose or to prove is known as such: a change of it plays every game', () => {
  const run = new Set([...(ci + release).matchAll(/node (e2e\/[\w/-]+\.ts)/g)].map(([, file]) => file));
  expect([...run].sort()).toEqual(expect.arrayContaining(['e2e/plan.ts', 'e2e/proof.ts', 'e2e/published.ts', 'e2e/units.ts']));
  const { choosing } = readUsers(ids);
  expect([...run].filter((file) => !choosing.has(file))).toEqual(['e2e/visual/make-sheet.ts']); // it only reports
});

test('no workflow names a game: a new one needs no edit', () => {
  for (const id of ids) expect(ci + release, id).not.toMatch(new RegExp(`\\b${id}\\b`));
});

test('actions are pinned by commit, and CI only reads', () => {
  for (const file of readdirSync(directory)) {
    for (const [line] of readFileSync(join(directory, file), 'utf8').matchAll(/uses: .*/g)) expect(line, file).toMatch(/@[0-9a-f]{40} # v/);
  }
  expect(ci).toContain('\npermissions:\n  contents: read\n');
  expect(ci).not.toMatch(/: write\b/);
});
