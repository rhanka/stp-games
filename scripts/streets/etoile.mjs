// A plain, machine-readable copy of the adapted database, usable without
// the build, browser, game code, original extracts or research checkout.
import { readFileSync } from 'node:fs';
import { assemble, unpack } from '../../src/games/degringolade/parts/streets/layout.ts';

const read = name => JSON.parse(readFileSync(new URL(
  '../../src/games/degringolade/parts/streets/data/etoile' + name + '.json', import.meta.url
)));
const database = {
  attribution: '© OpenStreetMap contributors',
  source: 'https://www.openstreetmap.org/copyright',
  licence: 'https://opendatacommons.org/licenses/odbl/1-0/',
  origin: [2.295, 48.874],
  metresPerDegree: [73356.18878743653, 111207.29609320585],
  ...unpack(assemble([read(0), read(1)])),
  ...read('Sites'),
};
// Keep each feature on its own line so revisions can be reviewed.
const fields = Object.entries(database).map(([key, value]) => {
  const items = Array.isArray(value) && value.length
    ? '[\n    ' + value.map(item => JSON.stringify(item)).join(',\n    ') + '\n  ]'
    : JSON.stringify(value);
  return '  ' + JSON.stringify(key) + ': ' + items;
});
console.log('{\n' + fields.join(',\n') + '\n}');
