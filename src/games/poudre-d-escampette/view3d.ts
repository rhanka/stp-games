/** The whole picture of a ride. */
import type { Renderer3D } from '../../gl3d/types';
import { createEye, type Eye } from './eye';
import { buildFar } from './far3d';
import { bornNow, createPose, drawRider, stepPose } from './hero3d';
import { createLand } from './land3d';
import type { Ride } from './rules';
import { createPowder } from './snow3d';
import { type Hour, lookOf, SKIES } from './sky';

/** Metres between two places of the box of the shadows. */
const STEP = 6;

export interface Scene {
  readonly eye: Eye;
  step(ride: Ride, dt: number): void;
  draw(r3: Renderer3D, ride: Ride): void;
  readonly triangles: number;
}

export function createScene(ride: Ride, hour: Hour): Scene {
  const eye = createEye(ride);
  const pose = createPose();
  const land = createLand(ride.slope);
  const powder = createPowder();
  const look = lookOf(hour);
  const sky = SKIES[hour];
  const { direction } = sky.mood.key;
  const far = () => buildFar(hour);
  const nothing = () => {};
  const white = hour === 'night' ? [0.55, 0.66, 0.95] : hour === 'evening' ? [1, 0.86, 0.82] : [0.94, 0.97, 1];

  return {
    eye,
    step(now, dt) {
      stepPose(pose, now);
      bornNow(pose);
      powder.step(now);
      const { rider } = now;
      for (const event of now.events) {
        if (event.type === 'land') {
          powder.burst(rider.x, rider.y, -rider.s, Math.min(26, 6 + event.hard * 2), 1.5 + event.hard * 0.3);
          eye.shake((event.hard - 3) / 12);
        } else if (event.type === 'fall') {
          powder.burst(rider.x, rider.y + 0.4, -rider.s, 34, 4);
          eye.shake(0.8);
        } else if (event.type === 'up') powder.burst(rider.x, rider.y + 0.5, -rider.s, 40, 4.5);
        else if (event.type === 'burst') powder.burst(event.thing.x, rider.y + 0.5, -event.thing.s, 30, 4);
      }
      eye.follow(now, dt);
    },
    draw(r3, now) {
      const { rider, slope } = now;
      const { free } = r3;
      eye.aim(free.width, free.height, r3.reducedMotion);
      const { stage } = look;
      const s = Math.round(rider.s / STEP) * STEP;
      const x = Math.round(rider.x / STEP) * STEP;
      const y = Math.round(slope.soil(slope.centre(s), s) / 4) * 4;
      stage.min[0] = x - 34;
      stage.max[0] = x + 30;
      stage.min[1] = y - 34;
      stage.max[1] = y + 16;
      stage.min[2] = -s - 72;
      stage.max[2] = -s + 9;
      look.shadows = (look.shadows + 1) % 1e6;
      r3.begin(eye, look);
      r3.push();
      r3.translate(eye.x, eye.y, eye.z);
      r3.still('far', far, nothing, hour);
      r3.pop();
      const size = 1 / Math.hypot(direction[0], direction[1], direction[2]);
      if (sky.sun.color[3] > 0) {
        const away = 2300 * size;
        r3.halo(eye.x + direction[0] * away, eye.y + direction[1] * away, eye.z + direction[2] * away, sky.sun.size, sky.sun.color);
        r3.halo(eye.x + direction[0] * away, eye.y + direction[1] * away, eye.z + direction[2] * away, sky.sun.size * 0.3, sky.sun.color);
      }
      land.draw(r3, rider.s);
      drawRider(r3, rider, pose, slope);
      powder.draw(r3, eye, sky.flakes, white);
    },
    get triangles() {
      return land.triangles;
    },
  };
}
