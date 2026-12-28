import { readFileSync } from 'node:fs';

export const repository = 'rhanka/stp-games';
export const releaseWorkflow = '.github/workflows/release.yml';
export const productionUrl = 'https://games.sent-tech.ca/';
const versionPattern = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const protectedPath = /^src\/(?:pwa\/sw\.js|.*\/(?:saved|preferences)\.ts|shell\/results\/store\.ts)$/;

export function versionOf(value) {
  if (typeof value !== 'string' || !versionPattern.test(value)) throw new Error('Expected a version such as 0.2.176');
  return value;
}

export function deploymentDirection(candidate, online) {
  const wanted = versionOf(candidate).split('.').map(Number);
  const live = versionOf(online).split('.').map(Number);
  const difference = wanted.map((part, i) => part - live[i]).find((part) => part !== 0) ?? 0;
  return difference < 0 ? 'return' : difference > 0 ? 'update' : 'same';
}

export function selectVersions(event, input, releaseVersion, online) {
  const current = versionOf(online);
  if (!['workflow_run', 'workflow_dispatch'].includes(event)) throw new Error('Unsupported deployment event');
  const target = versionOf(event === 'workflow_run' ? releaseVersion : input);
  const direction = deploymentDirection(target, current);
  if (event === 'workflow_run' && direction === 'return') {
    throw new Error(`Automatic deployment of ${target} would go back from ${current}. Dispatch it manually.`);
  }
  return { current, target, direction };
}

export function buildCommit(html) {
  const versions = [...html.matchAll(/<meta name="version" content="([a-f0-9]{7,40}) \d+">/g)];
  if (versions.length !== 1) throw new Error('The site did not identify one build commit in its home page');
  return versions[0][1];
}

export function requireAgreement(target, current, changed, agreements) {
  const files = [...new Set(changed.filter((file) => protectedPath.test(file)))].sort();
  if (!files.length) return null;
  const matching = agreements.filter((entry) => entry.version === target && entry.comparedWith === current);
  const [entry] = matching;
  if (matching.length !== 1 || typeof entry.who !== 'string' || !entry.who.trim() ||
      typeof entry.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(entry.date) ||
      !Number.isFinite(Date.parse(entry.date)) || new Date(entry.date).toISOString().slice(0, 10) !== entry.date ||
      !Array.isArray(entry.files) || JSON.stringify([...entry.files].sort()) !== JSON.stringify(files)) {
    throw new Error(`A reviewed agreement for ${target} compared with ${current} must name these files: ${files.join(', ')}`);
  }
  return entry;
}

export function loadPolicy(name) {
  return JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8'));
}

export function publicationUrl(value) {
  if (!/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\/?$/.test(value ?? '')) {
    throw new Error('Set SPA_SITE_URL to the HTTPS origin of the deployment site');
  }
  const url = new URL(value);
  if (!url.hostname.includes('.') || url.hostname.includes('..')) throw new Error('SPA_SITE_URL needs a public DNS name');
  return url;
}

export function publicationSite(environment, address, folder, site, identity) {
  if (!['games-preprod', 'games-production'].includes(environment)) throw new Error('Unknown deployment environment');
  if (!address || !folder) throw new Error(`Configure SPA_SITE_URL and SPA_SITE_FOLDER in the GitHub environment ${environment}`);
  const url = publicationUrl(address);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(folder)) throw new Error('SPA_SITE_FOLDER must be a plain folder name');
  if (environment === 'games-production') {
    if (url.href !== productionUrl || url.hostname !== site.host || folder !== site.folder) {
      throw new Error('games-production must use the pinned production host and folder');
    }
    return { ...site, workflowIdentity: identity };
  }
  if (url.href === productionUrl || url.hostname === site.host || folder === site.folder) {
    throw new Error('games-preprod must have its own host and folder');
  }
  return { ...site, app: 'stp-games-preprod', host: url.hostname, folder, workflowIdentity: identity };
}
