/**
 * What the tests need of the validator `docs/design/pinball/check.mjs`. For tests only. The reference checks everything and takes minutes:
 * `node docs/design/pinball/check.mjs`, to run by hand when a table changes. Here `every`, `pulls`, `enough` and the count of rounds make it short.
 */
import { AXIS, type Ball, compile, createSim, distance, GATE, LANE, PIVOT, type Sim, type World } from '../physics';
import { createRound, middle } from '../rules';
import type { StepDef, Table } from '../tables/types';
import { createRobot, PLAYERS, reach, type Player } from './robot';

/** Least time of a press that reaches a goal at classic, in milliseconds. */
export const LEAST_REACH = 33;
const GOALS: readonly string[] = ['target', 'drop', 'door', 'spot', 'lane', 'spinner', 'hole', 'rail', 'bumper'];

/** Every name exists, every goal has a shape that can count. */
export function checkData(table: Table): string[] {
  const wrong: string[] = [];
  const world = compile(table);
  const known = (id: string, where: string) => {
    if (!world.byId[id]) wrong.push(`${where}: unknown ${id}`);
    return world.byId[id];
  };
  for (const { id, def, kind } of world.parts) {
    if (kind === 'wall') continue;
    for (const key of ['to', 'swap', 'opens'] as const) if (def[key]) known(def[key], `${id}.${key}`);
    for (const to of def.fork ?? []) known(to, `${id}.fork`);
  }
  for (const g of table.groups ?? []) for (const id of g.ids) known(id, `group ${g.id}`);
  for (const s of table.story) {
    for (const id of [...(s.on ?? []), ...(s.off ?? []), ...(s.gust?.ids ?? [])]) known(id, `step ${s.id}`);
    for (const g of s.goals) {
      const part = known(g.id, `step ${s.id}`);
      if (g.by) known(g.by, `step ${s.id}`);
      if (part && !GOALS.includes(part.kind)) wrong.push(`step ${s.id}: ${g.id} is a ${part.kind}`);
      if (part && !g.by && !part.def.at && !part.def.p && !part.def.mouth) wrong.push(`step ${s.id}: ${g.id} needs a \`by\``);
    }
  }
  return wrong;
}

export interface State { step: number; name: string; prepare(sim: Sim): void }
/** The parts as they are at each step: first with its doors closed, then with its doors open. */
export function statesOf(world: World): State[] {
  const { parts, story, groups } = world.table;
  const states: State[] = [];
  const on: Record<string, boolean> = {};
  const state = (step: number, name: string, s: StepDef) => {
    const now = { ...on };
    states.push({ step, name, prepare(sim) {
      for (const [id, value] of Object.entries(now)) sim.set(id, value);
      sim.feel = { pull: 1, drag: 0, ...s.feel };
      if (s.size) sim.size = s.size;
    } });
  };
  story.forEach((s, step) => {
    for (const id of s.on ?? []) on[id] = true;
    for (const id of s.off ?? []) on[id] = false;
    state(step, s.id, s);
    let opened = false;
    for (const [id, d] of Object.entries(parts)) {
      if (d.kind !== 'door' || !s.goals.some((g) => g.id === id)) continue;
      on[id] = false;
      on[d.opens] = true;
      opened = true;
    }
    if (opened) state(step, `${s.id}, door open`, s);
    const next = story[step + 1];
    for (const { id } of s.goals) { // what was knocked down stays down, unless its group stands up again
      const group = groups?.find((g) => g.ids.includes(id));
      if (world.byId[id].kind === 'drop' && !(group && !next?.keep?.includes(group.id))) on[id] = false;
    }
  });
  return states;
}

