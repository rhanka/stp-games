/** Makes the codes of the three levels: node scripts/grids.mjs src/games/le-code-des-coquillages/make.ts <seed> <seconds> [level] > codes.ts. For the builder only. */
import { createRandom, shuffled } from '../../core/random';
import { masksOf, solve } from '../../grids/logic';
import { readCode, RULES } from './rules';

const [seed, seconds, only] = process.argv.slice(3);
const random = createRandom(Number(seed));
const row = (columns: number, kinds: number) => shuffled(random, Array.from({ length: kinds }, (_, i) => i)).slice(0, columns);
const word = (shells: readonly number[]) => shells.map((kind) => String.fromCharCode(97 + kind)).join('');
const check = (text: string) => {
  const code = readCode(text);
  return solve(code, RULES, masksOf(code, code.kinds, code.solution.map((value, at) => (code.given![at] ? value : -1))));
};

const LEVELS = [
  { name: 'facile', columns: 3, kinds: 5, most: 3, fits: (level: number, used: Record<string, number>) => level <= 1 && !used.two },
  { name: 'moyen', columns: 4, kinds: 6, most: 4, fits: (level: number, used: Record<string, number>) => level === 1 && used.two > 0 },
  { name: 'difficile', columns: 4, kinds: 6, most: 4, fits: (level: number) => level === 2 },
] as const;
const PATH = 36, DAYS = 12;
const out = LEVELS.filter(({ name }) => !only || name === only).map(({ name, columns, kinds, most, fits }) => {
  const made = new Map<string, { text: string; steps: number }>();
  const until = Date.now() + Number(seconds) * 1000;
  let looked = 0;
  while (made.size < PATH + DAYS && Date.now() < until) {
    looked++;
    const code = row(columns, kinds);
    const tries = Array.from({ length: most }, () => row(columns, kinds)).filter((one) => word(one) !== word(code));
    const write = (list: readonly (readonly number[])[]) => `${kinds}:${word(code)}:${list.map(word).join(',')}`;
    if (new Set(tries.map(word)).size < most || !check(write(tries)).done) continue;
    // No try that is not needed.
    let kept = tries;
    for (const one of tries) {
      const fewer = kept.filter((other) => other !== one);
      if (check(write(fewer)).done) kept = fewer;
    }
    const { level, used } = check(write(kept));
    if (kept.length < 2 || !fits(level, used)) continue;
    // The names of the shells do not make another code.
    const names = new Map<string, string>();
    const key = write(kept).slice(2).replace(/[a-f]/g, (sign) => names.get(sign) ?? (names.set(sign, String(names.size)), names.get(sign)!));
    if (!made.has(key)) made.set(key, { text: write(kept), steps: Object.values(used).reduce((sum, count) => sum + count, 0) });
  }
  const list = [...made.values()].sort((a, b) => a.steps - b.steps);
  const days = list.filter((_, i) => i % 4 === 3).slice(0, DAYS);
  const path = list.filter((one) => !days.includes(one)).slice(0, PATH);
  console.error(name, 'path', path.length, 'days', days.length, 'steps', list[0]?.steps, 'to', list.at(-1)?.steps, 'looked at', looked);
  return { name, path, days };
});
const show = (key: 'path' | 'days') => out.map((level) => `  ${level.name}: (\n    '${level[key].map(({ text }) => text).join(' ').replace(/(.{120,140}?) /g, "$1 ' +\n    '")}'\n  ).split(' '),`).join('\n');
console.log(`/** The codes, made by make.ts: how many kinds, the code, then the tries on the sand. From what asks the fewest deductions. */\nexport const PATH = {\n${show('path')}\n};\n/** Those of the days: each shell can take the name of another one. */\nexport const DAYS = {\n${show('days')}\n};`);
