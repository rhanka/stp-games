/** Run with Node 24 from the repository root. One spanning tree per garden. */
import { writeFileSync } from 'node:fs';
import { createRandom, randomInt, shuffled } from '../../core/random.ts';
import { neighbour, opposite, rotate, sides } from '../../lines/flow.ts';
import { base, period, read, shapes, turn, won } from './rules.ts';
import { count, solve } from './solve.ts';

const random = createRandom(72025);
const pick = (a: number[]) => a[randomInt(random, a.length)];
function grow(w: number, h: number, holes: number, stones: number) {
  const size = w * h;
  const tree = Array<number>(size).fill(0);
  const cells = [randomInt(random, size)];
  while (cells.length < size - holes) {
    const edges = cells.flatMap((at) => sides.flatMap((s) => {
      const to = neighbour(w, size, at, s);
      return to < 0 || cells.includes(to) ? [] : [{ at, to, s }];
    }));
    const { at, to, s } = edges[randomInt(random, edges.length)];
    tree[at] |= s;
    tree[to] |= opposite(s);
    cells.push(to);
  }
  const pipes = shuffled(random, cells.filter((i) => !sides.some((s) => tree[i] === s) && tree[i] !== 15));
  if (pipes.length <= stones) return '';
  const source = pipes[0];
  const fixed = pipes.slice(0, stones + 1);
  let turns = '';
  const map = tree.map((mask, at) => {
    if (!mask) return '.';
    const kind = base.findIndex((m) => [0, 1, 2, 3].some((k) => rotate(m, k) === mask));
    const k = [0, 1, 2, 3].find((i) => rotate(base[kind], i) === mask)!;
    const locked = fixed.includes(at);
    turns += locked ? k : (k + randomInt(random, period(mask))) % period(mask);
    return locked ? shapes[kind].toUpperCase() : shapes[kind];
  });
  const rows = Array.from({ length: h }, (_, r) => map.slice(r * w, r * w + w).join(''));
  return `${w}x${h}:${rows.join('/')}:${turns}:${source % w},${Math.floor(source / w)}`;
}

const first = '3x3:oTl/oto/.lo:01111302:1,0';
const used = new Set<string>();
let floor = 0;
for (const [group, name] of ['jet', 'bords', 'pierres', 'potager'].entries()) {
  const pool = [];
  for (let i = 0; i < 240; i++) {
    const [w, h] = [[3, 3], [4, pick([3, 4])], [5, 4], [5, 5]][group];
    const text = !group && !i ? first : grow(w, h, pick(group < 2 ? [0, 0, 1, 2] : [0, 1]), group === 2 ? 2 : 0);
    if (!text) continue;
    const g = read(text);
    const proof = solve(g);
    if (!proof || proof.effort < floor || (group < 3 && proof.effort >= 10000)) continue;
    const taps = proof.taps.reduce((a, b) => a + b);
    if (taps < [5, 9, 15, 22][group] || taps > [12, 20, 28, 40][group] || proof.taps.filter(Boolean).length < 4) continue;
    const key = proof.solution.join(',');
    if (used.has(key) || count(g) !== 1) continue;
    let state = g.initial;
    let choices = 0;
    let forced = 0;
    for (const { at } of proof.order) for (let k = 0; k < proof.taps[at]; k++) {
      const useful = state.filter((m, j) => m !== proof.solution[j]).length;
      choices += useful;
      if (useful === 1) forced++;
      state = turn(g, state, at)!;
    }
    if (!won(g, state) || choices < 2 * taps || forced * 2 > taps) continue;
    used.add(key);
    pool.push({ text, taps, choices, forced, effort: proof.effort });
  }
  const sorted = pool.filter((p) => group || p.effort >= solve(read(first))!.effort)
    .sort((a, b) => a.effort - b.effort || a.taps - b.taps);
  if (sorted.length < 16) throw Error(name + ' ' + sorted.length);
  const path = Array.from({ length: 16 }, (_, i) => sorted[Math.floor(i * (sorted.length - 1) / 15)]);
  if (!group) path[0] = sorted.find((p) => p.text === first)!;
  floor = path[15].effort;
  const total = (key: 'taps' | 'choices' | 'forced') => path.reduce((sum, p) => sum + p[key], 0);
  console.log(name, pool.length, path[0].effort, floor, total('taps'), total('choices'), total('forced'));
  console.log(path.map((p) => p.text).join(' '));
  writeFileSync(`src/games/l-arrosage/parts/${name}.ts`,
    `/** Made by make.ts, in order of deduction effort. */\nexport default [\n${path.map(({ text }) => "  '" + text + "',").join('\n')}\n];\n`);
}
