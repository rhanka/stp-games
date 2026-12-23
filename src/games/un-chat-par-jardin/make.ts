/** Makes the villages of one level: node scripts/grids.mjs src/games/un-chat-par-jardin/make.ts <side> <hardest> <count> <seed>. For the builder only. */
import { createRandom, shuffled } from '../../core/random';
import { isOne, solve, wholeMasks } from '../../grids/logic';
import { readVillage, RULES } from './rules';

const [side, hardest, count, seed] = process.argv.slice(3).map(Number);
const random = createRandom(seed);
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
const near = (at: number) => [at % side ? at - 1 : -1, at % side < side - 1 ? at + 1 : -1, at - side, at + side].filter((one) => one >= 0 && one < side * side);

function cats(): number[] {
  for (;;) {
    const columns = shuffled(random, Array.from({ length: side }, (_, i) => i));
    if (columns.every((column, row) => row === 0 || Math.abs(column - columns[row - 1]) > 1)) return columns.map((column, row) => row * side + column);
  }
}
function grow(homes: readonly number[]): number[] {
  const garden = new Array<number>(side * side).fill(-1);
  homes.forEach((at, i) => (garden[at] = i));
  // Gardens of every size: some grow faster.
  const pace = homes.map(() => 0.25 + random() ** 1.5);
  for (let left = side * side - side; left > 0;) {
    const at = pick([...garden.keys()].filter((one) => garden[one] < 0 && near(one).some((next) => garden[next] >= 0)));
    const own = garden[pick(near(at).filter((next) => garden[next] >= 0))];
    if (random() > pace[own]) continue;
    garden[at] = own;
    left--;
  }
  return garden;
}
function isWhole(garden: readonly number[], own: number): boolean {
  const cells = [...garden.keys()].filter((at) => garden[at] === own);
  const reached = new Set([cells[0]]);
  for (const at of reached) for (const next of near(at)) if (garden[next] === own) reached.add(next);
  return cells.length > 0 && reached.size === cells.length;
}
const write = (garden: readonly number[], homes: readonly number[]) => {
  // The names follow the order of reading, so that a garden looks alike from one village to the next.
  const names = [...new Set(garden)];
  return garden.map((own, at) => String.fromCharCode((homes.includes(at) ? 65 : 97) + names.indexOf(own))).join('');
};
const check = (text: string) => {
  const village = readVillage(text);
  const { masks, done, level, used } = solve(village, RULES, wholeMasks(village, 2));
  const right = village.solution.every((value, at) => masks[at] & (1 << value));
  return { done: done && right, level, masks, found: right ? masks.filter(isOne).length : 0, steps: Object.entries(used).reduce((sum, [name, times]) => sum + (name === 'around' ? 0 : times), 0), used };
};

const made = new Map<string, { text: string; steps: number; used: Readonly<Record<string, number>> }>();
const until = Date.now() + 50_000;
while (made.size < count && Date.now() < until) {
  const homes = cats();
  let garden = grow(homes);
  let now = check(write(garden, homes));
  for (let tries = 0; tries < 260 && !(now.done && now.level === hardest); tries++) {
    // A border moves where the answer is not found yet; in a village that is too easy, anywhere.
    const open = now.done ? [] : [...garden.keys()].filter((one) => !isOne(now.masks[one]));
    const at = open.length > 0 && random() < 0.8 ? pick([pick(open), pick(near(pick(open)))]) : Math.floor(random() * side * side);
    if (homes.includes(at)) continue;
    const next = [...garden];
    next[at] = garden[pick(near(at))];
    if (next[at] === garden[at] || !isWhole(next, garden[at])) continue;
    const then = check(write(next, homes));
    if (now.done ? then.done : then.found >= now.found) [garden, now] = [next, then];
  }
  const sizes = homes.map((at) => garden.filter((own) => own === garden[at]).length);
  const single = sizes.filter((size) => size === 1).length;
  if (!now.done || now.level !== hardest || single > (side > 5 ? 0 : 1) || Math.max(...sizes) > side * (side > 5 ? 2.4 : 2)) continue;
  // The same village seen in a mirror is the same village.
  const key = Array.from({ length: 8 }, (_, way) => readVillage(write(garden, homes), way).solution.join('') + readVillage(write(garden, homes), way).garden.map((own, _, all) => all.indexOf(own)).join()).sort()[0];
  if (!made.has(key)) made.set(key, { text: write(garden, homes), steps: now.steps, used: now.used });
}
const list = [...made.values()].sort((a, b) => a.steps - b.steps);
console.log(JSON.stringify(list.map(({ text }) => text)));
console.error(list.length, 'steps', list[0]?.steps, 'to', list.at(-1)?.steps, JSON.stringify(list.at(-1)?.used));
