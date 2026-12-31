import { randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual as equal } from 'node:util';
import { pathToFileURL } from 'node:url';
import { currentRepository } from '../publisher/scripts/repository.mjs';
import { manifestFor, publicFile, readJson, sha256 } from '../releases.mjs';
import { connect, observe, observeLegacy, podSpec, resource, settled, strip } from './kube.mjs';
import { guardQuota } from './quota.mjs';
import legacyFile from './legacy-production.json' with { type: 'json' };
import { cleanLegacyObject } from './record-legacy.mjs';
import { renderRevision, serverBytes, sourceVariable, status, validateBundle, validateLegacy, validatePlan } from './render.mjs';
import site from './site.json' with { type: 'json' };
import { hash, proveImages, requireRelease as need } from './verify.mjs';

const primary = 'deployment/' + site.deployment;
const lockKey = 'configmap/' + site.lock;
const equivalent = (actual, expected) => actual && !actual.metadata.deletionTimestamp && equal(strip(actual), strip(expected));
const stamp = (deployment, pod) => [deployment.metadata.uid, deployment.metadata.generation, pod.metadata.uid];
// Not a signature: anyone with the plan can recompute this token. Production
// rechecks the live preproduction status inside the approved environment;
// that recheck, not this token, is what binds the two runs.
const planToken = plan => hash(JSON.stringify([plan.server, plan.content, plan.manifest]));
// Production with a cluster account: an update needs the preproduction
// token and served status. A same-version release needs no token (the
// preproduction job is skipped, as on main) but preproduction must be
// readable, unless this run repairs the server (scope=server). A return
// needs neither, as on main.
export function preprodGate(direction, scope) {
  if (direction === 'return' || direction === 'same' && scope === 'server') return 'none';
  if (direction === 'same') return 'readable';
  return 'token';
}
// A server-only run needs the checked content already online: either the
// served baseline is that content, or no release status is served at all
// (404/503, so `before` is null) and the bucket pointer already names it.
// The second case is the repair path for a tier whose server is down.
export async function serverOnlyContentOnline(before, content, pointer) {
  return before === content || (before === null && await pointer(content));
}
const versionAt = (object, replicas) => ({ ...object, spec: { ...object.spec, replicas } });

function staticMatches(live, desired, dry = false) {
  if (!live) return false;
  if (desired.kind !== 'Service') return equivalent(live, desired);
  const { clusterIP, clusterIPs, ipFamilies, ipFamilyPolicy, internalTrafficPolicy, sessionAffinity, type, ...spec } = live.spec;
  const allocated = typeof clusterIP === 'string' && clusterIP !== 'None' && clusterIPs?.[0] === clusterIP &&
    ipFamilies?.length === 1 && clusterIPs.length === 1 && ['IPv4', 'IPv6'].includes(ipFamilies[0]);
  return (allocated || dry && !clusterIP && !clusterIPs?.length && !ipFamilies?.length) &&
    (ipFamilyPolicy === 'SingleStack' || dry && !ipFamilyPolicy) && type === 'ClusterIP' && internalTrafficPolicy === 'Cluster' &&
    sessionAffinity === 'None' && equivalent({ ...live, spec }, {
      ...desired, spec: { ...desired.spec, ports: desired.spec.ports.map(port => ({ protocol: 'TCP', ...port })) },
    });
}

// Only Kubernetes defaults may appear during server-side admission.
function deploymentMatches(admitted, desired) {
  const normalized = object => {
    const copy = structuredClone(strip(object));
    const ignoreDefaults = (target, defaults) => {
      for (const [key, value] of Object.entries(defaults)) {
        if (target[key] === value) delete target[key];
      }
    };
    ignoreDefaults(copy.spec, { progressDeadlineSeconds: 600, revisionHistoryLimit: 10, minReadySeconds: 0 });
    const pod = podSpec(copy);
    ignoreDefaults(pod, {
      dnsPolicy: 'ClusterFirst', restartPolicy: 'Always', schedulerName: 'default-scheduler',
      enableServiceLinks: true, preemptionPolicy: 'PreemptLowerPriority',
    });
    for (const container of pod.containers) {
      ignoreDefaults(container, {
        imagePullPolicy: 'IfNotPresent', terminationMessagePath: '/dev/termination-log', terminationMessagePolicy: 'File',
      });
      for (const port of container.ports ?? []) ignoreDefaults(port, { protocol: 'TCP' });
      for (const probe of [container.livenessProbe, container.readinessProbe].filter(Boolean)) {
        ignoreDefaults(probe, { failureThreshold: 3, successThreshold: 1, timeoutSeconds: 1, initialDelaySeconds: 0 });
        ignoreDefaults(probe.httpGet, { scheme: 'HTTP' });
      }
    }
    for (const volume of pod.volumes) if (volume.configMap) ignoreDefaults(volume.configMap, { defaultMode: 420 });
    return copy;
  };
  return !admitted.metadata.deletionTimestamp && equal(normalized(admitted), normalized(desired));
}

