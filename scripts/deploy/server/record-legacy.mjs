import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { podSpec, strip } from './kube.mjs';
import { validateLegacy } from './render.mjs';
import { requireRelease as need } from './verify.mjs';

// Turn raw `kubectl get ... -o json` output into the recorded legacy
// objects: server-owned fields and Kubernetes defaults are removed, so
// the file holds the same shape the takeover compares against. Anything
// validateLegacy does not recognise is refused instead of written.
function prune(value) {
  if (Array.isArray(value)) return value.map(prune);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([, entry]) => entry !== undefined).map(([key, entry]) => [key, prune(entry)]));
}
const dropDefault = (object, key, value) => {
  if (object?.[key] === value) delete object[key];
};

export function cleanLegacyObject(object) {
  const cleaned = prune(strip(structuredClone(object)));
  if (cleaned.kind === 'Service') {
    for (const field of ['clusterIP', 'clusterIPs', 'ipFamilies', 'ipFamilyPolicy',
      'internalTrafficPolicy', 'sessionAffinity']) delete cleaned.spec[field];
    if (cleaned.spec.type === 'ClusterIP') delete cleaned.spec.type;
    for (const port of cleaned.spec.ports ?? []) dropDefault(port, 'protocol', 'TCP');
  }
  if (cleaned.kind === 'Deployment') {
    dropDefault(cleaned.spec, 'progressDeadlineSeconds', 600);
    dropDefault(cleaned.spec, 'revisionHistoryLimit', 10);
    dropDefault(cleaned.spec, 'minReadySeconds', 0);
    const template = cleaned.spec.template;
    delete template.metadata.creationTimestamp;
    delete template.metadata.annotations?.['kubectl.kubernetes.io/restartedAt'];
    if (!Object.keys(template.metadata.annotations ?? {}).length) delete template.metadata.annotations;
    const pod = podSpec(cleaned);
    dropDefault(pod, 'dnsPolicy', 'ClusterFirst');
    dropDefault(pod, 'restartPolicy', 'Always');
    dropDefault(pod, 'schedulerName', 'default-scheduler');
    dropDefault(pod, 'enableServiceLinks', true);
    dropDefault(pod, 'preemptionPolicy', 'PreemptLowerPriority');
    for (const container of pod.containers) {
      dropDefault(container, 'imagePullPolicy', 'IfNotPresent');
      dropDefault(container, 'terminationMessagePath', '/dev/termination-log');
      dropDefault(container, 'terminationMessagePolicy', 'File');
      for (const port of container.ports ?? []) dropDefault(port, 'protocol', 'TCP');
      for (const probe of [container.livenessProbe, container.readinessProbe, container.startupProbe].filter(Boolean)) {
        dropDefault(probe, 'failureThreshold', 3);
        dropDefault(probe, 'successThreshold', 1);
        dropDefault(probe, 'timeoutSeconds', 1);
        dropDefault(probe, 'initialDelaySeconds', 0);
        if (probe.httpGet) dropDefault(probe.httpGet, 'scheme', 'HTTP');
      }
    }
    for (const volume of pod.volumes) if (volume.configMap) dropDefault(volume.configMap, 'defaultMode', 420);
  }
  return cleaned;
}

export function cleanLegacy(raw) {
  const items = raw?.kind === 'List' ? raw.items : Array.isArray(raw) ? raw : [raw];
  need(Array.isArray(items) && items.length, 'No objects in the recorded legacy server output.');
  const order = { Deployment: 0, Service: 1, Ingress: 2, NetworkPolicy: 3, ConfigMap: 4 };
  const objects = items.map(cleanLegacyObject)
    .sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) ||
      a.metadata.name.localeCompare(b.metadata.name));
  validateLegacy(objects, 'production');
  return { filled: true, objects };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(cleanLegacy(JSON.parse(readFileSync(0, 'utf8'))), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
