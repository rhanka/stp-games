/** Offline only. Run once per side with Node 24, redirect stdout to parts/<side>.ts. */
import { createRandom } from '../../core/random.ts';
import { turnedCell } from '../../grids/logic.ts';
import { neighbours, read, valid, won } from './rules.ts';
import { solve } from './solve.ts';

const n = Number(process.argv[2]);
const random = createRandom(6700 + n);
const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
const cells = Array.from({ length: n * n }, (_, at) => at);
const near = cells.map(at => neighbours(n, at));
const found = new Map<string, { code: string; bends: number; branches: number }>();
let tried = 0;
for (let round = 0; round < 3000 && found.size < 36; round++) {
  // Start with rows. Join a tip to a neighbouring strand, taking one
  // side of it with us. Keep a usable length on both sides of the cut.
  const paths = Array.from({ length: n }, (_, row) => cells.slice(row * n, row * n + n));
  for (let step = 0; step < 6 * n * n; step++) {
    const line = pick(paths);
    if (random() < 0.5) line.reverse();
    const at = pick(near[line.at(-1)!]);
    const other = paths.find(p => p.includes(at))!;
    if (line === other) continue;
    if (random() < 0.5) other.reverse();
    const cut = other.indexOf(at);
    if (cut < 3 || line.length + other.length - cut > 2 * n) continue;
    const next = other.slice(cut);
    if (next.some(b => near[b].some(a => line.includes(a) && (a !== line.at(-1) || b !== at)))) continue;
    line.push(...other.splice(cut));
  }
  // Exchange tails along parallel edges of a unit square. This also moves bends into the middle.
  for (let step = 0; round > 0 && step < n * n; step++) {
    const p = pick(paths);
    const j = 1 + Math.floor(random() * (p.length - 1));
    const at = pick(near[p[j]]);
    const q = paths.find(line => line.includes(at))!;
    if (q === p) continue;
    if (random() < 0.5) q.reverse();
    const k = q.indexOf(at);
    if (!k || q[k - 1] - at !== p[j - 1] - p[j]) continue;
    const a = p.slice(0, j).concat(q.slice(0, k).reverse());
    const b = p.slice(j).reverse().concat(q.slice(k));
    if ([a, b].some(line => line.length < 3 || line.length > 2 * n || line.some((x, t) => near[x].some(y => line.indexOf(y) > t + 1)))) continue;
    paths[paths.indexOf(p)] = a;
    paths[paths.indexOf(q)] = b;
  }
  const bends = paths.reduce((sum, p) => sum + p.filter((a, i) => i && i < p.length - 1 && 2 * a !== p[i - 1] + p[i + 1]).length, 0);
  if (bends < n - 2) continue;
  const encode = (way: number) => paths.map(p => [p[0], p.at(-1)!].map(a => turnedCell(n, a, way))
    .map(a => String(Math.floor(a / n)) + a % n).sort().join('')).sort().join('');
  const key = Array.from({ length: 8 }, (_, way) => encode(way)).sort()[0];
  if (found.has(key)) continue;
  const code = encode(round % 8);
  const grid = read(n, code);
  tried++;
  const proof = solve(grid, 240);
  if (!proof.complete || proof.count !== 1) continue;
  if (!valid(grid, proof.answer) || !won(grid, proof.answer)) throw Error(code);
  found.set(key, { code, bends, branches: proof.branches });
}
const all = [...found.values()].sort((a, b) => a.branches - b.branches || a.bends - b.bends);
const kept = all.filter((_, i) => all.length <= 18 || Math.floor(i * 18 / all.length) !== Math.floor((i - 1) * 18 / all.length));
console.error({ n, tried, unique: all.length, kept: kept.length, first: kept[0], last: kept.at(-1) });
console.log('export default [');
for (const { code } of kept) console.log("  '" + code + "',");
console.log('];');
