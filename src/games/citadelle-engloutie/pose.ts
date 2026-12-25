/** Where her joints are, from what she does: the same for both views. In metres, from the middle of her feet; she looks along x. */
import { HEAVY, type Weighted } from '../../platform/weight';

export type Point = readonly [x: number, y: number];
export interface Pose {
  readonly hip: Point; readonly chest: Point; readonly head: Point;
  /** The one that the eye sees first, then the other. */
  readonly knees: readonly [Point, Point]; readonly feet: readonly [Point, Point];
  readonly elbows: readonly [Point, Point]; readonly hands: readonly [Point, Point];
  /** Radians of the whole body, forwards, around a point at this height. */
  readonly spin: number;
  /** From 0 to 1: how much the coat and the scarf fly behind. */
  readonly wind: number;
  /** From 0 to 1: how much she rests on one leg. */
  readonly sink: number;
}

/** Metres of her bones: an adult of 1.75 m. */
export const BONES = { thigh: 0.43, shin: 0.42, back: 0.51, neck: 0.215, arm: 0.3, forearm: 0.29 } as const;
const mix = (a: number, b: number, part: number) => a + (b - a) * part;
const blend = (a: Point, b: Point, part: number): Point => [mix(a[0], b[0], part), mix(a[1], b[1], part)];
const soft = (part: number) => { const t = Math.min(1, Math.max(0, part)); return t * t * (3 - 2 * t); };

/** The joint between two bones that go from one point to another, on the side `way`. Too far away, the bones are straight. */
function joint([ax, ay]: Point, [bx, by]: Point, first: number, second: number, way: 1 | -1): Point {
  const [dx, dy] = [bx - ax, by - ay];
  const far = Math.max(1e-4, Math.hypot(dx, dy));
  const reach = Math.min(far, (first + second) * 0.999);
  const along = (first * first - second * second + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, first * first - along * along)) * way;
  return [ax + (dx * along - dy * out) / far, ay + (dy * along + dx * out) / far];
}

/** Metres of one full cycle of the two legs, share of it with a foot on the ground, and how high the other one goes. */
const GAITS = { walk: { cycle: 1.1, stands: 0.6, lift: 0.1 }, run: { cycle: 2.3, stands: 0.34, lift: 0.34 } } as const;
/** A foot on the ground goes back exactly as fast as she goes forward: it does not slide. */
function footAt(way: number, { cycle, stands, lift }: (typeof GAITS)['walk' | 'run']): Point {
  const part = ((way / cycle) % 1 + 1) % 1;
  const reach = (cycle * stands) / 2;
  if (part < stands) return [reach - part * cycle, 0];
  const swing = (part - stands) / (1 - stands);
  return [mix(-reach, reach, soft(swing)), lift * Math.sin(Math.PI * swing) * (1 + 0.5 * (1 - swing))];
}

