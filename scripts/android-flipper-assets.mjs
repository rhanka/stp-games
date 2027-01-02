// Audit the actual web build, including lazy chunks and everything a service worker can serve.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const mode = process.argv[2];
const directory = process.argv[3] ?? 'dist';
assert.ok(mode === 'on' || mode === 'off', 'Expected billing mode on or off');

const billing = ['flipper_all_tables', 'getDigitalGoodsService', 'https://play.google.com/billing'];
const purchaseCopy = [
  // deviceKey adds the storage prefix at runtime. The suffix also matches a folded full key.
  'flipper.play-entitlement.v1',
  '.flipper-purchase',
  'This table is locked in the app.',
  'Cette table est verrouillée dans l’application.',
  'Unlock eight more tables for',
  'Ouvrir les huit autres tables pour',
  'Restore purchase',
  'Restaurer l’achat',
];
const markers = [...billing, ...purchaseCopy];
const found = new Map();
const files = readdirSync(directory, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && /\.(?:js|css|html)$/.test(entry.name));
assert.ok(files.some(({ name }) => name === 'index.html'), 'No built index.html');
assert.ok(files.some(({ name }) => name.startsWith('selection-') && name.endsWith('.js')), 'No built chooser');
for (const { parentPath, name } of files) {
  const path = join(parentPath, name);
  const text = readFileSync(path, 'utf8').replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  for (const marker of markers) if (text.includes(marker)) found.set(marker, path);
}
if (mode === 'off') assert.deepEqual([...found], [], 'Purchase code or copy was emitted in a free website build');
else for (const marker of markers) assert.ok(found.has(marker), `Enabled build is missing ${marker}`);
console.log(`Flipper billing ${mode} verified across ${files.length} web files`);
