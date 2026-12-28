import { join } from 'node:path';
import { buildCommit, productionUrl, publicationSite, publicationUrl } from './decision.mjs';
import { cosignBin, github, loadPublisher, manifestFor, publicFile, readJson, sha256, toolsDir } from './releases.mjs';

const settings = ['SPA_S3_ENDPOINT', 'SPA_S3_REGION', 'SPA_S3_BUCKET', 'SPA_S3_ACCESS_KEY_ID', 'SPA_S3_SECRET_ACCESS_KEY'];

export async function verifyLive(base, manifest) {
  const mismatches = [];
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < manifest.files.length) {
      const file = manifest.files[next++];
      try {
        const path = file.path === 'index.html' ? '' : file.path;
        const bytes = await publicFile(base, path);
        if (bytes.length !== file.size || sha256(bytes) !== file.sha256) mismatches.push(`${file.path}: different bytes`);
      } catch (error) {
        mismatches.push(`${file.path}: ${error.message}`);
      }
    }
  }));
  console.log(`${manifest.files.length - mismatches.length}/${manifest.files.length} files agree with v${manifest.version} at ${base}`);
  if (mismatches.length) throw new Error(mismatches.slice(0, 8).sort().join('\n'));
}

async function onlineReport(base, known) {
  try {
    const bytes = await publicFile(base, '');
    const build = buildCommit(bytes.toString('utf8'));
    const hash = sha256(bytes);
    const release = known.find(({ files }) => files.some((file) => file.path === 'index.html' && file.sha256 === hash));
    console.error(release ? `The home page serves v${release.version}, build ${build}` :
      `The home page serves build ${build}, SHA-256 ${hash}, which differs from both checked releases`);
    if (release) await verifyLive(base, release);
  } catch (error) {
    console.error(`The public site could not be confirmed: ${error.message}`);
  }
}

async function reviewerProtection() {
  const name = 'games-production';
  let environment;
  try {
    environment = await github(`/environments/${name}`);
  } catch {
    throw new Error(`Configure ${name} with the owner as a required reviewer. GitHub could not read the environment.`);
  }
  if (!environment.protection_rules?.some((rule) => rule.type === 'required_reviewers' && rule.reviewers?.length > 0)) {
    throw new Error(`Configure ${name} with the owner as a required reviewer`);
  }
  console.log('GitHub reports a required reviewer for games-production');
}

async function publish(environment, output) {
  const { candidate, previous } = readJson(join(output, 'plan.json'));
  const publisher = await loadPublisher();
  const original = publisher.loadSites(join(toolsDir(), 'publisher/sites.json'))[0];
  const site = publicationSite(environment, process.env.SPA_SITE_URL, process.env.SPA_SITE_FOLDER, original, candidate.identity);
  const sites = publisher.validateSites({ sites: environment === 'games-preprod' ? [original, site] : [site] });
  const url = publicationUrl(process.env.SPA_SITE_URL).href;
  const missing = settings.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Configure ${environment}: missing ${missing.join(', ')}`);
  const targetManifest = manifestFor(output, candidate);
  const previousManifest = manifestFor(output, previous);
  async function verifyBeforeWrite() {
    if (url !== productionUrl) return;
    const expectedIndex = previousManifest.files.find(({ path }) => path === 'index.html').sha256;
    if (sha256(await publicFile(url, '')) !== expectedIndex) {
      throw new Error('Production changed since the checks. Dispatch a new deployment against what is online.');
    }
  }

  console.log(`Publishing v${candidate.version} (${candidate.digest}) to ${environment}`);
  try {
    const receipt = await publisher.publishApp({
      app: site.app, digest: candidate.digest, sites,
      releaseTag: `v${candidate.version}`, expectedManifestDigest: candidate.manifestDigest,
      cosignBin: cosignBin(), keepLockOnFailure: true,
      beforeWrite: verifyBeforeWrite, afterReadBack: () => verifyLive(url, targetManifest),
    });
    console.log(`v${receipt.version} verified at ${url} (${receipt.digest}, ${receipt.files.length} files)`);
  } catch (error) {
    console.error(`Publication stopped: ${error.message}`);
    await onlineReport(url, [targetManifest, previousManifest]);
    process.exitCode = 1;
  }
}

if (process.argv[1] === import.meta.filename) {
  const [, , command, output] = process.argv;
  try {
    if (command === 'reviewer-protection') await reviewerProtection();
    else if (output) await publish(command, output);
    else throw new Error('A deployment artifact directory is required');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
