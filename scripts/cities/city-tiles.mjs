/** Convert the WFS pages in tmp/city-tiles/raw into the debug-only XYZ payloads. */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { runnerImport } from 'vite';

const load = async (name) => (await runnerImport('src/cities/tiles/' + name + '.ts', { configFile: false })).module;
const { PILOT_BOX, PILOT_ZOOM, PILOT, DROUOT_NEIGHBOURS, addressAt, intersects, metresAt, tileBounds } = await load('grid');
const { tileHeader, tileKey, toLocal, readTile, roadWidth, CREDIT } = await load('tile');
const { boundsOf, area, expand, offset, distance, toward } = await load('plan');

const freeMiB = Number(execFileSync('df', ['-BM', '/home'], { encoding: 'utf8' }).trim().split('\n').at(-1).trim().split(/\s+/)[3].replace('M', ''));
if (freeMiB < 42 * 1024) throw new Error('Under 42 GiB available on /home');
const work = 'tmp/city-tiles';
const output = 'debug/city-data';
const drouot = process.argv.includes('--drouot');
const raw = work + (drouot ? '/raw-drouot/' : '/raw/');
const workingMiB = Number(execFileSync('du', ['-sm', work], { encoding: 'utf8' }).split(/\s/)[0]);
if (!drouot && workingMiB > 255) throw new Error('No room for the working data within the 300 MB cap');
const files = (await readdir(raw)).filter((file) => file.endsWith('.json')).sort();
const loadFeatures = async (layer) => {
  const pages = [];
  for (const file of files.filter((name) => name.startsWith(layer + '-'))) pages.push(JSON.parse(await readFile(raw + file, 'utf8')));
  const features = pages.flatMap((page) => page.features);
  if (!pages.length || new Set(features.map((f) => f.properties.cleabs)).size !== features.length ||
    pages.some((page) => Number.isInteger(page.numberMatched) && page.numberMatched !== features.length)) throw new Error('Incomplete WFS layer: ' + layer);
  return features;
};

const round = (n) => Math.round(n * 1000) / 1000;
const planar = ([x, y]) => [round(x), round(-y)];
const line = (coords) => coords.map(planar).filter((p, i, all) => !i || distance(p, all[i - 1]) > 0);
const ringsOf = (geometry) => (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).map((polygon) =>
  polygon.map((coords) => line(coords.slice(0, -1))).filter((ring) => ring.length >= 3 && Math.abs(area(ring)) > 0.01)
    .map((ring, i) => (area(ring) > 0) === (i === 0) ? ring : ring.reverse())).filter((rings) => rings.length);
const meta = (p) => ({
  id: p.cleabs, created: p.date_creation, modified: p.date_modification, appeared: p.date_d_apparition, confirmed: p.date_de_confirmation,
});
const shapes = async (layer) => (await loadFeatures(layer)).flatMap(({ geometry, properties }) => ringsOf(geometry).map((rings) => ({
  ...meta(properties), nature: properties.nature, height: properties.hauteur > 0 ? properties.hauteur : null, rings, bounds: boundsOf(rings[0]),
})));
const buildings = await shapes('batiment');
const cover = [];
for (const [layer, kind] of [['surface_hydrographique', 'water'], ['zone_de_vegetation', 'green']]) {
  for (const shape of await shapes(layer)) cover.push({ ...shape, kind });
}

const roads = (await loadFeatures('troncon_de_route')).map(({ geometry, properties: p }) => {
  const points = line(geometry.coordinates);
  return {
    ...meta(p), points, altitude: geometry.coordinates.map((p) => p[2]), bounds: boundsOf(points),
    width: p.largeur_de_chaussee > 0 ? p.largeur_de_chaussee : null, lanes: p.nombre_de_voies, level: Number(p.position_par_rapport_au_sol),
    nature: p.nature, fictitious: p.fictif, kind: p.nature === 'Escalier' ? 2 : p.nature === 'Sentier' ? 1 : 0,
    name: p.nom_voie_ban_gauche || p.nom_voie_ban_droite || undefined,
  };
});
if (!drouot) await writeFile(work + '/working.json', JSON.stringify({ buildings, roads, cover }));

