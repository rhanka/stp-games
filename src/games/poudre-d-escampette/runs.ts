/** The twelve runs of the station: a word for the mountain, and one new idea each. */
import type { Level } from './rules';
import type { Hour } from './sky';
import { type Idea, PIECE, type Plan } from './slope';
import { chance } from './maths';

/** 0 green, 1 blue, 2 red, 3 black. */
export type Shade = 0 | 1 | 2 | 3;
export type RunId = 'moufles' | 'bosquets' | 'toboggan' | 'saute' | 'chamois' | 'flambeaux' | 'patinoire' | 'pont' | 'tunnel' | 'mur' | 'tempete' | 'grande';
export interface RunPlan {
  id: RunId; shade: Shade; hour: Hour; plan: Plan;
  /** Seconds of the skier who only looks ahead: runs.test.ts measures them again. */
  par: number;
  /** Stars that open it. */
  needs: number;
}

const plan = (seed: number, word: string, steep: number, half: number, sway: number, more: Partial<Plan> = {}): Plan => ({ seed, word, steep, half, sway, gates: true, ...more });

export const RUNS: readonly RunPlan[] = [
  { id: 'moufles', shade: 0, hour: 'morning', needs: 0, par: 67, plan: plan(11, '...v....b...s...b..v....b.', 0.24, 11, 22) },
  { id: 'bosquets', shade: 0, hour: 'morning', needs: 0, par: 71, plan: plan(22, '..f.f..s.ff..b.f..s.ff.b.f.', 0.25, 9.5, 26, { trees: 1.2 }) },
  { id: 'toboggan', shade: 1, hour: 'evening', needs: 1, par: 68, plan: plan(33, '..b.bb..r.b.bb.r..bbb..r.b..', 0.27, 9, 28) },
  { id: 'saute', shade: 1, hour: 'morning', needs: 3, par: 65, plan: plan(44, '..r..x..b.x.r..x.v.x..r.x.b.', 0.28, 9, 24) },
  { id: 'chamois', shade: 1, hour: 'evening', needs: 5, par: 65, plan: plan(55, '..c..f.c.r.c.b.cc..f.c.r.cc..', 0.28, 10, 24) },
  { id: 'flambeaux', shade: 1, hour: 'night', needs: 7, par: 71, plan: plan(66, '..v.b.r.f.v..b.x.s.v.r.b.f.v.', 0.28, 9, 28, { torches: true }) },
  { id: 'patinoire', shade: 2, hour: 'morning', needs: 9, par: 68, plan: plan(77, '..i..i.b.ii..r.i.s.ii.b.iii..', 0.3, 9, 22) },
  { id: 'pont', shade: 2, hour: 'evening', needs: 11, par: 66, plan: plan(88, '..p..r.p.b.p..x.pp..r.b.p.p..', 0.3, 9, 20) },
  { id: 'tunnel', shade: 2, hour: 'night', needs: 14, par: 64, plan: plan(99, '..u..r.uu.b.v.x.u.r.uuu..b.u..', 0.31, 8.5, 26, { torches: true }) },
  { id: 'mur', shade: 3, hour: 'morning', needs: 17, par: 70, plan: plan(111, '..m..mm.r.m.b.mmm..r.mm.x.m..', 0.38, 8.5, 26) },
  { id: 'tempete', shade: 3, hour: 'storm', needs: 20, par: 73, plan: plan(122, '..b.r.f.m.x.p.c.r.i.b.f.r.u.b.', 0.33, 8.5, 28, { wind: 9 }) },
  { id: 'grande', shade: 3, hour: 'evening', needs: 24, par: 112, plan: plan(133, '..r.u.x.m.p.c.i.r.f.v.b.uu.x.mm.c.p.ii.r.b.r..', 0.34, 8.5, 30) },
];

/** Seconds that a second star allows, for each one of the robot; then the share of the doors for the third. */
export const GOALS: Readonly<Record<Level, { time: number; doors: number }>> = {
  facile: { time: 1.35, doors: 0.6 }, moyen: { time: 1.16, doors: 0.8 }, difficile: { time: 1.06, doors: 1 },
};
export const doorsOf = ({ word }: Plan): number => [...word!].filter((idea, k) => k > 0 && idea !== 'p' && idea !== 'u').length;

const HOURS: readonly Hour[] = ['morning', 'evening', 'night', 'storm'];
/** The run of a date, the same for all. */
export function planOfDay(day: number): { plan: Plan; hour: Hour } {
  const lot = (i: number) => chance(day, i, 4021);
  const ideas: readonly Idea[] = ['b', 'r', 'x', 'i', 'p', 'u', 'm', 'c', 's', 'f', 'v'];
  let word = '..';
  while (word.length < 30) {
    const idea = ideas[Math.floor(lot(word.length) * ideas.length)];
    word += word.endsWith(`${idea}.`) ? 'r.' : `${idea}.`;
  }
  const hour = HOURS[Math.floor(lot(90) * 3.4)];
  return { hour, plan: plan(day, `${word}.`, 0.28 + 0.06 * lot(91), 9, 22 + 8 * lot(92), { torches: hour === 'night', wind: hour === 'storm' ? 6 : 0 }) };
}
/** Without an end. */
export const planOfRide = (seed: number): Plan => ({ seed, word: null, steep: 0.29, half: 9.5, sway: 26, torches: false });
export const lengthOf = ({ word }: Plan): number => word!.length * PIECE;
