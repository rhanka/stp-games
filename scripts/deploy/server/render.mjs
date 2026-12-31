import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
import { currentRepository } from '../publisher/scripts/repository.mjs';
import { manifestFor, sha256 } from '../releases.mjs';
import { loadAll as loadYaml } from '../vendor/js-yaml.mjs';
import { label, nameOf, podSpec, resource } from './kube.mjs';
import site from './site.json' with { type: 'json' };
import { digestPattern, hash, requireRelease as need } from './verify.mjs';

export const tiers = ['preproduction', 'production'];
export const sourceVariable = 'GAMES_SERVER_SOURCE';
const paths = ['deploy/site/base', 'deploy/site/nginx', 'deploy/site/overlays',
  'scripts/deploy/publisher/release-check/archive.mjs', 'scripts/deploy/publisher/release-check/check.mjs',
  'scripts/deploy/publisher/release-check/kustomization.yaml', 'scripts/deploy/publisher/release-check/mime.types'];
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function limitsFromSource(text) {
  const mib = 1024 ** 2;
  const read = (name, unit) => {
    const match = new RegExp(name + ':\\s*(\\d+)\\s*(\\*\\s*MIB)?').exec(text);
    need(match, 'Cannot read the archive limits of the running server.');
    return Number(match[1]) * (unit && match[2] ? mib : 1);
  };
  return {
    maxArchiveBytes: read('maxArchiveBytes', true),
    maxTotalBytes: read('maxTotalBytes', true),
    maxFiles: read('maxFiles', false),
  };
}

export function validateBundle(objects, tier, revision) {
  const config = site[tier];
  const byKind = kind => objects.filter(o => o.kind === kind);
  const [deployment] = byKind('Deployment');
  const [service] = byKind('Service');
  const [ingress] = byKind('Ingress');
  const [policy] = byKind('NetworkPolicy');
  const maps = byKind('ConfigMap');
  const ns = config.namespace;
  const versions = {
    Deployment: 'apps/v1', ConfigMap: 'v1', Service: 'v1',
    Ingress: 'networking.k8s.io/v1', NetworkPolicy: 'networking.k8s.io/v1',
  };
  need(objects.length === 6 && maps.length === 2 && [deployment, service, ingress, policy].every(o => o &&
    nameOf(o) === site.deployment && equal(o.metadata.labels, { [label]: site.deployment })) &&
    objects.every(o => o.apiVersion === versions[o.kind] && o.metadata.namespace === ns && Object.keys(o.metadata).every(key =>
      ['name', 'namespace', 'labels', 'annotations'].includes(key)) && !('status' in o)) &&
    new Set(objects.map(resource)).size === 6, 'Unexpected resources or namespace in the server bundle.');
  const pod = podSpec(deployment);
  const [web, checker] = pod.containers;
  const selector = { [label]: site.deployment };
  need(equal(service.spec.selector, selector) && equal(deployment.spec.selector.matchLabels, selector) &&
    equal(deployment.spec.template.metadata.labels, selector) && equal(policy.spec.podSelector.matchLabels, selector) &&
    equal(ingress.spec.tls, [{ hosts: [config.host], secretName: config.tls }]) &&
    equal(ingress.spec.rules, [{ host: config.host, http: { paths: [
      { backend: { service: { name: site.deployment, port: { name: 'http' } } }, path: '/', pathType: 'Prefix' },
    ] } }]), 'Unexpected site route, service or workload selector.');
  const volume = name => pod.volumes.find(entry => entry.name === name);
  const mounts = container => container.volumeMounts.every(mount => volume(mount.name));
  const images = Object.fromEntries(pod.containers.map(c => [c.name, c.image]));
  need(pod.containers.length === 2 && equal(Object.keys(images), Object.keys(site.images)) &&
    Object.entries(images).every(([name, value]) => {
      const prefix = 'ghcr.io/' + site.images[name] + '@';
      return value.startsWith(prefix) && digestPattern.test(value.slice(prefix.length));
    }) &&
    deployment.spec.replicas === 1 && !deployment.spec.paused && equal(deployment.spec.strategy,
      { type: 'RollingUpdate', rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } }) &&
    pod.automountServiceAccountToken === false && pod.securityContext?.runAsNonRoot &&
    !pod.nodeName && !pod.nodeSelector && !pod.affinity && !pod.initContainers?.length &&
    !pod.hostNetwork && !pod.hostPID && !pod.hostIPC && !pod.serviceAccountName && !pod.imagePullSecrets &&
    pod.containers.every(c => c.securityContext?.readOnlyRootFilesystem &&
      c.securityContext.allowPrivilegeEscalation === false && !c.securityContext.privileged &&
      equal(c.securityContext.capabilities, { drop: ['ALL'] }) && mounts(c) && !c.envFrom &&
      c.resources?.limits?.cpu && c.resources?.limits?.memory) &&
    pod.volumes.length === 5 && pod.volumes.every(v => Object.keys(v).length === 2 && (v.emptyDir || v.configMap)) &&
    volume('site')?.emptyDir?.sizeLimit && volume('tmp')?.emptyDir?.sizeLimit &&
    volume('release-trust')?.configMap?.name === site.trust &&
    equal(maps.map(nameOf).sort(), ['nginx-conf', 'release-check'].map(name => volume(name)?.configMap?.name).sort()) &&
    nameOf(maps.find(m => m.data?.['site.inc'] === 'server_name ' + config.host + ';\n') ?? { metadata: {} }) === volume('nginx-conf').configMap.name &&
    equal(checker.args, ['/check/check.mjs', '/trust/trust.json', '/site', site.bucket + '/' + config.folder]) &&
    equal(web.readinessProbe.httpGet.httpHeaders, [{ name: 'Host', value: config.host }]) &&
    (revision === site.baseline ? !checker.env : checker.env?.some(entry => entry.name === sourceVariable && entry.value === revision)),
  'Unexpected server images, configuration mounts, storage or readiness.');
  return { deployment, maps, staticObjects: [service, ingress, policy], images };
}

