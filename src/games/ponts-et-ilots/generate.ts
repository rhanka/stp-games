import { createRandom, shuffled } from '../../core/random.ts';
import { empty, groups, read, total } from './rules.ts';
import { solutions, solve } from './solver.ts';

/** Builds one connected candidate chart of size `n` from a random crossing-free bridge layout. */
export function candidate(n: number, random: () => number): string | undefined {
  const field = Array.from({ length: n }, () => Array<string>(n).fill('.'));
  const count = Math.floor(n * (1.5 + random() * 1.4));
  for (const k of shuffled(random, Array.from({ length: n * n }, (_, i) => i)).slice(0, count))
    field[Math.floor(k / n)][k % n] = '1';
  if (field.some(row => !row.includes('1')) || field.some((_, x) => field.every(row => row[x] === '.'))) return;
  const show = () => field.map(row => row.join('')).join('/');
  const map = read(show());
  const values = empty(map);
  for (const e of shuffled(random, [...values.keys()])) {
    const { a, b, crosses } = map.edges[e];
    if (crosses.some(j => values[j])) continue;
    if (groups(map, values).some(g => g.includes(a) && g.includes(b)) && random() < 0.74) continue;
    values[e] = random() < (n === 3 ? 0.14 : 0.45) ? 2 : 1;
  }
  if (groups(map, values).length !== 1) return;
  for (const island of map.islands) field[island.y][island.x] = String(total(island, values));
  return show();
}

/** Generates a deterministic, uniquely solvable 6×6 chart seeded by its global level number. */
export function generateLevel(levelNumber: number): string {
  const random = createRandom(Math.imul(levelNumber >>> 0, 0x9e3779b1) >>> 0);
  let fallback = '';
  for (let attempt = 0; attempt < 2000; attempt++) {
    const text = candidate(6, random);
    if (!text) continue;
    const map = read(text);
    const proof = solve(map);
    if (!proof.done || solutions(map) !== 1) continue;
    if (proof.rank >= 1 && proof.low.includes(2) && map.edges.some(e => e.crosses.length)) return text;
    fallback ||= text;
    if (attempt >= 250) return fallback;
  }
  if (fallback) return fallback;
  throw Error('Could not generate level ' + levelNumber);
}
