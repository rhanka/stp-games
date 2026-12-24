/**
 * Paris the other way round: what a driver sees who runs the same streets backwards. It reads the data of the repository and downloads nothing:
 *   node scripts/cities/parisBack.mjs
 * It writes src/cities/places/parisBackViews.ts: the sides of the plots, what one sees from each piece, and from where one sees the monuments.
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const load = async (name) => (await runnerImport(fileURLToPath(new URL(`../../src/cities/${name}.ts`, import.meta.url)), { configFile: false, logLevel: 'error' })).module;
const { pathOf } = await load('path');
const { piecesOf } = await load('place');
const { PARIS } = await load('places/paris');
const { backwards } = await load('back');

const path = pathOf(backwards(PARIS.knots));
const N = path.length;
const count = piecesOf(N);
const pieceAt = (s) => Math.floor((s * count) / N) % count;
const nearest = (x, z) => {
  let [best, at] = [1e9, 0];
  for (let i = 0; i < N; i += 2) {
    const d = (path.x[i] - x) ** 2 + (path.z[i] - z) ** 2;
    if (d < best) [best, at] = [d, i];
  }
  return { far: Math.sqrt(best), at };
};
// The same rules as in paris.mjs, but that a long side in full view has windows from further away: no house here ends on a blind wall.
const walls = PARIS.plots.flatMap(({ ring }, plot) => ring.map((a, side) => ({ a, b: ring[(side + 1) % ring.length], plot })));
const cross = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
const blocks = (w, x0, z0, x1, z1) => {
  if (Math.max(w.a[0], w.b[0]) < Math.min(x0, x1) || Math.min(w.a[0], w.b[0]) > Math.max(x0, x1) || Math.max(w.a[1], w.b[1]) < Math.min(z0, z1) || Math.min(w.a[1], w.b[1]) > Math.max(z0, z1)) return false;
  return cross(x0, z0, x1, z1, ...w.a) * cross(x0, z0, x1, z1, ...w.b) < 0 && cross(...w.a, ...w.b, x0, z0) * cross(...w.a, ...w.b, x1, z1) < 0;
};
const clear = (x0, z0, x1, z1) => !walls.some((w) => blocks(w, x0, z0, x1, z1));
const sees = Array.from({ length: count }, (_, i) => new Set([i, (i + count - 1) % count]));
const eyes = Array.from({ length: Math.floor(N / 9) }, (_, i) => i * 9);
for (const wall of walls) {
  const { a, b } = wall;
  const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, nz] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  const home = nearest(mx + nx, mz + nz);
  wall.kind = 0;
  if (l < 0.4) continue;
  for (const s of eyes) {
    const [x, z] = [path.x[s], path.z[s]];
    const [dx, dz] = [mx - x, mz - z];
    const far = Math.hypot(dx, dz);
    if (far > 420 || dx * nx + dz * nz > -0.4 || dx * path.wayX[s] + dz * path.wayZ[s] < far * 0.35 - 8) continue;
    if (![0.12, 0.5, 0.88].some((t) => clear(x, z, a[0] + (b[0] - a[0]) * t + nx * 0.15, a[1] + (b[1] - a[1]) * t + nz * 0.15))) continue;
    wall.kind = Math.max(wall.kind, (far < 90 && home.far < 45 && l > 1.4) || (far < 200 && home.far < 75 && l > 8) ? 2 : 1);
    sees[pieceAt(s)].add(pieceAt(home.at));
  }
}
for (const s of eyes) for (let ahead = 0; ahead < 420; ahead += 9) {
  const to = (s + ahead) % N;
  for (const side of [-1, 0, 1]) {
    const d = side * (path.half[to] + 3);
    const [x, z] = [path.x[to] - path.wayZ[to] * d, path.z[to] + path.wayX[to] * d];
    if ((x - path.x[s]) * path.wayX[s] + (z - path.z[s]) * path.wayZ[s] > -30 && clear(path.x[s], path.z[s], x, z)) sees[pieceAt(s)].add(pieceAt(to));
  }
}
const REACH = { garnier: 75, vendome: 8 };
const from = PARIS.landmarks.map(({ name, x, z }) => Array.from({ length: count }, (_, i) => i).filter((i) => eyes.some((s) => {
  if (pieceAt(s) !== i) return false;
  const [dx, dz, reach] = [x - path.x[s], z - path.z[s], REACH[name]];
  return dx * path.wayX[s] + dz * path.wayZ[s] > -reach && [-0.4, 0, 0.4].some((k) => clear(path.x[s], path.z[s], x + k * reach, z + (name === 'garnier' ? 20 : 0)));
})));
const ranges = (first, set) => {
  const all = [...set].map((to) => (to - first + count) % count).sort((a, b) => a - b);
  const out = [];
  for (const at of all) if (out.length && at <= out.at(-2) + out.at(-1) + 1) out[out.length - 1] = at - out.at(-2) + 1; else out.push(at, 1);
  return out;
};
const text = `/** Written by scripts/cities/parisBack.mjs: do not change it by hand. */

/** A digit for each side of each plot, in their order: see Plot. */
export const SIDES = '${walls.map(({ kind }) => kind).join('')}';
/** For each monument, the pieces from where one sees it. */
export const FROM: readonly (readonly number[])[] = ${JSON.stringify(from)};
/** As in Packed. */
export const SEES: readonly (readonly number[])[] = ${JSON.stringify(sees.map((set, i) => ranges(i, set)))};
`;
writeFileSync(new URL('../../src/cities/places/parisBackViews.ts', import.meta.url), text);
const bends = [];
for (let i = 0, sum = 0, start = 0; i < N; i++) { const j = (i + 1) % N; const turn = path.wayX[i] * path.wayZ[j] - path.wayZ[i] * path.wayX[j]; if (Math.abs(turn) > 0.004) { if (!sum) start = i; sum += turn; } else if (sum) { bends.push([start, i, Math.round(sum * 57.3)]); sum = 0; } }
const kinds = [0, 0, 0];
for (const { kind } of walls) kinds[kind]++;
console.log(JSON.stringify({ metres: N, pieces: count, kinds, bends: JSON.stringify(bends), from, most: Math.max(...sees.map((s) => s.size)), gzip: gzipSync(text, { level: 9 }).length }));
