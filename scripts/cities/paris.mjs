/**
 * Paris, from the open data of IGN to src/cities/places/parisLine.ts and parisPlots.ts. Node, and the Vite of the repository to read our own files:
 *   node scripts/cities/paris.mjs <folder of the raw files>
 * One raw file, bdtopo-batiment.json: the layer `BDTOPO_V3:batiment` in the box 650150,6862550,651650,6864200 (WFS of data.geopf.fr, EPSG:2154,
 * GeoJSON). It stays outside the repository.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const load = async (name) => (await runnerImport(fileURLToPath(new URL(`../../src/cities/${name}.ts`, import.meta.url)), { configFile: false, logLevel: 'error' })).module;
const { pathOf } = await load('path');
const { piecesOf } = await load('place');

const [raw] = process.argv.slice(2);
const CREDIT = 'Source : IGN, BD TOPO®, 15 septembre 2026, Licence Ouverte 2.0. Données modifiées, parcours adapté.';

// Metres around a point of the avenue de l'Opéra, x to the right, -z up the avenue.
const O = [651090, 6863364];
const [F, R] = [[-0.2652, 0.9642], [0.9642, 0.2652]];
const local = ([e, n]) => [(e - O[0]) * R[0] + (n - O[1]) * R[1], -((e - O[0]) * F[0] + (n - O[1]) * F[1])];

// The circuit: the middle of real streets, x, z, radius of the bend there, half width after it, height. It goes up the avenue, to the opera.
// Adapted for a race: bends of 24 m at least on the plan, 21 m as driven, streets of 13 m at least between the kerbs, and the walls stand back.
const CORNERS = [
  [0, 300, 0, 8.5, 0.9], // avenue de l'Opéra
  [0, -140, 200, 8.5, 1.5], [7, -212, 90, 8.5, 2.5], [7, -274, 24.5, 8, 2.6], [-44, -274, 24.5, 8, 2.2], [-46, -190, 42, 7.5, 2], // place de l'Opéra
  [-213, -46, 25, 7.2, 0], // rue de la Paix, then rue Danielle Casanova
  [-84, 47, 24.5, 7, 0.4], // rue du Marché Saint-Honoré
  [-122, 93, 24.5, 7, 0.6], // rue Gomboust
  [-19, 137, 24.5, 7, 1], // rue Saint-Roch
  [-66, 194, 48, 7, 1.1], // rue d'Argenteuil
  [-58, 294, 48, 7.2, 0.9], // rue des Pyramides
  [-214, 474, 25, 7.5, 0.6], // rue de Rivoli
  [-121, 566, 25, 7.5, 0.1], // rue de l'Échelle
  [0, 440, 60, 8.5, 0.5],
];
function route() {
  const dense = [];
  CORNERS.forEach(([x, z, radius, half, y], i) => {
    const [a, b] = [CORNERS[(i + CORNERS.length - 1) % CORNERS.length], CORNERS[(i + 1) % CORNERS.length]];
    const one = ([p, q]) => { const l = Math.hypot(p, q); return [p / l, q / l]; };
    const [u, v] = [one([a[0] - x, a[1] - z]), one([b[0] - x, b[1] - z])];
    const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    if (!radius || Math.PI - angle < 0.01) return dense.push([x, y, z, half]);
    const reach = radius / Math.tan(angle / 2);
    for (const [c, k] of [[a, 'before'], [b, 'after']]) if (reach > Math.hypot(c[0] - x, c[1] - z)) throw new Error(`corner ${i}: no room ${k}, ${reach.toFixed(1)} m`);
    const middle = one([u[0] + v[0], u[1] + v[1]]);
    const far = radius / Math.sin(angle / 2);
    const [cx, cz] = [x + middle[0] * far, z + middle[1] * far];
    const [from, to] = [Math.atan2(z + u[1] * reach - cz, x + u[0] * reach - cx), Math.atan2(z + v[1] * reach - cz, x + v[0] * reach - cx)];
    let turn = to - from;
    turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    const steps = Math.max(2, Math.ceil(Math.abs(turn) * radius));
    for (let j = 0; j <= steps; j++) dense.push([cx + Math.cos(from + (turn * j) / steps) * radius, y, cz + Math.sin(from + (turn * j) / steps) * radius, a[3] + (half - a[3]) * (j / steps)]);
  });
  // The same distance between two knots everywhere: a curve through them stays on the line.
  const gap = (i) => Math.hypot(dense[(i + 1) % dense.length][0] - dense[i][0], dense[(i + 1) % dense.length][2] - dense[i][2]);
  const total = dense.reduce((sum, _, i) => sum + gap(i), 0);
  const count = Math.round(total / 8);
  const knots = [];
  for (let k = 0, i = 0, past = 0; k < count; k++) {
    const goal = (k * total) / count;
    while (past + gap(i) < goal) past += gap(i++);
    const part = (goal - past) / (gap(i) || 1);
    const [p, q] = [dense[i], dense[(i + 1) % dense.length]];
    knots.push(p.map((value, axis) => Math.round((value + (q[axis] - value) * part) * 100) / 100));
  }
  // A slope that starts and ends softly: each height is the mean of 40 metres around it.
  const heights = knots.map(([, y]) => y);
  return knots.map(([x, , z, half], i) => {
    const around = Array.from({ length: 5 }, (_, k) => heights[(i + k - 2 + count) % count]);
    return [x, Math.round(around.reduce((sum, y) => sum + y, 0) * 20) / 100, z, half];
  });
}
const knots = route();
const path = pathOf(knots);
const N = path.length;
const nearest = (x, z) => {
  let [best, at] = [1e9, 0];
  for (let i = 0; i < N; i += 2) {
    const d = (path.x[i] - x) ** 2 + (path.z[i] - z) ** 2;
    if (d < best) [best, at] = [d, i];
  }
  return { far: Math.sqrt(best), at };
};

// The plots ---------------------------------------------------------------------------------------------------------
const toSegment = ([x, z], [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
/** Douglas-Peucker on a closed ring. */
function simplify(ring, tolerance) {
  const closed = [...ring, ring[0]];
  const cut = (from, to) => {
    let [most, at] = [0, 0];
    for (let i = from + 1; i < to; i++) {
      const d = toSegment(closed[i], closed[from], closed[to]);
      if (d > most) [most, at] = [d, i];
    }
    return most > tolerance ? [...cut(from, at), ...cut(at, to).slice(1)] : [closed[from], closed[to]];
  };
  let far = 0;
  const away = (p) => Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]);
  ring.forEach((p, i) => { if (away(p) > away(ring[far])) far = i; });
  return [...cut(0, far), ...cut(far, closed.length - 1).slice(1)].slice(0, -1);
}
const areaOf = (r) => r.reduce((sum, [x, z], i) => sum + x * r[(i + 1) % r.length][1] - z * r[(i + 1) % r.length][0], 0) / 2;
/** Metres from the edge of the road to the walls: the barrier, then the public. */
const PAVEMENT = 4.7;
let moved = 0;
let gone = 0;
function makeRoom(ring) {
  const out = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const steps = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
    for (let j = 0; j < steps; j++) out.push([a[0] + ((b[0] - a[0]) * j) / steps, a[1] + ((b[1] - a[1]) * j) / steps]);
  });
  // A house stays on one side of the road: the one where it has most of its walls.
  const spots = out.map(([x, z]) => {
    const { far, at } = nearest(x, z);
    return { x, z, far, at, side: (z - path.z[at]) * path.wayX[at] - (x - path.x[at]) * path.wayZ[at] < 0 ? -1 : 1, need: path.half[at] + PAVEMENT };
  });
  const most = spots.reduce((sum, { side, far, need }) => sum + side * Math.max(0, far - need), 0) < 0 ? -1 : 1;
  let hurt = 0;
  const free = spots.map(({ x, z, far, at, side, need }) => {
    // On the other side, but at the end of the street or behind the next one: only what is near counts.
    const wrong = side !== most && far < 30;
    if (far >= need && !wrong) return [x, z];
    hurt = Math.max(hurt, wrong ? far + need : need - far);
    return [path.x[at] - path.wayZ[at] * need * most, path.z[at] + path.wayX[at] * need * most];
  });
  if (hurt > 0.3) moved++;
  const room = simplify(free, 0.5);
  // What is still on the road gives its place: nobody drives through a wall.
  const blocked = room.some((a, i) => {
    const b = room[(i + 1) % room.length];
    return Array.from({ length: 21 }, (_, k) => nearest(a[0] + ((b[0] - a[0]) * k) / 20, a[1] + ((b[1] - a[1]) * k) / 20)).some(({ far, at }) => far < path.half[at] + PAVEMENT - 1.5);
  });
  if (blocked) gone++;
  return { ring: blocked ? [] : room, hurt };
}
const LANDMARKS = [{ name: 'garnier', x: 2.9, y: 2.4, z: -341, reach: 75 }, { name: 'vendome', x: -299, y: 0.6, z: 27, reach: 8 }];
const near = JSON.parse(readFileSync(`${raw}/bdtopo-batiment.json`, 'utf8')).features.flatMap(({ properties, geometry }) =>
  geometry.coordinates.map((shape) => ({ high: properties.hauteur ?? 0, year: Number(properties.date_d_apparition?.slice(0, 4) ?? 0), ring: shape[0].slice(0, -1).map(local) })))
  .filter(({ high, ring }) => high > 5 && ring.some(([x, z]) => nearest(x, z).far < 75))
  .filter(({ ring }) => { const [x, z] = [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length); return !LANDMARKS.some((l) => Math.hypot(l.x - x, l.z - (l.name === 'garnier' ? 40 : 0) - z) < l.reach); });
