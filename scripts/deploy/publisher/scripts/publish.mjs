#!/usr/bin/env node
// Publish one signed SPA release archive to S3. See README.md in this folder.
import { spawnSync } from 'node:child_process';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { get as httpsGet, Agent as HttpsAgent } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as waitFor } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { currentRepository, defaultRepository, releaseProvenance, repositories, workflowIdentities } from './repository.mjs';
import { isReturn, mustFollow } from '../release-check/check.mjs';

import { checkManifestAgainstFiles, parseManifest, parseTarGzip } from '../release-check/archive.mjs';
export { CONTENT_TYPES, checkManifestAgainstFiles, parseManifest, parseTarGzip } from '../release-check/archive.mjs';

const SITE_FIELDS = new Set(['app', 'folder', 'host', 'repository', 'workflowIdentity',
  'oidcIssuer', 'archiveName', 'archivePattern', 'maxArchiveBytes', 'maxTotalBytes', 'maxFiles', 'readAccess', 'writeAccess']);
export const SLSA_PREDICATE_TYPE = 'https://slsa.dev/provenance/v1';
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const rfc3986 = (v) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const fail = (msg) => { throw new Error(msg); };

const requestTimeoutMs = 20_000;
const networkCodes = new Set(['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT', 'EAI_AGAIN',
  'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);

export class RequestFailure extends Error {
  constructor(operation, path, reason, status) {
    super(`${operation} ${path}: ${reason}`);
    this.status = status;
  }
}

export class ExhaustedRequestFailure extends RequestFailure {}
export class PublicationReadMismatch extends RequestFailure {}
export class PublicationLockError extends Error {}

export class PostSwitchFailure extends Error {
  constructor(cause, signal) {
    super(cause.message, { cause });
    this.signal = signal;
  }
}

export async function retryRequest(operation, path, run, {
  wait = waitFor, signal, beforeAttempt, timeoutMs = requestTimeoutMs, delays = [500, 1500],
  publicRead = false,
} = {}) {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    await beforeAttempt?.(attempt);
    const timeout = AbortSignal.timeout(timeoutMs);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      requestSignal.throwIfAborted();
      const result = await run(requestSignal);
      requestSignal.throwIfAborted();
      return result;
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof RequestFailure) throw error;
      const status = Number.isInteger(error?.status) ? error.status : undefined;
      const timedOut = timeout.aborted || error?.name === 'TimeoutError';
      const transient = status !== undefined ? [408, 425, 429].includes(status) || (status >= 500 && status < 600) :
        timedOut || networkCodes.has(error?.cause?.code ?? error?.code) ||
        (error instanceof TypeError && ((!error.cause && ['fetch failed', 'terminated'].includes(error.message)) || publicRead)) ||
        (publicRead && error?.name === 'AbortError');
      const reason = status !== undefined ? `HTTP ${status}` : timedOut ? 'request timed out' :
        transient ? 'network request failed' : 'request failed';
      if (!transient) throw new RequestFailure(operation, path, reason, status);
      if (attempt >= delays.length) throw new ExhaustedRequestFailure(operation, path, reason, status);
      await wait(delays[attempt], undefined, { signal });
    }
  }
}

// A single deadline covers all workers and stages. Each failed read waits only for its next attempt.
export async function readForPublication(operation, path, read, {
  signal, wait = waitFor, retryMs = 1000, beforeRead,
  shouldRetry = (error) => error instanceof ExhaustedRequestFailure ||
    error instanceof PublicationReadMismatch || error.status === 404,
}) {
  let lastFailure;
  const checkDeadline = () => {
    if (!signal.aborted) return;
    if (signal.reason?.name === 'TimeoutError') {
      if (lastFailure)
        throw new Error(`${lastFailure.message} (post-switch read deadline reached)`, { cause: lastFailure });
      throw new RequestFailure(operation, path, 'post-switch read deadline reached');
    }
    signal.throwIfAborted();
  };
  for (;;) {
    checkDeadline();
    try {
      await beforeRead?.(lastFailure !== undefined);
      return await retryRequest(operation, path, read, { signal, delays: [], publicRead: true });
    } catch (error) {
      checkDeadline();
      if (!shouldRetry(error)) throw error;
      lastFailure = error;
    }
    try { await wait(retryMs, undefined, { signal }); } catch (error) {
      checkDeadline();
      throw error;
    }
  }
}

export async function readInParallel(files, read, signal) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(8, files.length) }, async () => {
    while (!signal.aborted && next < files.length) await read(files[next++]);
  }));
  signal.throwIfAborted();
}

function checkResponse(response, expect404 = false, operation = 'public GET') {
  if (response.ok) return response;
  void response.body?.cancel().catch(() => {});
  if (expect404 && response.status === 404) return null;
  throw Object.assign(new Error(`${operation}: HTTP ${response.status}`), { status: response.status });
}