async function githubRunFinished(runId) {
  const { GH_TOKEN } = process.env;
  if (!GH_TOKEN || !/^\d+$/.test(runId)) return false;
  try {
    const response = await fetch(`https://api.github.com/repos/${currentRepository()}/actions/runs/${runId}`, {
      headers: { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json' },
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    return response.ok && (await response.json()).status === 'completed';
  } catch {
    return false;
  }
}

async function acquire(api, ns, record, runFinished) {
  const current = await api.get(lockKey);
  if (current?.data?.owner) {
    // A lock may be taken over only when its run is finished: a completed
    // GitHub run, or a previous attempt of this very run (attempts are
    // sequential, so that attempt is over). A still-running run never is.
    const held = current.data;
    const finished = typeof held.runId === 'string' && held.runId !== '' &&
      (held.runId === record.runId
        ? /^\d+$/.test(held.attempt ?? '') && Number(held.attempt) < Number(record.attempt)
        : await runFinished(held.runId));
    need(finished && !current.metadata.deletionTimestamp, 'Another release holds the namespace lock.');
  } else {
    need(!current || (typeof current.data?.owner === 'string' && current.data.owner === '' &&
      !current.metadata.deletionTimestamp), 'Another release holds the namespace lock.');
  }
  const object = {
    apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: site.lock, namespace: ns }, data: record,
  };
  if (current) await api.replace(object, current);
  else await api.write('create', object);
  return async () => {
    const held = await api.get(lockKey);
    need(held?.data?.owner === object.data.owner, 'The release lost its namespace lock.');
    await api.replace({ ...object, data: { owner: '' } }, held);
  };
}

export async function release({
  api, plan, tier, verifyImage = proveImages, served, baselineCheck, publish, check, pointer,
  pause = sleep, now = Date.now, print = console.log, lock = {}, runFinished = githubRunFinished, legacy = null,
  direction = plan.direction, preprodProof,
}) {
  validatePlan(plan);
  const { namespace, bootstrap: mayBootstrap } = site[tier];
  const { from, revision, baseline, desired, before, pairedReturn } = plan[tier];
  const next = validateBundle(desired, tier, revision);
  const legacyBundle = legacy ? validateLegacy(legacy, tier) : null;
  need(!legacyBundle || tier === 'production', 'A legacy takeover is production only.');
  need(!legacyBundle || plan[tier].statusWasMissing,
    'The legacy server applies only while no release status is served.');
  const old = legacyBundle ?? validateBundle(baseline, tier, from);
  const published = plan.scope !== 'server';
  need(!pairedReturn || plan.scope === 'both' && before !== plan.content, 'Invalid paired return.');
  const changed = legacyBundle ? true : serverBytes(baseline, tier) !== serverBytes(desired, tier);
  const images = { ...(!legacyBundle && await verifyImage(old.images)), ...(changed ? await verifyImage(next.images) : {}) };
  need([legacyBundle ? next.images : old.images, next.images].every(refs => Object.values(refs).every(ref => images[ref]?.length)),
    'Image proof is incomplete.');

  const wait = async (seconds, test, failure) => {
    const deadline = now() + seconds * 1000;
    for (;;) {
      const value = await test();
      if (value) return value;
      if (now() >= deadline) break;
      await pause(3000);
    }
    need(false, failure);
  };
  const publicChecks = (digest, source) => wait(180, async () => {
    try {
      await served(digest, source);
      return true;
    } catch {
      return false;
    }
  }, 'The public site did not serve the checked server and content.');

  const running = (expected, fresh) => wait(180, async () => {
    const live = await api.get(primary);
    if (!equivalent(live, expected)) return false;
    const pod = legacyBundle && equivalent(live, legacyBundle.deployment)
      ? await observeLegacy(api, live) : await observe(api, live, images, fresh);
    return pod && stamp(live, pod);
  }, 'Server rollout did not settle with a ready pod running the proven images.');

  // A live Deployment assembled from the cluster is one of our renders
  // only when it equals, byte for byte after cleaning Kubernetes
  // defaults, the real Git render of its announced revision made for
  // this run (the baseline render for `from`, the desired render for
  // the wanted revision, or a fresh Git render of the announced
  // revision itself when it is an ancestor of this main checkout: an
  // installation cut midway can leave such a revision live and
  // unsettled while an older one still serves). An unknown revision,
  // an added command or variable, or a changed ConfigMap is refused.
  const announcedRenders = new Map();
  const renderAnnounced = revision => {
    if (!announcedRenders.has(revision)) {
      let bundle = null;
      if (/^[a-f0-9]{40}$/.test(revision)) {
        try {
          execFileSync('git', ['merge-base', '--is-ancestor', revision, 'HEAD'], { stdio: 'ignore' });
          execFileSync('git', ['merge-base', '--is-ancestor', site.baseline, revision], { stdio: 'ignore' });
          const work = mkdtempSync(join(tmpdir(), 'games-announced-'));
          try {
            bundle = renderRevision(revision, work)[tier];
          } finally {
            rmSync(work, { recursive: true, force: true });
          }
        } catch {
          bundle = null;
        }
      }
      announcedRenders.set(revision, bundle);
    }
    return announcedRenders.get(revision);
  };
  const ourRender = async current => {
    if (!current || current.metadata.deletionTimestamp || current.spec.replicas !== 1) return false;
    try {
      const pod = podSpec(current);
      const revision = pod.containers[1]?.env?.find(entry => entry.name === sourceVariable)?.value ?? site.baseline;
      const objects = [current];
      for (const object of old.staticObjects) {
        const live = await api.get(resource(object));
        if (!live) return false;
        objects.push(live);
      }
      for (const name of ['nginx-conf', 'release-check']) {
        const volume = pod.volumes.find(entry => entry.name === name);
        if (!volume?.configMap) continue;
        const live = await api.get('configmap/' + volume.configMap.name);
        if (!live) return false;
        objects.push(live);
      }
      const expected = revision === from ? baseline :
        revision === plan[tier].revision ? desired : renderAnnounced(revision);
      if (!expected) return false;
      const cleaned = bundle => bundle.map(cleanLegacyObject);
      return serverBytes(cleaned(objects), tier) === serverBytes(cleaned(expected), tier);
    } catch {
      return false;
    }
  };

  // Compare all live members before taking the lock or changing any serving object.
  let restartNoted = false;
  let replaceNoted = false;
  const inspect = async () => {
    const current = await api.get(primary);
    const restartedAt = current?.spec.template.metadata.annotations?.['kubectl.kubernetes.io/restartedAt'];
    if (restartedAt && !restartNoted) {
      restartNoted = true;
      print('Note: the live Deployment carries a manual rollout restart annotation ' +
        `(kubectl.kubernetes.io/restartedAt: ${restartedAt}); it is accepted and ignored.`);
    }
    const empty = mayBootstrap && !before && published && (!current || current.spec.replicas === 0);
    // An interrupted rollout left the wanted spec live but unsettled: a later
    // run continues it instead of refusing, on every tier. The saved compare
    // below still refuses any live spec that is not exactly the wanted one.
    const desiredInPlace = !empty && current &&
      !current.metadata.deletionTimestamp && !settled(current) && equivalent(current, next.deployment);
    // A server broken by an interruption is neither the baseline nor the
    // wanted revision, but a render of ours left unsettled. Once this run
    // holds the namespace lock (the second inspect) it may be replaced by
    // the newer wanted revision; the first inspect only recognises it so
    // the lock can be taken.
    const replaceable = !empty && !desiredInPlace && current && !settled(current) &&
      await ourRender(current);
    if (replaceable && !replaceNoted) {
      replaceNoted = true;
      print('The live server is an unsettled earlier render of ours. ' +
        'It will be replaced by the wanted revision under the namespace lock.');
    }
    const expected = empty || desiredInPlace || replaceable ? next : old;
    const existing = new Map();
    const missing = [];
    for (const object of [...expected.staticObjects, ...expected.maps, ...next.maps]) {
      if (existing.has(resource(object))) {
        const prior = existing.get(resource(object));
        need(equal(prior, object), 'Two server revisions use the same name for different data.');
        continue;
      }
      existing.set(resource(object), object);
      const live = await api.get(resource(object));
      if (!live) {
        need(empty || replaceable || (object.kind === 'ConfigMap' &&
          (next.maps.includes(object) || !expected.maps.includes(object))), 'A baseline resource is missing: ' + resource(object));
        missing.push(object);
      } else {
        need(staticMatches(live, object), 'A live resource differs from the approved baseline: ' + resource(object));
      }
    }
    need(equal(old.staticObjects, next.staticObjects), 'The platform must reconcile changes to the public route, service or network policy.');
    let saved, ready;
    if (current && replaceable) {
      // No baseline compare or readiness proof: the unsettled render is
      // recognised as ours above and replaced under the lock below.
    } else if (current) {
      const expectedDeployment = empty ? versionAt(expected.deployment, 0) : expected.deployment;
      saved = await api.replace(expectedDeployment, current, true);
      need(deploymentMatches(saved, expectedDeployment) && equivalent(current, saved), 'The live Deployment differs from the approved baseline.');
      if (!empty && !desiredInPlace) {
        ready = legacyBundle ? await observeLegacy(api, current) : await observe(api, current, images, false);
        need(ready, 'The baseline pod is not ready or differs from the approved Deployment.');
      }
      if (empty) need(settled(current, 0), 'The previous bootstrap has not stopped.');
    } else {
      need(empty, 'The production Deployment is missing or server-only bootstrap was requested.');
    }
    const installing = Boolean(empty || replaceable || changed && !desiredInPlace);
    const creates = { configmaps: (await api.get(lockKey)) ? 0 : 1, replicasets: installing ? 1 : 0 };
    const plural = { Deployment: 'deployments', ConfigMap: 'configmaps', Service: 'services', Ingress: 'ingresses',
      NetworkPolicy: 'networkpolicies' };
    for (const { kind } of [...missing, ...(!current ? [next.deployment] : [])]) {
      creates[plural[kind]] = (creates[plural[kind]] ?? 0) + 1;
    }
    guardQuota(await api.list('resourcequotas'), installing ? podSpec(next.deployment) : null, creates);
    for (const object of missing) {
      need(staticMatches(await api.write('create', object, true), object, true),
        'Admission changed a server resource: ' + resource(object));
    }
    const trial = installing ? current ? await api.replace(next.deployment, current, true) :
      await api.write('create', next.deployment, true) : saved;
    need(!installing || deploymentMatches(trial, next.deployment), 'Admission changed the requested Deployment.');
    await baselineCheck(before, !ready);
    return { current, ready, installing, trial, missing, recovering: desiredInPlace, replaceable };
  };
  const checked = await inspect();
  const lockRecord = {
    owner: randomUUID(), runId: String(lock.runId ?? ''), attempt: String(lock.attempt ?? ''),
    since: new Date(now()).toISOString(),
  };
  const unlock = await acquire(api, namespace, lockRecord, runFinished);
  let hold = false;
  try {
    const state = await inspect();
    if (state.replaceable) {
      need((await api.get(lockKey))?.data.owner === lockRecord.owner,
        'A broken server may only be replaced while this run holds the namespace lock.');
    }
    need(state.current?.metadata.uid === checked.current?.metadata.uid &&
      state.current?.metadata.generation === checked.current?.metadata.generation &&
      state.ready?.metadata.uid === checked.ready?.metadata.uid, 'The live server changed while acquiring the lock.');
    const { current, ready, installing, trial, missing, recovering, replaceable } = state;
    let attempted = false, publishing = false;
    try {
      for (const object of missing) {
        const installed = await api.write('create', object);
        need(staticMatches(installed, object), 'An installed resource differs: ' + resource(object));
      }
      let beforeProof;
      if (installing) {
        attempted = true;
        if (legacyBundle && current) {
          // Save the exact live legacy objects before the first change. An
          // interrupted takeover that already saved them resumes only when
          // the snapshot still describes the live server.
          const saved = [];
          for (const object of [...old.staticObjects, ...old.maps]) saved.push(strip(await api.get(resource(object))));
          saved.push(strip(current));
          const snapshot = {
            apiVersion: 'v1', kind: 'ConfigMap',
            metadata: { name: site.legacySnapshot, namespace },
            data: { 'objects.json': JSON.stringify(saved) },
          };
          const key = 'configmap/' + site.legacySnapshot;
          const existing = await api.get(key);
          if (existing) {
            need(existing.data?.['objects.json'] === snapshot.data['objects.json'],
              'A different legacy snapshot already exists in the namespace.');
          } else {
            const installed = await api.write('create', snapshot);
            need(installed.data?.['objects.json'] === snapshot.data['objects.json'], 'The legacy snapshot differs.');
            print('Saved the live legacy server in ' + key + ' before the takeover.');
          }
        }
        if (current) await api.replace(next.deployment, current);
        else await api.write('create', next.deployment);
        if ((ready || replaceable) && !pairedReturn) {
          beforeProof = await running(trial, true);
          if (before) await publicChecks(before, revision);
        }
      } else {
        print('Server bytes unchanged. No installation.');
        if (ready) beforeProof = stamp(current, ready);
      }
      if (published) {
        publishing = true;
        await publish({ bootstrap: !ready, before });
      }
      const after = await running(trial, installing || recovering);
      need(!beforeProof || equal(beforeProof, after), 'The verified server changed during publication.');
      await publicChecks(plan.content, revision);
      await check();
      for (const object of [...next.staticObjects, ...next.maps]) {
        need(staticMatches(await api.get(resource(object)), object), 'A server resource changed after rollout.');
      }
      return planToken(plan);
    } catch (error) {
      if (attempted || recovering) {
        try {
          // Once the pointer moves, keep the verified server. The older server
          // might not have room for the new release, even if the content check failed.
          const beforeStillSelected = !ready || !publishing || await pointer(before);
          if (!beforeStillSelected && (!pairedReturn || !await pointer(plan.content))) {
            print('Publication may have switched the pointer. Leaving the server in place.');
            throw error;
          }
          const live = await api.get(primary);
          if (current && !recovering && equivalent(live, current)) throw error;
          if (!live && !current) throw error;
          need(equivalent(live, trial) && (!current || live.metadata.uid === current.metadata.uid),
            'Server changed during release. Refused to overwrite it.');
          if ((recovering || replaceable) && before) {
            // The wanted server is already live (or replaced a broken one).
            // Leave it for a later run to continue rather than taking a
            // released site down.
            print('The wanted server stays in place. A later run continues the rollout.');
            throw error;
          }
          if (ready) {
            await api.replace(strip(current), live);
            await running(current, false);
            await publicChecks(beforeStillSelected ? before : plan.content, from);
          } else {
            await api.replace(versionAt(strip(live), 0), live);
            await wait(180, async () => settled(await api.get(primary), 0), 'Bootstrap did not stop.');
          }
          print('Returned the server to its previous state.');
        } catch (restoreError) {
          if (restoreError !== error) {
            hold = true;
            throw new AggregateError([error, restoreError], 'Release and automatic server return failed. The namespace lock is held.');
          }
        }
      }
      throw error;
    }
  } finally {
    if (!hold) await unlock();
  }
}

async function runPublish(environment, output, bootstrap) {
  const env = { ...process.env, GAMES_BOOTSTRAP: bootstrap ? 'true' : '' };
  delete env.KUBECONFIG;
  const child = spawn(process.execPath, ['scripts/deploy/publish.mjs', environment, output], { stdio: 'inherit', env });
  await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error('Content publication failed.')));
  });
}

