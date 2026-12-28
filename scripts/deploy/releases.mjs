import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildCommit, productionUrl, registeredSite, releaseWorkflow, repository, versionOf } from './decision.mjs';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
export const toolsDir = () => resolve(process.env.DEPLOY_TOOLS || '.h2a/deploy-work/tools');
export const loadPublisher = () => import(pathToFileURL(join(toolsDir(), 'publisher/scripts/publish.mjs')));
export const loadPublisherSites = (publisher) => publisher.loadSites(join(toolsDir(), 'publisher/sites.json'));
export const cosignBin = () => join(toolsDir(), 'cosign');

const origin = `https://github.com/${repository}`;
const repoApi = `https://api.github.com/repos/${repository}`;
const hex = /^[a-f0-9]{64}$/;
const commitHash = /^[a-f0-9]{40}$/;

export async function github(path) {
  const headers = { accept: 'application/vnd.github+json' };
  if (process.env.GH_TOKEN) headers.authorization = `Bearer ${process.env.GH_TOKEN}`;
  const answer = await fetch(repoApi + path, { headers, redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!answer.ok) throw new Error(`GitHub ${path} returned HTTP ${answer.status}`);
  return answer.json();
}

export class PublicHttpError extends Error {
  constructor(path, status) {
    super(`${path} returned HTTP ${status}`);
    this.status = status;
  }
}

export async function publicFile(base, file, signal) {
  const url = new URL(file.split('/').map(encodeURIComponent).join('/'), base);
  const timeout = AbortSignal.timeout(20_000);
  const answer = await fetch(url, { redirect: 'error', cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!answer.ok) throw new PublicHttpError(url.pathname, answer.status);
  return Buffer.from(await answer.arrayBuffer());
}

export async function onlineRelease(site = productionUrl) {
  const index = await publicFile(site, '');
  const short = buildCommit(index.toString('utf8'));
  const { sha: commit } = await github(`/commits/${short}`);
  if (!commitHash.test(commit) || !commit.startsWith(short)) throw new Error('GitHub did not resolve the live build commit');
  const { content, encoding } = await github(`/contents/package.json?ref=${commit}`);
  if (encoding !== 'base64') throw new Error('GitHub did not return package.json for the live build');
  const { version } = JSON.parse(Buffer.from(content, 'base64'));
  return { version: versionOf(version), commit, index: sha256(index) };
}

function assetOf(release, name) {
  const matches = release.assets.filter((asset) => asset.name === name);
  const [asset] = matches;
  if (matches.length !== 1 || !asset.digest?.startsWith('sha256:') || !hex.test(asset.digest.slice(7))) {
    throw new Error(`The published release must give one SHA-256 for ${name}`);
  }
  return asset;
}

async function getAsset(asset, directory, source) {
  const path = join(directory, asset.name);
  let bytes;
  if (source) {
    bytes = readFileSync(join(source, asset.name));
  } else {
    const url = new URL(asset.browser_download_url);
    if (url.origin !== 'https://github.com' || !url.pathname.startsWith(`/${repository}/releases/download/`)) {
      throw new Error(`Unexpected GitHub download URL for ${asset.name}`);
    }
    const answer = await fetch(url, { signal: AbortSignal.timeout(90_000) });
    if (!answer.ok) throw new Error(`Download of ${asset.name} returned HTTP ${answer.status}`);
    bytes = Buffer.from(await answer.arrayBuffer());
  }
  if (`sha256:${sha256(bytes)}` !== asset.digest) throw new Error(`Published digest differs for ${asset.name}`);
  writeFileSync(path, bytes);
  return { path, bytes };
}

export function releaseProvenance(bundle, filename, digest, version, commit) {
  const payload = bundle?.dsseEnvelope?.payload;
  if (typeof payload !== 'string') return null;
  const statement = JSON.parse(Buffer.from(payload, 'base64'));
  const { buildDefinition: build, runDetails: run } = statement.predicate ?? {};
  const workflow = build?.externalParameters?.workflow;
  const ref = workflow?.ref;
  const identity = `${origin}/${releaseWorkflow}@${ref}`;
  const [invocation, id, attempt] = (run?.metadata?.invocationId ?? '')
    .match(/^https:\/\/github\.com\/rhanka\/stp-games\/actions\/runs\/([1-9]\d*)\/attempts\/([1-9]\d*)$/) ?? [];
  if (!invocation || !['refs/heads/main', `refs/tags/v${version}`].includes(ref) ||
      workflow.path !== releaseWorkflow || workflow.repository !== origin || run.builder?.id !== identity ||
      build.buildType !== 'https://actions.github.io/buildtypes/workflow/v1' ||
      build.internalParameters?.github?.runner_environment !== 'github-hosted' ||
      statement.predicateType !== 'https://slsa.dev/provenance/v1' ||
      !build.resolvedDependencies?.some((dep) => dep.uri === `git+${origin}@${ref}` && dep.digest?.gitCommit === commit) ||
      !statement.subject?.some((subject) => subject.name === filename && subject.digest?.sha256 === digest)) return null;
  return { identity, id, attempt };
}

export async function publishedProof(archive, manifest, commit, getRun, expectedRun) {
  const trusted = (run) => run.head_sha === commit && run.head_repository?.full_name === repository &&
    run.name === 'Release' && run.path?.split('@')[0] === releaseWorkflow;
  const attempts = new Map();
  function readAttempt(id, attempt) {
    const key = `${id}/${attempt ?? 'latest'}`;
    if (!attempts.has(key)) attempts.set(key, getRun(id, attempt));
    return attempts.get(key);
  }
  for (const proof of archive) {
    if (expectedRun && proof.id !== expectedRun) continue;
    const matches = manifest.filter((other) => other.id === proof.id && other.identity === proof.identity);
    if (!matches.length) continue;
    // A successful rerun can reuse an attestation from an earlier attempt.
    const first = Math.max(Number(proof.attempt), Math.min(...matches.map(({ attempt }) => Number(attempt))));
    const latest = await readAttempt(proof.id);
    if (!trusted(latest)) continue;
    if (latest.conclusion === 'success' && latest.run_attempt >= first) return proof;
    for (let attempt = latest.run_attempt - 1; attempt >= first; attempt--) {
      const run = await readAttempt(proof.id, attempt);
      if (trusted(run) && run.run_attempt === attempt && run.conclusion === 'success') return proof;
    }
  }
  return null;
}

async function verifyAttestations(assets, version, commit, directory, site, expectedRun) {
  const available = [];
  for (const { path, bytes } of assets) {
    const name = path.split('/').at(-1);
    const digest = sha256(bytes);
    const { attestations } = await github(`/attestations/sha256:${digest}`);
    const verified = [];
    for (const { bundle } of attestations) {
      const provenance = releaseProvenance(bundle, name, digest, version, commit);
      if (provenance?.identity !== site.workflowIdentity || (expectedRun && provenance.id !== expectedRun)) continue;
      const bundlePath = join(directory, `${name}.sigstore.json`);
      writeFileSync(bundlePath, JSON.stringify(bundle));
      try {
        execFileSync(cosignBin(), ['verify-blob-attestation', '--bundle', bundlePath, '--type', 'slsaprovenance1',
          '--certificate-identity', site.workflowIdentity, '--certificate-oidc-issuer', site.oidcIssuer, path], { stdio: 'pipe' });
      } catch (error) {
        console.error(`Attestation refused for ${name}: ${String(error.stderr || error.message).trim().split('\n').at(-1)}`);
        continue;
      }
      verified.push(provenance);
    }
    available.push(verified);
  }
  const [archive, manifest] = available;
  const proof = await publishedProof(archive, manifest, commit, (id, attempt) =>
    github(`/actions/runs/${id}${attempt ? `/attempts/${attempt}` : ''}`), expectedRun);
  if (proof) {
    console.log(`Signed archive and manifest verified for ${version} (Release run ${proof.id})`);
    return proof;
  }
  throw new Error(`No matching successful Release from ${site.workflowIdentity} attests both files for ${version}`);
}

async function verifyReviewedTree(commit) {
  const comparison = await github(`/compare/${commit}...main?per_page=1`);
  if (comparison.merge_base_commit?.sha !== commit) throw new Error(`${commit} is not on main`);
  const tree = git('rev-parse', `${commit}^{tree}`);
  const pulls = await github(`/commits/${commit}/pulls`);
  for (const pull of pulls) {
    if (!pull.merged_at || pull.base?.ref !== 'main' || pull.base?.repo?.full_name !== repository ||
        !commitHash.test(pull.head?.sha ?? '')) continue;
    const head = await github(`/commits/${pull.head.sha}`);
    if (head.commit.tree.sha === tree) {
      console.log(`Release tree matches merged pull request #${pull.number}`);
      return;
    }
  }
  throw new Error(`The tree of ${commit} does not match a pull request merged into main`);
}

export async function verifyRelease(version, output, { source, expectedRun } = {}) {
  versionOf(version);
  const directory = join(output, version);
  mkdirSync(directory, { recursive: true });
  const release = await github(`/releases/tags/v${version}`).catch((error) => {
    if (error.message.endsWith('returned HTTP 404')) throw new Error(`v${version} is not published`);
    throw error;
  });
  if (release.draft || !release.published_at || release.tag_name !== `v${version}`) throw new Error(`v${version} is not published`);
  const { sha: commit } = await github(`/commits/v${version}`);
  if (!commitHash.test(commit)) throw new Error(`Could not resolve v${version}`);
  const stem = `stp-games-${version}`;
  const archiveName = `${stem}.tar.gz`;
  const manifestName = `${stem}.manifest.json`;
  const archive = await getAsset(assetOf(release, archiveName), directory, source);
  const manifest = await getAsset(assetOf(release, manifestName), directory, source);
  const sums = await getAsset(assetOf(release, 'SHA256SUMS'), directory, source);
  const entries = new Map(sums.bytes.toString('utf8').trim().split('\n').map((line) => line.split(/\s+/).reverse()));
  if (entries.size !== 2 || entries.get(archiveName) !== sha256(archive.bytes) || entries.get(manifestName) !== sha256(manifest.bytes)) {
    throw new Error(`SHA256SUMS differs for v${version}`);
  }
  const publisher = await loadPublisher();
  const site = registeredSite(loadPublisherSites(publisher), 'games-production');
  const proof = await verifyAttestations([archive, manifest], version, commit, directory, site, expectedRun);
  await verifyReviewedTree(commit);
  const list = publisher.parseManifest(manifest.bytes);
  if (list.version !== version || list.commit !== commit) throw new Error(`Manifest does not identify v${version} at ${commit}`);
  const files = publisher.parseTarGzip(archive.bytes, site);
  publisher.checkManifestAgainstFiles(list, files);
  const unpacked = join(directory, 'site');
  mkdirSync(unpacked);
  for (const file of files) {
    const target = join(unpacked, file.path);
    mkdirSync(resolve(target, '..'), { recursive: true });
    writeFileSync(target, file.bytes);
  }
  const digest = sha256(archive.bytes);
  const manifestDigest = sha256(manifest.bytes);
  console.log(`v${version} ${digest}: ${files.length} files agree with the signed manifest`);
  return { version, commit, digest, manifestDigest, identity: proof.identity };
}

export function manifestFor(output, release) {
  const bytes = readFileSync(join(output, release.version, `stp-games-${release.version}.manifest.json`));
  if (sha256(bytes) !== release.manifestDigest) throw new Error(`Checked manifest digest changed for ${release.version}`);
  return JSON.parse(bytes);
}