export function validateSites(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('sites.json: top level must be an object');
  for (const k of Object.keys(data)) if (!['sites', 'workflowIdentity'].includes(k)) fail(`sites.json: unknown field ${k}`);
  if (!Array.isArray(data.sites) || data.sites.length === 0) fail('sites.json: sites must be a nonempty array');
  const seen = { app: new Set(), folder: new Set(), host: new Set() };
  const shared = 'workflowIdentity' in data ? identityList(data.workflowIdentity) : undefined;
  return data.sites.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail('sites.json: each site must be an object');
    const s = shared ? { repository: defaultRepository, workflowIdentity: shared, ...entry } : { ...entry };
    for (const k of Object.keys(s)) if (!SITE_FIELDS.has(k)) fail(`sites.json: unknown field ${k}`);
    for (const k of ['app', 'folder', 'host', 'repository', 'workflowIdentity', 'oidcIssuer',
      'maxArchiveBytes', 'maxTotalBytes', 'maxFiles', 'readAccess', 'writeAccess']) if (!(k in s)) fail(`sites.json: missing field ${k}`);
    if (!('archivePattern' in s) && !('archiveName' in s)) fail('sites.json: missing field archivePattern');
    if (!/^[a-z0-9][a-z0-9-]*$/.test(s.app)) fail(`sites.json: bad app ${s.app}`);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(s.folder)) fail(`sites.json: bad folder ${s.folder}`);
    if (!/^[a-z0-9.-]+$/.test(s.host) || s.host.includes('..')) fail(`sites.json: bad host ${s.host}`);
    if (!repositories.includes(s.repository)) fail(`sites.json: bad repository ${s.repository}`);
    s.workflowIdentity = identityList(s.workflowIdentity);
    if (typeof s.oidcIssuer !== 'string' || !s.oidcIssuer) fail('sites.json: bad oidcIssuer');
    if ('archiveName' in s && (typeof s.archiveName !== 'string' || !s.archiveName.endsWith('.tar.gz') || s.archiveName.includes('/')))
      fail('sites.json: archiveName must be a plain .tar.gz file name');
    if ('archivePattern' in s) {
      const p = s.archivePattern;
      if (typeof p !== 'string' || !p.startsWith('^') || !p.endsWith('$') || !p.endsWith('\\.tar\\.gz$'))
        fail('sites.json: bad archivePattern (anchored, ending in \\.tar\\.gz$, required)');
      try { new RegExp(p); } catch { fail('sites.json: bad archivePattern (not a valid RegExp)'); }
    }
    for (const k of ['maxArchiveBytes', 'maxTotalBytes', 'maxFiles'])
      if (!Number.isSafeInteger(s[k]) || s[k] <= 0) fail(`sites.json: bad ${k}`);
    if (!['anonymous', 'authenticated'].includes(s.readAccess)) fail('sites.json: bad readAccess');
    if (!['public-read', 'none'].includes(s.writeAccess)) fail('sites.json: writeAccess must be public-read or none');
    if (s.readAccess === 'anonymous' && s.writeAccess === 'none')
      fail('sites.json: an anonymous site requires public-read writes');
    if (s.maxTotalBytes > s.maxArchiveBytes * 10) fail('sites.json: maxTotalBytes implausible');
    for (const k of ['app', 'folder', 'host']) {
      if (seen[k].has(s[k])) fail(`sites.json: duplicate ${k} ${s[k]}`);
      seen[k].add(s[k]);
    }
    return s;
  });
}

function identityList(value) {
  const identities = Array.isArray(value) ? value : [value];
  if (!identities.length || new Set(identities).size !== identities.length ||
      identities.some((identity) => !workflowIdentities.includes(identity)))
    fail('sites.json: bad workflowIdentity (expected distinct exact Release identities on main)');
  return identities;
}

export function loadSites(path) {
  return validateSites(JSON.parse(readFileSync(path, 'utf8')));
}

export function normalizeDigest(input) {
  const d = String(input ?? '').replace(/^sha256:/i, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(d)) fail(`bad digest: ${input}`);
  return d;
}

const escapeRegExp = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function archiveRegex(site) {
  if (site.archivePattern) {
    try { return new RegExp(site.archivePattern); } catch { fail('sites.json: bad archivePattern'); }
  }
  if (site.archiveName) return new RegExp(`^${escapeRegExp(site.archiveName)}$`);
  fail('sites.json: archivePattern is required');
}
export function archiveVersion(name, site) {
  const m = archiveRegex(site).exec(name ?? '');
  if (!m) fail(`archive name refused (does not match the site pattern): ${name}`);
  if (m[1]) return m[1];
  const base = name.slice(0, -'.tar.gz'.length);
  const version = base.slice(base.lastIndexOf('-') + 1);
  if (!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version)) fail(`cannot read a version from the archive name: ${name}`);
  return version;
}
export const manifestNameFor = (archiveName) => archiveName.replace(/\.tar\.gz$/, '.manifest.json');

/** Predicate type and subjects when the Sigstore bundle carries a DSSE envelope; null when not readable. */
export function bundleInfo(bundle) {
  let payload = bundle?.dsseEnvelope?.payload ?? bundle?.predicateType ?? null;
  let type = null, subjects = null, workflowProvenance = false;
  if (typeof bundle?.predicateType === 'string') type = bundle.predicateType;
  if (typeof payload === 'string') {
    try {
      const statement = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
      if (typeof statement?.predicateType === 'string') type = statement.predicateType;
      if (Array.isArray(statement?.subject)) subjects = statement.subject;
      workflowProvenance = Boolean(statement?.predicate?.buildDefinition || statement?.predicate?.runDetails);
    } catch { /* unreadable: cosign --type still decides */ }
  }
  return { predicateType: type, subjects, workflowProvenance };
}
export const bundlePredicateType = (bundle) => bundleInfo(bundle).predicateType;
/** When the public log wrote the signature down. The site goes by it, and the same archive can be signed again. */
const signedAt = (bundle) => Number(bundle.verificationMaterial?.tlogEntries?.[0]?.integratedTime ?? 0);

export function classify(path) {
  if (path.startsWith('assets/')) return 0;
  if (path === 'index.html') return 4;
  if (path === 'sw.js') return 5;
  if (path.endsWith('.webmanifest')) return 3;
  return 2;
}
export const cacheControlFor = (path) =>
  path.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';