async function main() {
  const [, , tier, output] = process.argv;
  const config = site[tier];
  const { KUBECONFIG, GAMES_KUBE_SERVER, PREPROD_PROOF, SPA_SITE_URL, SPA_SITE_FOLDER, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
  const plan = readJson(join(output, 'server.json'));
  const content = readJson(join(output, 'plan.json'));
  need(plan.content === content.candidate.digest && plan.manifest === content.candidate.manifestDigest &&
    config && (!plan[tier].pairedReturn || content.direction === 'return') && SPA_SITE_URL?.replace(/\/$/, '') === 'https://' + config.host && SPA_SITE_FOLDER === config.folder &&
    (plan.scope === 'server' || Object.entries(site.storage).every(([key, value]) => process.env[key]?.replace(/\/$/, '') === value)),
  'The server target or signed release differs from the approved plan.');
  const url = 'https://' + config.host;
  const signedHome = async release => {
    const index = manifestFor(output, release).files.find(file => file.path === 'index.html');
    return index?.sha256 === sha256(await publicFile(url, ''));
  };
  const legacyBaseline = tier === 'production' && plan.production.statusWasMissing &&
    plan.production.from === site.baseline && plan.production.revision !== site.baseline;
  const served = async (digest, source, at = tier) => {
    const live = await status(at);
    if (!live && legacyBaseline && at === tier && source === site.baseline && digest === content.previous.digest) {
      need(await signedHome(content.previous) && await pointer(digest), 'The legacy server no longer serves the signed baseline.');
      return;
    }
    need(live?.digest === digest && (live.server ?? site.baseline) === source, 'The public site does not serve the checked server and content.');
  };
  // As on main, a return skips preproduction: production needs no
  // preproduction token or status for it, only its own approval. Without a
  // cluster account the content-only path below rechecks the token, and
  // like main it does not read the preproduction status here.
  const gate = preprodGate(content.direction, plan.scope);
  if (tier === 'production' && KUBECONFIG && gate === 'token') {
    need(PREPROD_PROOF === planToken(plan), 'Missing matching preproduction token.');
    await served(plan.content, plan.preproduction.revision, 'preproduction');
  } else if (tier === 'production' && KUBECONFIG && gate === 'readable') {
    const live = await status('preproduction').catch(() => null);
    need(live, 'Preproduction is unreadable for a same-version production release. ' +
      'Repair both tiers with a server-only Deploy, or start a new Deploy once preproduction is readable.');
  }
  const pointer = async before => {
    try {
      const response = await fetch(site.bucket + '/' + config.folder + '/release.txt', {
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
      });
      return before ? response.ok && (await response.text()).split('\n')[0] === before : response.status === 404;
    } catch {
      return false;
    }
  };
  const baselineCheck = async (before, bootstrap) => {
    const current = await status(tier);
    need(((current?.digest ?? null) === before || (!current && legacyBaseline)) &&
      (current?.server ?? site.baseline) === plan[tier].from,
      'The public baseline changed since approval preparation.');
    if (tier === 'production') {
      need(await signedHome(content.previous) && await pointer(content.previous.digest),
        'The production home page or bucket pointer differs from the signed baseline.');
    }
    if (plan.scope === 'server') need(await serverOnlyContentOnline(before, plan.content, pointer), 'Server-only changes require the checked content already online.');
    if (!bootstrap) need(before, 'The baseline server has no verified release status.');
    if (before) need(await pointer(before), 'The bucket pointer differs from the active release.');
  };
  need(!legacyFile.filled || Array.isArray(legacyFile.objects),
    'The expected legacy production server file is malformed.');
  // The recorded legacy server describes only the server live while
  // /.release.json is missing. Once a status is served, later releases
  // use their rendered baseline and the filled file never blocks them.
  const legacy = tier === 'production' && legacyFile.filled && plan.production.statusWasMissing
    ? legacyFile.objects : null;
  if (tier === 'production' && KUBECONFIG && !legacyFile.filled) {
    // No takeover is recognised yet: publish the content only, exactly as
    // the tool on main does, and do not touch the production server at all.
    console.log('The expected legacy production server is not filled yet ' +
      '(scripts/deploy/server/legacy-production.json). Publishing content without touching the server.');
    await runPublish(config.environment, output, false);
    need(await signedHome(content.candidate), 'The public home page differs from the checked release.');
    const missing = await fetch(url + '/assets/games-deploy-missing.probe', {
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    need(missing.status === 404, 'The server does not return 404 for a missing asset.');
    writeFileSync(process.env.GITHUB_OUTPUT, 'proof=' + planToken(plan) + '\n', { flag: 'a' });
    return;
  }
  const api = await connect({ tier, kubeconfig: KUBECONFIG, server: GAMES_KUBE_SERVER });
  const proof = await release({
    api, plan, tier, served, baselineCheck, pointer, direction: content.direction, preprodProof: PREPROD_PROOF,
    legacy: tier === 'production' ? legacy : null,
    lock: { runId: GITHUB_RUN_ID, attempt: GITHUB_RUN_ATTEMPT },
    publish: ({ bootstrap }) => runPublish(config.environment, output, bootstrap),
    check: async () => {
      need(await signedHome(content.candidate), 'The public home page differs from the checked release.');
      const missing = await fetch(url + '/assets/games-deploy-missing.probe', {
        redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      need(missing.status === 404, 'The server does not return 404 for a missing asset.');
    },
  });
  writeFileSync(process.env.GITHUB_OUTPUT, 'proof=' + proof + '\n', { flag: 'a' });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
