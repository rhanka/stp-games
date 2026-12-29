import { ReleaseError, requireRelease as need } from './verify.mjs';

export function quantity(value) {
  const match = /^(\d+(?:\.\d+)?|\.\d+)([eE][+-]?\d+|[numkKMGTPE]|[KMGTPE]i)?$/.exec(String(value));
  need(match, 'Missing or unsupported Kubernetes quota quantity.');
  const [, number, unit = ''] = match;
  if (unit.length > 1 && /^[eE]/.test(unit) && unit !== 'Ei') return Number(number + unit);
  const powers = { n: -9, u: -6, m: -3, '': 0, k: 3, K: 3, M: 6, G: 9, T: 12, P: 15, E: 18 };
  return Number(number) * (unit.endsWith('i') ? 1024 ** (powers[unit[0]] / 3) : 10 ** powers[unit]);
}

function charge(pod, key) {
  if (key === 'pods' || key === 'count/pods') return 1;
  const [type, field] = key.includes('.') ? key.split('.') : ['requests', key];
  const read = c => {
    // Pod admission can default a missing request to the limit.
    const n = quantity(c.resources?.[type]?.[field] ?? c.resources?.limits?.[field] ??
      (field === 'ephemeral-storage' ? 0 : undefined));
    need(type !== 'limits' || field === 'ephemeral-storage' || n > 0, 'Every container needs positive CPU and memory limits.');
    return n;
  };
  const running = pod.containers.reduce((sum, c) => sum + read(c), 0);
  let sidecars = 0, init = 0;
  for (const c of pod.initContainers ?? []) {
    init = Math.max(init, sidecars + read(c));
    if (c.restartPolicy === 'Always') sidecars += read(c);
  }
  return Math.max(running + sidecars, init) + quantity(pod.overhead?.[field] ?? 0);
}

export class QuotaExceeded extends ReleaseError {}

const podResource = /^(?:(?:requests|limits)\.)?(cpu|memory|ephemeral-storage)$|^(count\/)?pods$/;
const total = (pods, key) => pods.reduce((sum, pod) => sum + charge(pod, key), 0);

function checkQuota(quotas, demand) {
  need(quotas.length, 'No namespace quota was available.');
  const required = new Set(['limits.cpu', 'limits.memory']);
  let shortage;
  for (const { spec, status } of quotas) {
    need(status?.hard && status.used && !spec.scopes?.length && !spec.scopeSelector,
      'The namespace quota is not ready or has unsupported scopes.');
    for (const [key, hard] of Object.entries(spec.hard)) {
      const limit = quantity(hard);
      need(quantity(status.hard[key]) === limit, 'Quota changes have not settled.');
      const used = quantity(status.used[key]);
      required.delete(key);
      const [peak, phase] = demand(key, used);
      if (!shortage && peak > limit + 1e-9) {
        const unit = key.endsWith('memory') ? 1048576 : key.endsWith('cpu') ? 0.001 : 1;
        const format = n => Math.ceil(n / unit - 1e-9) + (unit > 1 ? 'Mi' : unit < 1 ? 'm' : '');
        shortage = new QuotaExceeded('Quota demand for ' + key + ' is ' + format(peak) +
          ' against ' + format(limit) + ' during ' + phase + '.');
      }
    }
  }
  need(!required.size, 'Namespace CPU and memory limits could not be verified.');
  if (shortage) throw shortage;
}

export function guardQuota(quotas, pod, creates) {
  checkQuota(quotas, (key, used) => {
    const resource = key.replace(/^count\//, '').split('.')[0];
    const extra = (creates[resource] ?? 0) + (pod && podResource.test(key) ? total([pod], key) : 0);
    return [used + extra, 'server rollout'];
  });
}