export function parseCosignVersion(output) {
  const m = /v?(\d+)\.(\d+)\.(\d+)/.exec(String(output ?? ''));
  if (!m) fail('cosign: cannot parse version output');
  const v = [+m[1], +m[2], +m[3]];
  if (v[0] < 3) fail(`cosign: version ${v.join('.')} is too old, 3.x is required`);
  return v.join('.');
}

function runCosign(bin, args) {
  const r = spawnSync(bin, args, { encoding: 'utf8' });
  if (r.error) fail(`cosign: cannot run (${r.error.code ?? 'spawn failed'})`);
  return r;
}

export function verifyOrigin({ site, archive, bytes, bundle, cosignBin, tmpDir, fileName, subjectDigest,
  expectedIdentity, expectedCommit, version }) {
  const bin = cosignBin || process.env.COSIGN_BIN || 'cosign';
  const data = bytes ?? archive;
  const info = bundleInfo(bundle);
  if (info.predicateType && info.predicateType !== SLSA_PREDICATE_TYPE)
    fail(`cosign: attestation predicate type refused (${info.predicateType}, slsaprovenance1 required)`);
  if (info.subjects?.length && subjectDigest &&
    !info.subjects.some((s) => s?.digest?.sha256 === subjectDigest))
    fail('cosign: attestation subject does not match the file');
  let identities = identityList(site.workflowIdentity);
  if (expectedIdentity !== undefined) identities = identities.filter((identity) => identity === expectedIdentity);
  let provenance;
  if (expectedCommit !== undefined || info.workflowProvenance) {
    provenance = releaseProvenance(bundle, fileName, subjectDigest, version, expectedCommit);
    if (!provenance || !identities.includes(provenance.identity))
      fail('cosign: GitHub provenance differs from the allowed Release identity, run or source');
  }
  const ver = runCosign(bin, ['version']);
  if (ver.status !== 0) fail('cosign: version command failed');
  parseCosignVersion(ver.stdout + ver.stderr);
  const bundlePath = join(tmpDir, 'bundle.json');
  const archivePath = join(tmpDir, fileName ?? site.archiveName ?? 'archive.tar.gz');
  writeFileSync(bundlePath, JSON.stringify(bundle));
  writeFileSync(archivePath, data);
  for (const identity of identities) {
    const r = runCosign(bin, [
      'verify-blob-attestation', '--bundle', bundlePath, '--type', 'slsaprovenance1',
      '--certificate-identity', identity,
      '--certificate-oidc-issuer', site.oidcIssuer, archivePath,
    ]);
    if (r.status === 0 && (!provenance || provenance.identity === identity)) return true;
  }
  fail(`cosign: origin check refused ${fileName ?? 'the archive'} (signature refused or identity check failed)`);
}

