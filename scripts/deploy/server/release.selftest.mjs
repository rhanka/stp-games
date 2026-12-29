import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkApproval } from './approval.mjs';
import { connect, podSpec, resource } from './kube.mjs';
import { bootstrapPermissions, permissions } from './rbac.mjs';
import { cleanLegacy } from './record-legacy.mjs';
import { preprodGate, release, serverOnlyContentOnline } from './release.mjs';
import { limitsFromSource, renderRevision, serverBytes, sourceVariable, tiers, validateLegacy } from './render.mjs';
import site from './site.json' with { type: 'json' };
import { loadAll as loadYaml } from '../vendor/js-yaml.mjs';
import { hash, proveImages } from './verify.mjs';

const root = mkdtempSync(join(tmpdir(), 'games-server-test-'));
let baseline;
let announced;
const announcedRevision = execFileSync('git', ['rev-parse', 'HEAD~1'], { encoding: 'utf8' }).trim();
try {
  baseline = renderRevision(site.baseline, root);
  announced = renderRevision(announcedRevision, root);
} finally {
  rmSync(root, { recursive: true, force: true });
}
const revision = 'b'.repeat(40);
const one = '1'.repeat(64);
const two = '2'.repeat(64);
const desired = Object.fromEntries(tiers.map(tier => {
  const yaml = execFileSync('kubectl', ['kustomize', 'deploy/site/overlays/' + tier]);
  const objects = loadYaml(yaml.toString('utf8'));
  podSpec(objects.find(o => o.kind === 'Deployment')).containers[1].env.push({ name: sourceVariable, value: revision });
  return [tier, objects];
}));
const deployment = 'deployment/' + site.deployment;