const surfaceRoads = roads.filter((road) => !road.fictitious && road.points.length > 1);
// Every connected carriageway arm. Intermediate vertices count only when a third arm meets there.
const nodes = new Map();
for (const road of surfaceRoads.filter((r) => !r.level && !r.kind)) {
  road.points.forEach((p, i, points) => {
    const arms = nodes.get(p.join(',')) ?? [];
    for (const j of [i - 1, i + 1]) if (points[j]) arms.push({ p, next: points[j], width: roadWidth(road) });
    nodes.set(p.join(','), arms);
  });
}
const crossings = [];
for (const arms of nodes.values()) {
  if (arms.length < 3) continue;
  for (const arm of arms) {
    const scale = metresAt(arm.p);
    const along = toward(arm.p, arm.next);
    const metres = Math.hypot(along[0] * scale[0], along[1] * scale[1]);
    const nearest = arms.filter((other) => other !== arm).reduce((far, other) => {
      const side = toward(other.p, other.next);
      const dot = along[0] * side[0] + along[1] * side[1];
      if (dot < -0.55) return far;
      return Math.max(far, other.width / (2 * Math.sqrt(Math.max(0.13, 1 - dot * dot))));
    }, 0);
    const back = Math.min(15, Math.max(nearest, arm.width * 0.5) + 2.05);
    if (arm.width < 3 || distance(arm.p, arm.next) * metres < back + 2.4) continue;
    const p = offset(arm.p, along, back / metres);
    if (crossings.some(([q]) => distance(p, q) * metres < 3.1)) continue;
    crossings.push([p, along, arm.width]);
  }
}
const owner = ([w, n, e, s]) => {
  const [zoom, x, y] = addressAt([(w + e) / 2, (n + s) / 2], PILOT_ZOOM);
  if (drouot) return tileKey([zoom, x, y]);
  return tileKey([zoom, Math.max(PILOT_BOX[0], Math.min(x, PILOT_BOX[2] - 1)), Math.max(PILOT_BOX[1], Math.min(y, PILOT_BOX[3] - 1))]);
};
const pilot = [];
for (let x = PILOT_BOX[0]; x < PILOT_BOX[2]; x++) for (let y = PILOT_BOX[1]; y < PILOT_BOX[3]; y++) pilot.push([PILOT_ZOOM, x, y]);
const existing = new Set();
if (drouot) for (const xyz of pilot) {
  const original = JSON.parse(await readFile(output + '/' + tileKey(xyz) + '.json', 'utf8'));
  for (const { id } of original.buildings) existing.add(id);
}
const byOwner = Map.groupBy(buildings.filter(({ id, bounds }) => drouot ? !existing.has(id) : intersects(PILOT, bounds)),
  ({ bounds }) => owner(bounds));

const sizes = [];
for (const xyz of drouot ? DROUOT_NEIGHBOURS : pilot) {
  const key = tileKey(xyz);
  const bounds = tileBounds(xyz);
  const tile = tileHeader(xyz);
  const local = (p) => toLocal(tile, p).map(round);
  const polygon = (rings) => rings.map((ring) => ring.map(local));
  const margin = expand(bounds, 48);
  Object.assign(tile, {
    buildings: (byOwner.get(key) ?? []).map(({ id, height, rings, nature }) =>
      ({ id, height, monument: nature === 'Monument' || nature === 'Eglise' || nature === 'Arc de triomphe' ? true : undefined, rings: polygon(rings) })),
    roads: surfaceRoads.filter((road) => intersects(road.bounds, margin)).map(({ id, name, width, level, kind, points }) =>
      ({ id, name, width, level, kind, points: points.map(local) })),
    crossings: crossings.filter(([p]) => intersects(boundsOf([p]), expand(bounds, 32))).map(([p, a, width]) =>
      [local(p), [a[0] * tile.scale[0], a[1] * tile.scale[1]].map(round), width]),
    cover: cover.filter((shape) => intersects(shape.bounds, bounds)).map(({ id, kind, rings }) => ({ id, kind, rings: polygon(rings) })),
  });
  const json = JSON.stringify(tile);
  readTile(JSON.parse(json), xyz);
  const path = output + '/' + key + '.json';
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, json + '\n');
  sizes.push({ key, raw: Buffer.byteLength(json) + 1, gzip: gzipSync(json + '\n', { level: 9 }).length, buildings: tile.buildings.length,
    roads: tile.roads.length, crossings: tile.crossings.length });
}
if (!drouot) await writeFile(output + '/CREDIT.txt', CREDIT + '\nhttps://data.geopf.fr/wfs/ows\nhttps://www.etalab.gouv.fr/licence-ouverte-open-licence/\n');
await writeFile(work + (drouot ? '/sizes-drouot.json' : '/sizes.json'), JSON.stringify(sizes, null, 2));
console.log({ tiles: sizes.length, crossings: crossings.length, bytes: sizes.reduce((sum, item) => sum + item.raw, 0), gzip: sizes.reduce((sum, item) => sum + item.gzip, 0) });
