// Runs beside the site server and decides what it serves: <folder>/current/files, and what is missing there in
// <folder>/current/former/files, the release before, for the pages that are still open.
// A release is installed only when the accepted workflow signed its list and every file matches that list. In every
// other case (changed byte, other signer, older release, cut, silent bucket, full disk) the last good release stays
// in place, whole, and one line says why.
// Usage: node check.mjs <settings.json> <folder> [bucket-url]. Reads the bucket anonymously.
import { X509Certificate, createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { checkManifestAgainstFiles, parseManifest, parseTarGzip } from './archive.mjs';

const KIB = 1024, MIB = 1024 * KIB, DAY = 24 * 3600 * 1000;
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const base64 = (text) => Buffer.from(text, 'base64');
const day = (time) => new Date(time).toISOString();
const refuse = (why) => { throw new Error(why); };

/** By date, never by number: version numbers went back once. publish.mjs asks the same before it writes. */
export function mustFollow(version, time, than, limit) {
  if (!(time > limit)) refuse(`${version}, signed on ${day(time)}, is not newer than ${than}`);
}

/** Whether `wanted` is the release served just before `now`, which comes back at once, for a day. */
export const isReturn = (wanted, now, before, oldest, at = Date.now()) =>
  wanted === before?.digest && before.time > oldest && (before.time > now.time || at < now.until);

/** The values that a DER value holds, each with its tag. */
function inside(der) {
  const values = [];
  for (let at = 0, end; at < der.length; at = end) {
    const long = der[at + 1] > 127 ? der[at + 1] - 128 : 0, start = at + 2 + long;
    end = start + (long ? der.readUIntBE(at + 2, long) : der[at + 1]);
    values.push({ tag: der[at], der: der.subarray(start, end) });
  }
  return values;
}

/** The extensions of a certificate, by name in hexadecimal. */
function extensionsOf(certificate) {
  const [body] = inside(inside(certificate.raw)[0].der), [list] = inside(inside(body.der).find(({ tag }) => tag === 0xa3).der);
  return new Map(inside(list.der).map(({ der }) => inside(der)).map((parts) => [parts[0].der.toString('hex'), parts.at(-1).der]));
}

/**
 * Checks a Sigstore bundle with the keys of the settings and returns what the workflow signed: the
 * digest and name of each file, and the time the public log wrote it down. Throws on any doubt.
 */
export function readSigned(bundle, trust) {
  const { certificate, tlogEntries: [entry] } = bundle.verificationMaterial;
  const { payload, payloadType, signatures: [{ sig }] } = bundle.dsseEnvelope;
  const signer = new X509Certificate(base64(certificate.rawBytes));
  const time = Number(entry.integratedTime) * 1000;
  // A key counts from `from` to `until`, which is how a key is withdrawn. A wrong date refuses.
  const oneOf = (keys, check) => keys.some((key) => Date.parse(key.from) <= time && time < Date.parse(key.until ?? '9999-01-01') && check(key));

  const receipt = Buffer.from(JSON.stringify({ body: entry.canonicalizedBody, integratedTime: time / 1000,
    logID: base64(entry.logId.keyId).toString('hex'), logIndex: Number(entry.logIndex) }));
  const logKey = ({ key }) => createPublicKey({ key: base64(key), format: 'der', type: 'spki' });
  if (!oneOf(trust.logs, (log) => verify('sha256', receipt, logKey(log), base64(entry.inclusionPromise.signedEntryTimestamp))))
    refuse('no accepted public log has written this signature down');
  const { payloadHash, signatures: [logged] } = JSON.parse(base64(entry.canonicalizedBody)).spec;
  if (payloadHash.value !== sha256(base64(payload)) || logged.signature !== sig || !new X509Certificate(base64(logged.verifier)).raw.equals(signer.raw))
    refuse('the public log speaks of another signature');

  if (!oneOf(trust.authorities, (authority) => signer.verify(new X509Certificate(base64(authority.certificate)).publicKey)))
    refuse('no accepted authority has issued the certificate');
  if (!(Date.parse(signer.validFrom) <= time && time <= Date.parse(signer.validTo))) refuse('signed outside the life of the certificate');
  const rules = 'rules' in trust ? trust.rules : trust.workflows.map((workflow) => ({ workflow, claims: trust.claims }));
  if ('rules' in trust && (!Array.isArray(rules) || !rules.length || 'workflows' in trust || 'claims' in trust ||
      rules.some((rule) => typeof rule?.workflow !== 'string' || !rule.workflow || !rule.claims ||
        typeof rule.claims !== 'object' || Array.isArray(rule.claims) || !Object.keys(rule.claims).length ||
        Object.values(rule.claims).some((text) => typeof text !== 'string')))) refuse('invalid signature rules');
  const matching = rules.filter(({ workflow }) => signer.subjectAltName === `URI:${workflow}`);
  if (!matching.length) refuse(`signed by ${signer.subjectAltName}`);

  const extensions = extensionsOf(signer); // what GitHub claims: 1.3.6.1.4.1.57264.1.<number>, a DER text
  const missing = ({ claims }) => Object.entries(claims).find(([number, text]) =>
    !extensions.get(`2b0601040183bf3001${Buffer.from([number]).toString('hex')}`)?.equals(Buffer.from([12, text.length, ...Buffer.from(text)])));
  const failures = matching.map(missing);
  if (failures.every(Boolean)) refuse(`the certificate does not say ${failures[0][1]}`);

  const said = Buffer.concat([Buffer.from(`DSSEv1 ${payloadType.length} ${payloadType} ${base64(payload).length} `), base64(payload)]);
  if (!verify('sha256', said, signer.publicKey, base64(sig))) refuse('the signature does not match');
  const { predicateType, subject } = JSON.parse(base64(payload));
  if (predicateType !== 'https://slsa.dev/provenance/v1') refuse(`not a build statement: ${predicateType}`);
  return { time, names: new Map(subject.map(({ name, digest }) => [digest.sha256, name])) };
}

export const archiveLimits = { maxArchiveBytes: 32 * MIB, maxTotalBytes: 50 * MIB, maxFiles: 2000 };

/** What is known of a release on the disk: `current`, or `current/former`, the one that was served before it. */
function placed(folder, link) {
  const about = join(folder, link, 'about.json');
  return existsSync(about) ? JSON.parse(readFileSync(about)) : null;
}

/** The folder of a release. The same archive signed again gets another one: nothing is ever written over what is served. */
const home = ({ digest, time }) => `${digest}-${time}`;

/** Removes what a cut, a refusal or an earlier release left behind. */
function tidy(folder) {
  const keep = ['current', 'current/former'].map((link) => placed(folder, link)).map((release) => release && home(release));
  for (const name of readdirSync(folder))
    if (/^[0-9a-f]{64}-\d+$|^next$/.test(name) && !keep.includes(name)) rmSync(join(folder, name), { recursive: true, force: true });
}

/** Writes a checked release beside the others. Nobody sees it before place(). */
function write(folder, files, about) {
  const put = (path, data) => {
    const to = join(folder, home(about), path);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, data, { flush: true });
    return to;
  };
  // Preserve the archive timestamp used for the static file's ETag.
  for (const { path, bytes, mtime } of files) utimesSync(put(join('files', path), bytes), mtime, mtime);
  put('about.json', JSON.stringify(about));
}