function fixture(tier = 'preproduction', options = {}) {
  const ns = site[tier].namespace;
  const account = 'system:serviceaccount:' + ns + ':' + site.account;
  const server = 'https://cluster.example';
  const objects = new Map();
  const events = [];
  let generation = 0;
  let now = 0;
  let online = options.empty ? null : one;
  let state;
  const legacyObjects = options.legacy ? Object.fromEntries(tiers.map(name => {
    let objects = structuredClone(baseline[name]);
    const pod = podSpec(objects.find(o => o.kind === 'Deployment'));
    pod.containers[0].image = 'ghcr.io/rhanka/base/web@sha256:' + '4'.repeat(64);
    pod.containers[1].image = 'ghcr.io/rhanka/base/node@sha256:' + '5'.repeat(64);
    if (options.relayLegacy) {
      pod.containers = [pod.containers[0]];
      pod.containers[0].volumeMounts = pod.containers[0].volumeMounts
        .filter(mount => ['nginx-conf', 'tmp'].includes(mount.name));
      pod.volumes = pod.volumes.filter(volume => ['nginx-conf', 'tmp'].includes(volume.name));
      const nginxName = pod.volumes.find(volume => volume.name === 'nginx-conf').configMap.name;
      objects = objects.filter(object => object.kind !== 'ConfigMap' || object.metadata.name === nginxName);
    }
    if (options.legacySecret) pod.volumes[0] = { name: 'site', secret: { secretName: 'never' } };
    return [name, objects];
  })) : null;
  const from = legacyObjects ?? (options.returnServer ? desired : baseline);
  const to = options.returnServer ? baseline : desired;
  const targetRevision = options.returnServer ? site.baseline : revision;
  const originalRevision = options.returnServer ? revision : site.baseline;
  const candidate = options.scope === 'server' ? one : two;

  function onDisk(input) {
    const object = structuredClone(input);
    if (object.kind === 'Service') {
      Object.assign(object.spec, {
        clusterIP: '10.0.0.20', clusterIPs: ['10.0.0.20'], ipFamilies: ['IPv4'],
        ipFamilyPolicy: 'SingleStack', internalTrafficPolicy: 'Cluster', sessionAffinity: 'None', type: 'ClusterIP',
        ports: object.spec.ports.map(port => ({ protocol: 'TCP', ...port })),
      });
    }
    return object;
  }

  function set(input) {
    const key = resource(input);
    const current = objects.get(key);
    const object = onDisk(input);
    const version = String(++generation);
    Object.assign(object.metadata, { uid: current?.metadata.uid ?? key, resourceVersion: version, generation });
    if (key === deployment) {
      const source = podSpec(object).containers[1]?.env?.find(entry => entry.name === sourceVariable)?.value ?? site.baseline;
      const replicas = options.neverReady && source === targetRevision ? 0 : object.spec.replicas;
      object.status = { observedGeneration: generation, replicas, updatedReplicas: replicas, readyReplicas: replicas, availableReplicas: replicas };
    }
    objects.set(key, object);
    return object;
  }

  if (!options.empty) for (const object of from[tier]) set(object);

  function pods(kind) {
    const active = objects.get(deployment);
    if (!active?.status.readyReplicas) return [];
    const owner = (kind, uid) => [{ kind, uid, controller: true }];
    if (kind === 'replicasets') return [{
      metadata: { namespace: ns, uid: 'set', ownerReferences: owner('Deployment', active.metadata.uid) },
    }];
    const spec = podSpec(active);
    return [{
      metadata: { namespace: ns, uid: 'pod-' + active.metadata.generation,
        labels: active.spec.template.metadata.labels, ownerReferences: owner('ReplicaSet', 'set') },
      spec, status: { phase: 'Running', conditions: [{ type: 'Ready', status: 'True' }],
        containerStatuses: spec.containers.map(c => ({
          name: c.name, ready: true, state: { running: {} }, restartCount: 0, imageID: c.image,
        })) },
    }];
  }

  const run = async (args, input) => {
    const response = (body = '') => typeof body === 'string' ? body : JSON.stringify(body);
    if (args[2] === 'config') {
      return response({
        'current-context': 'test', contexts: [{ name: 'test', context: {
          namespace: options.wrongNamespace ? 'other' : ns, cluster: 'test', user: 'test',
        } }],
        clusters: [{ name: 'test', cluster: { server } }], users: [{ name: 'test', user: { token: 'redacted-fixture' } }],
      });
    }
    assert.equal(args[7], ns);
    const [verb, key] = args.slice(9);
    if (verb === 'auth') return response({ status: { userInfo: {
      username: options.wrongAccount ? account + '-other' : account,
      groups: ['system:serviceaccounts', 'system:serviceaccounts:' + ns, 'system:authenticated'],
    } } });
    if (verb === 'create' && key === '--raw') {
      const reviewed = JSON.parse(input).spec.namespace;
      const rules = reviewed === ns ? permissions(tier).items[1].rules : [];
      if (options.extraRight) rules.push({ apiGroups: [''], resources: ['secrets'], verbs: ['get'] });
      if (options.clusterRight && reviewed === '') rules.push({ apiGroups: [''], resources: ['secrets'], verbs: ['get'] });
      if (options.missingRight) rules.pop();
      return response({ status: { resourceRules: rules, nonResourceRules: [] } });
    }
    if (verb === 'get' && key.includes('/')) return response(objects.get(key));
    if (verb === 'get') {
      if (key !== 'resourcequotas') return response({ items: pods(key) });
      const hard = { 'limits.memory': options.noRoom ? '512Mi' : '1024Mi', 'limits.cpu': '400m', pods: '2' };
      return response({ items: [{ metadata: { namespace: ns }, spec: { hard }, status: {
        hard, used: objects.get(deployment)?.spec.replicas ?
          { 'limits.memory': '512Mi', 'limits.cpu': '200m', pods: '1' } : { 'limits.memory': '0', 'limits.cpu': '0', pods: '0' },
      } }] });
    }
    const object = JSON.parse(input);
    const id = resource(object);
    const seen = objects.get(id);
    if (verb === 'replace') assert.equal(object.metadata.resourceVersion, seen.metadata.resourceVersion, 'stale write');
    if (verb === 'create') assert.ok(!seen, 'duplicate create');
    if (args.includes('--dry-run=server')) {
      events.push('trial ' + id);
      if (options.denyTrial && id === deployment) throw new Error('Admission denied');
      return response(onDisk(object));
    }
    events.push(verb + ' ' + id);
    if (options.badReturn && id === deployment && events.filter(event => event === 'replace ' + deployment).length > 1)
      throw new Error('Return write denied');
    return response(set(object));
  };

  const plan = {
    scope: options.scope ?? 'both', content: candidate, manifest: '3'.repeat(64),
    server: hash(serverBytes((options.scope === 'content' ? from : to)[tier], tier)),
    ...Object.fromEntries(tiers.map(name => [name, {
      baseline: (options.returnServer ? desired : baseline)[name],
      desired: (options.scope === 'content' ? from : to)[name],
      from: originalRevision, revision: options.scope === 'content' ? originalRevision : targetRevision, before: online,
      pairedReturn: options.returnServer && options.returnContent,
      statusWasMissing: Boolean(options.legacy),
    }])),
  };
  const launch = async (overrides = {}) => release({
    api: state ??= await connect({ run, kubeconfig: 'fixture', tier, server }), plan, tier,
    verifyImage: async refs => options.unproven ? {} : Object.fromEntries(Object.values(refs).map(ref => [ref, [ref.split('@')[1]]])),
    served: async digest => assert.equal(online, digest),
    baselineCheck: async before => assert.equal(before, online),
    pointer: async digest => digest === online,
    publish: async () => {
      events.push('publish');
      if (options.badContent) throw new Error('Publication failed');
      online = candidate;
      if (options.badReadback) throw new Error('Readback failed');
    },
    check: async () => { events.push('check'); },
    print: () => {}, now: () => now, pause: async ms => { now += ms; },
    legacy: options.legacy ? legacyObjects[tier] : null,
    lock: options.lockInfo ?? { runId: '7', attempt: '1' },
    runFinished: options.runFinished ?? (async () => false), ...overrides,
  });
  return { launch, events, objects, plan, writes: () => events.filter(e => !e.startsWith('trial ')) };
}

