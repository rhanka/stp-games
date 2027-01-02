import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CONTENT_TYPES, loadSites } from '../../../scripts/deploy/publisher/scripts/publish.mjs';
import { loadAll as loadYaml } from '../../../scripts/deploy/vendor/js-yaml.mjs';

const sites = loadSites(new URL('../../../scripts/deploy/publisher/sites.json', import.meta.url));
const pinned = [
  ['spa', 'ghcr.io/rhanka/base/web@sha256:e57c04b74900e2d844742ff579429b2d0c1cc05d681d3d2ff1ccaf1c9b41df70'],
  ['release-check', 'ghcr.io/rhanka/base/node@sha256:5b1f222ce36091f57c82023e7c0b45ecdd24f28c72d40879e4f61c2f169ef5f5'],
];

function render(overlay) {
  const yaml = execFileSync('kubectl', ['kustomize', `deploy/site/overlays/${overlay}`]);
  assert.doesNotMatch(yaml.toString(), /-----BEGIN |(?:accessKey|secretKey):|SPA_S3_(?:ACCESS_KEY_ID|SECRET_ACCESS_KEY)/i);
  return loadYaml(yaml.toString('utf8'));
}

for (const [overlay, namespace, app, tls] of [
  ['production', 'sentropic-apps-spa-prod', 'stp-games', 'spa-games-tls'],
  ['preproduction', 'sentropic-apps-spa-preprod', 'stp-games-preprod', 'spa-games-preprod-tls'],
]) {
  const docs = render(overlay);
  const site = sites.find((entry) => entry.app === app);
  const find = (kind, name = 'spa') => docs.find((doc) => doc.kind === kind && doc.metadata.name === name);
  const deploy = find('Deployment');
  const pod = deploy.spec.template.spec;
  const [web, check] = pod.containers;
  const volume = (name) => pod.volumes.find((entry) => entry.name === name);
  const nginx = find('ConfigMap', volume('nginx-conf').configMap.name).data;
  const verifier = find('ConfigMap', volume('release-check').configMap.name).data;

  test(`${overlay} renders only the isolated Games resources with the registered host and prefix`, () => {
    assert.deepEqual(docs.map(({ kind }) => kind).sort(), ['ConfigMap', 'ConfigMap', 'Deployment', 'Ingress', 'NetworkPolicy', 'Service']);
    for (const { metadata } of docs) assert.equal(metadata.namespace, namespace);
    const labels = { 'app.kubernetes.io/name': 'spa' };
    for (const kind of ['Deployment', 'Ingress', 'NetworkPolicy', 'Service']) assert.deepEqual(find(kind).metadata.labels, labels);
    assert.deepEqual(deploy.spec.selector.matchLabels, labels);
    assert.deepEqual(deploy.spec.template.metadata.labels, labels);
    assert.deepEqual(find('NetworkPolicy').spec.podSelector.matchLabels, labels);
    assert.deepEqual(find('Service').spec.selector, labels);
    const ingress = find('Ingress').spec;
    assert.equal(ingress.ingressClassName, 'traefik');
    assert.deepEqual(ingress.tls, [{ hosts: [site.host], secretName: tls }]);
    assert.deepEqual(ingress.rules, [{
      host: site.host,
      http: { paths: [{ path: '/', pathType: 'Prefix', backend: { service: { name: 'spa', port: { name: 'http' } } } }] },
    }]);
    assert.deepEqual(web.readinessProbe.httpGet, { path: '/index.html', port: 'http', httpHeaders: [{ name: 'Host', value: site.host }] });
    assert.equal(nginx['site.inc'], `server_name ${site.host};\n`);
    assert.equal(site.readAccess, 'anonymous');
    assert.equal(site.writeAccess, 'public-read');
    assert.deepEqual(check.args, [
      '/check/check.mjs', '/trust/trust.json', '/site', `https://sentropic-apps-spa.s3.bhs.io.cloud.ovh.net/${site.folder}`,
    ]);
    assert.equal(volume('release-trust').configMap.name, 'spa-release-trust');
    assert.deepEqual(Object.keys(verifier).sort(), ['archive.mjs', 'check.mjs', 'mime.types']);
    assert.deepEqual(Object.keys(nginx).sort(), ['00-main.conf', 'site.inc', 'spa.conf']);
  });

  test(`${overlay} uses pinned images and meets the pod security and resource limits`, () => {
    assert.deepEqual(pod.containers.map(({ name, image }) => [name, image]), pinned);
    assert.equal(pod.automountServiceAccountToken, false);
    assert.deepEqual(pod.securityContext, {
      runAsNonRoot: true, runAsUser: 65532, runAsGroup: 65532, fsGroup: 65532,
      seccompProfile: { type: 'RuntimeDefault' },
    });
    assert.deepEqual(pod.containers.map(({ resources }) => resources.limits), [
      { cpu: '100m', memory: '96Mi' }, { cpu: '100m', memory: '416Mi' },
    ]);
    assert.equal(web.env, undefined);
    assert.deepEqual(check.env, [{ name: "NODE_OPTIONS", value: "--max-old-space-size=192" }]);
    assert.equal(volume("site").emptyDir.sizeLimit, "640Mi");
    assert.equal(volume("tmp").emptyDir.sizeLimit, "64Mi");
    for (const container of pod.containers) {
      assert.deepEqual(container.securityContext, {
        allowPrivilegeEscalation: false, capabilities: { drop: ['ALL'] }, readOnlyRootFilesystem: true,
      });
      assert.equal(container.envFrom, undefined);
    }
    assert.deepEqual(web.volumeMounts.find(({ name }) => name === 'site'), { name: 'site', mountPath: '/site', readOnly: true });
    assert.deepEqual(pod.volumes.filter(({ emptyDir }) => emptyDir).map(({ name }) => name).sort(), ['site', 'tmp']);
    assert.ok(pod.volumes.every(({ configMap, emptyDir }) => configMap || emptyDir));
  });

  test(`${overlay} serves verified static files, including range requests and release status`, () => {
    const source = new URL('../../../scripts/deploy/publisher/release-check/mime.types', import.meta.url);
    assert.equal(verifier['mime.types'], readFileSync(source, 'utf8'));
    assert.deepEqual(web.volumeMounts.find(({ name }) => name === 'release-check'),
      { name: 'release-check', mountPath: '/check', readOnly: true });
    const config = nginx['spa.conf'];
    const maps = nginx['00-main.conf'];
    assert.match(config, /include \/check\/mime\.types;/);
    assert.match(config, /add_header X-Content-Type-Options "nosniff" always;/);
    assert.match(config, /add_header Cache-Control \$spa_cache_control always;/);
    assert.match(maps, /~\^\(200\|206\|304\):\/assets\/ "public, max-age=31536000, immutable";/);
    assert.match(maps, /default "no-store";/);
    assert.match(maps, /~\^\/assets\/ \$uri;/);
    assert.match(config, /root \/site\/current;\s+try_files \/files\$spa_upstream_path \/former\/files\$spa_upstream_path =404;/);
    assert.match(config, /location = \/\.release\.json \{\s+root \/site\/current\/files;\s+try_files \/\.release\.json =404;/);
    assert.match(config, /location = \/\.well-known\/assetlinks\.json \{\s+root \/site\/current\/files;\s+try_files \/\.well-known\/assetlinks\.json =404;/);
    assert.match(config, /max_ranges 1;/);
    assert.doesNotMatch(config, /proxy_pass|proxy_force_ranges|gzip_types/);
    assert.doesNotMatch(maps, /gzip_types[^;]*audio\//);
    assert.equal(CONTENT_TYPES['.flac'], 'audio/flac');
    assert.equal(CONTENT_TYPES['.mp3'], 'audio/mpeg');
    assert.equal(CONTENT_TYPES['.md'], 'text/plain; charset=utf-8');
    assert.equal(CONTENT_TYPES['.car'], 'application/octet-stream');
    assert.match(config, /add_header Permissions-Policy "[^"]*magnetometer=\(\)[^"]*" always;/);
    assert.match(config, /add_header Permissions-Policy "[^"]*\$spa_payment_policy[^"]*" always;/);
    assert.match(maps, /map \$spa_upstream_path \$spa_payment_policy \{\s+\/index\.html "payment=\(self\)";\s+default "payment=\(\)";\s+\}/);
    assert.match(maps, /gzip_comp_level 6;/);
    assert.match(config, /add_header X-Robots-Tag \$spa_robots always;/);
    assert.match(maps, /games-preprod\.sent-tech\.ca "noindex, nofollow";/);
  });
}