export const canonical = value => JSON.stringify(value, function (_key, entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
  return Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]]));
});

export function serverBytes(objects, tier) {
  need(tiers.includes(tier), "Unknown server tier.");
  const normalized = structuredClone(objects).sort((a, b) => resource(a).localeCompare(resource(b)));
  const deployment = normalized.find(o => o.kind === 'Deployment');
  const [web, checker] = podSpec(deployment).containers;
  checker.args[3] = site.bucket + '/site';
  if (checker.env) {
    checker.env = checker.env.filter(entry => entry.name !== sourceVariable);
    if (!checker.env.length) delete checker.env;
  }
  web.readinessProbe.httpGet.httpHeaders[0].value = 'site';
  const ingress = normalized.find(o => o.kind === 'Ingress');
  ingress.spec.rules[0].host = 'site';
  ingress.spec.tls[0] = { hosts: ['site'], secretName: 'site' };
  const nginx = normalized.find(o => o.data?.['site.inc']);
  nginx.data['site.inc'] = 'server_name site;\n';
  nginx.metadata.name = 'nginx';
  podSpec(deployment).volumes.find(volume => volume.name === 'nginx-conf').configMap.name = 'nginx';
  for (const o of normalized) delete o.metadata.namespace;
  return canonical(normalized);
}