const MESH = 0.125;
/** Places of a floor where the centre of a ball can be: from the flippers and the ends of the rails, through every gap wide enough. */
function room(world: World, state: State, floor: number): [number, number][] {
  const sim = createSim(world);
  state.prepare(sim);
  const way = floor ? world.lines.find((l) => l.rail && l.floor === floor)! : { x0: -5, x1: LANE, z0: PIVOT.z }; // a second floor ends at its way out
  const solids = world.solids.filter((s) => s.k !== GATE && s.floor === floor && (!s.part || sim.on[s.part.index]) && sim.size >= s.lets);
  const fits = (x: number, z: number) => z > 0 && z < way.z0 && x > way.x0 && x < way.x1 && solids.every((s) => distance(s, x, z) > sim.size);
  const ends = world.rails.filter((r) => !r.to && !r.fork && r.lands === floor).map((r) => r.pts.at(-1)!).map(([x, , z]) => [x, z]);
  const todo = [...(floor ? [] : [[-0.4, 15], [0, 0.7]]), ...ends].map(([x, z]) => [Math.round(x / MESH), Math.round(z / MESH)]);
  const seen = new Set<number>();
  while (todo.length) {
    const [i, j] = todo.pop()!;
    const key = i + j * 1000;
    if (seen.has(key) || !fits(i * MESH, j * MESH)) continue;
    seen.add(key);
    todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return [...seen].map((key) => {
    const i = ((key + 500) % 1000) - 500;
    return [i * MESH, ((key - i) / 1000) * MESH];
  });
}
/**
 * Puts a ball down at rest in one place out of `every` where there is room, without touching a flipper. `kept`: places where one stays, or
 * comes back to for ever.
 */
export function rain(world: World, state: State, every = 1): { drops: number; kept: string[] } {
  const kept = new Set<string>();
  let drops = 0;
  for (const floor of world.floors.keys()) {
    room(world, state, floor).filter(([, z]) => z <= 16).forEach(([x, z], n) => {
      if (n % every) return;
      const sim = createSim(world, Math.round(x * 100 + z * 7919));
      state.prepare(sim);
      const b = sim.add({ x: x + 0.031, z, floor }); // never exactly above the middle of something round
      drops++;
      for (let t = 0; t < 60 * 60 && b.live && (b.z < 16.6 || b.rail || b.hole) && !sim.stuck; t++) sim.step();
      if (b.live && (b.z < 16.6 || sim.stuck) && b.x <= LANE) kept.add(`${b.x.toFixed(1)},${b.z.toFixed(1)}`);
    });
  }
  return { drops, kept: [...kept] };
}

/** Launches a ball at every step, with pulls from 0 to 1. The pulls that leave it in the lane of the launcher, or somewhere on the table. */
export function launch(world: World, pulls = 21): string[] {
  const kept: string[] = [];
  for (const state of statesOf(world)) {
    for (let n = 0; n < pulls; n++) {
      const pull = n / (pulls - 1);
      const sim = createSim(world, n + 1);
      state.prepare(sim);
      const b = sim.add();
      for (let i = 0; i < 60; i++) sim.step(); // it settles
      sim.launch(pull);
      let out = 0;
      for (let t = 1; t < 60 * 60 && b.live && (b.z < 16.6 || b.rail || b.hole || b.x > LANE) && !sim.stuck; t++) {
        sim.step();
        if (!out && b.x < LANE) out = t;
      }
      if (!out || out > 180) kept.push(`${state.name}: pull ${pull} stays in the lane`);
      else if (b.live && b.z < 16.6) kept.push(`${state.name}: pull ${pull} ends at ${b.x.toFixed(1)},${b.z.toFixed(1)}`);
    }
  }
  return kept;
}

/** The goals that no press of `enough` milliseconds reaches from a flipper, for all the steps. */
export function unreached(world: World, enough = LEAST_REACH): string[] {
  const wrong: string[] = [];
  for (const state of statesOf(world)) {
    const sim = createSim(world);
    state.prepare(sim);
    let { size } = sim;
    const down: string[] = [];
    let left = world.table.story[state.step].goals.filter((g) => sim.on[world.byId[g.by ?? g.id].index]);
    while (left.length) { // a target may hide another one: those that can be reached fall first
      const found = left.filter((g) => {
        const goal = g.by ?? g.id;
        const wide = reach(world, (s) => {
          state.prepare(s);
          s.size = size;
          for (const id of down) s.set(id, false);
        }, goal, middle(world, goal), enough);
        size = world.byId[g.id].def.size ?? size;
        return wide >= enough;
      });
      if (!found.length) wrong.push(`${state.name}: no way to ${left.map((g) => g.id).join(', ')}`);
      down.push(...found.filter((g) => world.byId[g.id].kind === 'drop').map((g) => g.id));
      left = found.length ? left.filter((g) => !found.includes(g)) : [];
    }
  }
  return wrong;
}

/**
 * Counts the balls lost by the sides, called after each update: those that did not come down between the pins of the two flippers. Where a ball
 * crosses the line of the drain says nothing: the tip of a rising flipper can throw a ball that is already between them into a corner below.
 */
export function sideWatch(sim: Sim) {
  const seen = new Map<Ball, { z: number; between: boolean }>();
  return () => {
    let lost = 0;
    for (const b of sim.balls) {
      const last = seen.get(b) ?? { z: b.z, between: false };
      if (last.z < PIVOT.z && b.z >= PIVOT.z) last.between = Math.abs(b.x - AXIS) < PIVOT.x;
      last.z = b.z;
      seen.set(b, last);
    }
    for (const [b, last] of seen) if (!b.live) {
      if (!last.between) lost++;
      seen.delete(b);
    }
    return lost;
  };
}

export interface Result { ended: boolean; told: boolean; steps: number; seconds: number; score: number; stuck: number; bySides: number }
/** A round of a robot, 10 minutes at most. */
export function play(world: World, who: Player, seed: number): Result {
  // One ball: this measures the shape of the table; the rounds of several balls have their own tests.
  const round = createRound(world, 1000 + seed, true);
  const act = createRobot(round.sim, PLAYERS[who], seed, round.wants);
  const sides = sideWatch(round.sim);
  let bySides = 0;
  let t = 0;
  for (; t < 60 * 600 && !round.over && !round.told; t++) {
    act();
    round.update();
    bySides += sides();
  }
  return {
    ended: round.over || round.told, told: round.told, steps: round.step + (round.told ? 1 : 0), seconds: t / 60, score: round.score,
    stuck: round.sim.stuck, bySides,
  };
}
