/** Reads the pictures and says what is wrong with them: node scripts/grids.mjs src/games/tableau-cache/make.ts. For the builder only. */
import { isOne, solve, wholeMasks } from '../../grids/logic';
import { LARGE, SMALL } from './pictures';
import { readPicture, RULES } from './rules';

for (const [name, texts] of [['SMALL', SMALL], ['LARGE', LARGE]] as const) {
  const levels: Record<string, number[]> = { bad: [], 0: [], 1: [], 2: [] };
  texts.forEach((text, i) => {
    const rows = text.split('\n').slice(1);
    const picture = readPicture(text, false);
    if (rows.some((row) => row.length > picture.columns) || rows.length > picture.rows) console.log(name, i, 'has a line too long');
    const { done, level, masks } = solve(picture, RULES, wholeMasks(picture, 2));
    levels[done ? level : 'bad'].push(i);
    const most = Math.max(...picture.clues.map((clue) => clue.length));
    if (most > 4) console.log(name, i, 'has a line of', most, 'numbers');
    if (done) return;
    // One tile more or less that makes it possible.
    const fixes: string[] = [];
    picture.solution.forEach((_, at) => {
      const other = [...picture.tones];
      other[at] = other[at] === '.' ? 'x' : '.';
      const next = readPicture([picture.ground, ...picture.lines.slice(0, picture.rows).map((line) => line.map((cell) => other[cell]).join(''))].join('\n'), false);
      if (solve(next, RULES, wholeMasks(next, 2)).done) fixes.push(`${Math.floor(at / picture.columns) + 1},${(at % picture.columns) + 1}${picture.solution[at] ? '-' : '+'}`);
    });
    console.log(name, i, `open ${masks.filter((mask) => !isOne(mask)).length}`, fixes.join(' '));
    console.log(rows.map((row, r) => row.padEnd(picture.columns, '.').split('').map((tone, c) => (isOne(masks[r * picture.columns + c]) ? tone : tone === '.' ? '_' : tone.toUpperCase())).join('')).join('\n'));
  });
  console.log(name, texts.length, JSON.stringify(levels));
}

// The order of the path, from what asks the fewest deductions, then one picture out of `each` for the days.
for (const [level, texts, hardest, each] of [['facile', SMALL, 1, 4], ['moyen', LARGE, 1, 3], ['difficile', LARGE, 2, 3]] as const) {
  const list = texts.flatMap((text, i) => {
    const { level: found, used } = solve(readPicture(text, false), RULES, wholeMasks(readPicture(text, false), 2));
    return found === hardest ? [{ i, steps: Object.values(used).reduce((sum, count) => sum + count, 0) }] : [];
  }).sort((a, b) => a.steps - b.steps);
  const days = list.filter((_, i) => i % each === each - 1);
  console.log(level, JSON.stringify(list.filter((one) => !days.includes(one)).map(({ i }) => i)), 'days', JSON.stringify(days.map(({ i }) => i)), 'steps', list[0].steps, 'to', list.at(-1)!.steps);
}
