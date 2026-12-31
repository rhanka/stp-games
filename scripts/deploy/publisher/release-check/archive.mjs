import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

// nginx and both Node readers share the allowlist and charset settings.
const mime = readFileSync(new URL('./mime.types', import.meta.url), 'utf8');
const charset = mime.match(/^charset\s+(\S+);$/m)[1];
const charsetTypes = new Set(mime.match(/^charset_types\s+([^;]+);$/m)[1].split(/\s+/));
const declarations = mime.match(/^types\s*\{([^}]+)\}/m)[1].trim().split(/;\s*/).filter(Boolean);
export const CONTENT_TYPES = Object.fromEntries(declarations.flatMap((entry) => {
  const [type, ...extensions] = entry.trim().split(/\s+/);
  const contentType = charsetTypes.has(type) ? type + '; charset=' + charset : type;
  return extensions.map((extension) => ['.' + extension, contentType]);
}));

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const fail = (msg) => { throw new Error(msg); };

/** Strict shape of the publisher manifest (version, commit, `alone` if need be, per-file size/SHA-256/cache class). */
export function parseManifest(data) {
  let m = data;
  if (Buffer.isBuffer(m) || m instanceof Uint8Array) {
    try { m = JSON.parse(Buffer.from(m).toString('utf8')); } catch { fail('manifest: not valid JSON'); }
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) fail('manifest: top level must be an object');
  for (const k of Object.keys(m)) if (!['version', 'commit', 'alone', 'files'].includes(k)) fail(`manifest: unknown field ${k}`);
  if (typeof m.version !== 'string' || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(m.version)) fail('manifest: bad version');
  if (typeof m.commit !== 'string' || !m.commit) fail('manifest: bad commit');
  if (![undefined, true].includes(m.alone)) fail('manifest: bad alone');
  if (!Array.isArray(m.files)) fail('manifest: files must be an array');
  const seen = new Set();
  for (const f of m.files) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) fail('manifest: each file must be an object');
    for (const k of Object.keys(f)) if (!['path', 'size', 'sha256', 'cache'].includes(k)) fail(`manifest: unknown file field ${k}`);
    for (const k of ['path', 'size', 'sha256', 'cache']) if (!(k in f)) fail(`manifest: file missing ${k}`);
    validateEntryPath(f.path, false);
    const clean = f.path.replace(/^\.\//, '');
    if (seen.has(clean)) fail(`manifest: duplicate path ${clean}`);
    seen.add(clean);
    if (!Number.isSafeInteger(f.size) || f.size < 0) fail(`manifest: bad size for ${f.path}`);
    if (!/^[a-f0-9]{64}$/.test(f.sha256 ?? '')) fail(`manifest: bad sha256 for ${f.path}`);
    if (!['immutable', 'no-cache'].includes(f.cache)) fail(`manifest: bad cache class for ${f.path}`);
  }
  return m;
}

/** The manifest file list and hashes must match the tar contents exactly, in both directions. */
export function checkManifestAgainstFiles(manifest, files) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  for (const mf of manifest.files) {
    const clean = mf.path.replace(/^\.\//, '');
    const tf = byPath.get(clean);
    if (!tf) fail(`manifest: file not in the archive: ${clean}`);
    if (tf.size !== mf.size || tf.sha256 !== mf.sha256) fail(`manifest: size or SHA-256 mismatch for ${clean}`);
    byPath.delete(clean);
  }
  if (byPath.size) fail(`manifest: archive file missing from the manifest: ${[...byPath.keys()][0]}`);
}

function parseOctal(buf, off, len) {
  const raw = buf.subarray(off, off + len).toString('utf8');
  if (raw.charCodeAt(0) & 0x80) fail('tar: base-256 sizes are refused');
  const t = raw.replace(/\0.*$/, '').trim();
  if (t === '' ) return 0;
  if (!/^[0-7]+$/.test(t)) fail('tar: bad octal field');
  return parseInt(t, 8);
}
const cstr = (buf, off, len) => buf.subarray(off, off + len).toString('utf8').replace(/\0.*$/s, '');

