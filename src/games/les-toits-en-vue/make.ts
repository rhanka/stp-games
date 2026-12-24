/** Makes the towns of one level: node scripts/grids.mjs src/games/les-toits-en-vue/make.ts <level> <seed> <seconds> > towns of this level. For the builder only. */
import { createRandom, shuffled } from '../../core/random';
import { solve, wholeMasks } from '../../grids/logic';
import { readTown, RULES } from './rules';

const PLANS = { facile: { side: 4, hardest: 1, least: 9 }, moyen: { side: 5, hardest: 1, least: 0 }, difficile: { side: 6, hardest: 2, least: 0 } };
const [name, seed, seconds] = process.argv.slice(3);
const { side, hardest, least } = PLANS[name as keyof typeof PLANS];
const random = createRandom(Number(seed));

/** Any town where no street has a height twice. */
function build(): number[] {
  const heights = new Array<number>(side * side).fill(0);
  const place = (at: number): boolean => {
    if (at === heights.length) return true;
    for (const height of shuffled(random, Array.from({ length: side }, (_, i) => i + 1))) {
      let free = true;
      for (let i = 0; i < at % side; i++) free &&= heights[at - 1 - i] !== height;
      for (let up = at - side; up >= 0; up -= side) free &&= heights[up] !== height;
      if (!free) continue;
      heights[at] = height;
      if (place(at + 1)) return true;
    }
    heights[at] = 0;
    return false;
  };
  place(0);
  return heights;
}
const check = (text: string) => {
  const town = readTown(text);
  return solve(town, RULES, wholeMasks(town, side), hardest);
};

const made = new Map<string, { text: string; steps: number; birds: number }>();
const until = Date.now() + Number(seconds) * 1000;
let looked = 0;
while (made.size < 48 && Date.now() < until) {
  looked++;
  const heights = build();
  let birds = new Array<string>(4 * side).fill('o');
  const write = (signs: readonly string[]) => `${heights.join('')}:${signs.reduce((sum, sign, i) => sum + (sign === '.' ? 0 : 2 ** i), 0).toString(16)}`;
  if (!check(write(birds)).done) continue;
  for (const bird of shuffled(random, [...birds.keys()])) {
    if (birds.filter((sign) => sign !== '.').length <= least) break;
    const fewer = birds.map((sign, i) => (i === bird ? '.' : sign));
    if (check(write(fewer)).done) birds = fewer;
  }
  const { level, used } = check(write(birds));
  if (hardest === 2 ? level !== 2 : side > 4 && level !== 1) continue;
  // The same town seen in a mirror is the same town.
  const key = Array.from({ length: 8 }, (_, way) => { const town = readTown(write(birds), way); return town.solution.join('') + town.birds.join(''); }).sort()[0];
  if (!made.has(key)) made.set(key, { text: write(birds), steps: Object.values(used).reduce((sum, count) => sum + count, 0) - (used.once ?? 0), birds: birds.filter((sign) => sign !== '.').length });
}
const list = [...made.values()].sort((a, b) => a.steps - b.steps);
console.error(name, list.length, 'steps', list[0]?.steps, 'to', list.at(-1)?.steps, 'birds', Math.min(...list.map(({ birds }) => birds)), 'to', Math.max(...list.map(({ birds }) => birds)), 'looked at', looked);
console.log(JSON.stringify(list.map(({ text }) => text)));
