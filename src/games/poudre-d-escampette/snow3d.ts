/** The snow that moves: what the skis throw, the lines that they leave, and what falls from the sky. All in memory made once. */
import { chance } from '../../core/random';
import type { Renderer3D } from '../../gl3d/types';
import { clamp, DT } from './maths';
import { type Ride, speedOf } from './rules';
import type { Eye } from './eye';

const PUFFS = 130;
const MARKS = 150;
const MARK = 7;
const FLAKES = 110;
/** One puff out of so many is a crumb of snow, which has a shadow side: it is seen on white. */
const CRUMB = 3;
const LUMP = [0.86, 0.92, 1, 1] as const;
const LONG = 0.95;
/** Of a puff: place, speed, age, life, size. */
const OWN = 9;

export interface Powder {
  /** Once per step. */
  step(ride: Ride): void;
  /** A cloud of snow: a landing, a fall, a snowman. */
  burst(x: number, y: number, z: number, count: number, force: number): void;
  draw(r3: Renderer3D, eye: Eye, flakes: number, white: readonly number[]): void;
}

export function createPowder(): Powder {
  const puffs = new Float32Array(PUFFS * OWN);
  const marks = new Float32Array(MARKS * MARK);
  let [next, line, owed, clock, dice] = [0, 0, 0, 0, 0];
  let [lastX, lastS, drawing] = [0, -9, false];
  const tint: [number, number, number, number] = [1, 1, 1, 1];
  const any = () => chance(dice++, 5, 77);

  const throwOne = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) => {
    puffs.set([x, y, z, vx, vy, vz, 0, life, size], next * OWN);
    next = (next + 1) % PUFFS;
  };

  return {
    burst(x, y, z, count, force) {
      for (let i = 0; i < count; i++) {
        const angle = any() * 6.283;
        const out = force * (0.3 + any());
        throwOne(x, y + 0.2, z, Math.cos(angle) * out, force * (0.4 + any() * 0.9), Math.sin(angle) * out, 0.6 + any() * 0.7, 0.5 + any() * 0.9);
      }
    },
    step(ride) {
      const { rider, slope } = ride;
      clock += DT;
      for (let i = 0; i < puffs.length; i += OWN) {
        if (puffs[i + 6] >= puffs[i + 7]) continue;
        puffs[i + 6] += DT;
        const slow = 1 - 2.4 * DT;
        for (let axis = 0; axis < 3; axis++) {
          puffs[i + axis] += puffs[i + 3 + axis] * DT;
          puffs[i + 3 + axis] *= slow;
        }
        puffs[i + 4] -= 5 * DT;
      }
      const speed = speedOf(rider);
      const [sin, cos] = [Math.sin(rider.heading), Math.cos(rider.heading)];
      // Thrown from the tails of the skis, to the outside of the bend.
      owed += rider.air ? 0 : rider.spray * 110 * DT;
      for (; owed >= 1; owed--) {
        const out = -Math.sign(rider.edge || rider.skid || 0.01) * (0.25 + 0.75 * Math.min(1, Math.abs(rider.edge) + Math.abs(rider.skid)));
        const along = 0.35 - any() * 1;
        const side = out * (1.5 + any() * 5.5) + (any() - 0.5) * 1.4;
        const keep = speed * (0.42 + any() * 0.25);
        throwOne(
          rider.x + sin * along + cos * out * 0.25, rider.y + 0.08, -(rider.s + cos * along - sin * out * 0.25),
          sin * keep + cos * side, 0.8 + any() * (1.6 + 3 * rider.spray), -(cos * keep - sin * side), 0.3 + any() * 0.5, 0.16 + any() * 0.4 * (0.5 + rider.spray),
        );
      }
      // The two lines of the skis.
      const flat = !rider.air && rider.fall === 0;
      if (!flat) drawing = false;
      else if (!drawing || Math.hypot(rider.x - lastX, rider.s - lastS) >= LONG) {
        if (drawing) {
          const [dx, ds] = [rider.x - lastX, rider.s - lastS];
          const far = Math.hypot(dx, ds);
          const [x, s] = [lastX + dx / 2, lastS + ds / 2];
          const wide = 0.1 + Math.min(0.5, Math.abs(Math.sin(rider.skid)) * 0.9);
          marks.set([x, slope.ground(x, s) + 0.02, -s, Math.atan2(dx, ds), Math.atan2(slope.ground(rider.x, rider.s) - slope.ground(lastX, lastS), far), wide, far + wide * 0.85], line * MARK);
          line = (line + 1) % MARKS;
        }
        lastX = rider.x;
        lastS = rider.s;
        drawing = true;
      }
    },
    draw(r3, eye, flakes, white) {
      for (let i = 0; i < marks.length; i += MARK) {
        if (marks[i + 5] === 0 || marks[i + 2] > eye.z) continue;
        r3.push();
        r3.translate(marks[i], marks[i + 1], marks[i + 2]);
        r3.rotateY(-marks[i + 3]);
        r3.rotateX(marks[i + 4]);
        for (let side = -0.17; side < 0.2; side += 0.34) r3.shadow(side, 0, 0, marks[i + 5], marks[i + 6]);
        r3.pop();
      }
      // With less motion, the tracks alone.
      if (r3.reducedMotion) return;
      tint[0] = white[0];
      tint[1] = white[1];
      tint[2] = white[2];
      r3.material('felt');
      for (let i = 0; i < puffs.length; i += OWN) {
        const share = puffs[i + 6] / puffs[i + 7];
        if (!(share < 1)) continue;
        const size = puffs[i + 8] * 0.42 * (1 - share * 0.6);
        if (i % (OWN * CRUMB) === 0) {
          if (eye.z - puffs[i + 2] > 2.4) r3.sphere(puffs[i], puffs[i + 1], puffs[i + 2], size * 0.4, LUMP);
          continue;
        }
        const near = eye.z - puffs[i + 2];
        // What comes close to the eye would hide everything.
        if (near < 1.5) continue;
        tint[3] = 0.62 * (1 - share) * Math.min(1, share * 9 + 0.35) * Math.min(1, near / 4);
        r3.halo(puffs[i], puffs[i + 1], puffs[i + 2], puffs[i + 8] * (0.55 + 1.5 * share), tint);
      }
      // Flakes fill a box around the eye, and come back on the other side.
      const count = Math.round(FLAKES * flakes);
      const [wide, tall, deep] = [22, 11, 30];
      const [middleX, middleZ] = [eye.x + Math.sin(eye.heading) * 14, eye.z - Math.cos(eye.heading) * 14];
      for (let i = 0; i < count; i++) {
        const [a, b, c] = [chance(i, 1, 9), chance(i, 2, 9), chance(i, 3, 9)];
        const x = wrap(a * wide + Math.sin(clock * 0.7 + i) * 0.5 - middleX, wide) + middleX;
        const y = wrap(b * tall - clock * (0.8 + a) - eye.y, tall) + eye.y;
        const z = wrap(c * deep - middleZ, deep) + middleZ;
        tint[3] = 0.55 * clamp(3 - Math.abs(z - middleZ) / 6, 0, 1);
        r3.halo(x, y, z, 0.07 + 0.07 * b, tint);
      }
    },
  };
}
/** Between minus half and half of `size`. */
const wrap = (value: number, size: number) => value - Math.round(value / size) * size;
