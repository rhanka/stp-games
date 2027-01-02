// Prints the permissions of each built Android bundle and refuses any that we did not choose.
// Run from anywhere: node scripts/android-permissions.mjs, after the release bundles are built.
//
// A bundle (.aab) is a zip file, and each of its modules carries its manifest as a protocol
// buffer: the XmlNode tree of aapt2's Resources.proto (XmlElement: name = field 3, attribute =
// field 4, child = field 5; XmlAttribute: namespace_uri = 1, name = 2, value = 3), the format AGP
// writes since the bundle format exists. Both are read here by hand, without any dependency, and
// anything unexpected is refused rather than skipped: an audit that cannot see inside a bundle
// says so and fails.
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { readGames } from './android-games.mjs';

const root = join(import.meta.dirname, '..');

// ---------- The zip reader ----------

/** The entries of a zip file, by name. Stored and deflated entries only; zip64 and encryption are refused. */
export function zipEntries(buffer) {
  // The end of central directory, searched from the end (a comment can hold up to 64 kB).
  let eocd = -1;
  for (let at = buffer.length - 22; at >= Math.max(0, buffer.length - 22 - 65_535); at--) {
    if (buffer.readUInt32LE(at) === 0x06054b50) { eocd = at; break; }
  }
  if (eocd < 0) throw new Error('not a zip: no end of central directory');
  const count = buffer.readUInt16LE(eocd + 10);
  const size = buffer.readUInt32LE(eocd + 12);
  const offset = buffer.readUInt32LE(eocd + 16);
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) throw new Error('zip64 is refused');
  if (offset + size > buffer.length) throw new Error('the central directory lies outside the file');
  const entries = new Map();
  let at = offset;
  for (let n = 0; n < count; n++) {
    if (at + 46 > buffer.length || buffer.readUInt32LE(at) !== 0x02014b50) throw new Error('bad central directory entry');
    const flags = buffer.readUInt16LE(at + 8);
    const method = buffer.readUInt16LE(at + 10);
    const expected = buffer.readUInt32LE(at + 16);
    const compressed = buffer.readUInt32LE(at + 20);
    const uncompressed = buffer.readUInt32LE(at + 24);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const local = buffer.readUInt32LE(at + 42);
    if (compressed === 0xffffffff || uncompressed === 0xffffffff || local === 0xffffffff) throw new Error('zip64 is refused');
    const name = buffer.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    at += 46 + nameLength + extraLength + commentLength;
    if (flags & 1) throw new Error(`encrypted entry refused: ${name}`);
    // The local header gives the place of the data: its own name and extra lengths can differ.
    if (local + 30 > buffer.length || buffer.readUInt32LE(local) !== 0x04034b50) throw new Error(`bad local header: ${name}`);
    const dataAt = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    if (dataAt + compressed > buffer.length) throw new Error(`truncated entry: ${name}`);
    const data = buffer.subarray(dataAt, dataAt + compressed);
    let content;
    if (method === 0) content = data;
    else if (method === 8) content = inflateRawSync(data);
    else throw new Error(`compression method ${method} refused: ${name}`);
    if (content.length !== uncompressed) throw new Error(`size mismatch: ${name}`);
    if (crc32(content) !== expected) throw new Error(`CRC mismatch: ${name}`);
    entries.set(name, content);
  }
  return entries;
}

// ---------- The manifest reader (aapt2 Resources.proto) ----------

function varint(bytes, at) {
  let result = 0;
  let shift = 0;
  for (;;) {
    if (at >= bytes.length) throw new Error('truncated varint');
    const byte = bytes[at++];
    result += (byte & 0x7f) * 2 ** shift;
    if (!(byte & 0x80)) return [result, at];
    shift += 7;
    if (shift > 63) throw new Error('varint too long');
  }
}

/** Yields [field, wire, value] for each field of a protocol buffer message. Anything malformed throws. */
function* fields(bytes) {
  let at = 0;
  while (at < bytes.length) {
    let key;
    [key, at] = varint(bytes, at);
    const field = Math.floor(key / 8);
    const wire = key % 8;
    if (field === 0) throw new Error('field 0');
    if (wire === 0) {
      let value;
      [value, at] = varint(bytes, at);
      yield [field, wire, value];
    } else if (wire === 1) {
      if (at + 8 > bytes.length) throw new Error('truncated fixed64');
      yield [field, wire, null];
      at += 8;
    } else if (wire === 5) {
      if (at + 4 > bytes.length) throw new Error('truncated fixed32');
      yield [field, wire, null];
      at += 4;
    } else if (wire === 2) {
      let length;
      [length, at] = varint(bytes, at);
      if (at + length > bytes.length) throw new Error('truncated bytes');
      yield [field, wire, bytes.subarray(at, at + length)];
      at += length;
    } else {
      throw new Error(`wire type ${wire} refused`);
    }
  }
}

const text = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