const amzDate = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
export function signRequest({ method, url, query, region, accessKey, secretKey, payload, headers, date }) {
  const u = new URL(url);
  const body = payload ?? new Uint8Array(0);
  const payloadHash = sha256(body);
  const dateStr = amzDate(date ?? new Date());
  const values = { host: u.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': dateStr };
  for (const [k, v] of Object.entries(headers ?? {})) values[k.toLowerCase()] = String(v).trim().replace(/\s+/g, ' ');
  const names = Object.keys(values).sort();
  const canonicalQuery = (query ?? []).map(([k, v]) => `${rfc3986(k)}=${rfc3986(v)}`).sort().join('&');
  const canonicalPath = u.pathname.split('/').map((s) => { try { return rfc3986(decodeURIComponent(s)); } catch { return rfc3986(s); } }).join('/');
  const canonical = [method.toUpperCase(), canonicalPath, canonicalQuery,
    names.map((n) => `${n}:${values[n]}\n`).join(''), names.join(';'), payloadHash].join('\n');
  const scope = `${dateStr.slice(0, 8)}/${region}/s3/aws4_request`;
  const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
  const key = hmac(hmac(hmac(hmac(`AWS4${secretKey}`, dateStr.slice(0, 8)), region), 's3'), 'aws4_request');
  const sig = createHmac('sha256', key).update(['AWS4-HMAC-SHA256', dateStr, scope, sha256(canonical)].join('\n')).digest('hex');
  return {
    url: canonicalQuery ? `${url}?${canonicalQuery}` : url,
    headers: { ...values, authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${names.join(';')}, Signature=${sig}` },
  };
}

export class S3 {
  constructor({ endpoint, region, bucket, accessKey, secretKey, fetchFn }) {
    if (!endpoint || !region || !bucket || !accessKey || !secretKey) fail('S3 configuration is incomplete');
    this.endpoint = endpoint.replace(/\/+$/, ''); this.region = region; this.bucket = bucket;
    this.accessKey = accessKey; this.secretKey = secretKey; this.fetchFn = fetchFn ?? fetch;
  }
  keyUrl(key) { return `${this.endpoint}/${rfc3986(this.bucket)}/${key.split('/').map(rfc3986).join('/')}`; }
  async request(method, key, { body = null, query, headers = {}, expect404 = false, signal } = {}) {
    const { url, headers: signed } = signRequest({ method, url: this.keyUrl(key), query, region: this.region,
      accessKey: this.accessKey, secretKey: this.secretKey, payload: body, headers });
    const res = await this.fetchFn(url, { method, headers: signed, body: body ?? undefined, signal, redirect: 'error' });
    return checkResponse(res, expect404, `S3 ${method} ${key}`);
  }
  async get(key, { signal } = {}) { const r = await this.request('GET', key, { expect404: true, signal }); return r ? Buffer.from(await r.arrayBuffer()) : null; }
  async head(key, { signal } = {}) { return this.request('HEAD', key, { expect404: true, signal }); }
  async put(key, bytes, { contentType, cacheControl, acl, signal } = {}) {
    const headers = {};
    if (contentType) headers['content-type'] = contentType;
    if (cacheControl) headers['cache-control'] = cacheControl;
    if (acl) headers['x-amz-acl'] = acl;
    const response = await this.request('PUT', key, { body: bytes, headers, signal });
    void response.body?.cancel().catch(() => {});
  }
  async list(prefix, { signal } = {}) {
    const keys = []; let token = null;
    for (let page = 0; page < 100; page++) {
      const query = [['list-type', '2'], ['prefix', prefix], ['max-keys', '1000'], ...(token ? [['continuation-token', token]] : [])];
      const res = await this.request('GET', '', { query, signal });
      const xml = await res.text();
      for (const m of xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g))
        keys.push(m[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[n]));
      if (!/<IsTruncated>\s*true\s*<\/IsTruncated>/.test(xml)) return keys;
      const t = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml);
      if (!t || t[1] === token) fail(`S3 LIST ${prefix}: bad pagination`);
      token = t[1];
    }
    fail(`S3 LIST ${prefix}: too many pages`);
  }
}

function s3FromEnv(env, fetchFn) {
  return new S3({ endpoint: env.SPA_S3_ENDPOINT, region: env.SPA_S3_REGION, bucket: env.SPA_S3_BUCKET,
    accessKey: env.SPA_S3_ACCESS_KEY_ID, secretKey: env.SPA_S3_SECRET_ACCESS_KEY, fetchFn });
}

// GitHub redirects release downloads to signed URLs. Never forward authorization,
// even on a redirect back to the API, or expose a URL in an error.
export function githubRead(fetchFn, token, api = 'https://api.github.com') {
  return async (url, { headers } = {}) => {
    try {
      let next = new URL(url);
      const request = new Headers(headers);
      request.delete('authorization');
      for (let hop = 0; hop <= 5; hop++) {
        // The CLI's explicit loopback API is used by offline tests only.
        const local = hop === 0 && next.origin === api && next.hostname === '127.0.0.1' && next.protocol === 'http:';
        if (next.username || next.password || (next.protocol !== 'https:' && !local)) break;
        const outgoing = new Headers(request);
        if (hop === 0 && token && next.origin === 'https://api.github.com')
          outgoing.set('authorization', `Bearer ${token}`);
        const res = await fetchFn(next.href, { headers: outgoing, redirect: 'manual' });
        if (![301, 302, 303, 307, 308].includes(res.status)) return res;
        const location = res.headers.get('location');
        await res.body?.cancel();
        if (!location) break;
        next = new URL(location, next);
      }
    } catch { fail('GitHub request failed'); }
    fail('GitHub download redirect refused');
  };
}

async function fetchJson(fetchFn, url) {
  const res = await fetchFn(url, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'spa-publish' } });
  if (res.status === 404) return null;
  if (!res.ok) fail(`GitHub API returned HTTP ${res.status}`);
  try { return await res.json(); } catch { fail('GitHub API response unreadable'); }
}
async function fetchBytes(fetchFn, url, headers = {}) {
  const res = await fetchFn(url, { headers: { 'user-agent': 'spa-publish', ...headers } });
  if (res.status === 404) return null;
  if (!res.ok) fail(`GitHub download returned HTTP ${res.status}`);
  try { return Buffer.from(await res.arrayBuffer()); } catch { fail('GitHub download unreadable'); }
}
function bundleOf(entry) {
  const b = entry?.bundle;
  if (!b?.dsseEnvelope) fail('GitHub: attestation bundle missing');
  return b;
}

async function readPublic(fetchFn, url, host, resolveIp, signal) {
  if (!resolveIp) {
    const res = await fetchFn(url, { headers: { 'user-agent': 'spa-publish' }, signal });
    return Buffer.from(await checkResponse(res).arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const agent = new HttpsAgent({ servername: host, lookup: (_h, o, cb) => (o?.all ? cb(null, [{ address: resolveIp, family: 4 }]) : cb(null, resolveIp, 4)) });
    const req = httpsGet(url, { agent, servername: host, headers: { host }, signal }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(Object.assign(new Error('HTTP request failed'), { status: res.statusCode })); return; }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('error', reject);
      res.on('end', () => resolve(Buffer.concat(chunks)));
    });
    req.on('error', reject);
  });
}

/** What the bucket says of a release that release.txt names, as the site knows it: signature time and day of return. */
async function onSite(get, site, digest) {
  const json = async (name) => { const data = await get(`${site.folder}/releases/${digest}/${name}`); return data && JSON.parse(data.toString('utf8')); };
  const bundle = digest ? await json('bundle.json') : null;
  if (!bundle) return null;
  const receipt = await json('receipt.json');
  const since = receipt?.since ?? receipt?.time; // unknown after an interrupted publication: then the site decides alone
  const name = bundleInfo(bundle).subjects?.find((s) => s.digest?.sha256 === digest)?.name;
  return { digest, version: archiveVersion(name, site), time: signedAt(bundle) * 1000, since,
    until: since ? Date.parse(since) + 24 * 3600 * 1000 : Infinity };
}

/**
 * The order of the site server (`../release-check`), asked before anything is written: a release that it would
 * refuse is not published. Returns since when this release is online, if a publication does not change that.
 */
async function checkOrder(get, pointer, site, digest, version, time, at) {
  const [top, second] = pointer.split('\n');
  const online = await onSite(get, site, top);
  if (digest === top) return online?.since;
  const former = await onSite(get, site, second);
  if (online && isReturn(digest, online, former, 0, at)) return former.since;
  for (const one of [online, former]) if (one) mustFollow(version, time, `${one.version}: sign it again`, one.time);
}

export async function publishApp(opts) {
  const env = opts.env ?? process.env;
  const fetchFn = opts.fetchFn ?? fetch;
  const repository = currentRepository(env.GITHUB_REPOSITORY ?? defaultRepository);
  const sites = opts.sites;
  if (!Array.isArray(sites)) fail('sites are required');
  const site = sites.find((s) => s.app === opts.app);
  if (!site) fail(`unknown app: ${opts.app}`);
  const tag = opts.releaseTag;
  if (tag === undefined) validateSites({ sites });
  else {
    if (typeof tag !== 'string' || !/^v\d+\.\d+\.\d+$/.test(tag)) fail('invalid Games release tag');
    const registered = loadSites(new URL('../sites.json', import.meta.url)).find((entry) => entry.app === site.app);
    if (!isDeepStrictEqual(site, registered)) fail('target or signer differs from the registered Games site');
  }
  const digest = normalizeDigest(opts.digest);
  const folder = site.folder;
  const lockKey = `${folder}/publish.lock.json`;
  const dryRun = opts.dryRun;
  const keepOnFailure = opts.keepLockOnFailure === true;
  const tmpDir = mkdtempSync(join(tmpdir(), 'spa-publish-'));
  let lockToken = null, s3 = null, receipt = null, completed = false;
  let needsLockCheck = false;
  let storage, tailSignal, leaseUntil, lockLost = false;
  const leaseMarginMs = 30_000;
  const tailMs = 30_000;
  const wait = async (...args) => {
    needsLockCheck = true;
    await (opts.wait ?? waitFor)(...args);
  };
  const readLock = async (signal, afterSwitch) => {
    const bytes = afterSwitch
      ? await readForPublication('S3 GET', lockKey, (active) => storage.get(lockKey, { signal: active }), {
        signal, wait, shouldRetry: (error) => error instanceof ExhaustedRequestFailure,
      })
      : await s3.get(lockKey, signal);
    if (!bytes) return null;
    let record;
    try { record = JSON.parse(bytes.toString('utf8')); } catch { /* reported below */ }
    if (!record || typeof record !== 'object' || Array.isArray(record))
      throw new RequestFailure('S3 GET', lockKey, 'invalid lock record');
    return record;
  };
  const now = opts.now ?? (() => new Date());
  const lockExpiry = (lock) => typeof lock.expiresAt === 'string' ? Date.parse(lock.expiresAt) : NaN;
  try {
    storage = opts.s3 ?? s3FromEnv(env, fetchFn);
    s3 = {
      get: (path, signal) => retryRequest('S3 GET', path, (active) => storage.get(path, { signal: active }), { wait, signal }),
      list: (path) => retryRequest('S3 LIST', path, (signal) => storage.list(path, { signal }), { wait }),
      // Each attempt reuses the object path, bytes and metadata. Signing is per attempt.
      put: (path, bytes, metadata, beforeAttempt, signal) => retryRequest('S3 PUT', path,
        (signal) => storage.put(path, bytes, { ...metadata, signal }), {
          wait, beforeAttempt, signal,
          // A lock PUT changes ownership. Replaying it could overwrite a competing publisher.
          ...(path === lockKey ? { delays: [] } : {}),
        }),
    };
    const api = (opts.githubApiUrl ?? 'https://api.github.com').replace(/\/+$/, '');
    const readGitHub = githubRead(fetchFn, env.SPA_GITHUB_READ_TOKEN, api);
    const pattern = archiveRegex(site);
    let archive = null, manifestBytes = null, archiveName = null, origin = null;
    let archiveBundles = [], manifestBundles = [];
    let releases = null, githubError = null;
    const endpoint = `${api}/repos/${repository}/releases`;
    if (tag !== undefined) {
      const release = await fetchJson(readGitHub, `${endpoint}/tags/${tag}`);
      if (release?.tag_name !== tag || release.draft) fail('published GitHub release tag not found');
      releases = [release];
    } else {
      // The ordinary digest-only command can fall back to its signed S3 copy.
      try { releases = await fetchJson(readGitHub, `${endpoint}?per_page=100`); } catch (e) { githubError = e; }
    }
    const candidates = [];
    if (Array.isArray(releases)) {
      for (const rel of releases) for (const asset of rel.assets ?? []) {
        if (asset.digest === `sha256:${digest}` && pattern.test(asset.name ?? '')) candidates.push({ rel, asset });
      }
    }
    if (candidates.length > 1) fail(`several release assets match digest ${digest}: refused`);
    if (tag !== undefined && (!candidates.length || 'v' + archiveVersion(candidates[0].asset.name, site) !== tag))
      fail('release tag does not contain the checked archive');
    if (candidates.length === 1) {
      const { rel, asset } = candidates[0];
      archiveName = asset.name;
      archive = await fetchBytes(readGitHub, asset.url, { accept: 'application/octet-stream' });
      if (!archive) fail(`archive download failed for ${archiveName}`);
      const manifestName = manifestNameFor(archiveName);
      const manifests = (rel.assets ?? []).filter((a) => a.name === manifestName);
      if (manifests.length !== 1) fail(`manifest ${manifestName} must stand beside the archive in the same release (found ${manifests.length})`);
      manifestBytes = await fetchBytes(readGitHub, manifests[0].url, { accept: 'application/octet-stream' });
      if (!manifestBytes) fail(`manifest download failed for ${manifestName}`);
      origin = 'github-release';
    } else { // Way back: the signed copy kept in S3.
      const prefix = `${folder}/releases/${digest}/`;
      const names = (await s3.list(prefix)).filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
        .map((k) => k.slice(prefix.length));
      const saved = names.filter((n) => pattern.test(n));
      if (saved.length > 1) fail(`several archives in S3 releases for digest ${digest}: refused`);
      if (saved.length === 1) {
        archiveName = saved[0];
        archive = await s3.get(`${prefix}${archiveName}`);
        manifestBytes = await s3.get(`${prefix}${manifestNameFor(archiveName)}`);
        if (!manifestBytes) fail(`manifest ${manifestNameFor(archiveName)} missing beside the archive in S3 releases`);
        const b1 = await s3.get(`${prefix}bundle.json`);
        const b2 = await s3.get(`${prefix}manifest.bundle.json`);
        if (b1) archiveBundles = [JSON.parse(b1.toString('utf8'))];
        if (b2) manifestBundles = [JSON.parse(b2.toString('utf8'))];
        origin = 's3-releases';
      }
    }
    if (!archive) fail(`archive not found on GitHub or in S3 releases for digest ${digest}${githubError ? ` (${githubError.message})` : ''}`);
    if (archive.length > site.maxArchiveBytes) fail('archive too large');
    const actual = sha256(archive);
    if (actual !== digest) fail(`digest mismatch: expected ${digest}, got ${actual}`);
    const manifestDigest = sha256(manifestBytes);
    if (opts.expectedManifestDigest !== undefined && manifestDigest !== normalizeDigest(opts.expectedManifestDigest))
      fail('manifest digest differs from the checked release');
    // GitHub keeps every signature of a file. S3 holds the one published last, for when GitHub does not answer.
    const formerOwners = new Set(identityList(site.workflowIdentity).map((identity) => new URL(identity).pathname.split('/')[1])
      .filter((owner) => owner !== repository.split('/')[0]));
    const bundlesFor = async (subject, saved) => {
      try {
        let data = await fetchJson(readGitHub, `${api}/repos/${repository}/attestations/sha256:${subject}`);
        // GitHub keeps a signature with the account that owned the repository then: ask the former owners of the trusted identities.
        for (const owner of formerOwners) {
          if (data) break;
          data = await fetchJson(readGitHub, `${api}/users/${owner}/attestations/sha256:${subject}`);
        }
        return [...saved, ...(data ? data.attestations ?? [data] : []).map((e) => bundleOf(e))];
      } catch (e) { if (saved.length) return saved; throw e; }
    };
    archiveBundles = await bundlesFor(digest, archiveBundles);
    manifestBundles = await bundlesFor(manifestDigest, manifestBundles);
    if (!archiveBundles.length) fail('attestation not found on GitHub for the archive');
    if (!manifestBundles.length) fail('attestation not found on GitHub for the manifest');
    if (opts.expectedManifestDigest !== undefined) {
      // The verifier consumes only the public archive bundle. A later signing
      // of the same archive may refer to a different manifest.
      archiveBundles = archiveBundles.filter((b) => {
        const names = new Map(bundleInfo(b).subjects?.map((s) => [s.digest?.sha256, s.name]));
        return names.get(digest) === archiveName && names.get(manifestDigest) === manifestNameFor(archiveName);
      });
      if (!archiveBundles.length) fail('Games archive and checked manifest must be signed together');
    }
    const version = archiveVersion(archiveName, site);
    const verifyAny = (bundles, bytes, fileName, subjectDigest, label) => {
      const usable = bundles.filter((b) => { const t = bundlePredicateType(b); return !t || t === SLSA_PREDICATE_TYPE; })
        .sort((a, b) => signedAt(b) - signedAt(a));
      if (!usable.length) fail(`attestation predicate type refused for ${label} (slsaprovenance1 required)`);
      let last = null;
      for (const b of usable) {
        try {
          verifyOrigin({ site, bytes, bundle: b, cosignBin: opts.cosignBin, tmpDir, fileName, subjectDigest, version,
            expectedIdentity: opts.expectedIdentity, expectedCommit: opts.expectedCommit });
          return b;
        }
        catch (e) { last = e; }
      }
      throw last;
    };
    const bundle = verifyAny(archiveBundles, archive, archiveName, digest, 'the archive');
    const manifestBundle = verifyAny(manifestBundles, manifestBytes, manifestNameFor(archiveName), manifestDigest, 'the manifest');
    const manifest = parseManifest(manifestBytes);
    if (manifest.version !== version) fail(`manifest: version ${manifest.version} does not match the archive name ${archiveName} (${version})`);
    const files = parseTarGzip(archive, site).sort((x, y) => x.path.localeCompare(y.path));
    checkManifestAgainstFiles(manifest, files);
    let previousDigest = opts.previousDigest ?? null;
    let previousDigestTime = '';
    if (!dryRun) {
      try {
        for (const key of await s3.list(`${folder}/releases/`)) {
          if (key.endsWith('/receipt.json')) {
            const body = await s3.get(key);
            if (body) { const r = JSON.parse(body.toString('utf8')); if (r.ok && r.digest !== digest && (!previousDigest || r.time > previousDigestTime)) { previousDigest = r.digest; previousDigestTime = r.time; } }
          }
        }
      } catch { /* Previous receipts are informational and may be unavailable on a first publication. */ }
    }
    const time = now().toISOString();
    // Anonymous Games preflight cannot distinguish a missing key from a
    // private one. Keep checking the readable bundles even if receipts are private.
    const unknown = new Set();
    const inspect = async (key, asset = false) => {
      try { return await s3.get(key); } catch (error) {
        if (dryRun !== true || error?.status !== 403 || typeof opts.onUnknownRead !== 'function') throw error;
        unknown.add(key);
        await opts.onUnknownRead(error, asset);
        return null;
      }
    };
    const pointerKey = `${folder}/release.txt`;
    const pointer = String((await inspect(pointerKey)) ?? '');
    // A CI baseline can veto a publication. It cannot authorize a return or
    // choose the previous release for a fresh pod.
    if (opts.servedDigest !== undefined && !unknown.has(pointerKey) &&
        !pointer.split('\n', 2).includes(normalizeDigest(opts.servedDigest))) fail('checked baseline missing from release.txt');
    const since = await checkOrder(inspect, pointer, site, digest, version, signedAt(bundle) * 1000, Date.parse(time));
    // Immutable assets pre-check, before any write.
    const skipped = new Set();
    for (const f of files) {
      if (!f.path.startsWith('assets/')) continue;
      const existing = await inspect(`${folder}/live/${f.path}`, true);
      if (existing) {
        if (sha256(existing) !== f.sha256) fail(`assets/ name already published with other content: ${f.path}`);
        skipped.add(f.path);
      }
    }
    receipt = { app: site.app, digest, previousDigest: opts.previousDigest ?? previousDigest ?? null,
      time, since: since ?? time, ok: false, origin, archive: archiveName, version, manifest: manifestNameFor(archiveName),
      files: files.map((f) => ({ path: f.path, sha256: f.sha256, size: f.size, contentType: f.contentType,
        cacheControl: cacheControlFor(f.path), action: unknown.has(`${folder}/live/${f.path}`) ? 'unknown' :
          skipped.has(f.path) ? 'skipped-identical' : 'publish' })) };
    if (dryRun) {
      if (unknown.size) receipt.unknownReads = [...unknown];
      receipt.ok = true; receipt.dryRun = true; return receipt;
    }
    const readPointer = async () => {
      const current = String((await s3.get(pointerKey)) ?? '');
      if (current !== pointer) fail(`release pointer changed during publication (S3 GET ${pointerKey})`);
      return current;
    };
    if (opts.beforeWrite) {
      await opts.beforeWrite(s3);
      await readPointer();
    }
    // Best-effort lock: refuse a held lock unless its lease is known to have expired.
    lockToken = randomUUID();
    const held = await readLock();
    if (held?.token) {
      const expiry = lockExpiry(held);
      if (!Number.isFinite(expiry))
        fail(`another publication holds the lock for ${site.app}: inspect expiresAt and confirm the holder in ${lockKey} before retrying`);
      if (expiry > now()) fail(`another publication holds the lock for ${site.app} (S3 GET ${lockKey})`);
    }
    leaseUntil = now().getTime() + 600_000;
    await s3.put(lockKey, Buffer.from(JSON.stringify({ token: lockToken, expiresAt: new Date(leaseUntil).toISOString() })), { contentType: 'application/json', cacheControl: 'no-store' });
    if ((await readLock())?.token !== lockToken) fail(`could not take the publication lock for ${site.app} (S3 GET ${lockKey})`);
    // S3 gives no compare-and-swap: this lock is advisory only (see README). Re-reading the
    // token before the switch and again at the end detects a competing publication instead
    // of silently mixing two versions in live/; it cannot prevent the interleaving itself.
    const assertStillLocked = async (stage, signal, afterSwitch) => {
      const lock = await readLock(signal, afterSwitch);
      if (lock?.token !== lockToken || !(lockExpiry(lock) > now())) {
        lockLost = true;
        throw new PublicationLockError(lock?.token !== lockToken
          ? `concurrent publication detected ${stage} for ${site.app} (S3 GET ${lockKey}): the lock is no longer ours, live/ may mix two versions; republish one digest at a time`
          : `publication lock expired ${stage} for ${site.app} (S3 GET ${lockKey})`);
      }
      leaseUntil = Math.min(leaseUntil, lockExpiry(lock));
      needsLockCheck = false;
    };
    await assertStillLocked('before writing live files');
    await readPointer();
    const acl = site.writeAccess === 'public-read' ? site.writeAccess : undefined;
    const beforePublishWrite = async () => {
      if (needsLockCheck) await assertStillLocked('after a retry, before writing release objects, live/ or release.txt');
    };
    const putReleaseObject = async (path, bytes, contentType) => {
      await s3.put(`${folder}/${path}`, bytes, { contentType, cacheControl: 'no-store', acl }, beforePublishWrite);
    };
    const base = `releases/${digest}/`;
    await putReleaseObject(base + archiveName, archive, 'application/gzip');
    await putReleaseObject(base + receipt.manifest, manifestBytes, 'application/json');
    await putReleaseObject(base + 'bundle.json', Buffer.from(JSON.stringify(bundle)), 'application/json');
    await s3.put(`${folder}/${base}manifest.bundle.json`, Buffer.from(JSON.stringify(manifestBundle)),
      { contentType: 'application/json', cacheControl: 'no-store' }, beforePublishWrite);
    for (const f of [...files].sort((x, y) => classify(x.path) - classify(y.path) || x.path.localeCompare(y.path))) {
      if (skipped.has(f.path)) continue;
      await s3.put(`${folder}/live/${f.path}`, f.bytes,
        { contentType: f.contentType, cacheControl: cacheControlFor(f.path), acl }, beforePublishWrite);
    }
    const [top, second = ''] = (await readPointer()).split('\n');
    const former = manifest.alone ? '' : top === digest ? second : top;
    await assertStillLocked('before switching release.txt');
    const enoughTimeToSwitch = () => {
      // Allow a 20-second pointer PUT and keep 180 seconds available for public reads.
      if (leaseUntil - now() < 180_000 + requestTimeoutMs + tailMs + leaseMarginMs)
        fail('publication lock has insufficient time left to switch release.txt and verify public files');
    };
    await s3.put(pointerKey, Buffer.from(`${digest}\n${former && `${former}\n`}`),
      { contentType: 'text/plain; charset=utf-8', cacheControl: 'no-store', acl }, async () => {
        await beforePublishWrite();
        enoughTimeToSwitch();
      });

    const readBudget = Math.max(0, Math.min(opts.readBackTimeoutMs ?? 420_000, leaseUntil - now() - tailMs - leaseMarginMs));
    const deadline = AbortSignal.timeout(readBudget);
    const stop = new AbortController();
    const signal = AbortSignal.any([deadline, stop.signal]);
    let lockCheck, lastLockCheck;
    const checkReadLock = (stage) => {
      signal.throwIfAborted();
      lockCheck ??= assertStillLocked(stage, signal, true)
        .then(() => { lastLockCheck = now().getTime(); })
        .catch((error) => {
          if (!deadline.aborted) stop.abort(error);
          throw error;
        }).finally(() => { lockCheck = undefined; });
      return lockCheck;
    };
    const phase = {
      signal, wait,
      beforeRead: (retrying) => {
        if (retrying || lockCheck || now() - lastLockCheck >= 5000)
          return checkReadLock('during public read-back');
      },
    };
    const publicBase = (opts.publicBaseUrl ?? `https://${site.host}`).replace(/\/+$/, '');
    const receiptPath = `${folder}/${base}receipt.json`;
    const startTail = () => {
      tailSignal ??= AbortSignal.timeout(Math.max(0, Math.min(tailMs, leaseUntil - now() - leaseMarginMs)));
    };
    const storeReceipt = () => s3.put(receiptPath, Buffer.from(JSON.stringify(receipt)),
      { contentType: 'application/json', cacheControl: 'no-store' },
      () => assertStillLocked('before writing the receipt', tailSignal), tailSignal);
    const results = new Map();
    try {
      await checkReadLock('after switching release.txt');
      await opts.waitForActivation?.(phase);
      await readInParallel(files, async ({ path, sha256: hash }) => {
        const url = publicBase + '/' + path.split('/').map(rfc3986).join('/');
        try {
          await readForPublication('read-back GET', path, async (attemptSignal) => {
            const bytes = await readPublic(fetchFn, url, site.host, opts.resolveIp, attemptSignal);
            if (sha256(bytes) !== hash) throw new PublicationReadMismatch('read-back mismatch for', path, 'different bytes');
          }, { ...phase, retryMs: opts.readBackRetryMs, shouldRetry: () => true });
          results.set(path, 'ok');
        } catch (error) {
          results.set(path, 'mismatch');
          throw error;
        }
      }, signal);
      await checkReadLock('at the final read-back');
      await opts.readBack?.(signal, phase);
      await checkReadLock('after CI read-back');
    } catch (error) {
      startTail();
      if (stop.signal.aborted) throw stop.signal.reason;
      stop.abort();
      receipt.results = files.filter(({ path }) => results.has(path)).map(({ path }) => ({ path, readBack: results.get(path) }));
      const status = await retryRequest('read-back GET', '/.release.json',
        (attemptSignal) => readPublic(fetchFn, `${publicBase}/.release.json`, site.host, opts.resolveIp, attemptSignal),
        { signal: tailSignal, timeoutMs: 5000, delays: [] }).catch(() => null);
      if (receipt.results.some(({ readBack }) => readBack === 'mismatch'))
        await storeReceipt().catch((failure) => {
          if (failure instanceof PublicationLockError) throw failure;
        });
      if (status) fail(`${error.message}; the site says: ${status.toString('utf8')}`);
      throw error;
    } finally {
      stop.abort();
    }
    receipt.results = files.map(({ path }) => ({ path, readBack: 'ok' }));
    receipt.ok = true;
    startTail();
    await storeReceipt();
    completed = true;
    return receipt;
  } catch (error) {
    if (tailSignal && !lockLost) throw new PostSwitchFailure(error, tailSignal);
    throw error;
  } finally {
    if (s3 && lockToken && !lockLost && !dryRun && (completed || !keepOnFailure)) {
      try {
        if ((await readLock(tailSignal))?.token === lockToken && (!tailSignal || leaseUntil > now()))
          await s3.put(lockKey, Buffer.from(JSON.stringify({ token: null, expiresAt: new Date(0).toISOString() })), { contentType: 'application/json', cacheControl: 'no-store' }, undefined, tailSignal);
      } catch (error) {
        console.warn(error instanceof RequestFailure ? error.message : `S3 lock cleanup stopped for ${lockKey}`);
      }
    }
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

function parseArgs(argv) {
  const args = { positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--resolve') args.resolveIp = argv[++i] ?? fail('--resolve needs an IP');
    else if (a === '--sites') args.sitesPath = argv[++i] ?? fail('--sites needs a path');
    else if (a === '--github-api-url') args.githubApiUrl = argv[++i] ?? fail('--github-api-url needs a URL');
    else if (a === '--public-base-url') args.publicBaseUrl = argv[++i] ?? fail('--public-base-url needs a URL');
    else if (a.startsWith('--')) fail(`unknown option ${a}`);
    else args.positional.push(a);
  }
  if (args.positional.length !== 2) fail('usage: publish.mjs <app> <sha256> [--dry-run] [--resolve <ip>]');
  return args;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const sitesPath = args.sitesPath ?? new URL('../sites.json', import.meta.url).pathname;
    const receipt = await publishApp({ app: args.positional[0], digest: args.positional[1],
      dryRun: args.dryRun, resolveIp: args.resolveIp, sites: loadSites(sitesPath),
      githubApiUrl: args.githubApiUrl, publicBaseUrl: args.publicBaseUrl });
    console.log(JSON.stringify(receipt, null, 2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exitCode = 1;
  }
}