/** Serves this release, and behind it the one before, for the pages that are still open. Both change in one step. */
function place(folder, release, former) {
  const link = (to, path) => { symlinkSync(to, join(folder, 'next')); renameSync(join(folder, 'next'), join(folder, path)); };
  if (former && !release.alone) link(`../${home(former)}`, `${home(release)}/former`);
  link(home(release), 'current');
}

/** Looks at the bucket once. Installs the release it points to, or throws and changes nothing. */
export async function look(folder, trust) {
  const read = async (path, limit) => {
    const answer = await fetch(`${trust.bucket}/${path}`, { signal: AbortSignal.timeout(trust.patienceSeconds * 1000), redirect: 'error' });
    if (!answer.ok) { await answer.body?.cancel(); refuse(`the bucket answers ${answer.status} for ${path}`); }
    const bytes = Buffer.allocUnsafe(limit);
    let size = 0;
    for await (const part of answer.body) {
      if (size + part.length > limit) refuse(`${path} is too large`);
      bytes.set(part, size);
      size += part.length;
    }
    return bytes.subarray(0, size);
  };
  const now = placed(folder, 'current'), before = placed(folder, 'current/former'), oldest = Date.parse(trust.notBefore);
  const [wanted, former] = trust.asked ? [trust.asked] : String(await read('release.txt', KIB)).split('\n');

  /** Checks all of a release and writes it on the disk. */
  const take = async (digest, ...newer) => {
    if (!/^[0-9a-f]{64}$/.test(digest)) refuse('what is asked for is not the digest of a release');
    const { time, names } = readSigned(JSON.parse(await read(`releases/${digest}/bundle.json`, MIB)), trust);
    const archive = names.get(digest) ?? refuse('the signature is for another archive');
    const version = new RegExp(trust.archive).exec(archive)?.[1] ?? refuse(`${archive} is not a release`);
    for (const [than, limit] of [['the oldest release accepted', oldest], ...newer.map((one) => [`${one?.version}: sign it again`, one?.time ?? 0])])
      mustFollow(version, time, than, limit);
    const listName = archive.replace(/\.tar\.gz$/, '.manifest.json');
    const signed = await read(`releases/${digest}/${listName}`, 4 * MIB);
    if (names.get(sha256(signed)) !== listName) refuse('the list is not the signed one');
    const packed = await read(`releases/${digest}/${archive}`, archiveLimits.maxArchiveBytes);
    if (sha256(packed) !== digest) refuse('the archive is not the signed one');
    const list = parseManifest(signed);
    if (list.version !== version) refuse('the manifest version does not match the signed archive name');
    const files = parseTarGzip(packed, archiveLimits);
    checkManifestAgainstFiles(list, files);
    const about = { digest, version, time, until: Date.now() + DAY, alone: list.alone }; // `alone`: it corrects a fault of those before
    write(folder, files, about);
    return about;
  };

  try {
    if (wanted !== now?.digest) {
      // The release that was served just before comes back from the disk. Any other one is newer than both, or `asked`.
      place(folder, isReturn(wanted, now, before, oldest) ? before : await take(wanted, ...(trust.asked ? [] : [now, before])), now);
    } else if (former && former !== wanted && !before && !now.alone) place(folder, now, await take(former)); // a new pod
  } finally { tidy(folder); }
}

