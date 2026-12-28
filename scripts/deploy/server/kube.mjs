import { execFile } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { bootstrapPermissions, permissions } from './rbac.mjs';
import site from './site.json' with { type: 'json' };
import { ReleaseError, requireRelease as need } from './verify.mjs';

export const label = 'app.kubernetes.io/name';
export const nameOf = object => object.metadata.name;
export const resource = object => object.kind.toLowerCase() + '/' + nameOf(object);
export const podSpec = object => object.spec.template.spec;

export function command(args, input) {
  return new Promise((resolve, reject) => {
    const child = execFile('kubectl', args, { timeout: 30000, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout) => error ? reject(new ReleaseError('A private kubectl command failed: ' +
        (args.find(arg => ['get', 'auth', 'create', 'replace', 'delete', 'config'].includes(arg)) ?? 'unknown'))) : resolve(stdout));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

export function strip({ apiVersion, kind, metadata, status, ...body }) {
  const { name, namespace, annotations, labels, finalizers, ownerReferences } = metadata;
  const kept = { ...annotations };
  for (const key of ['kubectl.kubernetes.io/last-applied-configuration', 'deployment.kubernetes.io/revision']) delete kept[key];
  // A manual `kubectl rollout restart` only stamps this annotation on the
  // pod template. It is accepted (and noted in the release log), never a
  // difference between the live Deployment and an approved render.
  const template = body.spec?.template?.metadata;
  if (template?.annotations?.['kubectl.kubernetes.io/restartedAt']) {
    body = { ...body, spec: structuredClone(body.spec) };
    const clone = body.spec.template.metadata;
    delete clone.annotations['kubectl.kubernetes.io/restartedAt'];
    if (!Object.keys(clone.annotations).length) delete clone.annotations;
  }
  return { apiVersion, kind, metadata: {
    name, namespace, ...(Object.keys(kept).length && { annotations: kept }), labels, finalizers, ownerReferences,
  }, ...body };
}

const permissionsList = rules => new Set(rules.flatMap(({ apiGroups, resources, verbs, resourceNames }) =>
  apiGroups.flatMap(group => resources.flatMap(resource => verbs.flatMap(verb =>
    (resourceNames?.length ? resourceNames : ['']).map(name => JSON.stringify([group, resource, verb, name])))))));

const discovery = new Set(['/api', '/api/*', '/apis', '/apis/*', '/healthz', '/livez', '/readyz',
  '/openapi', '/openapi/*', '/version', '/version/', '/.well-known/openid-configuration', '/.well-known/openid-configuration/',
  '/openid/v1/jwks', '/openid/v1/jwks/']);
const self = [
  { apiGroups: ['authorization.k8s.io'], resources: ['selfsubjectaccessreviews', 'selfsubjectrulesreviews'], verbs: ['create'] },
  { apiGroups: ['authentication.k8s.io'], resources: ['selfsubjectreviews'], verbs: ['create'] },
];

export function checkRights(status, tier) {
  const { resourceRules, nonResourceRules, incomplete, evaluationError } = status;
  need(!incomplete && !evaluationError && Array.isArray(resourceRules) && Array.isArray(nonResourceRules),
    'The API did not report complete permissions.');
  const actual = permissionsList(resourceRules);
  // Bootstrap create rights are allowed while they exist and never required:
  // the separate bootstrap Role is removed after the first installation.
  const bootstrapRules = bootstrapPermissions(tier).items.find(item => item.kind === 'Role')?.rules ?? [];
  const allowed = permissionsList([...permissions(tier).items[1].rules, ...bootstrapRules, ...self]);
  const required = permissionsList(permissions(tier).items[1].rules);
  need([...actual].every(entry => allowed.has(entry)) && [...required].every(entry => actual.has(entry)) &&
    nonResourceRules.every(rule => rule.verbs.every(v => v === 'get') && rule.nonResourceURLs.every(url => discovery.has(url))),
  'The account has extra or missing permissions.');
}

export async function connect({ run = command, kubeconfig, tier, server }) {
  const ns = site[tier].namespace;
  const base = ['--kubeconfig', kubeconfig];
  const config = JSON.parse(await run([...base, 'config', 'view', '--minify', '-o', 'json']));
  const context = config.contexts?.find(c => c.name === config['current-context'])?.context;
  const cluster = config.clusters?.find(c => c.name === context?.cluster)?.cluster;
  const user = config.users?.find(u => u.name === context?.user)?.user;
  need(context?.namespace === ns && user?.token && Object.keys(user).every(key => key === 'token') &&
    /^https:\/\/[\w.-]+(?::\d+)?\/?$/.test(server ?? '') && cluster?.server === server &&
    !cluster['insecure-skip-tls-verify'] && !cluster['proxy-url'] && !cluster['certificate-authority'] &&
    !cluster['tls-server-name'], 'Expected the tier namespace and pinned TLS API server in the active kubeconfig.');
  const flags = [...base, '--context', config['current-context'], '--server', server, '--namespace', ns, '--request-timeout=20s'];
  const k = (args, input) => run([...flags, ...args], input);
  const identity = JSON.parse(await k(['auth', 'whoami', '-o', 'json'])).status?.userInfo;
  need(identity?.username === 'system:serviceaccount:' + ns + ':' + site.account &&
    equal([...identity.groups].sort(), ['system:authenticated', 'system:serviceaccounts', 'system:serviceaccounts:' + ns]),
  'The authenticated account does not match the tier.');
  const rules = async namespace => JSON.parse(await k([
    'create', '--raw', '/apis/authorization.k8s.io/v1/selfsubjectrulesreviews', '-f', '-',
  ], JSON.stringify({
    apiVersion: 'authorization.k8s.io/v1', kind: 'SelfSubjectRulesReview', spec: { namespace },
  }))).status;
  checkRights(await rules(ns), tier);
  const onlySelf = status => {
    const allowed = permissionsList(self);
    need(!status.incomplete && !status.evaluationError &&
      [...permissionsList(status.resourceRules)].every(entry => allowed.has(entry)) &&
      status.nonResourceRules.every(rule => rule.verbs.every(v => v === 'get') &&
        rule.nonResourceURLs.every(url => discovery.has(url))),
    'The account has rights outside its namespace.');
  };
  // An empty namespace reviews cluster-scoped rights, which a per-namespace
  // review cannot see.
  onlySelf(await rules(''));
  for (const other of ['default', 'kube-system', ...['preproduction', 'production'].map(name => site[name].namespace)]) {
    if (other === ns) continue;
    onlySelf(await rules(other));
  }
  const get = async key => {
    const out = await k(['get', key, '--ignore-not-found', '-o', 'json']);
    if (!out.trim()) return undefined;
    const object = JSON.parse(out);
    need(object.metadata.namespace === ns && resource(object) === key, 'Unexpected object returned by the API server.');
    return object;
  };
  const list = async kind => {
    const { items } = JSON.parse(await k(['get', kind, '-o', 'json']));
    need(Array.isArray(items) && items.every(o => o.metadata.namespace === ns), 'Unexpected namespace inventory.');
    return items;
  };
  const write = async (verb, object, dry = false) => {
    need(object.metadata.namespace === ns && ['ConfigMap', 'Deployment', 'NetworkPolicy', 'Service', 'Ingress'].includes(object.kind),
      'Refused a write outside the release resources.');
    return JSON.parse(await k([verb, ...(dry ? ['--dry-run=server'] : []), '--validate=false', '-f', '-', '-o', 'json'],
      JSON.stringify(object)));
  };
  const replace = (object, current, dry = false) => {
    need(current?.metadata.resourceVersion && !current.metadata.deletionTimestamp && resource(object) === resource(current),
      'An object to update is missing, different or terminating.');
    return write('replace', {
      ...object, metadata: { ...object.metadata, resourceVersion: current.metadata.resourceVersion },
    }, dry);
  };
  return { get, list, write, replace };
}

export function settled(deployment, replicas = 1) {
  const status = deployment?.status;
  return !deployment?.metadata.deletionTimestamp && deployment?.spec.replicas === replicas &&
    status?.observedGeneration === deployment.metadata.generation &&
    ['replicas', 'updatedReplicas', 'readyReplicas', 'availableReplicas'].every(k => (status[k] ?? 0) === replicas);
}

// The legacy pod carries no image proof: it must be the exact pod its
// Deployment template describes, ready and running, with no other account,
// pull secret or secret source appearing in the live object.
export async function observeLegacy(api, deployment) {
  if (!settled(deployment)) return false;
  const pod = podSpec(deployment);
  const ownedBy = (object, owner, kind) => object.metadata.ownerReferences?.some(ref =>
    ref.controller && ref.kind === kind && ref.uid === owner.metadata.uid);
  const sets = (await api.list('replicasets')).filter(set => ownedBy(set, deployment, 'Deployment'));
  const selected = (await api.list('pods')).filter(p => p.metadata.labels?.[label] === nameOf(deployment) ||
    sets.some(set => ownedBy(p, set, 'ReplicaSet')));
  const running = selected[0];
  const statuses = running?.status?.containerStatuses;
  return selected.length === 1 && sets.some(set => ownedBy(running, set, 'ReplicaSet')) &&
    !running.metadata.deletionTimestamp && running.status?.phase === 'Running' &&
    running.status.conditions?.some(c => c.type === 'Ready' && c.status === 'True') &&
    !running.spec.initContainers?.length && !running.spec.ephemeralContainers?.length &&
    !running.spec.imagePullSecrets?.length && ['default', undefined].includes(running.spec.serviceAccountName) &&
    equal(running.spec.volumes, pod.volumes) && running.spec.volumes.every(volume => !volume.secret) &&
    equal(running.spec.containers, pod.containers) &&
    statuses?.length === pod.containers.length &&
    pod.containers.every(container => {
      const status = statuses.find(s => s.name === container.name);
      return status?.ready && status.state?.running;
    }) && running;
}

export async function observe(api, deployment, images, fresh) {
  if (!settled(deployment)) return false;
  const pod = podSpec(deployment);
  const ownedBy = (object, owner, kind) => object.metadata.ownerReferences?.some(ref =>
    ref.controller && ref.kind === kind && ref.uid === owner.metadata.uid);
  const sets = (await api.list('replicasets')).filter(set => ownedBy(set, deployment, 'Deployment'));
  const selected = (await api.list('pods')).filter(p => p.metadata.labels?.[label] === nameOf(deployment) ||
    sets.some(set => ownedBy(p, set, 'ReplicaSet')));
  const running = selected[0];
  const statuses = running?.status?.containerStatuses;
  return selected.length === 1 && sets.some(set => ownedBy(running, set, 'ReplicaSet')) &&
    !running.metadata.deletionTimestamp && running.status?.phase === 'Running' &&
    running.status.conditions?.some(c => c.type === 'Ready' && c.status === 'True') &&
    !running.spec.initContainers?.length && !running.spec.ephemeralContainers?.length &&
    !running.spec.imagePullSecrets?.length && running.spec.volumes.every(volume => !volume.secret) &&
    running.spec.containers.every(container => !(container.env ?? []).some(entry => entry.valueFrom?.secretKeyRef)) &&
    equal(running.spec.volumes, pod.volumes) && equal(running.spec.securityContext, pod.securityContext) &&
    running.spec.automountServiceAccountToken === false && ['default', undefined].includes(running.spec.serviceAccountName) &&
    running.spec.containers.length === pod.containers.length && statuses?.length === pod.containers.length &&
    pod.containers.every((container, index) => {
      const actual = running.spec.containers[index];
      const status = statuses.find(s => s.name === container.name);
      return ['name', 'image', 'env', 'envFrom', 'command', 'args', 'volumeMounts', 'ports', 'resources',
        'securityContext', 'livenessProbe', 'readinessProbe', 'startupProbe'].every(k => equal(actual[k], container[k])) &&
        status?.ready && status.state?.running && (!fresh || status.restartCount === 0) &&
        images[container.image]?.includes(status.imageID?.split('@').at(-1)?.replace(/^\w+:\/\//, ''));
    }) && running;
}
