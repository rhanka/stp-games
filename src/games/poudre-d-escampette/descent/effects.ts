import { chance } from '../../../core/random';
import type { Renderer3D } from '../../../gl3d/types';
import { clamp } from '../maths';
import { snow } from './course';
import { DT, SNOW, type Ride } from './rules';
import { contacts } from './tracks';

interface Flake {
  x: number; y: number; s: number; dx: number; dy: number; ds: number;
  age: number; size: number; seed: number; mist: boolean;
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
        f.y += f.dy * DT;
        f.s += f.ds * DT;
        f.dy -= (f.mist ? 1.6 : 5.3) * DT;
      }
      const spray = SNOW[snow(r.x, r.s)].spray;
      const energy = Math.abs(Math.sin(r.edge)) * r.speed / 23;
      const burst = r.event === 'land' ? 25 : r.event === 'fall' ? 29 : 0;
      emitted += r.air || r.fall ? 0 : (5 + energy * 148) * spray * DT;
      const count = Math.min(128 - flakes.length, burst + Math.floor(emitted));
      emitted %= 1;
      if (!count) return;
      const side = r.edge > 0 ? -1 : 1;
      const [a, b] = contacts(r);
      for (let i = 0; i < count; i++) {
        const id = ++seed;
        const hand = burst ? (i % 2 ? side : -side) : side;
        const root = hand < 0 ? a : b;
        const n = chance(id, 1, 14);
        const mist = i % 7 === 0 || n > 0.87;
        flakes.push({
          x: root.x, y: root.y + 0.045, s: root.s - n * 0.47,
          dx: hand * (n * (1.2 + energy * 4.5) + Number(!!burst)) + Math.sin(r.direction) * r.speed * 0.16,
          dy: 0.55 + chance(id, 2, 14) * (0.8 + energy * 3 + Number(!!burst)),
          ds: r.speed * (0.42 + 0.37 * chance(id, 3, 14)),
          age: 0, size: mist ? (0.42 + n * 0.42) * (0.7 + energy) : 0.03 + n ** 2 * 0.093,
          seed: n * 6.28, mist,
        });
      }
    },
    draw(r: Renderer3D, ride: Readonly<Ride>, eyeS: number, eyeY: number, eyeX: number) {
      if (r.reducedMotion) return;
      for (const { x, y, s, size, age, seed, mist } of flakes) {
        if (s < eyeS + .21) continue;
        const fade = 1 - age / .9;
        if (mist) r.halo(x, y, -s, size * (.72 + age * 1.9), [0.93, 0.97, 1, 0.56 * fade], 'mist',
          size * (.56 + age * 1.1), seed, age);
        else r.halo(x, y, -s, size * (.72 + fade * .35), [0.84, 0.92, 1, .73 * fade]);
      }
      const wind = clamp((ride.speed - 14) / 14, 0, 1);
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
        r.halo(0, 0, 0, .016 + depth * .003, [0.86, .94, 1, wind * .37], 'spray', .17 + wind * .42);
        r.pop();
      }
    },
  };
}
