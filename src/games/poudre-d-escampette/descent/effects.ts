import { chance } from '../../../core/random';
import type { Renderer3D } from '../../../gl3d/types';
import { clamp } from '../maths';
import { ground, snow } from './course';
import { DT, SNOW, speedOf, type Ride } from './rules';
import { contacts } from './tracks';

interface Flake {
  x: number; y: number; s: number; dx: number; dy: number; ds: number;
  age: number; size: number; seed: number; mist: boolean; grade: number;
}

export function createEffects() {
  const flakes: Flake[] = [];
  let emitted = 0;
  let seed = 0;
  return {
    step(r: Readonly<Ride>, calm: boolean) {
      if (calm) {
        flakes.length = 0;
        return;
      }
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.age += DT;
        if (f.age >= 0.9) {
          flakes.splice(i, 1);
          continue;
        }
        f.x += f.dx * DT;
        f.y += (f.dy + f.grade) * DT;
        f.s += f.ds * DT;
        f.dy -= (f.mist ? 1.6 : 5.3) * DT;
      }
      const spray = SNOW[snow(r.x, r.s)].spray;
      const energy = Math.abs(Math.sin(r.edge)) * r.speed / 23;
      const burst = r.event === 'land' ? 43 : r.event === 'fall' ? 29 : 0;
      emitted += r.air || r.fall ? 0 : (3 + energy * 178) * spray * DT;
      const count = Math.min(112 - flakes.length, burst + Math.floor(emitted));
      emitted %= 1;
      if (!count) return;
      const side = r.edge > 0 ? -1 : 1;
      const [a, b] = contacts(r);
      const grade = ground(r.x, r.s + .5) - ground(r.x, r.s - .5);
      for (let i = 0; i < count; i++) {
        const id = ++seed;
        const hand = burst ? (i % 2 ? side : -side) : side;
        const root = hand < 0 ? a : b;
        const n = chance(id, 1, 14);
        const mist = i % 4 === 0 || n > 0.91;
        const s = root.s - .25 - n * .58;
        const ds = r.speed * (0.13 + 0.52 * chance(id, 3, 14));
        flakes.push({
          x: root.x, y: ground(root.x, s) + .12, s,
          dx: hand * (n * (1.5 + energy * 5.8) + Number(!!burst)) + Math.sin(r.direction) * r.speed * 0.16,
          dy: 0.36 + chance(id, 2, 14) * (0.72 + energy * 2.2 + 1.8 * Number(!!burst)),
          ds, grade: grade * ds,
          age: 0, size: mist ? (0.47 + n * 0.52) * (0.68 + energy + .29 * Number(!!burst)) : 0.03 + n ** 2 * 0.093,
          seed: n * 6.28, mist,
        });
      }
    },
    draw(r: Renderer3D, ride: Readonly<Ride>, eyeS: number, eyeY: number, eyeX: number) {
      if (r.reducedMotion) return;
      for (const { x, y, s, size, age, seed, mist } of flakes) {
        if (s < eyeS + .16) continue;
        // A near cloud can cross the skis in screen space even when it is behind them in world space.
        const reach = mist ? size * (.72 + age * 1.9) : size;
        const depth = (s - eyeS) / (ride.s - eyeS);
        const shadowX = eyeX + (ride.x - eyeX) * depth;
        const shadowY = eyeY + (ride.y + .30 - eyeY) * depth;
        const clear = clamp((Math.hypot(x - shadowX, y - shadowY) - reach * .28 - .15) / .28, 0, 1);
        if (!clear) continue;
        const fade = 1 - age / .9;
        if (mist) r.halo(x, y, -s, size * (.72 + age * 1.9), [0.93, 0.97, 1, 0.93 * fade * clear], 'mist',
          size * (.56 + age * 1.1), seed, age);
        else r.halo(x, y, -s, size * (.72 + fade * .35), [0.84, 0.92, 1, .83 * fade * clear]);
      }
      const wind = clamp((speedOf(ride) * 3.6 - 80) / 21, 0, 1);
      if (wind <= 0) return;
      for (let i = 0; i < 18; i++) {
        const band = Math.floor(eyeS / 2.1) + i % 6;
        const depth = band * 2.1 + 2.1 * chance(band, i, 543) - eyeS;
        if (depth < .32 || depth > 12) continue;
        const hand = i % 2 ? -1 : 1;
        const x = eyeX + hand * (.38 + chance(band, i, 271) * (.40 + depth * .40));
        const y = eyeY - .54 - depth * .19 + chance(band, i, 248) * 1.13;
        r.push();
        r.translate(x, y, -eyeS - depth);
        r.rotateX(-.21);
        r.halo(0, 0, 0, .016 + depth * .003, [0.86, .94, 1, wind * .47], 'spray', .21 + wind * .78);
        r.pop();
      }
    },
  };
}
