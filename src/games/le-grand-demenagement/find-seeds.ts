/**
 * Finds winnable deals for Le grand déménagement that resist careless play, buckets them into
 * 3 levels by solver effort, sorts each bucket by seed, and prints base-36 delta strings for `SEEDS` in index.ts.
 *
 * Run with Node 24 alone:
 * node --import 'data:text/javascript,import { registerHooks } from "node:module"; import { existsSync } from "node:fs"; import { fileURLToPath, pathToFileURL } from "node:url"; registerHooks({ resolve(s, c, n) { if (s.startsWith(".") && !/\.[cm]?[jt]s$/.test(s) && c.parentURL?.startsWith("file:")) { const p = fileURLToPath(new URL(s, c.parentURL)) + ".ts"; if (existsSync(p)) return n(pathToFileURL(p).href, c); } return n(s, c); } });' src/games/le-grand-demenagement/find-seeds.ts
 */
import { createRandom, shuffled } from '../../core/random';
import { PACK } from '../../patience/cards';
import { solve } from '../../patience/search';
import { luck } from '../../patience/testing/measure';
import { rules } from './rules';

export interface FoundSeed {
  readonly seed: number;
  readonly seen: number;
  readonly moves: number;
}

const packOf = (seed: number) => shuffled(createRandom(seed), PACK);

export function findSeeds(target = 200, maxScan = 3000, limit = 2500): FoundSeed[] {
  const found: FoundSeed[] = [];
  for (let seed = 1; seed <= maxScan && found.length < target; seed++) {
    const start = rules.deal(packOf(seed), 0);
    const result = solve(rules, start, limit);
    if (result.answer && luck(rules, start, 10) <= 0.4) {
      found.push({ seed, seen: result.seen, moves: result.answer.length });
    }
  }
  return found;
}

export function bucketSeeds(found: readonly FoundSeed[]): [FoundSeed[], FoundSeed[], FoundSeed[]] {
  const byEffort = [...found].sort((a, b) => a.seen - b.seen || a.moves - b.moves || a.seed - b.seed);
  const first = Math.floor(byEffort.length / 3);
  const second = Math.floor((2 * byEffort.length) / 3);
  const bySeed = (list: FoundSeed[]) => list.sort((a, b) => a.seed - b.seed);
  return [bySeed(byEffort.slice(0, first)), bySeed(byEffort.slice(first, second)), bySeed(byEffort.slice(second))];
}

export function encodeSeeds(seeds: readonly number[]): string {
  const sorted = [...seeds].sort((a, b) => a - b);
  let last = 0;
  return sorted.map((seed) => {
    const gap = seed - last;
    if (gap <= 0) throw new Error(`Duplicate or non-positive seed: ${seed}`);
    last = seed;
    return gap.toString(36);
  }).join(',');
}

const found = findSeeds();
const buckets = bucketSeeds(found);
const names = ['facile', 'moyen', 'difficile'];
console.log(`// Found ${found.length} solvable deals (limit 2500, luck <= 0.4).`);
buckets.forEach((bucket, i) => {
  const avgSeen = bucket.length ? Math.round(bucket.reduce((s, d) => s + d.seen, 0) / bucket.length) : 0;
  const avgMoves = bucket.length ? Math.round(bucket.reduce((s, d) => s + d.moves, 0) / bucket.length) : 0;
  console.log(`// ${names[i]}: ${bucket.length} deals, avg seen ${avgSeen}, avg moves ${avgMoves}`);
});
console.log('const SEEDS: readonly string[] = [');
buckets.forEach((bucket, i) => {
  console.log(`  '${encodeSeeds(bucket.map((d) => d.seed))}', // ${names[i]}`);
});
console.log('];');