for (const [option, message] of [
  ['wrongNamespace', /tier namespace/], ['wrongAccount', /authenticated account/],
  ['extraRight', /extra or missing/], ['missingRight', /extra or missing/], ['clusterRight', /outside its namespace/],
  ['unproven', /Image proof/], ['noRoom', /Quota demand/], ['denyTrial', /Admission denied/],
]) {
  test(option + ' refuses before the first write', async () => {
    const f = fixture('preproduction', { [option]: true });
    await assert.rejects(f.launch(), message);
    assert.deepEqual(f.writes(), []);
  });
}

test('first installation sends server manifests before content and verifies the new pod after publication', async () => {
  const f = fixture('preproduction', { empty: true });
  await f.launch();
  const writes = f.writes();
  assert.ok(writes.indexOf('create ' + deployment) < writes.indexOf('publish'));
  assert.ok(writes.indexOf('publish') < writes.indexOf('check'));
});
test('a failed first publication retires the incomplete server', async () => {
  const f = fixture('preproduction', { empty: true, badReadback: true });
  await assert.rejects(f.launch(), /Readback failed/);
  assert.equal(f.objects.get(deployment).spec.replicas, 0);
});
test('an empty production namespace is refused', async () => {
  const f = fixture('production', { empty: true });
  await assert.rejects(f.launch(), /baseline resource is missing|production Deployment is missing/);
  assert.deepEqual(f.writes(), []);
});
test('production takeover recognises the exact legacy server, saves it, then installs', async () => {
  const f = fixture('production', { legacy: true });
  await f.launch();
  const writes = f.writes();
  const snapshotAt = writes.indexOf('create configmap/' + site.legacySnapshot);
  assert.ok(snapshotAt > -1 && snapshotAt < writes.indexOf('replace ' + deployment));
  const saved = JSON.parse(f.objects.get('configmap/' + site.legacySnapshot).data['objects.json']);
  const savedDeployment = saved.find(o => o.kind === 'Deployment');
  assert.equal(podSpec(savedDeployment).containers[0].image, 'ghcr.io/rhanka/base/web@sha256:' + '4'.repeat(64));
  await assert.rejects(f.launch(), /differs/);
});
test('production takeover refuses a live server that differs from the expected legacy file', async () => {
  const f = fixture('production', { legacy: true });
  f.objects.get('ingress/spa').spec.rules[0].host = 'other.example';
  await assert.rejects(f.launch(), /baseline/);
  assert.ok(!f.writes().includes('replace ' + deployment));
});
test('a legacy takeover is refused once a release status is served', async () => {
  const f = fixture('production', { legacy: true });
  const plan = { ...f.plan, production: { ...f.plan.production, statusWasMissing: false } };
  await assert.rejects(f.launch({ plan }), /only while no release status/);
  assert.deepEqual(f.writes(), []);
});
test('an expected legacy server with a secret volume is refused', async () => {
  const f = fixture('production', { legacy: true, legacySecret: true });
  await assert.rejects(f.launch(), /legacy server/);
  assert.deepEqual(f.writes(), []);
});
test('production takeover accepts the one-container relay legacy server', async () => {
  const f = fixture('production', { legacy: true, relayLegacy: true });
  await f.launch();
  const saved = JSON.parse(f.objects.get('configmap/' + site.legacySnapshot).data['objects.json']);
  assert.equal(saved.length, 5);
  assert.equal(podSpec(saved.find(o => o.kind === 'Deployment')).containers.length, 1);
});
test('recording raw kubectl output cleans it into an accepted legacy file', () => {
  const dep = structuredClone(baseline.production.find(o => o.kind === 'Deployment'));
  const pod = podSpec(dep);
  pod.containers[0].image = 'ghcr.io/rhanka/base/web@sha256:' + '4'.repeat(64);
  pod.containers = [pod.containers[0]];
  pod.containers[0].volumeMounts = pod.containers[0].volumeMounts
    .filter(mount => ['nginx-conf', 'tmp'].includes(mount.name));
  pod.volumes = pod.volumes.filter(volume => ['nginx-conf', 'tmp'].includes(volume.name));
  const nginxName = pod.volumes.find(volume => volume.name === 'nginx-conf').configMap.name;
  const objects = structuredClone(baseline.production)
    .filter(object => object.kind !== 'ConfigMap' || object.metadata.name === nginxName)
    .map(object => object.kind === 'Deployment' ? dep : object);
  for (const object of objects) {
    Object.assign(object.metadata, { resourceVersion: '42', uid: 'uid-1', generation: 3,
      creationTimestamp: '2026-01-01T00:00:00Z', managedFields: [{ manager: 'kubectl' }],
      selfLink: '/apis/apps/v1/namespaces/x/deployments/spa',
      annotations: { ...(object.metadata.annotations ?? {}),
        'kubectl.kubernetes.io/last-applied-configuration': '{"kind":"Deployment"}',
        'deployment.kubernetes.io/revision': '7' } });
    object.status = { readyReplicas: 1 };
  }
  const service = objects.find(o => o.kind === 'Service');
  Object.assign(service.spec, { clusterIP: '10.0.0.20', clusterIPs: ['10.0.0.20'],
    ipFamilies: ['IPv4'], ipFamilyPolicy: 'SingleStack', internalTrafficPolicy: 'Cluster',
    sessionAffinity: 'None', type: 'ClusterIP' });
  for (const port of service.spec.ports) port.protocol = 'TCP';
  for (const port of pod.containers[0].ports ?? []) port.protocol = 'TCP';
  Object.assign(dep.spec, { progressDeadlineSeconds: 600, revisionHistoryLimit: 10, minReadySeconds: 0 });
  dep.spec.template.metadata.annotations = { 'kubectl.kubernetes.io/restartedAt': '2026-01-01T00:00:00Z' };
  Object.assign(pod, { dnsPolicy: 'ClusterFirst', restartPolicy: 'Always',
    schedulerName: 'default-scheduler', enableServiceLinks: true, preemptionPolicy: 'PreemptLowerPriority' });
  Object.assign(pod.containers[0], { imagePullPolicy: 'IfNotPresent',
    terminationMessagePath: '/dev/termination-log', terminationMessagePolicy: 'File' });
  pod.volumes.find(volume => volume.configMap).configMap.defaultMode = 420;
  const raw = { kind: 'List', apiVersion: 'v1', metadata: { resourceVersion: '42' }, items: objects };
  const cleaned = cleanLegacy(raw);
  assert.equal(cleaned.filled, true);
  assert.equal(cleaned.objects.length, 5);
  assert.equal(validateLegacy(cleaned.objects, 'production').images.spa,
    'ghcr.io/rhanka/base/web@sha256:' + '4'.repeat(64));
  assert.ok(cleaned.objects.find(o => o.kind === 'Service').spec.ports
    .every(port => !('protocol' in port)), 'Service port protocol kept');
  assert.ok(podSpec(cleaned.objects.find(o => o.kind === 'Deployment')).containers[0].ports
    .every(port => !('protocol' in port)), 'container port protocol kept');
  const text = JSON.stringify(cleaned);
  for (const gone of ['last-applied', 'resourceVersion', 'managedFields', 'clusterIP',
    'restartedAt', '"status"', 'creationTimestamp', 'progressDeadlineSeconds']) {
    assert.ok(!text.includes(gone), gone + ' kept');
  }
  const cli = spawnSync(process.execPath, ['scripts/deploy/server/record-legacy.mjs'],
    { input: JSON.stringify(raw), encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout), cleaned);
  const refused = spawnSync(process.execPath, ['scripts/deploy/server/record-legacy.mjs'],
    { input: '{"kind":"List","items":[]}', encoding: 'utf8' });
  assert.equal(refused.status, 1);
});
test('an ordinary deployment verifies the server before publishing', async () => {
  const f = fixture('production');
  await f.launch({ served: async digest => f.events.push('served ' + digest) });
  const writes = f.writes();
  assert.ok(writes.indexOf('served ' + one) < writes.indexOf('publish'));
  assert.ok(writes.indexOf('served ' + two) > writes.indexOf('publish'));
});
test('a preproduction without a served release installs without checking a before digest', async () => {
  const f = fixture('preproduction');
  const plan = { ...f.plan,
    preproduction: { ...f.plan.preproduction, before: null } };
  const servedDigests = [];
  await f.launch({ plan, baselineCheck: async () => {},
    served: async digest => { servedDigests.push(digest); assert.notEqual(digest, null); } });
  assert.ok(f.writes().includes('publish'));
  assert.ok(!servedDigests.includes(null));
});
for (const [name, options, rolls, publishes] of [
  ['server return', { scope: 'server', returnServer: true }, true, false],
  ['content return', { scope: 'content', returnContent: true }, false, true],
  ['combined return', { returnServer: true, returnContent: true }, true, true],
]) {
  test(name, async () => {
    const f = fixture('production', options);
    await f.launch();
    assert.equal(f.writes().includes('replace ' + deployment), rolls);
    assert.equal(f.writes().includes('publish'), publishes);
  });
}
test('a combined return can change content while the previous server cannot yet serve it', async () => {
  const f = fixture('production', { returnServer: true, returnContent: true, neverReady: true });
  await assert.rejects(f.launch(), /rollout did not settle/);
  const writes = f.writes();
  assert.ok(writes.indexOf('replace ' + deployment) < writes.indexOf('publish'));
  assert.ok(writes.indexOf('publish') < writes.lastIndexOf('replace ' + deployment));
});
test('a stalled rollout returns the previous Deployment before publishing', async () => {
  const f = fixture('production', { neverReady: true });
  await assert.rejects(f.launch(), /rollout did not settle/);
  assert.equal(f.writes().includes('publish'), false);
  assert.equal(f.writes().filter(e => e === 'replace ' + deployment).length, 2);
  assert.deepEqual(f.objects.get(deployment).spec, f.plan.production.baseline.find(o => o.kind === 'Deployment').spec);
});
test('a failed automatic return holds the lock', async () => {
  const f = fixture('production', { neverReady: true, badReturn: true });
  await assert.rejects(f.launch(), /automatic server return failed/);
  assert.ok(f.objects.get('configmap/' + site.lock).data.owner);
});
test('failed content before the pointer switch returns the server', async () => {
  const f = fixture('production', { badContent: true });
  await assert.rejects(f.launch(), /Publication failed/);
  assert.equal(f.writes().filter(e => e === 'replace ' + deployment).length, 2);
});
test('failed read-back after the pointer switch keeps the server that can serve it', async () => {
  const f = fixture('production', { badReadback: true });
  await assert.rejects(f.launch(), /Readback failed/);
  assert.equal(f.writes().filter(e => e === 'replace ' + deployment).length, 1);
});
test('two runs cannot hold the namespace lock', async () => {
  const f = fixture('preproduction', { scope: 'content' });
  let entered, finish;
  const started = new Promise(resolve => { entered = resolve; });
  const pending = new Promise(resolve => { finish = resolve; });
  const first = f.launch({ publish: async () => { entered(); await pending; }, served: async () => {} });
  await started;
  try {
    await assert.rejects(f.launch(), /Another release holds the namespace lock/);
  } finally {
    finish();
    await first;
  }
});
function seedLock(fixtureTier, data) {
  const f = fixture(fixtureTier);
  f.objects.set('configmap/' + site.lock, {
    apiVersion: 'v1', kind: 'ConfigMap',
    metadata: { name: site.lock, namespace: site[fixtureTier].namespace, resourceVersion: '1' }, data,
  });
  return f;
}
test('the namespace lock records run id, attempt and time', async () => {
  const f = fixture('production');
  let seen;
  await f.launch({ check: async () => { seen = structuredClone(f.objects.get('configmap/' + site.lock).data); } });
  assert.ok(seen.owner);
  assert.equal(seen.runId, '7');
  assert.equal(seen.attempt, '1');
  assert.equal(seen.since, new Date(0).toISOString());
  assert.equal(f.objects.get('configmap/' + site.lock).data.owner, '');
});
test('a lock from a finished GitHub run is taken over', async () => {
  const f = seedLock('production', { owner: 'old-owner', runId: '999', attempt: '3', since: '2026-01-01T00:00:00.000Z' });
  await f.launch({ runFinished: async runId => runId === '999' });
  assert.equal(f.objects.get('configmap/' + site.lock).data.owner, '');
});
test('a lock from a still-running run is never taken over', async () => {
  const f = seedLock('production', { owner: 'old-owner', runId: '999', attempt: '3', since: '2026-01-01T00:00:00.000Z' });
  await assert.rejects(f.launch({ runFinished: async () => false }), /Another release holds the namespace lock/);
  assert.deepEqual(f.writes(), []);
});
test('a lock from the previous attempt of this run is taken over', async () => {
  const f = seedLock('production', { owner: 'old-owner', runId: '7', attempt: '1', since: '2026-01-01T00:00:00.000Z' });
  await f.launch({ lock: { runId: '7', attempt: '2' } });
  assert.equal(f.objects.get('configmap/' + site.lock).data.owner, '');
});
test('an interrupted rollout continues when the live spec is the wanted one', async () => {
  const f = fixture('production');
  const live = f.objects.get(deployment);
  live.spec = structuredClone(f.plan.production.desired.find(o => o.kind === 'Deployment').spec);
  live.status.readyReplicas = 0;
  live.status.availableReplicas = 0;
  await f.launch({
    served: async () => {},
    publish: async () => {
      f.events.push('publish');
      const current = f.objects.get(deployment);
      current.status.readyReplicas = 1;
      current.status.availableReplicas = 1;
    },
  });
  assert.ok(f.writes().includes('publish'));
  assert.ok(!f.writes().includes('replace ' + deployment));
});
test('a broken earlier render of ours is replaced by a newer revision under the lock', async () => {
  const f = fixture('production');
  for (const map of f.plan.production.desired.filter(o => o.kind === 'ConfigMap')) {
    f.objects.set(resource(map), structuredClone(map));
  }
  const live = f.objects.get(deployment);
  live.spec = structuredClone(f.plan.production.baseline.find(o => o.kind === 'Deployment').spec);
  live.status.readyReplicas = 0;
  live.status.availableReplicas = 0;
  const newerRevision = 'c'.repeat(40);
  const newerFor = tier => {
    const objects = structuredClone(f.plan[tier].desired);
    const pod = podSpec(objects.find(o => o.kind === 'Deployment'));
    pod.containers[1].image = 'ghcr.io/rhanka/base/node@sha256:' + '6'.repeat(64);
    pod.containers[1].env = [{ name: sourceVariable, value: newerRevision }];
    return objects;
  };
  const newer = newerFor('production');
  const plan = { ...f.plan, server: hash(serverBytes(newerFor('preproduction'), 'preproduction')),
    production: { ...f.plan.production, desired: newer, revision: newerRevision },
    preproduction: { ...f.plan.preproduction, desired: newerFor('preproduction'), revision: newerRevision } };
  const logs = [];
  await f.launch({ plan, print: message => logs.push(message),
    served: async digest => f.events.push('served ' + digest) });
  assert.ok(f.writes().includes('replace ' + deployment));
  assert.ok(f.writes().includes('publish'));
  const writes = f.writes();
  assert.ok(writes.indexOf('replace ' + deployment) < writes.indexOf('served ' + one),
    'replacement server checked before publishing');
  assert.ok(writes.indexOf('served ' + one) < writes.indexOf('publish'));
  assert.ok(writes.indexOf('publish') < writes.indexOf('served ' + two));
  assert.ok(logs.some(message => message.includes('unsettled earlier render')));
  assert.equal(podSpec(f.objects.get(deployment)).containers[1].env
    .find(entry => entry.name === sourceVariable).value, newerRevision);
});
async function brokenRefused(mutate) {
  const f = fixture('production');
  const live = f.objects.get(deployment);
  live.spec = structuredClone(f.plan.production.baseline.find(o => o.kind === 'Deployment').spec);
  mutate(f, live);
  live.status.readyReplicas = 0;
  live.status.availableReplicas = 0;
  await assert.rejects(f.launch(), /differs from the approved baseline/);
  assert.ok(!f.writes().includes('replace ' + deployment));
  assert.ok(!f.writes().includes('publish'));
}
function brokenAnnouncedFromGit(f) {
  const bundle = announced.production;
  for (const object of bundle.filter(object => object.kind === 'ConfigMap')) {
    f.objects.set(resource(object), structuredClone(object));
  }
  const live = f.objects.get(deployment);
  live.spec = structuredClone(bundle.find(object => object.kind === 'Deployment').spec);
  live.status.readyReplicas = 0;
  live.status.availableReplicas = 0;
  return live;
}
test('a broken server announcing an intermediate revision is replaced by a fix', async () => {
  const f = fixture('production');
  brokenAnnouncedFromGit(f);
  await f.launch();
  assert.ok(f.writes().includes('replace ' + deployment));
  assert.ok(f.writes().includes('publish'));
  const writes = f.writes();
  assert.ok(writes.indexOf('replace ' + deployment) < writes.indexOf('publish'));
});
test('a broken server announcing an intermediate revision can return to the baseline', async () => {
  const f = fixture('production');
  brokenAnnouncedFromGit(f);
  const plan = { ...f.plan, server: hash(serverBytes(baseline.production, 'production')),
    production: { ...f.plan.production, baseline: baseline.production, desired: baseline.production,
      from: site.baseline, revision: site.baseline },
    preproduction: { ...f.plan.preproduction, baseline: baseline.preproduction,
      desired: baseline.preproduction, from: site.baseline, revision: site.baseline } };
  await f.launch({ plan });
  assert.ok(f.writes().includes('replace ' + deployment));
  assert.ok(f.writes().includes('publish'));
  assert.equal(podSpec(f.objects.get(deployment)).containers[1].env, undefined);
});
test('a broken server with an unknown announced revision is refused', async () => {
  await brokenRefused((f, live) => {
    podSpec(live).containers[1].env = [{ name: sourceVariable, value: 'd'.repeat(40) }];
  });
});
test('a broken server with an added command is refused', async () => {
  await brokenRefused((f, live) => { podSpec(live).containers[0].command = ['evil']; });
});
test('a broken server with an added variable is refused', async () => {
  await brokenRefused((f, live) => {
    podSpec(live).containers[1].env = [{ name: 'EVIL', value: '1' }];
  });
});
test('a broken server with a changed ConfigMap is refused', async () => {
  await brokenRefused(f => {
    const map = f.plan.production.baseline.find(o => o.kind === 'ConfigMap');
    f.objects.get(resource(map)).data.evil = '1';
  });
});
test('a broken live server that is not one of our renders is refused', async () => {
  const f = fixture('production');
  for (const map of f.plan.production.desired.filter(o => o.kind === 'ConfigMap')) {
    f.objects.set(resource(map), structuredClone(map));
  }
  const live = f.objects.get(deployment);
  live.spec = structuredClone(f.plan.production.desired.find(o => o.kind === 'Deployment').spec);
  podSpec(live).containers[0].image = 'ghcr.io/example/evil@sha256:' + '7'.repeat(64);
  live.status.readyReplicas = 0;
  live.status.availableReplicas = 0;
  await assert.rejects(f.launch(), /differs from the approved baseline/);
  assert.ok(!f.writes().includes('replace ' + deployment));
});
test('a manual rollout restart annotation is accepted and noted in the log', async () => {
  const f = fixture('production');
  const live = f.objects.get(deployment);
  live.spec.template.metadata.annotations = { 'kubectl.kubernetes.io/restartedAt': '2026-01-01T00:00:00Z' };
  const logs = [];
  await f.launch({ print: message => logs.push(message) });
  assert.ok(f.writes().includes('publish'));
  assert.equal(logs.filter(message => message.includes('rollout restart annotation')).length, 1);
  assert.equal(live.spec.template.metadata.annotations['kubectl.kubernetes.io/restartedAt'],
    '2026-01-01T00:00:00Z');
});
test('production compares the live address, policy, storage and served data before writing', async () => {
  for (const mutate of [
    f => { f.objects.get('ingress/spa').spec.rules[0].host = 'other.example'; },
    f => { f.objects.get('service/spa').spec.type = 'NodePort'; },
    f => { f.objects.get('networkpolicy/spa').spec.egress = []; },
    f => { podSpec(f.objects.get(deployment)).volumes[0].configMap.name = 'different'; },
    f => { f.objects.get(resource(f.plan.production.baseline.find(o => o.kind === 'ConfigMap'))).data['site.inc'] = 'different'; },
  ]) {
    const f = fixture('production');
    mutate(f);
    await assert.rejects(f.launch(), /baseline|configuration/);
    assert.deepEqual(f.writes(), []);
  }
});
test('archive limits are read from the running verifier source', () => {
  assert.deepEqual(
    limitsFromSource('const archiveLimits = { maxArchiveBytes: 32 * MIB, maxTotalBytes: 50 * MIB, maxFiles: 2000 };'),
    { maxArchiveBytes: 32 * 1024 ** 2, maxTotalBytes: 50 * 1024 ** 2, maxFiles: 2000 });
  assert.throws(() => limitsFromSource('nothing here'), /archive limits/);
});
test('the public image manifest must match the immutable pin', async () => {
  const image = JSON.stringify({ config: { digest: 'sha256:' + one } });
  const pin = 'ghcr.io/' + site.images.spa + '@sha256:' + hash(image);
  const request = async url => new Response(url.includes('/token?') ? '{"token":"fixture"}' : image);
  assert.ok((await proveImages({ spa: pin }, request))[pin].includes('sha256:' + one));
  await assert.rejects(proveImages({ spa: pin }, async url =>
    url.includes('/token?') ? request(url) : new Response('{}')), /digest differs/);
});
test('production needs the owner, the main branch and approval of this run', () => {
  const owner = { login: 'owner', type: 'User' };
  const env = {
    id: 1, name: 'games-production', can_admins_bypass: false,
    protection_rules: [{ type: 'required_reviewers', reviewers: [{ type: 'User', reviewer: owner }] }],
    deployment_branch_policy: { custom_branch_policies: true },
  };
  const policy = { total_count: 1, branch_policies: [{ type: 'branch', name: 'main' }] };
  const reviews = [{ environments: [env], state: 'approved', user: owner }];
  const get = path => path.endsWith('/approvals') ? reviews : path.endsWith('/deployment-branch-policies') ? policy : env;
  checkApproval(get, env.name, owner.login, true, '123');
  reviews[0].user = { login: 'other', type: 'User' };
  assert.throws(() => checkApproval(get, env.name, owner.login, true, '123'),
    error => /unexpected reviewer/.test(error.message) && error.message.includes('start a new Deploy'));
  reviews[0].user = owner;
  env.can_admins_bypass = true;
  const warnings = [];
  checkApproval(get, env.name, owner.login, true, '123', { warn: message => warnings.push(message) });
  assert.ok(warnings.length === 1 && warnings[0].includes('administrators to bypass'));
  assert.throws(() => checkApproval(get, env.name, owner.login, true, '123',
    { bypassRequired: true, warn: () => {} }), /administrator bypass/);
});
test('a same-version production release needs a readable preproduction, not its token', () => {
  assert.equal(preprodGate('update', 'both'), 'token');
  assert.equal(preprodGate('update', 'content'), 'token');
  assert.equal(preprodGate('same', 'both'), 'readable');
  assert.equal(preprodGate('same', 'content'), 'readable');
  assert.equal(preprodGate('same', 'server'), 'none');
  assert.equal(preprodGate('return', 'both'), 'none');
  assert.equal(preprodGate('return', 'server'), 'none');
});
test('a server-only run accepts checked content already online, even with no served status', async () => {
  const content = '1'.repeat(64);
  const other = '2'.repeat(64);
  const calls = [];
  const pointer = async digest => { calls.push(digest); return digest === content; };
  assert.equal(await serverOnlyContentOnline(content, content, pointer), true);
  assert.equal(await serverOnlyContentOnline(null, content, pointer), true);
  assert.equal(await serverOnlyContentOnline(null, other, pointer), false);
  assert.equal(await serverOnlyContentOnline(other, content, pointer), false);
  assert.deepEqual(calls, [content, other]);
});
test('CI uses local sources and the platform files match the generated permissions', () => {
  for (const tier of tiers) {
    assert.deepEqual(JSON.parse(readFileSync('deploy/site/' + tier + '-rbac.json')), permissions(tier));
    assert.deepEqual(JSON.parse(readFileSync('deploy/site/' + tier + '-bootstrap-rbac.json')), bootstrapPermissions(tier));
  }
  const steadyPreprod = permissions('preproduction').items[1].rules;
  assert.ok(!steadyPreprod.some(rule => rule.resources.includes('deployments') && rule.verbs.includes('create')));
  const bootstrapRole = bootstrapPermissions('preproduction').items.find(item => item.kind === 'Role');
  assert.ok(bootstrapRole.rules.some(rule => rule.resources.includes('deployments') && rule.verbs.includes('create')));
  assert.deepEqual(bootstrapPermissions('production').items, []);
  const upstream = ['rhanka', 'sentropic-apps'].join('/');
  for (const root of ['.github', 'scripts/deploy', 'deploy']) {
    for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !/\.(yml|yaml|mjs|sh|json)$/.test(file.name)) continue;
      const path = join(file.parentPath, file.name);
      assert.ok(!readFileSync(path, 'utf8').toLowerCase().includes(upstream), path);
    }
  }
  assert.match(readFileSync('.github/workflows/deploy.yml', 'utf8'), /group:[\s\S]+'games-deployment'[\s\S]+queue: max\s+cancel-in-progress: false/);
  const deploy = readFileSync('.github/workflows/deploy.yml', 'utf8');
  assert.ok(deploy.includes("direction: ${{ steps.prepare.outputs.direction }}"));
  assert.ok(deploy.includes("if: needs.prepare.outputs.direction == 'update'"));
  assert.ok(deploy.includes("needs.prepare.outputs.direction != 'update' && needs.preprod.result == 'skipped' && needs.preprod-browser.result == 'skipped'"));
  assert.ok((deploy.match(/GH_TOKEN: \$\{\{ github\.token \}\}/g) ?? []).length >= 5,
    'publish steps carry GH_TOKEN for the stale-lock check');
  const doc = readFileSync('docs/DEPLOY.md', 'utf8');
  const setup = doc.slice(0, doc.indexOf('## GitHub environments'));
  assert.ok(!setup.includes('preproduction-bootstrap-rbac'), 'bootstrap Role asked in the platform steps');
  assert.ok(doc.slice(doc.indexOf('## Appendix')).includes('preproduction-bootstrap-rbac'),
    'bootstrap Role kept in the appendix');
});