/** `still`: no breath nor stroke, for who asked for less movement. */
export function poseOf(her: Weighted, still = false): Pose {
  const { act, since, face, vx, vy, x } = her;
  const speed = Math.abs(vx);
  const fast = soft((speed - 2) / 2.4);
  const gait = fast > 0.5 ? GAITS.run : GAITS.walk;
  const time = still ? 0 : since / 60;
  let hip: Point = [0, 0.915];
  let [lean, spin, sink] = [0.03 + 0.17 * fast, 0, 0];
  let feet: [Point, Point] = [[0.08, 0], [-0.09, 0]];
  let hands: [Point, Point] = [[0.12, 0.72], [-0.04, 0.72]];
  const strides = () => {
    const way = x * face;
    feet = [footAt(way, gait), footAt(way + gait.cycle / 2, gait)];
    // The body is highest over a standing foot, and the arms go against the legs.
    hip = [0, 0.865 - 0.07 * fast + 0.015 * Math.cos((way / gait.cycle) * Math.PI * 4)];
    const swing = Math.cos((way / gait.cycle) * Math.PI * 2);
    const wide = mix(0.14, 0.32, fast);
    const up = mix(0.74, 1.05, fast);
    hands = [[0.08 + wide * swing * -1, up + 0.12 * fast * -swing], [0.08 + wide * swing, up + 0.12 * fast * swing]];
  };
  switch (act) {
    case 'stand':
      if (speed > 0.15) strides();
      else {
        // At rest: the weight on the leg behind, the other knee loose, a hand on the strap of the lantern.
        const breath = 0.004 * Math.sin(time * 2);
        sink = 1; lean = 0.012;
        hip = [-0.03, 0.914 + breath];
        feet = [[0.085, 0.012], [-0.055, 0]];
        hands = [[0.075, 1.0 + breath], [-0.03, 0.8 + breath]];
      }
      break;
    case 'bend': {
      const down = soft(since / 5);
      if (her.jump === 'leap') { strides(); hip = [hip[0], hip[1] - 0.1 * down]; } else { hip = [-0.12 * down, 0.915 - 0.34 * down]; lean = 0.35 * down; hands = [[-0.3 * down, 0.75], [-0.38 * down, 0.8]]; }
      break;
    }
    case 'air': {
      // Up: one knee before, the other leg pushed back. Down: both feet look for the ground.
      const falls = soft((2.5 - vy) / 6);
      const long = soft(speed / 4);
      feet = [blend([0.36 * long + 0.08, 0.3], [0.32 * long + 0.06, 0.02], falls), blend([-0.5 * long - 0.05, 0.12], [-0.18 * long, 0.12], falls)];
      hip = [0, 0.9];
      lean = mix(0.18, 0.08, falls) * (0.4 + long);
      hands = [blend([0.42, 1.5], [0.4, 1.25], falls), blend([-0.34, 1.05], [-0.42, 1.2], falls)];
      break;
    }
    case 'land': { const down = Math.sin(Math.PI * Math.min(1, since / 9)); if (speed > 0.6) strides(); hip = [hip[0], hip[1] - 0.24 * down]; lean += 0.25 * down; break; }
    case 'knee': { const up = soft((since - 28) / 20); hip = [-0.05, mix(0.42, 0.915, up)]; feet = [[0.24, 0], blend([-0.42, 0.04], [-0.1, 0], up)]; lean = mix(0.4, 0.03, up); hands = [blend([0.34, 0.05], [0.12, 0.72], up), blend([0.2, 0.45], [-0.04, 0.72], up)]; break; }
    case 'hurt': hip = [-0.15, 0.2]; feet = [[0.5, 0.02], [0.35, 0.02]]; lean = 0.2; hands = [[0.15, 0.02], [-0.35, 0.02]]; break;
    case 'roll': spin = (since / HEAVY.roll) * Math.PI * 2; hip = [-0.1, 0.3]; feet = [[0.24, 0.12], [0.2, 0.1]]; lean = 0.42; hands = [[0.32, 0.4], [0.3, 0.36]]; break;
    case 'low': { const crawl = still ? 0 : Math.sin(x * 5) * Math.min(1, speed); hip = [-0.12, 0.45]; lean = 0.44; feet = [[0.12 + 0.16 * crawl, 0], [-0.3 - 0.16 * crawl, 0]]; hands = [[0.5 + 0.1 * crawl, 0.3], [0.42 - 0.1 * crawl, 0.36]]; break; }
    case 'catch': case 'hang': {
      const sway = still ? 0 : 0.12 * Math.sin(time * 5) * Math.exp(-time * 1.6);
      hip = [-0.05 - sway, 0.78]; lean = 0.05 + sway; feet = [[-0.1 - sway * 2, 0], [-0.2 - sway * 2.4, 0.04]]; hands = [[0.38, 2.12], [0.34, 2.12]];
      break;
    }
    case 'pull': case 'lower': case 'out': case 'step': {
      // The hands stay on the edge until the body is over it.
      const top = act === 'lower' ? her.fromY : her.toY;
      const lip = act === 'lower' ? her.toX + face * 0.3 : her.toX - face * 0.35;
      const [handX, handY] = [(lip - x) * face + 0.05, top - her.y + 0.02];
      const over = soft(1 - handY / 1.2);
      hip = [mix(-0.1, 0.02, over), mix(0.74, 0.62, Math.sin(Math.PI * over))];
      lean = mix(0.12, 0.3, Math.sin(Math.PI * Math.min(1, over * 1.2)));
      feet = [[mix(-0.06, 0.24, over), Math.max(0, mix(0.1, 0.3, Math.sin(Math.PI * over)))], [mix(-0.2, -0.15, over), 0]];
      hands = handY > 0.35 ? [[handX, handY], [handX - 0.06, handY]] : [[0.2, 0.7], [0.1, 0.7]];
      break;
    }
    case 'swim': { const stroke = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * (speed > 0.4 ? 6 : 3)); const flat = Math.min(1, speed / 2); hip = [-0.1 - 0.35 * flat, 0.72 + 0.1 * flat]; lean = 0.12 + 0.35 * flat; feet = [[hip[0] - 0.1 - 0.5 * flat, 0.05 + 0.3 * flat + 0.14 * stroke], [hip[0] - 0.05 - 0.55 * flat, 0.2 + 0.25 * flat - 0.14 * stroke]]; hands = [[mix(0.75, 0.3, stroke), 1.2], [mix(0.7, 0.25, stroke), 1.12]]; break; }
  }
  const chest: Point = [hip[0] + lean, hip[1] + Math.sqrt(BONES.back ** 2 - Math.min(0.45, Math.abs(lean)) ** 2)];
  const head: Point = [chest[0] + 0.04 + lean * 0.25, chest[1] + BONES.neck];
  const shoulder: Point = [chest[0], chest[1] - 0.04];
  // A foot is never further than the leg is long.
  const reached = (from: Point, to: Point, most: number): Point => { const far = Math.hypot(to[0] - from[0], to[1] - from[1]); return far <= most ? to : blend(from, to, most / far); };
  const ends = feet.map(([footX, footY]) => reached(hip, [footX, footY + 0.08], BONES.thigh + BONES.shin)) as [Point, Point];
  const grips = hands.map((hand) => reached(shoulder, hand, BONES.arm + BONES.forearm)) as [Point, Point];
  return {
    hip, chest, head, spin,
    feet: ends, knees: [joint(hip, ends[0], BONES.thigh, BONES.shin, 1), joint(hip, ends[1], BONES.thigh, BONES.shin, 1)],
    hands: grips, elbows: [joint(shoulder, grips[0], BONES.arm, BONES.forearm, -1), joint(shoulder, grips[1], BONES.arm, BONES.forearm, -1)],
    wind: Math.min(1, speed / 5.2 + (act === 'air' ? 0.3 : 0)), sink,
  };
}
