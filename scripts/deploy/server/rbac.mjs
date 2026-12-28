import { pathToFileURL } from 'node:url';
import site from './site.json' with { type: 'json' };

const apiGroup = 'rbac.authorization.k8s.io';
const apiVersion = apiGroup + '/v1';
const rule = (group, resource, verbs, resourceNames) => ({
  apiGroups: [group], resources: [resource], verbs: verbs.split(' '), ...(resourceNames && { resourceNames }),
});

export function permissions(tier) {
  const { namespace, bootstrap } = site[tier];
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
  if (bootstrap) rules.push(rule('apps', 'deployments', 'create'), rule('', 'services', 'create'),
    rule('networking.k8s.io', 'ingresses', 'create'), rule('networking.k8s.io', 'networkpolicies', 'create'));
  return { apiVersion: 'v1', kind: 'List', items: [
    { apiVersion: 'v1', kind: 'ServiceAccount', metadata, automountServiceAccountToken: false },
    { apiVersion, kind: 'Role', metadata, rules },
    {
      apiVersion, kind: 'RoleBinding', metadata, roleRef: { apiGroup, kind: 'Role', name },
      subjects: [{ kind: 'ServiceAccount', ...metadata }],
    },
  ] };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(permissions(process.argv[2]), null, 2));
}