const plots = near.map(({ high, year, ring }) => {
  const line = simplify(ring, 0.8);
  if (areaOf(line) < 0) line.reverse();
  const room = makeRoom(line);
  return { high, year, ring: room.ring, before: Math.abs(areaOf(line)) };
}).filter(({ ring, before }) => ring.length > 2 && areaOf(ring) > 30 && areaOf(ring) > before * 0.35);

// What the road sees: a side is drawn when a line goes from a driver, who looks ahead, to its front.
const walls = plots.flatMap(({ ring }, plot) => ring.map((a, side) => ({ a, b: ring[(side + 1) % ring.length], plot, side })));
const cross = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
const blocks = (w, x0, z0, x1, z1) => {
  if (Math.max(w.a[0], w.b[0]) < Math.min(x0, x1) || Math.min(w.a[0], w.b[0]) > Math.max(x0, x1) || Math.max(w.a[1], w.b[1]) < Math.min(z0, z1) || Math.min(w.a[1], w.b[1]) > Math.max(z0, z1)) return false;
  return cross(x0, z0, x1, z1, ...w.a) * cross(x0, z0, x1, z1, ...w.b) < 0 && cross(...w.a, ...w.b, x0, z0) * cross(...w.a, ...w.b, x1, z1) < 0;
};
const clear = (x0, z0, x1, z1) => !walls.some((w) => blocks(w, x0, z0, x1, z1));
const count = piecesOf(N);
const pieceAt = (s) => Math.floor((s * count) / N) % count;
// The eye is some metres behind: at the start of a piece it is over the one before.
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
    wall.kind = Math.max(wall.kind, far < 90 && home.far < 45 && l > 1.4 ? 2 : 1);
    sees[pieceAt(s)].add(pieceAt(home.at));
  }
}
plots.forEach((plot, i) => (plot.sides = walls.filter((w) => w.plot === i).map(({ kind }) => kind)));
// The road itself, and what stands on its sides.
for (const s of eyes) for (let ahead = 0; ahead < 420; ahead += 9) {
  const to = (s + ahead) % N;
  for (const side of [-1, 0, 1]) {
    const d = side * (path.half[to] + 3);
    const [x, z] = [path.x[to] - path.wayZ[to] * d, path.z[to] + path.wayX[to] * d];
    if ((x - path.x[s]) * path.wayX[s] + (z - path.z[s]) * path.wayZ[s] > -30 && clear(path.x[s], path.z[s], x, z)) sees[pieceAt(s)].add(pieceAt(to));
  }
}
const kept = plots.filter(({ sides }) => sides.some((kind) => kind > 0));
const landmarks = LANDMARKS.map(({ reach, ...l }) => ({ ...l, from: Array.from({ length: count }, (_, i) => i).filter((i) => eyes.some((s) => {
  if (pieceAt(s) !== i) return false;
  const [dx, dz] = [l.x - path.x[s], l.z - path.z[s]];
  return dx * path.wayX[s] + dz * path.wayZ[s] > -reach && [-0.4, 0, 0.4].some((k) => clear(path.x[s], path.z[s], l.x + k * reach, l.z + (l.name === 'garnier' ? 20 : 0)));
})) }));

