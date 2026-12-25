/** 3D trail, bubbles and sparks, and the slot for what floats over the round, loaded with later.ts. */
import type { Color, Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { type Cut, dim, hex, type VEILS } from './kit';
import { arrowAt } from './lamps';
import { ENDED, left, TIME } from './motion';
import type { Part } from './physics';
import type { Round } from './rules';

/** Projects a place of the table into logical view coordinates. False when not yet framed or behind the eye. */
export type PointAt = (x: number, y: number, z: number, out: [number, number]) => boolean;

/** The trail: speed that asks for it, places kept. */
const FAST = 22;
const TRAIL = 8;
/** Bubbles come at a lower speed than a trail of light. */
const BUBBLES = 9;
const SPARKS = 40;
const GREEN = hex('5fd08a');
const AMBER = hex('ffb347');
const SIDES = [-1, 1] as const;

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; color: Color }

/** Floating gains and chain bar arrive in task 3. */
export function createShow(_round: Round) {
  return {
    see() {},
    update(_dt: number) {},
    flat(_r: Renderer, _at: PointAt) {},
  };
}

/** Trail, bubbles and sparks in 3D, created once later.ts has loaded. */
export function createDust(round: Round, wake: Color, bubbles?: boolean) {
  const { sim } = round;
  const { world } = sim;
  const { parts, byId } = world;
  /** The sun is on it: darker than it looks. */
  const [red, green, blue] = dim(wake, 0.42);
  const glint: [number, number, number, number] = [0, 0, 0, 0];

  // Places used again and again.
  const fast = bubbles ? BUBBLES : FAST;
  const trail = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0, z: 0 }));
  let trailed = 0;
  let trailEnd = 0;
  const sparks = Array.from({ length: SPARKS }, (): Spark => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: ENDED, color: GREEN }));
  let nextSpark = 0;
  /** They only decorate: their chances are not those of the round. */
  const burst = (x: number, y: number, z: number, count: number, color: Color, speed = 3) => {
    for (let i = 0; i < count; i++) {
      const s = sparks[nextSpark];
      nextSpark = (nextSpark + 1) % SPARKS;
      const a = nextSpark * 2.4;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.cos(a) * speed * (0.6 + 0.4 * ((i * 7) % 5) / 4);
      s.vz = Math.sin(a) * speed * (0.6 + 0.4 * ((i * 3) % 5) / 4);
      s.vy = 2.4 + (i % 3);
      s.age = 0;
      s.color = color;
    }
  };
  /** The height of the lowest thing over a place of the floor, or so near that a bubble would touch it. */
  const roofOver = (x: number, z: number) => {
    let low = Infinity;
    for (const { part, pts } of world.rails) if (!part.def.ride) for (const [px, py, pz] of pts) {
      if (py > 0.8 && py < low && Math.hypot(px - x, pz - z) < 0.45 + (part.def.wide ?? 0.9) / 2) low = py;
    }
    // The caps of the bumpers lean over the ball that touches them.
    for (const { def: { kind, at } } of parts) if (kind === 'bumper' && Math.hypot(at![0] - x, at![1] - z) < 0.95) low = Math.min(low, 0.9);
    return low;
  };

  return {
    see(wayTo: ReadonlyMap<string, Part>) {
      for (const { type, id, x, z } of sim.events) {
        const part = byId[id];
        if (!part || type !== 'hit' || (part.kind !== 'bumper' && part.kind !== 'target')) continue;
        burst(x, 0.5, z, 4, wake);
      }
      for (const e of round.events) {
        if (e.type === 'goal') {
          const { id: way } = wayTo.get(e.id)!;
          const lamp = arrowAt(world, way); // on its lamp, for the ball may be hidden
          burst(lamp.x, 0.4, lamp.z, 10, GREEN);
        } else if (e.type === 'told') {
          burst(0, 1, 6, 24, AMBER, 6);
        }
      }
    },
    update(dt: number) {
      for (const s of sparks) {
        if (s.age > TIME.spark) continue;
        s.age += dt;
        s.vy -= 12 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }
      const [first] = sim.balls;
      if (first && !first.rail && !first.hole && first.vx * first.vx + first.vz * first.vz > fast * fast) {
        const at = trail[trailEnd];
        trailEnd = (trailEnd + 1) % TRAIL;
        at.x = first.x;
        at.y = first.r;
        at.z = first.z;
        trailed = Math.min(TRAIL, trailed + 1);
      } else trailed = Math.max(0, trailed - 1);
    },
    solid(
      r: Renderer3D,
      veil: (typeof VEILS)[Cut],
      spot: (x: number, y: number, z: number, size: number, color: Color, alpha: number) => void,
    ) {
      for (let i = 1; i <= trailed; i++) {
        const at = trail[(trailEnd + TRAIL - i) % TRAIL];
        if (bubbles) {
          // They burst under what lies over the ball.
          const roof = roofOver(at.x, at.z) - 0.3;
          for (const s of SIDES) {
            const high = at.y + 0.09 * i * (1.4 + s * 0.4);
            if (high < roof) spot(at.x + s * (0.1 + 0.025 * i), high, at.z + 0.1 * s, 0.34 - 0.02 * i, wake, 0.9 - 0.08 * i);
          }
          continue;
        }
        glint[0] = red;
        glint[1] = green;
        glint[2] = blue;
        glint[3] = 0.16 * (1 - i / (TRAIL + 1)) * veil.strong;
        r.push();
        r.translate(at.x, 0.08, at.z);
        r.scale(0.62 - 0.045 * i);
        r.material('matte');
        r.glow(0.6);
        r.mesh(veil.mesh, 0, 0, 0, glint);
        r.pop();
      }
      r.push();
      r.material('matte');
      r.glow(0.6);
      for (const { x, y, z, age, color } of sparks) {
        if (age >= TIME.spark) continue;
        const size = 0.17 * left(age, TIME.spark);
        const high = Math.max(0.08, y);
        r.box(x, high, z, size, size, size, color, 0);
        spot(x, high, z, 0.5, color, 0.6 * left(age, TIME.spark));
      }
      r.pop();
    },
  };
}
