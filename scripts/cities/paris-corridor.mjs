/** Build the debug race's single-representation, 100 m IGN corridor. */
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { build, runnerImport } from 'vite';

const load = async (file) => (await runnerImport('src/cities/tiles/' + file + '.ts', { configFile: false })).module;
const { DROUOT_NEIGHBOURS, intersects } = await load('grid');
const { boundsOf, expand, inRing, segmentDistance } = await load('plan');
const { pilotAddresses } = await load('stream');
const { toWorld, tileKey } = await load('tile');

const root = 'debug/city-data/';
const audit = JSON.parse(await readFile(root + 'paris-grand-loop.json', 'utf8'));
const driving = audit.driving;
const route = audit.routes.find(({ id }) => id === driving.road);
const lap = driving.metres.map(([x, z]) => [x, z]);
const radius = 100;
const corridor = lap.map((a, i) => {
  const b = lap[(i + 1) % lap.length];
  return { a, b, bounds: expand(boundsOf([a, b]), radius) };
});

function near(line, closed = false) {
  const bounds = boundsOf(line);
  for (const { a, b, bounds: band } of corridor) {
    if (!intersects(bounds, band)) continue;
    if (line.some((point) => segmentDistance(point, a, b) <= radius)) return true;
    if (closed && inRing(a, line)) return true;
    for (let i = closed ? 0 : 1; i < line.length; i++) {
      if (segmentDistance(a, line[(i + line.length - 1) % line.length], line[i]) <= radius) return true;
    }
  }
  return false;
}

function encode(rows) {
  if (!rows.length) return '';
  const bytes = [], prior = rows[0].map(() => 0);
  for (const row of rows) for (const [i, value] of row.entries()) {
    const delta = value - prior[i];
    prior[i] = value;
    let encoded = delta < 0 ? -2 * delta - 1 : 2 * delta;
    while (encoded >= 128) { bytes.push((encoded & 127) | 128); encoded >>>= 7; }
    bytes.push(encoded);
  }
  return Buffer.from(bytes).toString('base64');
}
const lineCode = (points) => encode(points.map((p) => p.map((value) => Math.round(100 * value))));
const references = (indices) => encode(indices.map((index) => [index]));
const centre = encode(driving.metres.map(([x, z, , , line, s, street], i) =>
  [x, z, line, s - i].map((v) => Math.round(1000 * v)).concat(street)));
const edges = encode(driving.metres.map((row) => row.slice(2, 4).map((v) => Math.round(100 * v))));

const streets = [...new Set(route.sourceRoads.map(({ street }) => street))];
const pack = { streets, centre, edges, closures: driving.closures, buildings: [], roads: [], cover: [], tiles: [] };
const ids = { roads: new Map(), cover: new Map() };
function index(kind, id, content) {
  const known = ids[kind].get(id);
  if (known !== undefined) return known;
  const next = pack[kind].push(content()) - 1;
  ids[kind].set(id, next);
  return next;
}

for (const address of [...pilotAddresses, ...DROUOT_NEIGHBOURS]) {
  const tile = JSON.parse(await readFile(root + tileKey(address) + '.json', 'utf8'));
  const world = (line) => line.map((point) => toWorld(tile, point));
  const background = DROUOT_NEIGHBOURS.includes(address);
  const buildings = tile.buildings.flatMap(({ id, height, monument, rings }) => {
    const lines = rings.map(world);
    if (!background && !monument && !near(lines[0], true)) return [];
    return [pack.buildings.push([id, height, Number(!!monument), lines.map(lineCode)]) - 1];
  });
  const roads = tile.roads.flatMap(({ id, name, width, level, kind, points }) => {
    const existing = ids.roads.get(id);
    if (existing !== undefined) return [existing];
    const line = world(points);
    if (!background && !near(line)) return [];
    return [index('roads', id, () => [id, name ?? null, width, level, kind, lineCode(line)])];
  });
  const cover = tile.cover.flatMap(({ id, kind, rings }) => {
    const lines = rings.map(world);
    if (!background && !near(lines[0], true)) return [];
    return [index('cover', id, () => [id, kind, lines.map(lineCode)])];
  });
  const crossings = tile.crossings.flatMap(([p, [dx, dz], width]) => background || near(world([p]))
    ? [[...p.map((v) => Math.round(100 * v)), Math.round(1000 * dx), Math.round(1000 * dz), Math.round(100 * width)]] : []);
  if (buildings.length || roads.length || cover.length) {
    pack.tiles.push([address, references(buildings), references(roads), references(cover), encode(crossings)]);
  }
}
const body = JSON.stringify(pack);
await writeFile(root + 'paris-corridor.json', body + '\n');
console.log({ bytes: Buffer.byteLength(body), gzip: gzipSync(body, { level: 9 }).length,
  edgeBytes: Buffer.from(edges, 'base64').length, addresses: pack.tiles.length });
if (process.argv.includes('--check-build')) {
  const result = await build({ configFile: 'debug/vite.config.mjs', configLoader: 'runner', logLevel: 'error', build: { write: false } });
  const chunks = (Array.isArray(result) ? result : [result]).flatMap(({ output }) => output.filter(({ type }) => type === 'chunk'));
  const packed = chunks.find(({ moduleIds }) => moduleIds.some((id) => id.endsWith('/grandPack.ts')));
  if (!packed?.isDynamicEntry || !packed.moduleIds.some((id) => id.endsWith('/paris-corridor.json')) ||
      packed.moduleIds.some((id) => id.endsWith('/paris-grand-loop.json?raw'))) throw new Error('Missing standalone Paris corridor chunk');
  const size = gzipSync(packed.code, { level: 9 }).length;
  console.log({ chunk: packed.fileName, bytes: Buffer.byteLength(packed.code), gzip: size });
  if (size >= 90_000) throw new Error('Paris corridor chunk exceeds 90 kB gzip');
}
