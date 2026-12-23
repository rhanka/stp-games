/** A whole story with two balls, told by the rules themselves: what a picture shows at its busiest. For tests only. */
import { STEP } from '../../../core/testing';
import { compile, type LevelName, type PartKind, type SimEventType } from '../physics';
import { createRound, type Round } from '../rules';
import type { Table } from '../tables/types';
import type { View3D } from '../view3d';

/** What the physics says when a ball reaches a part of this kind. */
const REACHED: Readonly<Partial<Record<PartKind, SimEventType>>> = {
  bumper: 'hit', target: 'hit', drop: 'hit', door: 'hit', spot: 'pass', lane: 'pass', spinner: 'pass', hole: 'catch', rail: 'arrive',
};
/** Updates: between two goals, before the last one of a step, between two hits of the bumpers, of a new pair of balls, after the end. */
const [GOAL, LAST, HIT, PAIR, AFTER] = [45, 330, 7, 300, 240];

/** The moment of a picture: the step, or `told`, and the seconds since it began. */
export interface Moment { readonly step: number; readonly told: boolean; readonly seconds: number }

/**
 * Plays the table from its first step to `AFTER` updates after its end. The goals are reached by events added to those of the physics, so the rules
 * bring and take the parts away; two balls really roll, one up the first ramp and on through its ride, the other among the bumpers, which are hit
 * all the time. At `calm`, the most balls wait their turn. `see` gets each update, once the view has read it.
 */
export function tell(table: Table, viewOf: (round: Round) => View3D, see: (view: View3D, moment: Moment, round: Round) => void, level: LevelName = 'calm') {
  const world = compile(table, level);
  const round = createRound(world, 3);
  const view = viewOf(round);
  const { sim } = round;
  const bumpers = world.parts.filter(({ kind }) => kind === 'bumper');
  const ramp = world.rails.find(({ part }) => part.def.mouth && !part.def.floor);
  let ids: string[] = [];
  const real = sim.step;
  sim.step = () => {
    real();
    for (const id of ids) {
      const { x, z } = sim.balls[0] ?? { x: 0, z: 0 };
      sim.events.push({ type: REACHED[world.byId[id].kind]!, id, x, z, speed: 9, ball: null });
    }
  };
  let [begun, step, after] = [0, 0, 0];
  for (let t = 0; after < AFTER; t++) {
    if (t % PAIR === 0) {
      sim.balls.length = 0;
      if (ramp) sim.add({ x: ramp.pts[0][0], y: ramp.pts[0][1], z: ramp.pts[0][2], rail: ramp, v: 34 });
      else sim.add({ x: 0, z: 9, vz: -20 });
    }
    if (sim.balls.length < 2) sim.add({ x: 0.6, z: 8, vx: 3, vz: -20 });
    round.save = 9;
    ids = t % HIT === 0 && bumpers.length > 0 ? [bumpers[(t / HIT) % bumpers.length].id] : [];
    const lit = round.left.filter(({ id, count }) => count > 0 && round.wants(id));
    const count = round.left.reduce((sum, goal) => sum + Math.max(0, goal.count), 0);
    const since = t - begun;
    if (!round.told && lit.length > 0 && since > 0 && (count > 1 ? since % GOAL === 0 : since >= LAST)) ids = [lit[0].id];
    round.update();
    view.see();
    view.update(STEP);
    if (round.step !== step || (round.told && after === 0)) [begun, step] = [t, round.step];
    if (round.told) after++;
    see(view, { step: round.step, told: round.told, seconds: (t - begun) / 60 }, round);
  }
}
