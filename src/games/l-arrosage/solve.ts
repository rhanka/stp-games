import { isOne } from '../../grids/logic.ts';
import { neighbour, opposite, rotate, sides } from '../../lines/flow.ts';
import { type Garden, period, won } from './rules.ts';

type Domains = number[][];
export type Reason = 'edge' | 'join' | 'closed' | 'pair' | 'trial';
export interface Deduction { at: number; why: number[]; reason: Reason; choices: number[] }

const domains = (g: Garden) => g.initial.map((m, i) =>
  Array.from({ length: g.fixed[i] ? 1 : period(m) }, (_, k) => rotate(m, k)));

/** Each side must have the same answer on both squares, including a closed side. */
function local(g: Garden, d: Domains, pairs: boolean): Deduction | null {
  for (let at = 0; at < d.length; at++) {
    if (!g.initial[at]) continue;
    for (const s of sides) {
      const to = neighbour(g.columns, d.length, at, s);
      const edge = to < 0 || !g.initial[to];
      const other = edge ? [0] : d[to];
      const choices = d[at].filter((m) => other.some((n) => !!(m & s) === !!(n & opposite(s))));
      if (choices.length < d[at].length) return {
        at, choices, why: to < 0 ? [] : [to],
        reason: edge ? 'edge' : choices[0] & s ? 'join' : 'closed',
      };
      if (pairs && !edge && isOne(g.initial[at]) && isOne(g.initial[to]) && !g.fixed[to] && !g.fixed[at]) {
        const rest = choices.filter((m) => !(m & s));
        if (rest.length !== choices.length) return { at, choices: rest, why: [to], reason: 'pair' };
      }
    }
  }
  return null;
}

function consistent(g: Garden, d: Domains): boolean {
  for (let step; (step = local(g, d, false));) {
    if (!step.choices.length) return false;
    d[step.at] = step.choices;
  }
  return d.some((a) => a.length > 1) || won(g, d.map(([m]) => m));
}

/** One contradiction only. Never branch inside a trial. */
function harder(g: Garden, d: Domains): Deduction | null {
  const pair = local(g, d, true);
  if (pair) return pair;
  for (let at = 0; at < d.length; at++) {
    if (d[at].length < 2) continue;
    for (const m of d[at]) {
      const copy = d.slice();
      copy[at] = [m];
      if (!consistent(g, copy)) return { at, reason: 'trial', why: [], choices: d[at].filter((n) => n !== m) };
    }
  }
  return null;
}

export function solve(g: Garden) {
  const d = domains(g);
  const steps: Deduction[] = [];
  let level = 0;
  while (d.some((a) => a.length > 1)) {
    const step = local(g, d, false) ?? harder(g, d);
    if (!step?.choices.length) return null;
    level = Math.max(level, step.reason === 'trial' ? 2 : step.reason === 'pair' ? 1 : 0);
    steps.push(step);
    d[step.at] = step.choices;
  }
  const solution = d.map(([m]) => m);
  if (!won(g, solution)) return null;
  const order = steps.filter((s) => s.choices.length === 1);
  const taps = solution.map((m, at) => domainsAt(g, at, m));
  return { solution, steps, order, taps, effort: level * 10000 + steps.length * 100 + order.length };
}

function domainsAt(g: Garden, at: number, target: number) {
  for (let i = 0; i < 4; i++) if (rotate(g.initial[at], i) === target) return i;
  throw Error('Invalid turn');
}

/** Independent enumeration in reading order. Check only the border and already placed neighbours. */
export function count(g: Garden): number {
  const d = domains(g);
  const ports: number[] = [];
  let found = 0;
  function visit(at: number) {
    if (at === d.length) {
      if (won(g, ports)) found++;
      return;
    }
    for (const m of d[at]) {
      if (found >= 2) return;
      if (sides.some((s) => {
        const to = neighbour(g.columns, d.length, at, s);
        return to < at && !!(m & s) !== (to >= 0 && !!(ports[to] & opposite(s)));
      })) continue;
      ports[at] = m;
      visit(at + 1);
    }
  }
  visit(0);
  return found;
}
