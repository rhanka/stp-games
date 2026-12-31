import { join } from 'node:path';
import { setTimeout as waitFor } from 'node:timers/promises';
import { buildCommit, checkPublicationSite, productionUrl, registeredSite } from './decision.mjs';
import { currentRepository } from './publisher/scripts/repository.mjs';
import {
  ExhaustedRequestFailure, PostSwitchFailure, PublicationLockError, PublicationReadMismatch,
  readForPublication, readInParallel, retryRequest,
} from './publisher/scripts/publish.mjs';
import { cosignBin, github, loadPublisher, loadPublisherSites, manifestFor, PublicHttpError, publicFile, readJson, sha256 } from './releases.mjs';

const settings = ['SPA_S3_ENDPOINT', 'SPA_S3_REGION', 'SPA_S3_BUCKET', 'SPA_S3_ACCESS_KEY_ID', 'SPA_S3_SECRET_ACCESS_KEY'];
const digestPattern = /^[a-f0-9]{64}$/;
const matches = (file, bytes) => bytes.length === file.size && sha256(bytes) === file.sha256;
const publicPath = (path) => path === 'index.html' ? '' : path;

export async function verifyLive(base, manifest, {
  read = publicFile, wait = waitFor, signal = AbortSignal.timeout(180_000), beforeRead,
} = {}) {
  const stop = new AbortController();
  const active = AbortSignal.any([signal, stop.signal]);
  try {
    await readInParallel(manifest.files, (file) => readForPublication('public GET', file.path, async (attemptSignal) => {
      const bytes = await read(base, publicPath(file.path), attemptSignal);
      if (!matches(file, bytes)) throw new PublicationReadMismatch('public GET', file.path, 'different bytes');
    }, { signal: active, wait, beforeRead }), active);
    console.log(`${manifest.files.length}/${manifest.files.length} files agree with v${manifest.version} at ${base}`);
  } finally {
    stop.abort();
  }
}

export function readHomeBeforeWrite(base, { preprod, read = publicFile } = {}) {
  return retryRequest('baseline GET', 'index.html', async (signal) => {
    try { return sha256(await read(base, '', signal)); } catch (error) {
      if (preprod && [404, 503].includes(error.status)) return null;
      throw error;
    }
  });
}

// Servers poll release.txt independently. Wait for the public home page to change to the expected bytes.
export async function waitForActivation(base, candidate, before, {
  read = publicFile, wait = waitFor, signal = AbortSignal.timeout(180_000), beforeRead,
} = {}) {
  const expected = candidate.files.find(({ path }) => path === 'index.html');
  await readForPublication('activation GET', 'index.html', async (attemptSignal) => {
    const hash = await read(base, '', attemptSignal).then(sha256);
    if (hash !== expected.sha256) {
      if (hash === before) throw new PublicationReadMismatch('activation GET', 'index.html', 'still serves the former home page');
      throw new PublicationReadMismatch('activation GET', 'index.html', 'different bytes');
    }
  }, {
    signal, wait, beforeRead, retryMs: 2000,
    shouldRetry: (error) => error instanceof ExhaustedRequestFailure ||
      (before === null && error.status === 404) || error instanceof PublicationReadMismatch,
  });
}

function pointerDigests(bytes) {
  const [current, former] = (bytes ?? '').toString().trim().split('\n');
  if (!digestPattern.test(current) || (former && !digestPattern.test(former))) {
    throw new Error('release.txt does not name valid release digests');
  }
  return [current, former || null];
}

export async function onlineReport(base, known, { pointer, read = publicFile, report = console.error, signal = AbortSignal.timeout(120_000) } = {}) {
  try {
    const [current, former] = pointerDigests(await pointer(signal));
    const identify = (digest) => {
      const release = known.find((item) => item.digest === digest);
      return release ? `v${release.version} (${digest})` : digest ?? 'none';
    };
    report(`release.txt names current ${identify(current)}, former ${identify(former)}`);
  } catch (error) {
    report(`release.txt could not be read: ${error.message}`);
  }

  const observed = new Map();
  try {
    const bytes = await retryRequest('public GET', 'index.html', (attemptSignal) => read(base, '', attemptSignal), { signal });
    observed.set('index.html', bytes);
    const build = buildCommit(bytes.toString('utf8'));
    const release = known.find(({ files }) => files.some((file) => file.path === 'index.html' && matches(file, bytes)));
    report(release ? `The home page serves v${release.version}, build ${build}` :
      `The home page serves build ${build}, SHA-256 ${sha256(bytes)}`);
  } catch (error) {
    report(`The home page could not be identified: ${error.message}`);
  }

  const paths = [...new Set(known.flatMap(({ files }) => files.map(({ path }) => path)))];
  await readInParallel(paths.filter((path) => !observed.has(path)), async (path) => {
    try {
      observed.set(path, await retryRequest('public GET', path, (attemptSignal) => read(base, publicPath(path), attemptSignal), { signal }));
    } catch (error) {
      if (error.status === 404) observed.set(path, null);
    }
  }, signal).catch((error) => { if (!signal.aborted) throw error; });
  for (const { files, version } of known) {
    const matched = files.filter((file) => observed.get(file.path) && matches(file, observed.get(file.path))).length;
    const unread = files.filter(({ path }) => !observed.has(path)).length;
    report(`${matched}/${files.length} files match v${version} (${unread} could not be read)`);
  }
}

