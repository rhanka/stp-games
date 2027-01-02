import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { audit, bundleOf, manifestOf, zipEntries } from './android-permissions.mjs';

// ---------- Fixtures: a protocol buffer writer and a zip writer, by hand ----------

const varint = (n: number): Buffer => {
  const bytes: number[] = [];
  do {
    let byte = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) byte |= 0x80;
    bytes.push(byte);
  } while (n > 0);
  return Buffer.from(bytes);
};
const key = (field: number, wire: number): Buffer => varint(field * 8 + wire);
const str = (field: number, text: string): Buffer => {
  const data = Buffer.from(text, 'utf8');
  return Buffer.concat([key(field, 2), varint(data.length), data]);
};
const msg = (field: number, body: Buffer): Buffer => Buffer.concat([key(field, 2), varint(body.length), body]);

const ANDROID = 'http://schemas.android.com/apk/res/android';
/** An XmlAttribute: namespace_uri = 1, name = 2, value = 3. */
const attribute = (name: string, value: string, ns = ''): Buffer => msg(4, Buffer.concat([...(ns ? [str(1, ns)] : []), str(2, name), str(3, value)]));
/** An XmlElement: name = 3, attribute = 4, child = 5 (each child is an XmlNode). */
const element = (name: string, attributes: Buffer[] = [], children: Buffer[] = []): Buffer =>
  Buffer.concat([str(3, name), ...attributes, ...children.map((child) => msg(5, child))]);
/** An XmlNode holding an element: element = 1. */
const node = (child: Buffer): Buffer => msg(1, child);

interface ManifestFixture {
  package: string;
  permissions?: string[];
  sdk23?: string[];
  nested?: string[];
}

/** A whole manifest file: the root XmlNode of a <manifest> element. */
const manifest = ({ package: name, permissions = [], sdk23 = [], nested = [] }: ManifestFixture): Buffer =>
  node(element('manifest', [attribute('package', name)], [
    ...permissions.map((permission) => node(element('uses-permission', [attribute('name', permission, ANDROID)]))),
    ...sdk23.map((permission) => node(element('uses-permission-sdk-23', [attribute('name', permission, ANDROID)]))),
    // A permission nested deeper than the root: the walk must find it too.
    node(element('application', [], nested.map((permission) => node(element('uses-permission', [attribute('name', permission, ANDROID)]))))),
  ]));

/** A zip entry: its name, its content, and the compression method (0 stored, 8 deflated). */
type Entry = [name: string, data: Buffer, method?: number];

/** A zip file with the given entries, stored or deflated, with real CRCs. */
const zip = (entries: Entry[]): Buffer => {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, data, method = 0] of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const stored = method === 8 ? deflateRawSync(data) : data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, stored);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(stored.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, nameBytes]));
    offset += 30 + nameBytes.length + stored.length;
  }
  const central = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, eocd]);
};

// ---------- The games of the test ----------

const game = (id: string, name: string) => ({ id, package: `ca.senttech.games.${name}` });
const games = [game('flipper', 'flipper'), game('degringolade', 'gommebrulee'), game('la-barque-coincee', 'barque')];
const receiver = (name: string): string => `ca.senttech.games.${name}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`;

// ---------- The manifest reader ----------

it('reads the package and the permissions of a manifest, at any depth', () => {
  const bytes = manifest({
    package: 'ca.senttech.games.flipper',
    permissions: [receiver('flipper')],
    sdk23: ['android.permission.VIBRATE'],
    nested: ['android.permission.INTERNET'],
  });
  expect(manifestOf(bytes)).toEqual({
    package: 'ca.senttech.games.flipper',
    permissions: [receiver('flipper'), 'android.permission.VIBRATE', 'android.permission.INTERNET'],
  });
});

it('refuses a damaged manifest rather than reading nothing from it', () => {
  const bytes = manifest({ package: 'ca.senttech.games.flipper' });
  expect(() => manifestOf(bytes.subarray(0, bytes.length - 3))).toThrow();
  expect(() => manifestOf(Buffer.from('not a protocol buffer', 'utf8'))).toThrow();
  expect(() => manifestOf(str(2, 'just a text node'))).toThrow('no root element');
  expect(manifestOf(node(element('manifest', [])))).toEqual({ package: null, permissions: [] });
});

// ---------- The zip reader ----------

it('reads the stored and deflated entries of a zip', () => {
  const entries = zip([
    ['base/manifest/AndroidManifest.xml', Buffer.from('manifest-bytes'), 8],
    ['base/res/drawable/icon.png', Buffer.from('png-bytes')],
  ]);
  const read = zipEntries(entries);
  expect(read.get('base/manifest/AndroidManifest.xml')?.toString()).toBe('manifest-bytes');
  expect(read.get('base/res/drawable/icon.png')?.toString()).toBe('png-bytes');
});