/** What is served, and what was refused: one line on the console, and /.release.json on the site. */
function describe(folder, trust, problem) {
  const { version, digest, time } = placed(folder, 'current') ?? {}, former = placed(folder, 'current/former')?.version;
  return JSON.stringify({ version, digest, signed: time && day(time), asked: trust.asked ? true : undefined, server: process.env.GAMES_SERVER_SOURCE, former, problem });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , settings, folder, bucket] = process.argv;
  const trust = JSON.parse(readFileSync(settings, 'utf8'));
  if (bucket) trust.bucket = bucket;
  process.on('SIGTERM', () => process.exit(0)); // the first program of a container gets no default
  // A name with several addresses: Node gives each one 250 ms to connect, too short on a slow network.
  setDefaultAutoSelectFamilyAttemptTimeout(5000);
  for (let last; ;) {
    let problem;
    try { if (!last) tidy(folder); await look(folder, trust); }
    // Under `fetch failed` is the cause. When every address of a name fails, it has a code and no message.
    catch ({ message, cause }) { problem = cause?.message || [message, cause?.code].filter(Boolean).join(': '); }
    const line = describe(folder, trust, problem), lasts = line === last;
    if (!lasts) console.log(line);
    if (!lasts && existsSync(join(folder, 'current'))) try {
      writeFileSync(join(folder, 'current/said.json'), line);
      renameSync(join(folder, 'current/said.json'), join(folder, 'current/files/.release.json'));
    } catch { /* a full disk cannot stop the next look */ }
    last = line;
    // At once after a change: a new pod still misses the release before. Less often when a problem lasts: it is downloaded each time.
    await pause(trust.everySeconds * 1000 * (problem ? (lasts ? 6 : 1) : Number(lasts)));
  }
}