const fifth = (v) => Math.round(v * 5);
/** The points of its sides that somebody sees, and no other: a run of hidden sides becomes one. */
const shown = ({ ring, sides }) => {
  const keep = ring.map((_, i) => sides[i] > 0 || sides[(i + ring.length - 1) % ring.length] > 0);
  return { ring: ring.filter((_, i) => keep[i]), sides: sides.filter((_, i) => keep[i]) };
};
const steps = (points) => { let last = points[0].map(() => 0); return points.flatMap((p) => { const now = p.map(fifth); const d = now.map((v, k) => v - last[k]); last = now; return d; }); };
const ranges = (from, set) => {
  const all = [...set].map((to) => (to - from + count) % count).sort((a, b) => a - b);
  const out = [];
  for (const at of all) if (out.length && at <= out.at(-2) + out.at(-1) + 1) out[out.length - 1] = at - out.at(-2) + 1; else out.push(at, 1);
  return out;
};
const place = {
  id: 'paris',
  plots: kept.map((plot) => ({ ...plot, ...shown(plot) })).map(({ high, year, sides, ring }) => [fifth(high), year > 1900 ? year : 0, Number(sides.join('')), ...steps(ring)]),
  landmarks, sees: sees.map((set, i) => ranges(i, set)),
};
const text = `/** Written by scripts/cities/paris.mjs: do not change it by hand. */\nimport type { Packed } from '../place';\n\nconst packed = ${JSON.stringify(place)};\nexport const PLOTS = packed as unknown as Packed;\n`;
writeFileSync(new URL('../../src/cities/places/parisPlots.ts', import.meta.url), text);
const point = (i) => `[${[path.x, path.high, path.z, path.half].map((list) => Math.round(list[i] * 100) / 100).join(', ')}],`;
writeFileSync(new URL('../../src/cities/places/parisPoints.ts', import.meta.url), `/** Written by scripts/cities/paris.mjs: do not change it by hand. */

/**
 * The road itself: x, height, z, half width at each metre of a lap, to the centimetre. It closes on its first point.
 * Who needs the very same road as the others reads these points and smooths nothing. PARIS_KNOTS is the short form of the same line.
 */
export const PARIS_POINTS: readonly (readonly [x: number, y: number, z: number, half: number])[] = [
${Array.from({ length: Math.ceil(N / 6) }, (_, row) => `  ${Array.from({ length: Math.min(6, N - row * 6) }, (_, k) => point(row * 6 + k)).join(' ')}`).join('\n')}
];
`);
writeFileSync(new URL('../../src/cities/places/parisLine.ts', import.meta.url), `/** Written by scripts/cities/paris.mjs: do not change it by hand. */

/** To show in every game that uses this circuit: a duty of the licence. */
export const PARIS_CREDIT = '${CREDIT}';

/** x, height, z, half width of the road, in metres: a knot each 8 metres, up the avenue de l'Opéra. */
export const PARIS_KNOTS: readonly (readonly [x: number, y: number, z: number, half: number])[] = [
${Array.from({ length: Math.ceil(knots.length / 6) }, (_, i) => '  ' + knots.slice(i * 6, i * 6 + 6).map((k) => `[${k.join(', ')}]`).join(', ') + ',').join('\n')}
];
`);
let least = 1e9;
for (let i = 0; i < N; i++) { const [a, b] = [(i + N - 4) % N, (i + 4) % N]; const turn = Math.abs(path.wayX[a] * path.wayZ[b] - path.wayZ[a] * path.wayX[b]); least = Math.min(least, 8 / Math.max(turn, 1e-6)); }
const bends = [];
for (let i = 0, sum = 0, from = 0; i < N; i++) { const j = (i + 1) % N; const turn = path.wayX[i] * path.wayZ[j] - path.wayZ[i] * path.wayX[j]; if (Math.abs(turn) > 0.008) { if (!sum) from = i; sum += turn; } else if (sum) { bends.push([from, i, Math.round(sum * 57.3)]); sum = 0; } }
console.log(JSON.stringify({ metres: N, bends: JSON.stringify(bends), knots: knots.length, pieces: count, near: near.length, plots: kept.length, moved, gone, points: kept.reduce((sum, p) => sum + p.ring.length, 0),
  walls: kept.flatMap(({ sides }) => sides).filter((k) => k === 2).length, plain: kept.flatMap(({ sides }) => sides).filter((k) => k === 1).length, tightest: Math.round(least),
  seen: { mean: sees.reduce((sum, s) => sum + s.size, 0) / count, most: Math.max(...sees.map((s) => s.size)) }, bytes: text.length, gzip: gzipSync(text, { level: 9 }).length }));