it('refuses what is not a sound zip', () => {
  expect(() => zipEntries(Buffer.from('not a zip'))).toThrow('no end of central directory');
  const entries = zip([['a.txt', Buffer.from('a')]]);
  expect(() => zipEntries(entries.subarray(0, entries.length - 10))).toThrow();
  const corrupted = Buffer.from(zip([['a.txt', Buffer.from('a')]]));
  corrupted[corrupted.length - 3] ^= 0xff; // damage the end of central directory
  expect(() => zipEntries(corrupted)).toThrow();
});

// ---------- A whole bundle ----------

let root: string;
beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'stp-games-permissions-'))));
afterEach(() => rmSync(root, { recursive: true, force: true }));

const bundle = (name: string, entries: Entry[]): string => {
  const path = join(root, name);
  writeFileSync(path, zip(entries));
  return path;
};

it('reads a bundle: the package of its base manifest, the permissions of all its modules', () => {
  const path = bundle('flipper-release.aab', [
    ['base/manifest/AndroidManifest.xml', manifest({ package: 'ca.senttech.games.flipper', permissions: [receiver('flipper')] }), 8],
    ['base/res/drawable/icon.png', Buffer.from('png')],
    ['assets/manifest/AndroidManifest.xml', manifest({ package: 'ca.senttech.games.flipper', permissions: ['android.permission.VIBRATE'] })],
  ]);
  expect(bundleOf(path)).toEqual({
    path,
    package: 'ca.senttech.games.flipper',
    permissions: [receiver('flipper'), 'android.permission.VIBRATE'],
  });
});

it('refuses a bundle without a base manifest or without a package', () => {
  const noBase = bundle('no-base.aab', [['assets/manifest/AndroidManifest.xml', manifest({ package: 'ca.senttech.games.flipper' })]]);
  expect(() => bundleOf(noBase)).toThrow('no base module manifest');
  const noPackage = bundle('no-package.aab', [['base/manifest/AndroidManifest.xml', node(element('manifest', []))]]);
  expect(() => bundleOf(noPackage)).toThrow('no package');
  const noManifest = bundle('no-manifest.aab', [['base/res/drawable/icon.png', Buffer.from('png')]]);
  expect(() => bundleOf(noManifest)).toThrow('no manifest');
});

// ---------- The audit ----------

const good = games.map(({ id, package: name }) => ({
  path: `android/app/build/outputs/bundle/${id}Release/${id}-release.aab`,
  package: name,
  permissions: [`${name}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`],
}));

it('accepts one bundle per package, each with only its own receiver permission', () => {
  expect(audit(good, games)).toEqual([]);
});

it('requires the billing permission only when the Flipper build enables it', () => {
  const billing = 'com.android.vending.BILLING';
  const enabled = good.map((bundle, i) => i === 0 ? { ...bundle, permissions: [...bundle.permissions, billing] } : bundle);
  expect(audit(enabled, games, true)).toEqual([]);
  expect(audit(enabled, games)).toEqual([expect.stringContaining(`permission not chosen: ${billing}`)]);
  expect(audit(good, games, true)).toEqual([expect.stringContaining(`missing permission: ${billing}`)]);
  const wrongFlavor = [enabled[0], { ...enabled[1], permissions: [...enabled[1].permissions, billing] }, enabled[2]];
  expect(audit(wrongFlavor, games, true)).toEqual([expect.stringContaining(`permission not chosen: ${billing}`)]);
});

it('refuses a permission that was not chosen', () => {
  const bundles = good.map((bundle) => ({ ...bundle }));
  bundles[0].permissions.push('com.google.android.gms.permission.AD_ID');
  const faults = audit(bundles, games);
  expect(faults.filter((fault) => fault.includes('AD_ID'))).toHaveLength(1);
  expect(faults[0]).toContain(bundles[0].path);
});

it('refuses a second bundle for a package, a missing package and a package not in games.json', () => {
  const twice = [...good, { ...good[0], path: 'another.aab' }];
  expect(audit(twice, games).some((fault) => fault.includes('a second bundle'))).toBe(true);
  expect(audit(good.slice(1), games).some((fault) => fault.includes('no bundle for the package ca.senttech.games.flipper'))).toBe(true);
  const foreign = [...good.slice(1), { path: 'foreign.aab', package: 'ca.senttech.games.other', permissions: [] }];
  const faults = audit(foreign, games);
  expect(faults.some((fault) => fault.includes('package not in games.json'))).toBe(true);
  expect(faults.some((fault) => fault.includes('no bundle for the package ca.senttech.games.flipper'))).toBe(true);
});

it('refuses a bundle whose manifest reads as no permission: the audit must see inside', () => {
  const blind = good.map((bundle, index) => (index === 0 ? { ...bundle, permissions: [] } : bundle));
  expect(audit(blind, games).some((fault) => fault.includes('no permission read'))).toBe(true);
});