export async function environmentProtection(get = github) {
  for (const name of ['games-preprod', 'games-production']) {
    const path = `/environments/${name}`;
    const environment = await get(path).catch((error) => {
      throw new Error(`Cannot check GitHub environment ${name}: ${error.message}`);
    });
    const policy = environment.deployment_branch_policy;
    if (!policy?.custom_branch_policies || policy.protected_branches) {
      throw new Error(`Restrict ${name} deployments to the main branch with a custom branch policy`);
    }
    const { branch_policies: rules, total_count: count } = await get(`${path}/deployment-branch-policies`);
    if (count !== 1 || rules?.length !== 1 || rules[0].type !== 'branch' || rules[0].name !== 'main') {
      throw new Error(`Restrict ${name} deployments to only the main branch`);
    }
    if (name === 'games-production' &&
        !environment.protection_rules?.some((rule) => rule.type === 'required_reviewers' && rule.reviewers?.length > 0)) {
      throw new Error('Configure games-production with the production approver as a required reviewer');
    }
    console.log(`GitHub reports a main-only branch policy for ${name}`);
  }
  console.log('GitHub reports a required reviewer for games-production');
}

export function publicBucket(address, fetchFn = fetch) {
  if (!address) throw new Error('Configure the repository variable SPA_PRODUCTION_PUBLIC_BUCKET_URL');
  const url = new URL(address);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('SPA_PRODUCTION_PUBLIC_BUCKET_URL must be an HTTPS bucket URL without credentials');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return {
    async get(key, { signal } = {}) {
      const object = new URL(key.split('/').map(encodeURIComponent).join('/'), url);
      const read = async (signal) => {
        const response = await fetchFn(object, { redirect: 'error', cache: 'no-store', signal });
        if (!response.ok) void response.body?.cancel().catch(() => {});
        if (response.status === 404) return null;
        if (!response.ok) throw new PublicHttpError(key, response.status);
        return Buffer.from(await response.arrayBuffer());
      };
      return signal ? read(signal) : retryRequest('Public production bucket GET', key, read);
    },
    async list() {
      throw new Error('The dry run requires the published GitHub release');
    },
  };
}

export async function checkProductionPointer(bucket, folder, { candidate, previous, direction }, now = Date.now(), report) {
  try {
    await checkPointer();
  } catch (error) {
    if (!report || error.status !== 403) throw error;
    report(`${error.message}. Release order unknown until checked with production credentials.`);
  }

  async function checkPointer() {
    const [online, former] = pointerDigests(await bucket.get(`${folder}/release.txt`));
    if (online !== previous.digest) {
      // The pointer was written, but the site still serves the entry on its second line.
      if (former === previous.digest && direction !== 'return') return;
      throw new Error('The production release.txt disagrees with the checked home page. Resolve the site state before deploying.');
    }
    if (direction !== 'return') return;
    if (former !== candidate.digest) throw new Error('A return must target the previously served release');
    const receipt = await bucket.get(`${folder}/releases/${online}/receipt.json`);
    // Cut after the site switched and before the receipt: the return stays open, as in the publisher.
    if (!receipt) return;
    const record = JSON.parse(receipt.toString('utf8'));
    const since = Date.parse(record.since ?? record.time);
    if (!record.ok || record.digest !== online || !Number.isFinite(since) || since > now) {
      throw new Error('Cannot confirm the start of the production return window from the current release receipt');
    }
    if (now >= since + 24 * 60 * 60 * 1000) {
      throw new Error('The publisher’s 24-hour return window has expired. Revert by pull request and publish a new version.');
    }
  }
}

