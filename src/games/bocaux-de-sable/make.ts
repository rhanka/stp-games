// From this folder with Node 24, print the chapters in file order for comparison.
// timeout 5 node --max-old-space-size=96 --input-type=module -e "import { make, chapters } from './make.ts'; make().forEach((levels, i) => console.log(chapters[i], levels))"
import { createRandom, shuffled } from '../../core/random.ts';
import { boundaries, HINT_LIMIT, key, read, solve } from './rules.ts';

const lessons = [
  'aabb/bcca/ccab', 'aaab/bbac/cccb', 'aabc/bbca/ccab', 'abbb/bcaa/ccca',
  'abac/bbcc/caba', 'abca/bcab/cabc', 'aabb/bbcc/ccdd/ddaa',
  'aaab/bbcc/ccda/dddb', 'abca/bbcd/ccda/ddab', 'abcb/bdac/cdda/dabc',
];
export const chapters = ['plage', 'hauts', 'cols', 'secrets', 'dunes'];

export function make(seed = 2406) {
  const random = createRandom(seed);
  const known = new Set<string>();
  return chapters.map((_, part) => {
    const levels: string[] = [];
    for (let i = 0; i < 15; i++) {
      const lesson = part === 0 && lessons[i];
      const n = lesson ? lesson.split('/').length : part === 4 ? 7 + Math.floor(i / 5) : part ? 3 + Math.floor(i / 2.25) : i - 5;
      const tall = part === 4 || part === 1 || (part === 3 && i >= 10);
      const neck = part === 4 || part === 2 || (part === 3 && i >= 12);
      for (;;) {
        const sand = shuffled(random, [...'abcdefghi'.slice(0, n).repeat(4) + (tall ? 'a' : '')]);
        const jars = lesson ? lesson.split('/') : Array.from({ length: n }, (_, j) => sand.splice(0, tall && !j ? 5 : 4).join(''));
        if (part >= 3) {
          // Cover only a change of kind, so no run can leak the hidden layer.
          for (let j = 0; j <= Math.floor(i / 4); j++) {
            jars[j] = jars[j].replace(/([a-i])(?=(?!\1)[a-i])/, one => one.toUpperCase());
          }
          if (!/[A-I]/.test(jars.join(''))) continue;
        }
        const level = (tall ? '+' : '') + jars.join('/') + '//' + (neck ? '*' : '');
        const state = read(level);
        if (known.has(key(state)) || boundaries(state) < Math.max(4, jars.length)) continue;
        const answer = solve(state, HINT_LIMIT);
        if (!answer || answer.length > 40 || (!i && part < 4 && answer.length > 6)) continue;
        known.add(key(state));
        levels.push(level);
        break;
      }
    }
    return levels.sort((a, b) => solve(read(a))!.length - solve(read(b))!.length);
  });
}
