/** Audit the unchanged published line against the checked-in IGN carriageways. */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { runnerImport } from 'vite';

const load = async (name) => (await runnerImport('src/cities/tiles/' + name + '.ts', { configFile: false })).module;
const { auditRoute, kartLine } = await load('kart');
const { PILOT, contains, geographic, worldPoint } = await load('grid');
const { toWorld, roadWidth, readTile } = await load('tile');
const root = 'debug/city-data/17';
const box = [...worldPoint([PILOT[0], PILOT[1]]), ...worldPoint([PILOT[2], PILOT[3]])];
if (kartLine.some((p) => !contains(p, box))) throw new Error('The published line leaves the tile coverage');

const streets = new Map();
for (const column of (await readdir(root)).sort()) {
  for (const file of (await readdir(root + '/' + column)).sort()) {
    const tile = readTile(JSON.parse(await readFile(root + '/' + column + '/' + file, 'utf8')),
      [17, Number(column), Number(file.replace('.json', ''))]);
    for (const road of tile.roads) {
      if (road.kind || road.level || streets.has(road.id)) continue;
      streets.set(road.id, { name: road.name, width: roadWidth(road), points: road.points.map((p) => toWorld(tile, p)) });
    }
  }
}
const audit = auditRoute(kartLine, [...streets.values()]);
const round = (value) => Math.round(value * 1000) / 1000;
const rounded = {
  ...audit, metres: round(audit.metres), outside: round(audit.outside),
  deviations: audit.deviations.map(({ length, max, lonLat, ...run }) => ({
    ...run, length: round(length), max: round(max), lonLat: lonLat.map((degree) => Number(degree.toFixed(7))),
  })),
};
await writeFile('debug/city-data/route-audit.json', JSON.stringify(rounded) + '\n');
console.log(`${audit.samples} published samples, ${round(audit.metres)} m; ${audit.deviations.length} excursions, ${round(audit.outside)} m`);
console.table(rounded.deviations.map(({ lonLat, ...d }) => d));
console.log('Coverage', geographic([PILOT[0], PILOT[1]]), geographic([PILOT[2], PILOT[3]]));
