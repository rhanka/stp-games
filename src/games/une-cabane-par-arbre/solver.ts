import { bit, masksOf, solve, valueOf, type Rule, type Step } from '../../grids/logic.ts';
import { pairs, type Glade } from './rules.ts';

const [off, on, open] = [bit(0), bit(1), 3];
export type Reason = 'zero' | 'full' | 'rest' | 'far' | 'around' | 'last' | 'blocks' | 'space' | 'taken' | 'needed';
type Words = Record<Reason, string>;

function step(text: string, targets: number[], mask: number, why: number[], parts?: number[]): Step {
  return { text, cells: targets.map(at => ({ at, mask })), why, parts };
}

export function deductions(words: Partial<Words> = {}): Rule<Glade>[] {
  return [
    {
      name: 'around', level: 0,
      find(p, m) {
        for (const [at, near] of p.near.entries()) {
          if (m[at] !== on) continue;
          const free = near.filter(i => m[i] === open);
          if (free.length) return step(words.around ?? 'around', free, off, [at]);
        }
        return null;
      },
    },
    ...(['zero', 'full', 'rest'] as const).map((name): Rule<Glade> => ({
      name, level: 0,
      find(p, m) {
        for (const [part, line] of p.lines.entries()) {
          const left = p.clues[part] - line.filter(i => m[i] === on).length;
          const free = line.filter(i => m[i] === open);
          if (!free.length || (name === 'rest' ? left !== free.length : left !== 0 || (name === 'zero') !== !p.clues[part])) continue;
          return step(words[name] ?? name, free, name === 'rest' ? on : off, line.filter(i => m[i] !== open), [part]);
        }
        return null;
      },
    })),
    {
      name: 'far', level: 0,
      find(p, m) {
        const free = p.sides.flatMap((s, i) => m[i] === open && !s.some(j => p.given[j]) ? [i] : []);
        return free.length ? step(words.far ?? 'far', free, off, p.trees) : null;
      },
    },
    {
      name: 'last', level: 1,
      find(p, m) {
        for (const t of p.trees) {
          const slots = p.sides[t].filter(i => m[i] !== off);
          if (slots.length === 1 && m[slots[0]] === open)
            return step(words.last ?? 'last', slots, on, [t, ...p.sides[t].filter(i => m[i] === off)]);
        }
        return null;
      },
    },
    {
      name: 'blocks', level: 1,
      find(p, m) {
        for (const t of p.trees) {
          const slots = p.sides[t].filter(i => m[i] !== off);
          if (slots.length !== 2 || slots.some(i => m[i] === on)) continue;
          const blocked = p.near[slots[0]].filter(i => m[i] === open && p.near[slots[1]].includes(i));
          if (blocked.length) return step(words.blocks ?? 'blocks', blocked, off, [t, ...slots]);
        }
        return null;
      },
    },
    {
      // A run of odd length can hold its maximum only in alternating places.
      name: 'space', level: 1,
      find(p, m) {
        for (const [part, line] of p.lines.entries()) {
          const runs: number[][] = [[]];
          for (const i of line) {
            if (m[i] === open) runs[runs.length - 1].push(i);
            else runs.push([]);
          }
          const capacity = runs.reduce((n, run) => n + Math.ceil(run.length / 2), 0);
          if (capacity + line.filter(i => m[i] === on).length !== p.clues[part]) continue;
          const must = runs.flatMap(run => run.length % 2 ? run.filter((_, k) => !(k % 2)) : []);
          if (must.length) return step(words.space ?? 'space', must, on, line.filter(i => !must.includes(i)), [part]);
        }
        return null;
      },
    },
    {
      name: 'pairs', level: 2,
      find(p, m) {
        const values = Array.from(m, mask => mask === open ? -1 : valueOf(mask));
        for (const [at, mask] of m.entries()) {
          if (mask !== open) continue;
          for (const value of [1, 0]) {
            values[at] = value;
            const possible = pairs(p, values);
            values[at] = -1;
            if (!possible) return step(value ? words.taken ?? 'taken' : words.needed ?? 'needed', [at], bit(1 - value), p.trees.concat(values.flatMap((v, i) => v === 1 ? [i] : [])));
          }
        }
        return null;
      },
    },
  ];
}

const rules = deductions();
export function proof(p: Glade) {
  const start = masksOf(p, 2, p.given.map(tree => tree ? 0 : -1));
  const { done, masks, level, used } = solve(p, rules, start);
  return { done: done && p.solution.every((v, i) => bit(v) === masks[i]), level, steps: Object.values(used).reduce((a, b) => a + b, 0) };
}
