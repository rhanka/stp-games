/**
 * The story of a table: steps made of goals, small points, balls. The same rules for the ten tables. Pure, on top of `physics.ts`. Port of
 * `docs/design/pinball/rules.mjs`, which stays the reference.
 */
import { type Ball, createSim, LANE, type LevelName, type Part, type PartKind, type Sim, type SimEvent, type SimEventType, type World } from './physics';
import type { GroupDef } from './tables/types';

/** Points stay small: a round ends between 300 and 1,200. */
export const POINTS = {
  bumper: 1, spot: 1, lane: 1, spinner: 1, target: 2, drop: 2, door: 2, hole: 3, rail: 5, goal: 10, step: 50, story: 200, spare: 50,
} as const;
/** The event of the physics that makes a part count. */
const COUNTS: Readonly<Partial<Record<PartKind, SimEventType>>> = {
  bumper: 'hit', target: 'hit', drop: 'hit', door: 'hit', spot: 'pass', lane: 'pass', spinner: 'pass', hole: 'catch', rail: 'arrive',
};
const LEVEL: Readonly<Record<LevelName, 0 | 1 | 2>> = { calm: 0, classic: 1, quick: 2 };

/** Where a shot at a part should go: `aim` when the straight way to its middle is not free. */
export function middle(world: World, id: string): { x: number; z: number } {
  const d = world.byId[id].def;
  const at = d.aim ?? d.at;
  if (at) return { x: at[0], z: at[1] };
  const [a, b] = (d.p ?? d.mouth)!;
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 };
}

/** A goal of the step, with what is left to do. `by`: the part that leads there. */
export interface Goal { readonly id: string; readonly by?: string; count: number }

/** For sounds and drawing. */
export type RoundEvent =
  | { readonly type: 'goal'; readonly id: string; readonly left: number }
  | { readonly type: 'step'; readonly step: number }
  | { readonly type: 'served' | 'saved' | 'lost' | 'told' | 'over' };

export interface Round {
  readonly sim: Sim;
  /** Step of the story, from 0. It stays at the last one once the story is told. */
  step: number;
  score: number;
  /** Balls left, with the one that plays. */
  balls: number;
  /** Goals of the step. */
  left: Goal[];
  /** How many times the goals of the step had to be reached when it began: the "3" of "1 sur 3". */
  total: number;
  /** Seconds during which a lost ball still comes back. */
  save: number;
  told: boolean;
  over: boolean;
  /** Emptied at each update. */
  readonly events: RoundEvent[];
  /** Whether the part is a lit goal, or leads to one. */
  wants(id: string): boolean;
  /** One update of 1/60 s. */
  update(): void;
}

/** For the views: times that a goal of the step is still to be reached, 0 when it belongs to another one. */
export function leftOf({ left }: Pick<Round, 'left'>, goal: string): number {
  for (const { id, count } of left) if (id === goal) return count;
  return 0;
}
/** The ball that a rail carries now. */
export function riding({ balls }: Pick<Sim, 'balls'>, rail: string): Ball | undefined {
  for (const b of balls) if (b.rail?.part.id === rail) return b;
  return undefined;
}

