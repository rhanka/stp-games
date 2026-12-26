/** A whole story with a ball on the floor and one on each way of the table, told by the rules themselves: what a picture shows at its busiest. For tests only. */
import { STEP } from '../../../core/testing';
import { compile, type LevelName, type PartKind, type Rail, type SimEventType } from '../physics';
import { createRound, type Round } from '../rules';
import type { Table } from '../tables/types';
import type { View3D } from '../view3d';

/** What the physics says when a ball reaches a part of this kind. */
const REACHED: Readonly<Partial<Record<PartKind, SimEventType>>> = {
  bumper: 'hit', target: 'hit', drop: 'hit', door: 'hit', spot: 'pass', lane: 'pass', spinner: 'pass', hole: 'catch', rail: 'arrive',
};
/** Updates: before the first goal of a step, while the lamps of the step before are still green; between two goals; before the last ones; between two hits of the bumpers; after the end. */
const [FIRST, GOAL, LAST, HIT, AFTER] = [10, 45, 330, 7, 240];
/** Units per second: over what asks for a trail, on every table. */
const QUICK = 26;
/** For the view alone. A hit throws four sparks: ten of them light all those there are, again before the first one is out. A lamp of the lanes lasts 15 updates. What moves when a ball reaches a part is started again before it is at rest. */
const [SPARKS, HITS, LANE, STIR] = [20, 10, 8, 90];

/** The moment of a picture: the step, or `told`, the seconds since it began, and the updates since the story did. */
export interface Moment { readonly step: number; readonly told: boolean; readonly seconds: number; readonly since: number }

/**
 * Plays the table from its first step to `AFTER` updates after its end. The goals are reached by events added to those of the physics, so the rules
 * bring and take the parts away, and the last goals of a step are reached together, so that their lamps turn green while those of the next step light.
 * The balls really roll. The first one stays on the floor, among the bumpers, never slower than `QUICK`: its trail is always whole. Another one goes
 * up the first ramp and on through its ride, again and again, and so does one more on each ride that this way does not reach: more than a round can
 * show, so that a train and a ball on the quay are in one picture with all the rest. None reaches a goal by itself: each step lasts until all of it is there.
 * The bumpers are hit all the time; the view gets more hits than the rules, so that all the sparks fly, the lamps of the lanes are lit and the things
 * beside the ways move in every picture. At `calm`, the most balls wait their turn. `last`: updates before the last goals of a step; another number, and the steps begin with the
 * other balls elsewhere on their ways. `see` gets each update, once the view has read it.
 */
export function tell(table: Table, viewOf: (round: Round) => View3D, see: (view: View3D, moment: Moment, round: Round) => void, level: LevelName = 'calm', last = LAST) {
  const world = compile(table, level);
  const round = createRound(world, 3, true); // plain round: the waiting ball disturbs the scripted crossing timing
  const view = viewOf(round);
  const { sim } = round;
  const bumpers = world.parts.filter(({ kind }) => kind === 'bumper');
  /** The rails that follow each other from the first ramp, then those of each other ride. */
  const ways: Set<Rail>[] = [];
  for (const start of [world.rails.find(({ part }) => part.def.mouth && !part.def.floor), ...world.rails.filter(({ ride }) => ride)]) {
    if (!start || ways.some((way) => way.has(start))) continue;
    const way = new Set([start]);
    for (const { to, fork } of way) for (const id of [to, ...(fork ?? [])]) if (id && world.byId[id].rail) way.add(world.byId[id].rail!);
    ways.push(way);
  }
  let ids: string[] = [];
  const real = sim.step;
  sim.step = () => {
    real();
    const own = sim.events.filter(({ id }) => !round.left.some((goal) => goal.id === id && goal.count > 0));
    sim.events.splice(0, sim.events.length, ...own);
    for (const id of ids) {
      const { x, z } = sim.balls[0] ?? { x: 0, z: 0 };
      sim.events.push({ type: REACHED[world.byId[id].kind]!, id, x, z, speed: 9, ball: null });
    }
  };
  /** A ball that is lost, caught or down from its rail makes room for a new one at the next picture. */
  const roll = () => {
    const free = sim.balls.find(({ live, rail, hole }) => live && !rail && !hole);
    const high = ways.map((way) => sim.balls.find(({ live, rail }) => live && rail && way.has(rail)));
    sim.balls.length = 0;
    if (free) sim.balls.push(free);
    else sim.add({ x: 0.6, z: 8, vx: 3, vz: -QUICK });
    high.forEach((ball, i) => {
      const [rail] = ways[i];
      const [[x, y, z]] = rail.pts;
      if (ball) sim.balls.push(ball);
      else sim.add({ x, y, z, rail, v: 34 });
    });
    if (sim.balls.length < 2) sim.add({ x: 0, z: 9, vz: -20 });
    const [ball] = sim.balls;
    const speed = Math.hypot(ball.vx, ball.vz);
    if (speed >= QUICK) return;
    if (speed < 1) [ball.vx, ball.vz] = [0, -QUICK];
    else [ball.vx, ball.vz] = [(ball.vx * QUICK) / speed, (ball.vz * QUICK) / speed];
  };
  let [begun, step, after] = [0, 0, 0];
  roll();
  for (let t = 0; after < AFTER; t++) {
    round.save = 9;
    ids = t % HIT === 0 && bumpers.length > 0 ? [bumpers[(t / HIT) % bumpers.length].id] : [];
    const lit = round.left.filter(({ id, count }) => count > 0 && round.wants(id));
    const count = round.left.reduce((sum, goal) => sum + Math.max(0, goal.count), 0);
    const since = t - begun;
    if (!round.told && lit.length > 0 && since > 0 && (count > lit.length ? since % GOAL === FIRST : since >= last)) ids = count > lit.length ? [lit[0].id] : lit.map(({ id }) => id);
    round.update();
    roll();
    if (bumpers.length > 0 && t % SPARKS === 0) for (let i = 0; i < HITS; i++) {
      const { id, def: { at } } = bumpers[i % bumpers.length];
      sim.events.push({ type: 'hit', id, x: at![0], z: at![1], speed: 9, ball: null });
    }
    if (t % STIR === 0) for (const { id, kind } of world.parts) if (kind === 'target' || kind === 'lane') sim.events.push({ type: REACHED[kind]!, id, x: 0, z: 9, speed: 9, ball: null });
    if (t % LANE === 0) for (const id of ['inL', 'inR']) sim.events.push({ type: 'pass', id, x: 0, z: 0, speed: 9, ball: null });
    view.see();
    view.update(STEP);
    if (round.step !== step || (round.told && after === 0)) [begun, step] = [t, round.step];
    if (round.told) after++;
    see(view, { step: round.step, told: round.told, seconds: (t - begun) / 60, since: t }, round);
  }
}
