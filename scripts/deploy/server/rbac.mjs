import { pathToFileURL } from 'node:url';
import site from './site.json' with { type: 'json' };

const apiGroup = 'rbac.authorization.k8s.io';
const apiVersion = apiGroup + '/v1';
const rule = (group, resource, verbs, resourceNames) => ({
  apiGroups: [group], resources: [resource], verbs: verbs.split(' '), ...(resourceNames && { resourceNames }),
});

// Steady rights for every run after the first installation. Create is never
// granted here except for ConfigMaps, which each release needs anew; RBAC
// cannot restrict a create grant to an object name.
export function permissions(tier) {
  const { namespace } = site[tier];
  const { account: name, deployment, lock } = site;
  const metadata = { name, namespace };
  const rules = [
    rule('apps', 'deployments', 'get update', [deployment]),
    rule('', 'configmaps', 'get create'),
    rule('', 'configmaps', 'update', [lock]),
    rule('', 'services', 'get', [deployment]),
    rule('networking.k8s.io', 'ingresses', 'get', [deployment]),
    rule('networking.k8s.io', 'networkpolicies', 'get', [deployment]),
    rule('', 'resourcequotas', 'list'),
    rule('', 'pods', 'list'),
    rule('apps', 'replicasets', 'list'),
  ];
  return { apiVersion: 'v1', kind: 'List', items: [
    { apiVersion: 'v1', kind: 'ServiceAccount', metadata, automountServiceAccountToken: false },
    { apiVersion, kind: 'Role', metadata, rules },
    {
      apiVersion, kind: 'RoleBinding', metadata, roleRef: { apiGroup, kind: 'Role', name },
      subjects: [{ kind: 'ServiceAccount', ...metadata }],
    },
  ] };
}

// Create rights exist only for the first installation, in this separate Role.
// Remove the Role and its RoleBinding as soon as the first install succeeds.
export function bootstrapPermissions(tier) {
  const { namespace, bootstrap } = site[tier];
  if (!bootstrap) return { apiVersion: 'v1', kind: 'List', items: [] };
  const { account } = site;
  const metadata = { name: account + '-bootstrap', namespace };
  const rules = [
    rule('apps', 'deployments', 'create'),
    rule('', 'services', 'create'),
    rule('networking.k8s.io', 'ingresses', 'create'),
    rule('networking.k8s.io', 'networkpolicies', 'create'),
  ];
  return { apiVersion: 'v1', kind: 'List', items: [
    { apiVersion, kind: 'Role', metadata, rules },
    {
      apiVersion, kind: 'RoleBinding', metadata,
      roleRef: { apiGroup, kind: 'Role', name: metadata.name },
      subjects: [{ kind: 'ServiceAccount', name: account, namespace }],
    },
  ] };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const show = process.argv[3] === 'bootstrap' ? bootstrapPermissions : permissions;
  console.log(JSON.stringify(show(process.argv[2]), null, 2));
}