export function createRound(world: World, seed = 1): Round {
  const { table, level, levelName, byId } = world;
  const sim = createSim(world, seed);
  const dt = level.pace / 60;
  /** Solid parts that wait to appear, and groups of drop targets that wait to stand up again. */
  const waiting: { readonly ids: readonly string[]; wait: number; readonly group?: GroupDef }[] = [];
  let gust: { readonly ids: readonly string[]; readonly every: number; wait: number; n: number } | null = null;

  const round: Round = {
    sim, step: 0, score: 0, balls: level.balls,
    left: [],
    total: 0,
    save: 0,
    told: false, over: false,
    events: [],
    wants(id) {
      for (let i = 0; i < round.left.length; i++) if (isLit(i) && (round.left[i].id === id || round.left[i].by === id)) return true;
      return false;
    },
    update,
  };

  /** Whether the goal `n` of the step is to do now: when they come in order, only the first one left is. */
  function isLit(n: number): boolean {
    if (round.left[n].count <= 0) return false;
    if (table.story[round.step].inOrder) for (let i = 0; i < n; i++) if (round.left[i].count > 0) return false;
    return true;
  }
  const aim = () => {
    sim.goals = round.left.filter((_, n) => isLit(n)).map((g) => middle(world, g.by ?? g.id));
  };
  function begin(n: number) {
    const s = table.story[n];
    round.step = n;
    round.left = s.goals.map((g) => ({ ...g, count: (typeof g.count === 'object' ? g.count[LEVEL[levelName]] : g.count) ?? 1 }));
    round.total = round.left.reduce((sum, { count }) => sum + count, 0);
    sim.feel = { pull: 1, drag: 0, ...s.feel };
    if (s.size) sim.size = s.size;
    for (const id of gust?.ids ?? []) sim.set(id, false);
    gust = s.gust ? { ...s.gust, wait: 0, n: -1 } : null;
    for (const id of s.on ?? []) {
      if (sim.clear(id)) sim.set(id, true);
      else waiting.push({ ids: [id], wait: 0 });
    }
    for (const id of s.off ?? []) sim.set(id, false);
    aim();
  }
  function serve() {
    sim.add();
    round.save = level.save;
    round.events.push({ type: 'served' });
  }

  function update() {
    if (round.events.length) round.events.length = 0;
    sim.step();
    if (!isOnLauncher()) round.save = Math.max(0, round.save - dt); // it waits with the ball on the launcher
    blow();
    standUp();
    for (let i = 0; i < sim.events.length; i++) {
      const e = sim.events[i];
      const part = byId[e.id];
      if (e.type === 'lost') lose();
      else if (e.type === 'spin') round.score += POINTS.spinner;
      else if (part && COUNTS[part.kind] === e.type) count(part, e);
    }
  }
  function isOnLauncher(): boolean {
    for (let i = 0; i < sim.balls.length; i++) if (sim.balls[i].x > LANE && sim.balls[i].z > 19) return true;
    return false;
  }

  /** Wind: the zones of the step take turns. */
  function blow() {
    if (!gust) return;
    gust.wait -= dt;
    if (gust.wait > 0) return;
    gust.wait = gust.every;
    if (gust.n >= 0) sim.set(gust.ids[gust.n], false);
    gust.n = (gust.n + 1) % gust.ids.length;
    sim.set(gust.ids[gust.n], true);
  }
  /** Nothing solid ever appears under a ball: a group stands up again after `back` seconds, when its place is free. */
  function standUp() {
    for (let i = waiting.length - 1; i >= 0; i--) {
      const w = waiting[i];
      w.wait -= dt;
      if (w.wait > 0 || !areClear(w.ids)) continue;
      waiting.splice(i, 1);
      if (!w.group || !keeps(w.group)) for (const id of w.ids) sim.set(id, true);
    }
  }
  function areClear(ids: readonly string[]): boolean {
    for (let i = 0; i < ids.length; i++) if (!sim.clear(ids[i])) return false;
    return true;
  }
  const keeps = (group: GroupDef) => (table.story[round.step].keep ?? []).includes(group.id);

  function lose() {
    if (round.told || sim.balls.some((b) => b.live)) return;
    if (round.save > 0) {
      sim.add();
      round.events.push({ type: 'saved' });
      return;
    }
    round.balls--;
    round.events.push({ type: 'lost' });
    if (round.balls > 0) return serve();
    round.over = true;
    round.events.push({ type: 'over' });
  }

  function count({ id, kind, def }: Part, e: SimEvent) {
    if (kind === 'lane' && (id === 'inL' || id === 'inR' || (e.speed < 0 && !def.both))) return; // a lane counts when the ball goes away from the player
    round.score += POINTS[kind as keyof typeof POINTS];
    if (def.size) sim.size = def.size;
    if (def.swap) {
      sim.set(id, false);
      sim.set(def.swap, true);
    }
    if (kind === 'drop') {
      sim.set(id, false);
      const group = table.groups?.find((g) => g.ids.includes(id));
      if (group && !keeps(group) && group.ids.every((q) => !sim.on[byId[q].index])) waiting.push({ ids: group.ids, wait: group.back, group });
    }
    let goal: Goal | null = null;
    for (let i = 0; i < round.left.length && !goal; i++) if (round.left[i].id === id && isLit(i)) goal = round.left[i];
    if (!goal || round.told) return;
    goal.count--;
    round.score += POINTS.goal;
    round.events.push({ type: 'goal', id, left: goal.count });
    if (kind === 'door' && goal.count === 0) { // it opens only when the story asks for it
      sim.set(id, false);
      sim.set(def.opens!, true);
    }
    if (round.left.some((g) => g.count > 0)) return aim();
    round.score += POINTS.step;
    round.events.push({ type: 'step', step: round.step });
    if (round.step + 1 < table.story.length) return begin(round.step + 1);
    round.told = true;
    sim.goals = [];
    round.score += POINTS.story + POINTS.spare * (round.balls - 1);
    round.events.push({ type: 'told' });
  }

  begin(0);
  serve();
  return round;
}