// The live legacy production server, as recorded by the platform team. This
// is deliberately looser than validateBundle: the render of the baseline
// commit is not what runs. Exact equality with the live objects is enforced
// where the objects are compared, never by shape alone here.
export function validateLegacy(objects, tier) {
  const config = site[tier];
  const byKind = kind => objects.filter(o => o.kind === kind);
  const [deployment] = byKind('Deployment');
  const [service] = byKind('Service');
  const [ingress] = byKind('Ingress');
  const [policy] = byKind('NetworkPolicy');
  const maps = byKind('ConfigMap');
  const versions = {
    Deployment: 'apps/v1', ConfigMap: 'v1', Service: 'v1',
    Ingress: 'networking.k8s.io/v1', NetworkPolicy: 'networking.k8s.io/v1',
  };
  // Two recorded models are accepted: the two-container server (its
  // nginx and release-check ConfigMaps) and the relay model rendered from
  // 48b9c9ec (one container, its nginx ConfigMap only). Exact equality
  // with the live objects is still enforced where they are compared.
  need((maps.length === 1 || maps.length === 2) && objects.length === maps.length + 4 &&
    [deployment, service, ingress, policy].every(o => o &&
    nameOf(o) === site.deployment && equal(o.metadata.labels, { [label]: site.deployment })) &&
    objects.every(o => o.apiVersion === versions[o.kind] && o.metadata.namespace === config.namespace) &&
    new Set(objects.map(resource)).size === objects.length, 'Unexpected resources in the expected legacy server.');
  const pod = podSpec(deployment);
  const volume = name => pod.volumes.find(entry => entry.name === name);
  const images = Object.fromEntries(pod.containers.map(c => [c.name, c.image]));
  const mountedMaps = ['nginx-conf', 'release-check']
    .filter(name => volume(name)?.configMap).map(name => volume(name).configMap.name);
  need(((pod.containers.length === 1 && equal(Object.keys(images), ['spa'])) ||
    (pod.containers.length === 2 && equal(Object.keys(images).sort(), ['release-check', 'spa']))) &&
    Object.values(images).every(image => /^ghcr\.io\/[^@]+@sha256:[a-f0-9]{64}$/.test(image)) &&
    deployment.spec.replicas >= 1 &&
    ['default', undefined].includes(pod.serviceAccountName) && !pod.imagePullSecrets?.length &&
    pod.volumes.every(v => Object.keys(v).length === 2 && (v.emptyDir || v.configMap)) &&
    pod.containers.every(c => !c.envFrom && !(c.env ?? []).some(entry => entry.valueFrom)) &&
    mountedMaps.length >= 1 && equal(maps.map(nameOf).sort(), [...mountedMaps].sort()),
  'Unexpected containers, images, volumes or mounts in the expected legacy server.');
  return { deployment, maps, staticObjects: [service, ingress, policy], images };
}

