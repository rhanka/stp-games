/**
 * Finds winnable deals for Les quatre escaliers with src/patience/search.ts, checks first-move and careless win rates (< 1/3), and prints `SEEDS`.
 *
 * Run with Node 24 alone:
 * node --import 'data:text/javascript,import { registerHooks } from "node:module"; import { existsSync } from "node:fs"; import { fileURLToPath, pathToFileURL } from "node:url"; registerHooks({ resolve(s, c, n) { if (s.startsWith(".") && !/\.[cm]?[jt]s$/.test(s) && c.parentURL?.startsWith("file:")) { const p = fileURLToPath(new URL(s, c.parentURL)) + ".ts"; if (existsSync(p)) return n(pathToFileURL(p).href, c); } return n(s, c); } });' src/games/les-quatre-escaliers/find-seeds.ts
 */
import { createRandom, shuffled } from '../../core/random';
import { PACK } from '../../patience/cards';
import { play, type Rules, type State, stepsOf } from '../../patience/rules';
import { solve } from '../../patience/search';
import { luck } from '../../patience/testing/measure';
import { rules } from './rules';

const packOf = (seed: number) => shuffled(createRandom(seed), PACK);

export function firstMoveWins(r: Rules, start: State): boolean {
  const seen = new Set<string>();
  let state: State | null = start;
  for (let turn = 0; state && turn < 400; turn++) {
    if (r.isWon(state)) return true;
    const key = r.key(state);
    if (seen.has(key)) return false;
    seen.add(key);
    const steps = stepsOf(r, state);
    state = steps.length > 0 ? play(r, state, steps[0]) : r.stock?.(state) ?? null;
  }
  return false;
}

function findLevel(level: number, target: number, maxScan: number): { seeds: number[]; firstWins: number } {
  const found: { seed: number; seen: number }[] = [];
  let firstWins = 0;
  for (let seed = 1 + level * 3000; seed <= maxScan + level * 3000 && found.length < target; seed++) {
    const start = rules.deal(packOf(seed), level);
    const res = solve(rules, start, 2500);
    if (!res.answer || luck(rules, start, 10) > 1 / 3) continue;
    if (firstMoveWins(rules, start)) {
      if (firstWins * 3 >= found.length) continue;
      firstWins++;
    }
    found.push({ seed, seen: res.seen });
  }
  found.sort((a, b) => a.seed - b.seed);
  return { seeds: found.map((d) => d.seed), firstWins };
}

function encode(seeds: readonly number[]): string {
  let last = 0;
  return [...seeds].sort((a, b) => a - b).map((seed) => {
    const gap = seed - last;
    last = seed;
    return gap.toString(36);
  }).join(',');
}

if (process.argv[1]?.endsWith("find-seeds.ts")) main();
function main() {
const levels = [['facile', 0], ['moyen', 1], ['difficile', 2]] as const;
const results = levels.map(([name, level]) => ({ name, ...findLevel(level, 20, 2000) }));
for (const { name, seeds, firstWins } of results) {
  console.log(`// ${name}: ${seeds.length} deals, first-move wins ${firstWins}/${seeds.length}`);
}
console.log('export const SEEDS: readonly [string, string, string] = [');
for (const { name, seeds } of results) console.log(`  '${encode(seeds)}', // ${name}`);
console.log('];');
}
