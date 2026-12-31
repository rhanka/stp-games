import { chance } from '../../../core/random';
import type { Renderer3D } from '../../../gl3d/types';
import { clamp } from '../maths';
import { ground, snow } from './course';
import { DT, SNOW, type Ride } from './rules';

interface Edge { x: number; y: number; s: number }
interface Mark { edges: readonly [Edge, Edge]; s: number; cut: boolean }
interface Flake { x: number; y: number; s: number; dx: number; dy: number; ds: number; age: number; size: number }

const CUT = [0.61, 0.74, 0.86, 1] as const;
const LIP = [0.88, 0.94, 1, 1] as const;

function edges(r: Readonly<Ride>): readonly [Edge, Edge] {
  const width = r.craft === 'board' ? 0.135 : 0.22;
  const sideX = Math.cos(r.heading) * width;
  const sideS = -Math.sin(r.heading) * width;
  const a = { x: r.x - sideX, s: r.s - sideS, y: 0 };
  const b = { x: r.x + sideX, s: r.s + sideS, y: 0 };
  for (const edge of [a, b]) edge.y = ground(edge.x, edge.s) + 0.025;
  return [a, b];
}

function trace(r: Renderer3D, a: Edge, b: Edge, cut: boolean) {
  const [dx, ds] = [b.x - a.x, b.s - a.s];
  const flat = Math.hypot(dx, ds);
  const rise = b.y - a.y;
  r.push();
  r.translate((a.x + b.x) / 2, (a.y + b.y) / 2, -(a.s + b.s) / 2);
  r.rotateY(-Math.atan2(dx, ds));
  r.rotateX(Math.atan2(rise, flat));
  const depth = Math.hypot(flat, rise) + 0.035;
  r.box(0, 0, 0, cut ? 0.077 : 0.045, 0.023, depth, CUT, 0);
  if (cut) r.box(0.047, 0.008, 0, 0.031, 0.024, depth, LIP, 0);
  r.pop();
}

export function createEffects() {
  const tracks: (Mark | null)[] = [];
  const flakes: Flake[] = [];
  let next = 0;
  let trail = false;
  let emitted = 0;
  let seed = 0;
  return {
    step(r: Readonly<Ride>, calm: boolean) {
      if (r.air || r.fall) {
        if (trail) tracks.push(null);
        trail = false;
      } else if (r.s >= next || !trail) {
        tracks.push({ edges: edges(r), s: r.s, cut: snow(r.x, r.s) === 'powder' || r.skid > 0.12 });
        next = r.s + 0.55;
        trail = true;
      }
      while (tracks.length > 88) tracks.shift();
      if (calm) {
        flakes.length = 0;
        return;
      }
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.age += DT;
        if (f.age >= 0.72) {
          flakes.splice(i, 1);
          continue;
        }
        f.x += f.dx * DT;
        f.y += f.dy * DT;
        f.s += f.ds * DT;
        f.dy -= 4.0 * DT;
      }
      const spray = SNOW[snow(r.x, r.s)].spray;
      const energy = Math.abs(Math.sin(r.edge)) * r.speed / 23;
      const burst = r.event === 'land' ? 12 : r.event === 'fall' ? 15 : 0;
      emitted += r.air || r.fall ? 0 : (2 + energy * 105) * spray * DT;
      const count = Math.min(75 - flakes.length, burst + Math.floor(emitted));
      emitted %= 1;
      if (!count) return;
      const side = r.edge > 0 ? -1 : 1;
      const [a, b] = edges(r);
      for (let i = 0; i < count; i++) {
        const id = ++seed;
        const hand = burst ? (i % 2 ? side : -side) : side;
        const root = hand < 0 ? a : b;
        const n = chance(id, 1, 14);
        flakes.push({
          x: root.x, y: root.y + 0.04, s: root.s - 0.38 - n * 0.38,
          dx: hand * (n * (1.2 + energy * 4.5) + Number(!!burst)) + Math.sin(r.direction) * r.speed * 0.16,
          dy: 0.55 + chance(id, 2, 14) * (0.8 + energy * 3 + Number(!!burst)),
          ds: r.speed * (0.15 + 0.22 * chance(id, 3, 14)),
          age: 0, size: (0.045 + n ** 3 * 0.18) * (0.72 + spray * 0.42),
        });
      }
    },
    draw(r: Renderer3D, eyeS: number) {
      let last: Mark | null = null;
      for (const mark of tracks) {
        if (last && mark && mark.s > eyeS - 1) {
          trace(r, last.edges[0], mark.edges[0], mark.cut);
          trace(r, last.edges[1], mark.edges[1], mark.cut);
        }
        last = mark;
      }
      if (r.reducedMotion) return;
      for (const { x, y, s, size, age } of flakes) {
        const fade = 1 - age / 0.72;
        if (size > 0.13) r.halo(x, y, -s, size * (1.15 + age * 3), [0.79, 0.88, 1, 0.34 * fade], 'mist');
        else if (r.level !== 'plain' || size > 0.08) r.halo(x, y, -s, size * (0.55 + fade * 0.7), [0.81, 0.91, 1, 0.76 * fade]);
      }
    },
  };
}

export function drawGrain(r: Renderer3D, x: number, s: number, eyeS: number) {
  const near = Math.floor(eyeS / 1.5);
  const lane = Math.floor(x / 2);
  const detailed = r.level === 'high' || r.level === 'medium';
  for (let i = near; i < near + (detailed ? 19 : 13); i++) for (let j = lane - 5; j <= lane + 5; j++) {
    const t = chance(i, j, 41);
    const px = j * 2 + t * 1.9;
    const ps = i * 1.5 + chance(i, j, 43) * 1.5;
    if (ps <= eyeS + 0.3 || Math.abs(px - x) > (ps - eyeS) * 0.57 + 1.5) continue;
    const y = ground(px, ps);
    const kind = snow(px, ps);
    const size = 0.13 + t * 0.18;
    if (kind === 'groomed') {
      const rib = Math.round(px * 9) / 9;
      r.box(rib, y + 0.007, -ps, 0.027, 0.011, 0.57 + t * 0.45, [0.72, 0.80, 0.88, 1], 0);
    } else if (kind !== 'ice' && t > 0.55) {
      const tint = kind === 'crust' ? [0.67, 0.73, 0.79, 1] as const : [0.86, 0.91, 0.98, 1] as const;
      r.box(px, y + 0.012, -ps, size * 0.48, 0.018 + t * 0.027, size, tint, 0);
    }
    const glint = clamp(1 - Math.abs(s + 9 - ps) / 7, 0, 1);
    if (!r.reducedMotion && t > 0.86 && glint > 0) r.halo(px, y + 0.06, -ps, 0.12, [0.7, 0.89, 1, glint * 0.52]);
  }
}
