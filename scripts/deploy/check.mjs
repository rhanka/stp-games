import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { buildCommit, deploymentDirection, loadPolicy, productionUrl, requireAgreement, selectVersions, trialsFor, versionOf } from './decision.mjs';
import { currentRepository, releaseWorkflow } from './publisher/scripts/repository.mjs';
import { git, manifestFor, onlineRelease, publicFile, readJson, verifyRelease } from './releases.mjs';

export async function prepare(output, { event, input, run, site, cachedRelease } = {}) {
  mkdirSync(output, { recursive: true });
  if (!site || site === productionUrl) {
    await publicFile(productionUrl, '.release.json').catch((error) => {
      console.log(`Server release status unavailable (${error.message}). A home page match against the signed manifest can identify the live release. Server acceptance and the former release remain unverified.`);
    });
  }
  const online = await onlineRelease(site);
  const releaseVersion = run && JSON.parse(git('show', `${run.head_sha}:package.json`)).version;
  const { current, target, direction } = selectVersions(event, input, releaseVersion, online.version);
  console.log(`Production serves v${current} (${online.commit}). Requested v${target} (${direction}).`);
  if (direction !== 'update') console.log('This publication skips preproduction, which may serve a different version. Chromium will open the verified local archive.');
  const checked = new Map();
  async function verify(version, expectedRun) {
    if (!checked.has(version)) {
      checked.set(version, await verifyRelease(version, output, { expectedRun, source: cachedRelease?.(version) }));
    }
    return checked.get(version);
  }
  const candidate = await verify(target, run && String(run.id));
  if (run && candidate.commit !== run.head_sha) throw new Error('The requested release does not match the triggering commit');
  const previous = await verify(current);
  const index = manifestFor(output, previous).files.find((file) => file.path === 'index.html');
  if (previous.commit !== online.commit || index?.sha256 !== online.index) {
    throw new Error('The online home page does not match the signed release selected for comparison');
  }
  const trials = trialsFor(target);
  for (const { baseline } of trials) if (baseline) await verify(versionOf(baseline));
  const plan = { candidate, previous, direction, trials, releases: Object.fromEntries(checked) };
  writeFileSync(join(output, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
  return plan;
}

const cacheNames = (release) => git('show', `${release.commit}:src/pwa/pack.ts`)
  .split('\n').filter((line) => /^export const (cachePrefix|gamesCache|keptMark)\b/.test(line));

export function checkConditions(output, { candidate, previous }) {
  const changed = git('diff', '--name-only', '--no-renames', '-z', previous.commit, candidate.commit, '--', 'src').split('\0');
  const older = deploymentDirection(candidate.version, previous.version) === 'return' ? candidate : previous;
  const olderGames = new Set(git('ls-tree', '-d', '--name-only', `${older.commit}:src/games`).split('\n'));
  const agreement = requireAgreement(candidate.version, previous.version, changed, loadPolicy('agreements'), olderGames);
  if (agreement) console.log(`Agreement from ${agreement.who} on ${agreement.date}: ${agreement.files.join(', ')}`);
  else console.log('The service worker and protected saved-data files are unchanged');

  const before = cacheNames(previous);
  const after = cacheNames(candidate);
  if (before.length !== 3 || JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Cache names changed');
  const formerFiles = new Map(manifestFor(output, previous).files.map(({ path, sha256 }) => [path, sha256]));
  let identical = 0;
  for (const { path, sha256 } of manifestFor(output, candidate).files) {
    if (!path.startsWith('assets/') || !formerFiles.has(path)) continue;
    if (sha256 !== formerFiles.get(path)) throw new Error(`Immutable asset kept its name with different bytes: ${path}`);
    identical += 1;
  }
  console.log(`Cache names agree and ${identical} shared immutable assets are identical`);
}

const browserScript = (name) => new URL(`./browser/${name}.mjs`, import.meta.url);
const sitePath = (output, release) => resolve(output, release.version, 'site');
function play(name, ...args) {
  console.log(`\nChromium trial: ${name}`);
  execFileSync(process.execPath, [browserScript(name).pathname, ...args], { stdio: 'inherit', timeout: 480_000 });
}

export function checkTransition(output, { candidate, previous, direction }) {
  const current = sitePath(output, previous);
  const target = sitePath(output, candidate);
  if (direction === 'same') {
    if (previous.digest !== candidate.digest) throw new Error('One version has two archive digests');
    console.log('The requested archive is already online. Checking a fresh browser.');
    play('smoke', target);
    return;
  }
  if (direction === 'return') play('smoke', target);
  play('update', current, target);
  play('gates2', target, current);
}

export function checkTrials(output, { candidate, previous, trials, releases }) {
  const target = sitePath(output, candidate);
  const current = sitePath(output, previous);
  const hasPackLists = (release) => manifestFor(output, release).files
    .some(({ path }) => /^assets\/(packs|share|files)[^/]*\.json$/.test(path));
  if (candidate.version === '0.2.30' || (hasPackLists(candidate) && !hasPackLists(previous))) {
    play('shares', target, current);
  }
  console.log(`v${candidate.version}: ${trials.length} additional trials in the committed list`);
  for (const { trial, baseline, game } of trials) {
    if (trial === 'saves-old-tab' || trial === 'spaces-back' || trial === 'cars-back') {
      if (!releases[baseline]) throw new Error(`No verified baseline for ${trial}`);
      play(trial, sitePath(output, releases[baseline]), target);
    } else if (trial === 'new-game') {
      play(trial, target, game);
    } else if (['api-auth', 'bridges-next', 'sand-modes'].includes(trial)) {
      play(trial, target);
    } else {
      throw new Error(`Unknown committed trial: ${trial}`);
    }
  }
}

async function replay(output, target, current, archives) {
  if (process.env.GITHUB_ACTIONS) throw new Error('Local replay cannot run in GitHub Actions');
  const cachedRelease = (version) => join(archives, version);
  const index = execFileSync('tar', ['-xOzf', join(cachedRelease(versionOf(current)), `stp-games-${current}.tar.gz`), 'index.html']);
  buildCommit(index.toString('utf8'));
  const server = createServer((_request, response) => response.end(index));
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  let plan;
  try {
    plan = await prepare(output, { event: 'workflow_dispatch', input: target, cachedRelease,
      site: `http://127.0.0.1:${server.address().port}/` });
  } finally {
    server.close();
    server.closeAllConnections();
  }
  let failed = false;
  for (const check of [checkConditions, checkTransition, checkTrials]) {
    try {
      check(output, plan);
    } catch (error) {
      console.error(error.message);
      failed = true;
    }
  }
  if (failed) throw new Error('One or more replay checks failed');
}

if (process.argv[1] === import.meta.filename) {
  const [, , command, output, ...args] = process.argv;
  try {
    if (!output) throw new Error('A deployment artifact directory is required');
    if (command === 'prepare') {
      const event = process.env.GITHUB_EVENT_NAME;
      const run = event === 'workflow_run' ? readJson(process.env.GITHUB_EVENT_PATH).workflow_run : undefined;
      if (run && (run.conclusion !== 'success' || run.path.split('@')[0] !== releaseWorkflow ||
          run.repository?.full_name !== currentRepository() || run.head_repository?.full_name !== currentRepository() ||
          !/^[a-f0-9]{40}$/.test(run.head_sha) ||
          !['push', 'workflow_dispatch'].includes(run.event))) throw new Error('Untrusted Release run');
      await prepare(output, { event, run, input: process.env.REQUESTED_VERSION });
    } else if (command === 'replay') {
      await replay(output, ...args);
    } else {
      const plan = readJson(join(output, 'plan.json'));
      if (command === 'conditions') checkConditions(output, plan);
      else if (command === 'transition') checkTransition(output, plan);
      else if (command === 'trials') checkTrials(output, plan);
      else throw new Error('Unknown deployment check');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