export function renderRevision(revision, work) {
  const root = mkdtempSync(join(work, 'render-'));
  try {
    const archive = execFileSync('git', ['archive', revision, '--', ...paths]);
    execFileSync('tar', ['-x', '-C', root], { input: archive });
    return Object.fromEntries(tiers.map(tier => {
      const yaml = execFileSync('kubectl', ['kustomize', join(root, 'deploy/site/overlays', tier)]);
      const objects = loadYaml(yaml.toString('utf8'));
      if (revision !== site.baseline) {
        const checker = podSpec(objects.find(o => o.kind === 'Deployment')).containers[1];
        checker.env = [...(checker.env ?? []), { name: sourceVariable, value: revision }];
      }
      validateBundle(objects, tier, revision);
      return [tier, objects];
    }));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export async function status(tier, request = fetch) {
  const result = await request('https://' + site[tier].host + '/.release.json', {
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
  });
  if ([404, 503].includes(result.status)) return null;
  need(result.ok, 'The site release status is unavailable.');
  const body = await result.json();
  need(!body.problem && !body.asked && /^[a-f0-9]{64}$/.test(body.digest) && /^\d+\.\d+\.\d+$/.test(body.version),
    'The site has no healthy, verified release.');
  return body;
}

export function validatePlan(plan) {
  need(['both', 'server', 'content'].includes(plan.scope), 'Select both, server or content.');
  const hashes = new Set();
  for (const tier of tiers) {
    const { from, revision, baseline, desired } = plan[tier];
    need([from, revision].every(r => /^[a-f0-9]{40}$/.test(r)), 'Invalid server revision.');
    validateBundle(baseline, tier, from);
    validateBundle(desired, tier, revision);
    hashes.add(hash(serverBytes(desired, tier)));
  }
  need(hashes.size === 1 && hashes.has(plan.server), 'Preproduction and production server bytes differ.');
}

async function prepare(output, work) {
  const { SERVER_SCOPE = 'both', SERVER_REVISION, GITHUB_SHA, GITHUB_STEP_SUMMARY } = process.env;
  const content = JSON.parse(readFileSync(join(output, 'plan.json')));
  need(SERVER_SCOPE !== 'server' || content.candidate.digest === content.previous.digest,
    'For a server-only release, select the content already served in production.');
  const checked = ref => {
    need(/^[a-f0-9]{40}$/.test(ref), 'Supply a full server commit SHA.');
    git('merge-base', '--is-ancestor', ref, GITHUB_SHA);
    git('merge-base', '--is-ancestor', site.baseline, ref);
    return ref;
  };
  const render = revision => {
    if (!cache.has(revision)) cache.set(revision, renderRevision(revision, work));
    return cache.get(revision);
  };
  const cache = new Map();
  const limitsCache = new Map();
  const limitsAt = revision => {
    if (!limitsCache.has(revision)) {
      limitsCache.set(revision, limitsFromSource(
        git('show', revision + ':scripts/deploy/publisher/release-check/check.mjs')));
    }
    return limitsCache.get(revision);
  };
  const plan = { scope: SERVER_SCOPE, direction: content.direction, content: content.candidate.digest, manifest: content.candidate.manifestDigest };
  const previousFiles = new Map(manifestFor(output, content.previous).files.map(file => [file.path, file.sha256]));
  const nextFiles = manifestFor(output, content.candidate).files;
  const added = nextFiles.filter(file => !previousFiles.has(file.path)).length;
  const updated = nextFiles.filter(file => previousFiles.has(file.path) && previousFiles.get(file.path) !== file.sha256).length;
  const removed = previousFiles.size - nextFiles.length + added;
  const lines = ['## Production approval', '', 'Scope: ' + plan.scope,
    '', 'Content: v' + content.previous.version + ' → v' + content.candidate.version + ' (`' + plan.content + '`)',
    '', 'Signed manifest: `' + plan.manifest + '`',
    '', added + ' files added, ' + updated + ' changed, ' + removed + ' removed.'];
  for (const tier of tiers) {
    const live = await status(tier);
    const from = checked(live?.server ?? site.baseline);
    const revision = checked(SERVER_SCOPE === 'content' ? from : SERVER_REVISION ||
      git('log', '-1', '--format=%H', GITHUB_SHA, '--', ...paths));
    const baseline = render(from)[tier];
    let desired = render(revision)[tier];
    // The stamp identifies the source. It must not trigger a rollout on its own.
    const same = serverBytes(baseline, tier) === serverBytes(desired, tier);
    if (same) desired = baseline;
    let pairedReturn = false;
    if (!same && SERVER_SCOPE === 'both' && SERVER_REVISION && content.direction === 'return' && live?.digest !== content.candidate.digest) {
      try {
        git('merge-base', '--is-ancestor', revision, from);
        pairedReturn = true;
      } catch (error) {
        if (error.status !== 1) throw error;
      }
    }
    // The verifier that will run at publication must be able to take both releases the pointer names.
    const runsRevision = SERVER_SCOPE === 'content' || same ? from : revision;
    const limits = limitsAt(runsRevision);
    for (const release of [content.candidate, content.previous]) {
      const archivePath = join(output, release.version, `stp-games-${release.version}.tar.gz`);
      need(existsSync(archivePath), 'The checked archive of v' + release.version + ' is missing.');
      const archiveBytes = statSync(archivePath).size;
      need(sha256(readFileSync(archivePath)) === release.digest, 'The checked archive digest changed for v' + release.version + '.');
      const files = manifestFor(output, release).files;
      const unpacked = files.reduce((total, file) => total + file.size, 0);
      need(archiveBytes <= limits.maxArchiveBytes && unpacked <= limits.maxTotalBytes &&
        files.length <= limits.maxFiles,
      `Release v${release.version} does not fit the verifier of ${runsRevision} ` +
      `(${archiveBytes} archive bytes, ${unpacked} unpacked, ${files.length} files).`);
    }
    plan[tier] = {
      from, revision: same ? from : revision, baseline, desired, pairedReturn,
      before: live?.digest ?? (tier === 'production' ? content.previous.digest : null), statusWasMissing: !live,
    };
    if (tier === 'production') {
      if (pairedReturn) lines.push('', 'The current pod stays online while the server and content return.');
      lines.push('', 'Server: `' + from + '` → `' + plan[tier].revision + '`' + (same ? ' (unchanged)' : ''));
      if (!same) {
        const changed = ['--', ...paths];
        const details = git('diff', '--stat', from, revision, ...changed);
        lines.push('', '```text', details, '```', '', `[Review server changes](https://github.com/${currentRepository()}/compare/${from}...${revision})`);
      }
    }
  }
  plan.server = hash(serverBytes(plan.production.desired, 'production'));
  validatePlan(plan);
  writeFileSync(join(output, 'server.json'), JSON.stringify(plan));
  writeFileSync(GITHUB_STEP_SUMMARY, lines.join('\n') + '\n', { flag: 'a' });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , output, work] = process.argv;
  mkdirSync(work, { recursive: true });
  await prepare(output, work);
}
