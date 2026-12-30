import { readFileSync } from 'node:fs';

export const repository = 'rhanka/stp-games';
export const releaseWorkflow = '.github/workflows/release.yml';
export const productionUrl = 'https://games.sent-tech.ca/';
const deploymentApps = new Map([['games-production', 'stp-games'], ['games-preprod', 'stp-games-preprod']]);
const versionPattern = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const gameStoragePath = /^src\/games\/([^/]+)\/(?:store|memory|progress|saved)\.ts$/;
const protectedPaths = new Set([
  'src/core/bridgeProgress.ts',
  'src/core/profileSpaces.ts',
  'src/core/sandProgress.ts',
  'src/core/storage.ts',
  'src/games/bonne-nuit-la-maison/index.ts',
  'src/gl3d/fluidMeter.ts',
  'src/gl3d/quality.ts',
  'src/grids/game.ts',
  'src/grids/progress.ts',
  'src/opinions/draft.ts',
  'src/pwa/library.ts',
  'src/pwa/sw.js',
  'src/pwa/update.ts',
  'src/shell/account/storage.ts',
  'src/shell/catalogue/place.ts',
  'src/shell/catalogue/preferences.ts',
  'src/shell/image.ts',
  'src/shell/keptAge.ts',
  'src/shell/language.ts',
  'src/shell/learning/minutes.ts',
  'src/shell/learning/store.ts',
  'src/shell/limits/limits.ts',
  'src/shell/ratings/store.ts',
  'src/shell/results/store.ts',
  'src/shell/saved.ts',
  'src/shell/savedProgress.ts',
  'src/shell/sound/settings.ts',
  'src/shell/viewStore.ts',
  'src/tiles/game.ts',
  'src/tiles/store.ts',
  'src/voice/preferences.ts',
  'src/voice/voice.ts',
]);

export function isProtectedSavedData(file) {
  return protectedPaths.has(file) || gameStoragePath.test(file);
}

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

export function requireAgreement(target, current, changed, agreements, olderGames) {
  const files = [...new Set(changed.filter((file) => {
    if (!isProtectedSavedData(file)) return false;
    const game = /^src\/games\/([^/]+)\//.exec(file)?.[1];
    return !olderGames || !game || olderGames.has(game);
  }))].sort();
  if (!files.length) return null;
  const exact = agreements.filter((entry) => entry.version === target && entry.comparedWith === current);
  const matching = exact.length ? exact : agreements.filter((entry) =>
    entry.back === true && entry.version === current && entry.comparedWith === target);
  const [entry] = matching;
  const message = `A reviewed agreement for ${target} compared with ${current}`;
  if (matching.length !== 1 || typeof entry.who !== 'string' || !entry.who.trim() ||
      typeof entry.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(entry.date) ||
      !Number.isFinite(Date.parse(entry.date)) || new Date(entry.date).toISOString().slice(0, 10) !== entry.date ||
      !Array.isArray(entry.files)) {
    throw new Error(`${message} must name these files: ${files.join(', ')}`);
  }
  if (JSON.stringify([...entry.files].sort()) !== JSON.stringify(files)) {
    const missing = files.filter((file) => !entry.files.includes(file));
    const reason = missing.length ? `is missing: ${missing.join(', ')}` : `must name exactly: ${files.join(', ')}`;
    throw new Error(`${message} ${reason}`);
  }
  return entry;
}

export function loadPolicy(name) {
  return JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8'));
}

export function trialsFor(version, policy = loadPolicy('trials')) {
  const trials = policy[versionOf(version)];
  if (!Array.isArray(trials)) throw new Error(`v${version} needs an entry in scripts/deploy/trials.json (use [] for no extra trials)`);
  if (version === '0.2.183' && !trials.some((entry) => entry.trial === 'spaces-back' && entry.baseline === '0.2.182')) {
    throw new Error('v0.2.183 requires the spaces-back trial against v0.2.182');
  }
  if (version === '0.2.186' && !trials.some((entry) => entry.trial === 'cars-back' && entry.baseline === '0.2.185')) {
    throw new Error('v0.2.186 requires the cars-back trial against v0.2.185');
  }
  return trials;
}

export function publicationUrl(value) {
  if (!/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\/?$/.test(value ?? '')) {
    throw new Error('Set SPA_SITE_URL to the HTTPS origin of the deployment site');
  }
  const url = new URL(value);
  if (!url.hostname.includes('.') || url.hostname.includes('..')) throw new Error('SPA_SITE_URL needs a public DNS name');
  return url;
}

export function registeredSite(sites, environment) {
  const app = deploymentApps.get(environment);
  if (!app) throw new Error('Unknown deployment environment');
  const site = sites.find((entry) => entry.app === app);
  if (!site) throw new Error(`The publisher registry has no entry for ${app}`);
  return site;
}

export function checkPublicationSite(environment, address, folder, site) {
  if (!address || !folder) throw new Error(`Configure SPA_SITE_URL and SPA_SITE_FOLDER in the GitHub environment ${environment}`);
  const url = publicationUrl(address);
  if (url.hostname !== site.host || folder !== site.folder) {
    throw new Error(`${environment} must use the registered host ${site.host} and folder ${site.folder}`);
  }
  return url.href;
}