async function publish(environment, output, dryRun = false) {
  const missing = dryRun ? [] : settings.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Configure ${environment}: missing ${missing.join(', ')}`);
  const plan = readJson(join(output, 'plan.json'));
  const { candidate, previous } = plan;
  const publisher = await loadPublisher();
  const sites = loadPublisherSites(publisher);
  const site = registeredSite(sites, environment);
  const address = dryRun ? productionUrl : process.env.SPA_SITE_URL;
  const folder = dryRun ? site.folder : process.env.SPA_SITE_FOLDER;
  const url = checkPublicationSite(environment, address, folder, site);
  if (!site.workflowIdentity.includes(candidate.identity)) throw new Error('Checked release signer differs from the registered site');
  const options = {
    app: site.app, digest: candidate.digest, sites: [site],
    releaseTag: `v${candidate.version}`, expectedManifestDigest: candidate.manifestDigest, cosignBin: cosignBin(),
    expectedIdentity: candidate.identity, expectedCommit: candidate.commit,
    fetchFn: (input, init) => fetch(input, { redirect: 'error', signal: AbortSignal.timeout(90_000), ...init }),
  };

  if (dryRun) {
    const s3 = publicBucket(process.env.SPA_PRODUCTION_PUBLIC_BUCKET_URL);
    const unknownOrder = new Set();
    let unknownAssets = 0;
    await checkProductionPointer(s3, folder, plan, Date.now(), (message) => unknownOrder.add(message));
    const receipt = await publisher.publishApp({
      ...options, dryRun: true, s3, servedDigest: previous.digest,
      env: { GITHUB_REPOSITORY: currentRepository(), SPA_GITHUB_READ_TOKEN: process.env.GH_TOKEN },
      onUnknownRead: (error, asset) => {
        if (asset) unknownAssets++;
        else unknownOrder.add(`${error.message}. Release order unknown until checked with production credentials.`);
      },
    });
    await checkProductionPointer(s3, folder, plan, Date.now(), (message) => unknownOrder.add(message));
    for (const message of unknownOrder) console.log(message);
    if (unknownAssets) console.log(`${unknownAssets} immutable asset reads returned HTTP 403. Their state is unknown until checked with production credentials.`);
    console.log(`Read-only production dry run finished for v${receipt.version} (${receipt.files.length} files)`);
    return;
  }

  const [targetManifest, previousManifest] = [candidate, previous].map((release) => ({
    ...manifestFor(output, release), digest: release.digest,
  }));
  const s3 = new publisher.S3({
    endpoint: process.env.SPA_S3_ENDPOINT, region: process.env.SPA_S3_REGION, bucket: process.env.SPA_S3_BUCKET,
    accessKey: process.env.SPA_S3_ACCESS_KEY_ID, secretKey: process.env.SPA_S3_SECRET_ACCESS_KEY,
  });
  let before;
  async function verifyBeforeWrite(storage) {
    before = await readHomeBeforeWrite(url, { preprod: environment === 'games-preprod' });
    if (environment !== 'games-production') return;
    const expectedIndex = previousManifest.files.find(({ path }) => path === 'index.html').sha256;
    if (before !== expectedIndex) {
      throw new Error('Production changed since the checks. Dispatch a new deployment against what is online.');
    }
    await checkProductionPointer(storage, folder, plan);
  }

  console.log(`Publishing v${candidate.version} (${candidate.digest}) to ${environment}`);
  try {
    const receipt = await publisher.publishApp({
      ...options, s3, keepLockOnFailure: true,
      // The checked home page can veto a publication. The pointer determines release order.
      servedDigest: environment === 'games-production' ? previous.digest : undefined,
      beforeWrite: verifyBeforeWrite,
      waitForActivation: (phase) => waitForActivation(url, targetManifest, before, phase),
      // The publisher has already hashed its public reads. Also check the root URL used by browsers.
      readBack: (_signal, phase) => verifyLive(url, targetManifest, phase),
    });
    console.log(`v${receipt.version} verified at ${url} (${receipt.digest}, ${receipt.files.length} files)`);
  } catch (error) {
    console.error(`Publication stopped: ${error.message}`);
    const path = `${folder}/release.txt`;
    if (!(error instanceof PublicationLockError)) {
      await onlineReport(url, [targetManifest, previousManifest], {
        signal: error instanceof PostSwitchFailure ? error.signal : undefined,
        pointer: (signal) => retryRequest('S3 GET', path, (active) => s3.get(path, { signal: active }), { signal }),
      });
    }
    process.exitCode = 1;
  }
}

if (process.argv[1] === import.meta.filename) {
  const [, , command, output] = process.argv;
  try {
    if (command === 'environment-protection') await environmentProtection();
    else if (command === 'production-dry-run' && output) await publish('games-production', output, true);
    else if (output) await publish(command, output);
    else throw new Error('A deployment artifact directory is required');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
