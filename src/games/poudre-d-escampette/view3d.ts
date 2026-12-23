/** The whole picture of a ride. */
import type { Renderer3D } from '../../gl3d/types';
import { createEye, type Eye } from './eye';
import { buildFar } from './far3d';
import { bornNow, createPose, drawRider, stepPose } from './hero3d';
import { createLand } from './land3d';
import { drawMoving } from './moving3d';
import { chance } from './maths';
import type { Mode, Play } from './mode';
import type { Ride } from './rules';
import { PIECE } from './slope';
import { createPowder } from './snow3d';
import { type Hour, lookOf, SKIES } from './sky';
import { MODELS } from './works3d';

/** Metres between two places of the box of the shadows. */
const STEP = 12;

export interface Scene {
  readonly eye: Eye;
  step(ride: Ride, dt: number, play: Play | null): void;
  draw(r3: Renderer3D, ride: Ride, play: Play | null, mode?: Mode): void;
  readonly triangles: number;
}

export function createScene(ride: Ride, hour: Hour): Scene {
  const eye = createEye(ride);
  const pose = createPose();
  const land = createLand(ride.slope, hour === 'night');
  const powder = createPowder();
  const look = lookOf(hour);
  const sky = SKIES[hour];
  const { direction } = sky.mood.key;
  const far = () => buildFar(hour);
  const nothing = () => {};
  const white = hour === 'night' ? [0.55, 0.66, 0.95] : hour === 'evening' ? [1, 0.86, 0.82] : [0.94, 0.97, 1];

  let [clock, since, passed] = [0, 9, true];
  const twinkle: [number, number, number, number] = [0.8, 0.88, 1, 1];

  /** At night: the lamp on the head, and the nearest torch in front. */
  const light = ({ rider, slope }: Ride) => {
    const [head, torch] = look.lamps;
    const at = head.at as [number, number, number];
    at[0] = rider.x + Math.sin(rider.heading) * 3.5;
    at[1] = rider.y + 1.2;
    at[2] = -rider.s - Math.cos(rider.heading) * 3.5;
    const flame = torch.at as [number, number, number];
    for (let k = Math.floor(rider.s / PIECE), end = k + 1; k <= end; k++) for (const thing of slope.piece(k).things) {
      if (thing.kind !== 'torch' || thing.s < rider.s + 2) continue;
      flame[0] = thing.x;
      flame[1] = slope.soil(thing.x, thing.s) + 2.2;
      flame[2] = -thing.s;
      return;
    }
  };

  return {
    eye,
    step(now, dt, play) {
      pose.greet = play === null;
      clock += dt;
      since += dt;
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
        else if (event.type === 'gate') {
          since = 0;
          ({ passed } = event);
        } else if (event.type === 'burst') powder.burst(event.thing.x, rider.y + 0.5, -event.thing.s, 30, 4);
      }
      eye.follow(now, dt, play?.danger, play === null);
      land.step(now.rider.s);
    },
    draw(r3, now, play, mode) {
      const { rider, slope } = now;
      const { free } = r3;
      eye.aim(free.width, free.height, r3.reducedMotion);
      const { stage } = look;
      const s = Math.round(rider.s / STEP) * STEP;
      const x = Math.round(rider.x / STEP) * STEP;
      const y = Math.round(slope.soil(slope.centre(s), s) / 4) * 4;
      stage.min[0] = x - 38;
      stage.max[0] = x + 34;
      stage.min[1] = y - 34;
      stage.max[1] = y + 16;
      stage.min[2] = -s - 78;
      stage.max[2] = -s + 13;
      look.shadows = (look.shadows + 1) % 1e6;
      if (hour === 'night') light(now);
      r3.begin(eye, look);
      const size = 1 / Math.hypot(direction[0], direction[1], direction[2]);
      if (sky.sun.color[3] > 0) {
        const away = 2300 * size;
        r3.halo(eye.x + direction[0] * away, eye.y + direction[1] * away, eye.z + direction[2] * away, sky.sun.size, sky.sun.color);
        r3.halo(eye.x + direction[0] * away, eye.y + direction[1] * away, eye.z + direction[2] * away, sky.sun.size * 0.3, sky.sun.color);
      }
      if (hour === 'night') for (let i = 0; i < 46; i++) {
        const [turn, high] = [(chance(i, 1, 3) - 0.5) * 2.4, 0.1 + chance(i, 2, 3) * 0.75];
        twinkle[3] = 0.55 + 0.4 * Math.sin((r3.reducedMotion ? 0 : clock) * (1 + chance(i, 3, 3)) * 1.7 + i);
        r3.halo(eye.x + Math.sin(turn) * 2300, eye.y + high * 2300, eye.z - Math.cos(turn) * 2300, 9 + 16 * chance(i, 4, 3) ** 3, twinkle);
      }
      // From the near to the far: what is hidden is not painted.
      drawRider(r3, rider, pose, slope);
      land.draw(r3, rider.s);
      drawMoving(r3, now, eye, hour, clock, since, passed);
      if (play) {
        const { ghost } = play;
        if (ghost && !ghost.done) {
          r3.push();
          r3.translate(ghost.x, ghost.y, -ghost.s);
          r3.still('ghost', MODELS.ghost, nothing);
          r3.pop();
        }
        mode?.draw?.(r3, play, clock);
      }
      r3.push();
      r3.translate(eye.x, eye.y, eye.z);
      r3.still('far', far, nothing, hour);
      r3.pop();
      powder.draw(r3, eye, sky.flakes, white);
    },
    get triangles() {
      return land.triangles;
    },
  };
}