/** The name and the value of an XmlAttribute (fields 2 and 3). */
function attributeOf(bytes) {
  let name = null;
  let value = null;
  for (const [field, wire, data] of fields(bytes)) {
    if (wire !== 2) continue;
    if (field === 2) name = text(data);
    else if (field === 3) value = text(data);
  }
  return { name, value };
}

/**
 * The package and the permission names of one manifest, read from its XmlNode tree. The package is
 * the `package` attribute of the root element; the permissions are the `name` attributes of every
 * `uses-permission` and `uses-permission-sdk-23` element, at any depth.
 */
export function manifestOf(bytes) {
  let root = null;
  for (const [field, wire, data] of fields(bytes)) {
    if (field === 1 && wire === 2) root = data;
  }
  if (!root) throw new Error('no root element');
  const manifest = { package: null, permissions: [] };
  const walk = (element, isRoot) => {
    let name = null;
    const attributes = [];
    const children = [];
    for (const [field, wire, data] of fields(element)) {
      if (wire !== 2) continue;
      if (field === 3) name = text(data);
      else if (field === 4) attributes.push(data);
      else if (field === 5) children.push(data);
    }
    for (const attribute of attributes) {
      const { name: key, value } = attributeOf(attribute);
      if (value === null) continue;
      if (isRoot && key === 'package' && manifest.package === null) manifest.package = value;
      if ((name === 'uses-permission' || name === 'uses-permission-sdk-23') && key === 'name') manifest.permissions.push(value);
    }
    for (const child of children) {
      for (const [field, wire, data] of fields(child)) {
        if (field === 1 && wire === 2) walk(data, false);
      }
    }
  };
  walk(root, true);
  return manifest;
}

// ---------- The bundles ----------

/** The manifest entries of a bundle: `base/manifest/AndroidManifest.xml` and each module's own. */
const MANIFEST = /^[^/]+\/manifest\/AndroidManifest\.xml$/;

/** Reads one built bundle: its package (from the base module's manifest) and the permissions of all its modules. */
export function bundleOf(path) {
  const entries = zipEntries(readFileSync(path));
  const names = [...entries.keys()].filter((name) => MANIFEST.test(name));
  if (names.length === 0) throw new Error('no manifest in the bundle');
  const base = entries.get('base/manifest/AndroidManifest.xml');
  if (!base) throw new Error('no base module manifest');
  const { package: name, permissions } = manifestOf(base);
  if (name === null) throw new Error('no package in the base manifest');
  const all = new Set(permissions);
  for (const entry of names) {
    if (entry === 'base/manifest/AndroidManifest.xml') continue;
    for (const permission of manifestOf(entries.get(entry)).permissions) all.add(permission);
  }
  return { path, package: name, permissions: [...all] };
}

/**
 * Audits the built bundles against the packages of games.json. Each package must have exactly one
 * bundle, identified by the package of its manifest. Require the Play Billing permission only
 * in the enabled Flipper flavor. A manifest with no permissions still fails the audit.
 * Returns the faults found.
 */
export function audit(bundles, games, flipperBilling = false) {
  const faults = [];
  const seen = new Map();
  for (const bundle of bundles) {
    const names = bundle.permissions;
    console.log(`${bundle.path}: ${bundle.package} — ${names.length ? names.join(', ') : 'no permission read'}`);
    if (!games.some((game) => game.package === bundle.package)) faults.push(`${bundle.path}: package not in games.json: ${bundle.package}`);
    if (seen.has(bundle.package)) faults.push(`${bundle.path}: a second bundle for ${bundle.package} (first: ${seen.get(bundle.package)})`);
    else seen.set(bundle.package, bundle.path);
    const allowed = new Set([`${bundle.package}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`]);
    if (flipperBilling && bundle.package === 'ca.senttech.games.flipper') {
      const billing = 'com.android.vending.BILLING';
      allowed.add(billing);
      if (!names.includes(billing)) faults.push(`${bundle.path}: missing permission: ${billing}`);
    }
    for (const name of names) {
      if (!allowed.has(name)) faults.push(`${bundle.path}: permission not chosen: ${name}`);
    }
    if (names.length === 0) faults.push(`${bundle.path}: no permission read: the audit cannot see inside this bundle`);
  }
  for (const game of games) {
    if (!seen.has(game.package)) faults.push(`no bundle for the package ${game.package}`);
  }
  return faults;
}

if (process.argv[1] === import.meta.filename) {
  const { games } = readGames(readFileSync(join(root, 'android/games.json'), 'utf8'));
  const pattern = join(root, 'android/app/build/outputs/bundle/**/*.aab');
  const paths = globSync(pattern);
  if (paths.length === 0) {
    console.error('The release bundles are not found.');
    process.exit(1);
  }
  const bundles = [];
  const faults = [];
  for (const path of paths) {
    try {
      bundles.push(bundleOf(path));
    } catch (error) {
      faults.push(`${path}: ${error.message}`);
    }
  }
  faults.push(...audit(bundles, games, process.env.VITE_FLIPPER_PLAY_BILLING === '1'));
  for (const fault of faults) console.error(fault);
  process.exit(faults.length ? 1 : 0);
}
