import { MULTIBALL_UPDATES, type Round } from '../rules';

/** Advances the play clock with a ball on the table, without changing the shot setup. */
export function playTime(round: Round, updates = MULTIBALL_UPDATES) {
  const { sim } = round;
  const step = sim.step;
  const balls = sim.balls.splice(0);
  sim.add({ x: 0, z: 10 });
  sim.step = () => { sim.events.length = 0; };
  for (let tick = 0; tick < updates; tick++) round.update();
  sim.step = step;
  sim.balls.splice(0, sim.balls.length, ...balls);
}
