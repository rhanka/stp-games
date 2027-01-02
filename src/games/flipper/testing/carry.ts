/** A ball played through a ride, as it is drawn. For tests only. */
import { STEP } from '../../../core/testing';
import type { Scene } from '../../../gl3d/scene';
import type { Ball, Rail } from '../physics';
import type { Round } from '../rules';
import type { View3D } from '../view3d';
import { steelAt } from './space';

/** What leads to a ride: a hole, or else a rail. */
export const before = ({ sim: { world } }: Pick<Round, 'sim'>, id: string) => ({
  hole: world.holes.find(({ part: { def } }) => def.to === id), way: world.rails.find(({ to }) => to === id),
});

/** Opens a part that a ball can enter, and the door before it. */
export function unlock({ sim }: Pick<Round, 'sim'>, id: string) {
  for (const { id: door, def } of sim.world.parts) if (def.opens === id) sim.set(door, false);
  sim.set(id, true);
}

interface Stage { round: Round; view: View3D; scene: Scene }
/** One update of the game, and its picture. */
export function play({ round: { sim }, view, scene }: Stage) {
  view.before();
  sim.step();
  view.see();
  view.update(STEP);
  view.between(STEP);
  scene.reset();
  view.render(scene, null);
}

/** Plays a ball through a ride, from what leads to it to half a second after it. Calls `seen` after each update, with the place where the ball is drawn. */
export function carry(stage: Stage, id: string, seen: (place: readonly number[], ball: Ball) => void) {
  const { round, view, scene } = stage;
  const { sim } = round;
  const { hole, way } = before(round, id);
  if (hole) unlock(round, hole.part.id);
  sim.balls.length = 0;
  for (let i = 0; i < 90; i++) view.update(STEP);
  const rail = way as Rail;
  const i = hole ? 0 : rail.s.findIndex((s) => s > rail.len - 0.6);
  const ball = sim.add(hole ? { x: hole.x, z: hole.z + 0.2, vz: -3 } : { rail, i, s: rail.s[i], v: 8, x: rail.pts[i][0], y: rail.pts[i][1], z: rail.pts[i][2] });
  let after = 0;
  let ridden = false;
  while (ball.live && after < 30) {
    play(stage);
    seen(steelAt(scene)[0], ball);
    ridden ||= ball.rail?.part.id === id;
    if (ridden && ball.rail?.part.id !== id) after++;
  }
  return ridden;
}