const PAX_ALLOWED = new Set(['path', 'size', 'mtime']);
function parsePaxRecords(data) {
  const records = new Map();
  let off = 0;
  while (off < data.length) {
    const space = data.indexOf(0x20, off);
    if (space < 0) fail('tar: malformed pax record');
    const lenText = data.subarray(off, space).toString('ascii');
    if (!/^[0-9]+$/.test(lenText)) fail('tar: malformed pax record length');
    const len = Number(lenText);
    if (!Number.isSafeInteger(len) || len < (space - off) + 2 || off + len > data.length || data[off + len - 1] !== 0x0a)
      fail('tar: malformed pax record');
    const body = data.subarray(space + 1, off + len - 1);
    const eq = body.indexOf(0x3d);
    if (eq <= 0) fail('tar: malformed pax record');
    const key = body.subarray(0, eq).toString('utf8');
    if (!PAX_ALLOWED.has(key)) fail(`tar: pax record refused (${key})`);
    if (records.has(key)) fail(`tar: duplicate pax record (${key})`);
    const raw = body.subarray(eq + 1);
    let value;
    if (key === 'path') {
      try { value = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch { fail('tar: pax path is not valid UTF-8'); }
      if (!value) fail('tar: empty pax path');
    } else if (key === 'size') {
      value = raw.toString('ascii');
      if (!/^[0-9]+$/.test(value)) fail('tar: bad pax size');
      value = Number(value);
      if (!Number.isSafeInteger(value)) fail('tar: bad pax size');
    } else {
      value = raw.toString('ascii');
      if (!/^[0-9]+(\.[0-9]+)?$/.test(value)) fail('tar: bad pax mtime');
    }
    records.set(key, value);
    off += len;
  }
  return records;
}

export function parseTarGzip(archive, site) {
  if (archive.length > site.maxArchiveBytes) fail(`archive too large: ${archive.length} > ${site.maxArchiveBytes}`);
  let tar;
  try {
    tar = gunzipSync(archive, { maxOutputLength: site.maxTotalBytes + 10 * 1024 * 1024 });
  } catch { fail('archive: gunzip failed or decompressed size exceeds the limit'); }
  const files = new Map();
  let total = 0, off = 0, seenEnd = false;
  let pendingPax = new Map(), pendingLongName = null;
  while (off + 512 <= tar.length) {
    const h = tar.subarray(off, off + 512);
    if (h.every((b) => b === 0)) { seenEnd = true; break; }
    const stored = parseOctal(h, 148, 8);
    let sum = 0; for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
    if (sum !== stored) fail('tar: header checksum mismatch');
    // ustar (POSIX) and GNU tar oldgnu magic both start with "ustar"; pax headers carry the same magic.
    if (h.subarray(257, 262).toString('utf8') !== 'ustar' || (h[262] !== 0 && h[262] !== 32))
      fail('tar: only ustar, GNU or pax archives are accepted');
    const headerSize = parseOctal(h, 124, 12);
    const type = String.fromCharCode(h[156]);
    const prefix = h[262] === 0 ? cstr(h, 345, 155) : "";
    let name = cstr(h, 0, 100);
    if (prefix) name = `${prefix}/${name}`;
    off += 512;
    const isMeta = type === 'x' || type === 'L';
    const size = !isMeta && pendingPax.has('size') ? pendingPax.get('size') : headerSize;
    const data = tar.subarray(off, off + size);
    if (data.length < size) fail('tar: truncated file data');
    off += Math.ceil(size / 512) * 512;
    if (type === 'x') {
      for (const [k, v] of parsePaxRecords(data)) {
        if (pendingPax.has(k)) fail(`tar: duplicate pax record (${k})`);
        pendingPax.set(k, v);
      }
      continue;
    }
    if (type === 'X') fail('tar: global pax header refused');
    if (type === 'L') {
      if (pendingLongName !== null) fail('tar: duplicate GNU longname');
      const end = data.indexOf(0);
      if (end < 0) fail('tar: malformed GNU longname');
      try { pendingLongName = new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, end)); }
      catch { fail('tar: GNU longname is not valid UTF-8'); }
      continue;
    }
    if (type === 'K') fail('tar: GNU long link refused');
    const effectiveName = pendingPax.get('path') ?? pendingLongName ?? name;
    const mtime = Number(pendingPax.get('mtime') ?? parseOctal(h, 136, 12));
    pendingPax = new Map(); pendingLongName = null;
    if (type === '5') { validateEntryPath(effectiveName, true); continue; }
    if (type !== '0' && type !== '\0') fail(`tar: entry type refused (${effectiveName})`);
    validateEntryPath(effectiveName, false);
    const clean = effectiveName.replace(/^\.\//, '');
    if (files.has(clean)) fail(`tar: duplicate path ${clean}`);
    const dot = clean.lastIndexOf('.');
    const ext = dot > clean.lastIndexOf('/') ? clean.slice(dot).toLowerCase() : '';
    const contentType = CONTENT_TYPES[ext];
    if (!contentType) fail(`tar: file type refused (${clean})`);
    total += size;
    if (total > site.maxTotalBytes) fail('tar: total size exceeds the limit');
    if (files.size + 1 > site.maxFiles) fail('tar: file count exceeds the limit');
    files.set(clean, { path: clean, bytes: data, contentType, sha256: sha256(data), size, mtime });
  }
  if (!seenEnd) fail('tar: missing end blocks');
  if (pendingPax.size || pendingLongName !== null) fail('tar: pax or GNU longname without a following entry');
  if (!files.has('index.html')) fail('tar: index.html is missing');
  return [...files.values()];
}

/** The one hidden path a release may carry: the Digital Asset Links file of the Android apps, a regular file at the root. */
const ASSET_LINKS = '.well-known/assetlinks.json';

function validateEntryPath(name, isDir) {
  if (!name || name.includes('\0')) fail('tar: empty path');
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) fail(`tar: absolute path refused (${name})`);
  if (name.includes('\\')) fail(`tar: backslash refused (${name})`);
  const clean = name.replace(/^\.\//, '').replace(/\/$/, '');
  if (!clean) fail('tar: empty path');
  // Same characters as the nginx rule in spa.conf: every published file must be servable.
  if (!/^[A-Za-z0-9._~@\/-]+$/.test(clean)) fail(`tar: bad segment (${name})`);
  // The exact regular file .well-known/assetlinks.json is the one exception to the hidden-segment
  // check. Its folder, its neighbours, the same name in another folder or another case stay refused.
  const assetLinks = !isDir && clean === ASSET_LINKS;
  for (const seg of clean.split('/')) {
    if (seg === '' || seg === '..') fail(`tar: path outside the folder (${name})`);
    if (seg === '.') fail(`tar: dot segment refused (${name})`);
    if (seg.startsWith('.') && !assetLinks) fail(`tar: hidden file refused (${name})`);
    if (seg.includes(':') || /[\x00-\x1f\x7f]/.test(seg)) fail(`tar: bad segment (${name})`);
  }
  if (!isDir && name.endsWith('/')) fail(`tar: file with trailing slash (${name})`);
}
