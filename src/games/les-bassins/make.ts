/** Makes the ponds of the three levels: node scripts/grids.mjs src/games/les-bassins/make.ts <seed> <seconds a level> > ponds.ts. For the builder only. */
import { createRandom } from '../../core/random';
import { solve, wholeMasks } from '../../grids/logic';
import { readPonds, RULES } from './rules';

const [seed, seconds] = process.argv.slice(3).map(Number);
const random = createRandom(seed);
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];

/** Basins that are each in one piece, of two to `most` cells. */
function basinsOf(side: number, count: number, most: number): number[] | null {
  const near = (at: number) => [at % side ? at - 1 : -1, at % side < side - 1 ? at + 1 : -1, at - side, at + side].filter((one) => one >= 0 && one < side * side);
  const basin = new Array<number>(side * side).fill(-1);
  for (let own = 0; own < count; own++) basin[pick([...basin.keys()].filter((at) => basin[at] < 0))] = own;
  const sizes = new Array<number>(count).fill(1);
  for (let left = side * side - count; left > 0; left--) {
    const ends = [...basin.keys()].filter((at) => basin[at] < 0).flatMap((at) => near(at).filter((next) => basin[next] >= 0 && sizes[basin[next]] < most).map((next) => [at, basin[next]] as const));
    if (ends.length === 0) return null;
    const [at, own] = pick(ends);
    basin[at] = own;
    sizes[own]++;
  }
  if (sizes.some((size) => size < 2)) return null;
  // Water at one level everywhere: what is under any layer, with it, is in one piece. No arch with two feet.
  for (let own = 0; own < count; own++) for (let row = 0; row < side; row++) {
    const under = basin.flatMap((one, at) => (one === own && at >= row * side ? [at] : []));
    const reached = new Set(under.slice(0, 1));
    for (const at of reached) for (const next of near(at)) if (basin[next] === own && next >= row * side) reached.add(next);
    if (reached.size < under.length) return null;
  }
  // Named in the order of the page.
  const names = new Map<number, number>();
  return basin.map((own) => names.get(own) ?? (names.set(own, names.size), names.get(own)!));
}

const LEVELS = [
  { name: 'facile', side: 5, count: 7, most: 6, fits: (level: number) => level <= 1 },
  { name: 'moyen', side: 6, count: 9, most: 7, fits: (level: number) => level === 1 },
  { name: 'difficile', side: 7, count: 12, most: 8, fits: (level: number) => level === 2 },
] as const;
const [PATH, DAYS] = [36, 14];
const out = LEVELS.map(({ name, side, count, most, fits }) => {
  const made = new Map<string, { text: string; steps: number }>();
  const until = Date.now() + seconds * 1000;
  let looked = 0;
  while (made.size < 3 * (PATH + DAYS) && Date.now() < until) {
    looked++;
    const basin = basinsOf(side, count, most);
    if (!basin) continue;
    const floors = Array.from({ length: count }, (_, own) => new Set(basin.flatMap((one, at) => (one === own ? [Math.floor(at / side)] : []))).size);
    const letters = basin.map((own) => String.fromCharCode(97 + own)).join('');
    for (let turn = 0; turn < 6; turn++) {
      const text = `${letters}:${floors.map((floor) => Math.floor(random() * (floor + 1))).join('')}`;
      const ponds = readPonds(text);
      const wet = ponds.solution.reduce((sum, value) => sum + value, 0) / (side * side);
      // No line that says all by itself, but one or two.
      if (wet < 0.38 || wet > 0.7 || ponds.clues.filter((clue) => clue === 0 || clue === side).length > 2) continue;
      const { done, level, used } = solve(ponds, RULES, wholeMasks(ponds, 2));
      if (!done || !fits(level) || made.has(letters)) continue;
      made.set(letters, { text, steps: Object.entries(used).reduce((sum, [rule, times]) => sum + (rule === 'level' ? 0 : times), 0) });
    }
  }
  const all = [...made.values()].sort((a, b) => a.steps - b.steps);
  // Spread over the whole range, from what asks the fewest deductions.
  const list = Array.from({ length: Math.min(PATH + DAYS, all.length) }, (_, i) => all[Math.floor((i * all.length) / Math.min(PATH + DAYS, all.length))]);
  const days = list.filter((_, i) => i % 4 === 3).slice(0, DAYS);
  const path = list.filter((one) => !days.includes(one)).slice(0, PATH);
  console.error(name, 'path', path.length, 'days', days.length, 'steps', list[0]?.steps, 'to', list.at(-1)?.steps, 'found', all.length, 'looked at', looked);
  return { name, path, days };
});
const show = (key: 'path' | 'days') => out.map((level) => `  ${level.name}: (\n    '${level[key].map(({ text }) => text).join(' ').replace(/(.{100,130}?) /g, "$1 ' +\n    '")}'\n  ).split(' '),`).join('\n');
console.log(`/** The ponds, made by make.ts: the basin of each cell, then how many layers of each hold water. From what asks the fewest deductions. */\nexport const PATH = {\n${show('path')}\n};\nexport const DAYS = {\n${show('days')}\n};`);
