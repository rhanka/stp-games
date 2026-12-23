// The camera, against rides that jump very high.
import { expect, it } from 'vitest';
import { createEye } from './eye';
import { nothing } from './progress';
import libre from './parts/libre';
import { createRide, REST, robot, step } from './rules';
import { createSlope } from './slope';

it('keeps the skier in the picture, also in the highest jumps', () => {
  let highest = 0;
  for (const [width, height] of [[544, 340], [699, 340], [360, 800]]) {
    for (const seed of [0.2, 0.61, 0.905]) {
      const [run] = libre.runs(nothing(), 'moyen', () => seed);
      const ride = createRide(createSlope(run.plan), 'noisette', 'moyen');
      const [eye, command, at] = [createEye(ride), { ...REST }, [0, 0]];
      eye.fit(width, height);
      while (ride.time < 23) {
        if (ride.time < 1.5) robot(ride, command);
        else Object.assign(command, REST);
        step(ride, command);
        eye.follow(ride, 1 / 60);
        eye.aim(width, height, false);
        const { rider } = ride;
        eye.seen(rider.x, rider.y + 0.9, -rider.s, at);
        highest = Math.max(highest, rider.y - ride.slope.ground(rider.x, rider.s));
        const said = `${width}x${height}, ${seed}, ${ride.time.toFixed(1)} s`;
        expect(at[0], said).toBeGreaterThan(0);
        expect(at[0], said).toBeLessThan(width);
        expect(at[1], said).toBeGreaterThan(0);
        expect(at[1], said).toBeLessThan(height);
      }
    }
  }
  expect(highest).toBeGreaterThan(10);
});
