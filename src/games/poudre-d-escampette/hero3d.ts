/** Who slides: bodies made of a few models each, moved by the ride. Everything looks towards -z, stands on y = 0, and is seen from behind most of the time. */
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import type { Renderer3D } from '../../gl3d/types';
import { clamp, DT, near } from './maths';
import { FALL, type HeroId, type Ride, type Rider, speedOf } from './rules';
import type { Slope } from './slope';

export const paint = (code: number): Color => [(code >> 16) / 255, ((code >> 8) & 255) / 255, (code & 255) / 255, 1];
const [INK, WHITE, STEEL, PINK] = [0x23243f, 0xfafcff, 0xc9d2de, 0xf79aa8].map(paint);

interface Outfit { coat: number; trim: number; legs: number; skin: number; belly: number; scarf: number; gear: number; stance: 'ski' | 'board' | 'sit'; size: number }
const OUTFITS: Readonly<Record<HeroId, Outfit>> = {
  noisette: { coat: 0xffb21f, trim: 0xff5a3c, legs: 0x2f58b8, skin: 0xa8703f, belly: 0xe9c08b, scarf: 0x17b8a6, gear: 0xff3f6e, stance: 'ski', size: 1 },
  nox: { coat: 0x2b2d5b, trim: 0x21e0c8, legs: 0x4b3a8f, skin: 0xf07a2b, belly: 0xfff1dc, scarf: 0xff4fa0, gear: 0x7a3cff, stance: 'board', size: 1.04 },
  louis: { coat: 0xe23b34, trim: 0xfff4dc, legs: 0x27486b, skin: 0x7a5236, belly: 0xc89a6b, scarf: 0xfff4dc, gear: 0xc07a3a, stance: 'sit', size: 1.18 },
  fondue: { coat: 0xb04fc4, trim: 0xffd23c, legs: 0x3f7d5c, skin: 0xf6c9a4, belly: 0xf6c9a4, scarf: 0xffd23c, gear: 0xff7a2e, stance: 'sit', size: 0.96 },
};

const LEG = [0.33, 0.35] as const;
const ARM = [0.27, 0.27] as const;
export const SCARF = 6;

/** What is seen of a skier, softened: never read by the rules. */
export interface Pose {
  crouch: number; lean: number; twist: number; arms: number; grab: number; breath: number; roll: number; turn: number; pitch: number; tilt: number;
  /** Of the scarf: places in the world. */
  tail: Float64Array;
  born: boolean;
  /** At the station, it looks at the player. */
  greet: boolean;
}
export const createPose = (): Pose => ({ crouch: 0.4, lean: 0, twist: 0, arms: 0, grab: 0, breath: 0, roll: 0, turn: 0, pitch: 0, tilt: 0, tail: new Float64Array(SCARF * 3), born: false, greet: false });

/** Once per step. */
export function stepPose(pose: Pose, { rider, slope, finish }: Ride): void {
  const speed = speedOf(rider);
  pose.breath += DT;
  const hit = rider.air ? 0.15 : 0;
  const bumps = clamp(-rider.vy * 0.02, 0, 0.2);
  pose.crouch = near(pose.crouch, clamp(0.25 + rider.tuck * 0.6 + Math.abs(rider.edge) * 0.32 + bumps - hit - (rider.push > 0.3 ? 0.35 : 0), 0, 1), rider.air ? 5 : 11);
  pose.lean = near(pose.lean, rider.air ? rider.edge * 0.2 : rider.edge * clamp(speed / 13, 0.25, 1) * 0.92, 12);
  pose.twist = near(pose.twist, clamp(rider.skid, -0.9, 0.9), 14);
  pose.arms = near(pose.arms, rider.air || rider.wobble > 0 || finish !== null || (pose.greet && Math.sin(pose.breath * 1.3) > 0.4) ? 1 : 0, 8);
  pose.grab = near(pose.grab, rider.grab, 10);
  pose.turn = near(pose.turn, pose.greet ? 2.75 + 0.25 * Math.sin(pose.breath * 0.9) : rider.back ? Math.PI : 0, 9);
  const [sin, cos] = [Math.sin(rider.heading), Math.cos(rider.heading)];
  if (rider.air) {
    pose.pitch = near(pose.pitch, clamp(rider.vy * 0.035, -0.35, 0.3), 5);
    pose.tilt = near(pose.tilt, 0, 5);
  } else {
    const h = (x: number, s: number) => slope.ground(rider.x + x, rider.s + s);
    pose.pitch = near(pose.pitch, Math.atan((h(sin * 0.7, cos * 0.7) - h(-sin * 0.7, -cos * 0.7)) / 1.4), 22);
    pose.tilt = near(pose.tilt, Math.atan((h(cos * 0.3, -sin * 0.3) - h(-cos * 0.3, sin * 0.3)) / 0.6), 18);
  }
  if (rider.fall > 0) pose.roll += (speed / 0.9) * DT;
  else pose.roll = 0;
  stepScarf(pose, rider);
}

/** A string of points that the wind and the weight pull: from the neck. */
function stepScarf({ tail, turn, crouch, lean, breath, born }: Pose, rider: Rider): void {
  const { heading } = rider;
  const reach = 0.17;
  // Behind the neck, also when it looks at the player.
  const behind = 0.42 * Math.cos(turn);
  // The neck of those who sit is lower.
  const high = (rider.hero === 'louis' ? 1.08 : rider.hero === 'fondue' ? 0.72 : 1.2) - crouch * 0.3;
  tail[0] = rider.x + Math.cos(heading) * lean * high * 0.8 - Math.sin(heading) * behind;
  tail[1] = rider.y + high * (1 - 0.35 * Math.abs(lean));
  tail[2] = -(rider.s - Math.cos(heading) * behind);
  for (let i = 1; i < SCARF; i++) {
    const [to, from] = [i * 3, i * 3 - 3];
    if (!born) for (let axis = 0; axis < 3; axis++) tail[to + axis] = tail[axis] + (axis === 2 ? i * reach : 0);
    const flap = Math.sin(breath * 17 - i * 1.1) * 0.8;
    tail[to] += flap * DT * 1.2;
    tail[to + 1] += (Math.cos(breath * 13 - i) * 1.5 + 0.8 - 1.6 / (1 + speedOf(rider) / 9)) * DT;
    const [dx, dy, dz] = [tail[to] - tail[from], tail[to + 1] - tail[from + 1], tail[to + 2] - tail[from + 2]];
    const pull = reach / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1);
    tail[to] = tail[from] + dx * pull;
    tail[to + 1] = tail[from + 1] + dy * pull;
    tail[to + 2] = tail[from + 2] + dz * pull;
  }
}
export const bornNow = (pose: Pose) => void (pose.born = true);

// The parts ---------------------------------------------------------------------------------------------------------

type Part = (r3: Renderer3D) => void;
interface Parts { body: Part; head: Part; thigh: Part; shin: Part; arm: Part; glove: Part; gear: Part; pole: Part }

/** A capsule that hangs from the origin. */
const limb = (length: number, from: number, to: number, color: Color, end?: Color): Part => (r3) => {
  r3.material('cloth');
  r3.sphere(0, 0, 0, from, color);
  r3.cylinder(0, -length / 2, 0, (from + to) / 2, length, color);
  r3.sphere(0, -length, 0, to, end ?? color);
};

function eyes(r3: Renderer3D, apart: number, y: number, z: number, size: number) {
  for (const side of [-1, 1]) {
    r3.sphere(side * apart, y, z, size, INK);
    r3.sphere(side * apart + size * 0.3, y + size * 0.4, z - size * 0.75, size * 0.3, WHITE);
  }
}

function headOf(hero: HeroId, o: Outfit): Part {
  const [skin, belly, trim, coat] = [o.skin, o.belly, o.trim, o.coat].map(paint);
  if (hero === 'nox') return (r3) => {
    r3.material('fur');
    r3.sphere(0, 0.2, 0, 0.27, skin);
    r3.push();
    r3.translate(0, 0.12, -0.26);
    r3.rotateX(-Math.PI / 2);
    r3.cone(0, 0.06, 0, 0.13, 0.3, belly);
    r3.pop();
    r3.sphere(0, 0.13, -0.42, 0.05, INK);
    // The hood, with its two pointed ears.
    r3.material('cloth');
    r3.sphere(0, 0.24, 0.05, 0.31, coat);
    r3.box(0, 0.02, 0.03, 0.5, 0.14, 0.46, coat, 0.07);
    for (const side of [-1, 1]) {
      r3.push();
      r3.translate(side * 0.2, 0.5, 0.03);
      r3.rotateZ(-side * 0.28);
      r3.cone(0, 0.06, 0, 0.12, 0.34, coat);
      r3.cone(0, 0.05, -0.035, 0.075, 0.24, trim);
      r3.pop();
    }
    r3.box(0, 0.38, 0.2, 0.07, 0.4, 0.3, trim, 0.03);
    r3.material('ceramic');
    r3.box(0, 0.25, -0.2, 0.46, 0.17, 0.16, trim, 0.075);
    r3.box(0, 0.25, -0.225, 0.4, 0.12, 0.15, paint(0xff4fa0), 0.06);
  };
  if (hero === 'louis') return (r3) => {
    r3.material('fur');
    r3.sphere(0, 0.22, 0, 0.32, skin);
    r3.sphere(0, 0.12, -0.24, 0.17, belly);
    for (const side of [-1, 1]) {
      r3.sphere(side * 0.25, 0.46, 0.02, 0.12, skin);
      r3.sphere(side * 0.25, 0.46, -0.05, 0.08, belly);
    }
    r3.material('ceramic');
    r3.sphere(0, 0.19, -0.4, 0.06, INK);
    eyes(r3, 0.12, 0.3, -0.27, 0.045);
    // A pilot cap that is far too small.
    r3.material('cloth');
    r3.sphere(0, 0.46, 0.05, 0.19, coat);
    r3.box(0, 0.42, 0.04, 0.4, 0.07, 0.4, trim, 0.03);
    r3.sphere(0, 0.68, 0.06, 0.08, trim);
  };
  if (hero === 'fondue') return (r3) => {
    r3.material('skin');
    r3.sphere(0, 0.2, 0, 0.25, skin);
    r3.sphere(0, 0.17, -0.25, 0.055, paint(0xf0a58a));
    r3.material('cloth');
    // A bun of white hair with a fondue fork through it, and the hat of the canteen.
    const hair = paint(0xeef0f6);
    r3.sphere(0, 0.25, 0.06, 0.27, hair);
    r3.sphere(0, 0.52, 0.12, 0.16, hair);
    r3.material('ceramic');
    for (const side of [-1, 1]) {
      r3.sphere(side * 0.11, 0.24, -0.22, 0.085, paint(0xffd23c));
      r3.sphere(side * 0.11, 0.24, -0.245, 0.07, paint(0x25304f));
      r3.sphere(side * 0.27, 0.12, 0, 0.045, paint(0xffd23c));
    }
    r3.push();
    r3.translate(0, 0.54, 0.12);
    r3.rotateZ(1);
    r3.material('steel');
    r3.cylinder(0, 0.05, 0, 0.018, 0.75, STEEL);
    r3.material('enamel');
    r3.cylinder(0, 0.38, 0, 0.035, 0.18, paint(0xff4f3c));
    r3.pop();
    r3.sphere(0, 0.1, -0.23, 0.05, paint(0xd8574f));
  };
  return (r3) => {
    r3.material('fur');
    r3.sphere(0, 0.2, 0, 0.29, skin);
    for (const side of [-1, 1]) {
      r3.sphere(side * 0.13, 0.1, -0.2, 0.13, belly);
      r3.sphere(side * 0.29, 0.3, 0.02, 0.09, skin);
      r3.sphere(side * 0.3, 0.3, -0.03, 0.055, PINK);
    }
    r3.material('ceramic');
    r3.sphere(0, 0.2, -0.31, 0.055, INK);
    r3.box(0, 0.02, -0.29, 0.1, 0.11, 0.03, WHITE, 0.012);
    eyes(r3, 0.12, 0.27, -0.24, 0.045);
    // The hat: a cuff, a cap in two colours, and a bobble that is much too large.
    r3.material('cloth');
    const [cap, cuff] = [paint(0x17b8a6), WHITE];
    r3.sphere(0, 0.36, 0.04, 0.3, cap);
    for (let i = 0; i < 3; i++) r3.cylinder(0, 0.44 + i * 0.075, 0.04, 0.297 - i * 0.05 - i * i * 0.012, 0.03, trim);
    r3.push();
    r3.translate(0, 0.33, 0.03);
    r3.rotateX(0.12);
    r3.cylinder(0, 0, 0, 0.325, 0.12, cuff);
    r3.pop();
    r3.material('fur');
    r3.sphere(0, 0.74, 0.07, 0.15, WHITE);
  };
}

function bodyOf(hero: HeroId, o: Outfit): Part {
  const [coat, trim, skin, belly, legs] = [o.coat, o.trim, o.skin, o.belly, o.legs].map(paint);
  // From the hips, at 0, to the neck, at 0.55.
  const belt = (r3: Renderer3D, y: number, tall: number, radius = 0.292) => {
    r3.push();
    r3.scale(1, 1, 0.82);
    r3.cylinder(0, y, 0, radius, tall, trim);
    r3.pop();
  };
  return (r3) => {
    r3.material('cloth');
    const round = hero === 'louis' ? 1.22 : hero === 'fondue' ? 1.08 : hero === 'nox' ? 0.88 : 1;
    r3.push();
    r3.scale(round, 1, round);
    r3.sphere(0, 0.06, 0.01, 0.27, legs);
    r3.box(0, 0.28, 0, 0.56, 0.5, 0.44, coat, 0.19);
    r3.sphere(0, 0.42, 0.01, 0.24, coat);
    belt(r3, 0.1, 0.08);
    r3.pop();
    if (hero === 'noisette') {
      belt(r3, 0.36, 0.07);
      // A rucksack, with a rolled mat and a piece of cheese for the way.
      r3.box(0, 0.33, 0.29, 0.4, 0.4, 0.2, paint(0x3b6fd8), 0.08);
      r3.box(0, 0.24, 0.39, 0.27, 0.18, 0.08, paint(0x2b55b4), 0.035);
      r3.push();
      r3.translate(0, 0.57, 0.3);
      r3.rotateZ(Math.PI / 2);
      r3.cylinder(0, 0, 0, 0.085, 0.46, paint(0xff5a3c));
      r3.cylinder(0, 0, 0, 0.09, 0.06, WHITE);
      r3.pop();
      r3.material('fur');
      r3.sphere(0, -0.02, 0.33, 0.13, skin);
      r3.sphere(0, 0, 0.46, 0.1, skin);
    } else if (hero === 'nox') {
      r3.box(0, 0.3, 0.17, 0.12, 0.44, 0.12, trim, 0.05);
      r3.push();
      r3.translate(0, 0.33, 0);
      r3.rotateZ(0.7);
      r3.box(0, 0, 0, 0.46, 0.07, 0.42, trim, 0.035);
      r3.pop();
      r3.material('fur');
      for (let i = 0; i < 4; i++) r3.sphere(0, 0.02 + i * i * 0.03, 0.3 + i * 0.16, [0.1, 0.15, 0.16, 0.1][i], i === 3 ? belly : skin);
    } else if (hero === 'louis') {
      belt(r3, 0.32, 0.1, 0.355);
      r3.box(0, 0.32, 0.27, 0.16, 0.16, 0.06, trim, 0.03);
      r3.material('fur');
      r3.sphere(0, 0.02, 0.33, 0.12, skin);
    } else {
      // An apron, and a handbag that never leaves her.
      r3.box(0, 0.28, -0.2, 0.4, 0.42, 0.1, WHITE, 0.05);
      r3.box(0, 0.16, 0.25, 0.28, 0.1, 0.06, WHITE, 0.03);
      r3.box(0.36, 0.05, 0.05, 0.12, 0.24, 0.32, paint(0xc23a5a), 0.05);
    }
  };
}

function gearOf(o: Outfit, hero: HeroId): Part {
  const gear = paint(o.gear);
  if (o.stance === 'ski') return (r3) => {
    // One ski, with its boot.
    r3.material('enamel');
    r3.box(0, 0.035, 0.02, 0.13, 0.035, 1.5, gear, 0.015);
    r3.box(0, 0.056, 0.3, 0.075, 0.012, 0.6, WHITE, 0);
    r3.push();
    r3.translate(0, 0.035, -0.72);
    r3.rotateX(0.5);
    r3.box(0, 0, -0.12, 0.125, 0.032, 0.26, WHITE, 0.014);
    r3.pop();
    r3.box(0, 0.075, 0.05, 0.15, 0.05, 0.42, INK, 0.02);
    r3.box(0, 0.16, 0.03, 0.19, 0.17, 0.36, paint(0xf4f7fb), 0.07);
    r3.box(0, 0.27, 0.07, 0.18, 0.16, 0.22, paint(o.trim), 0.06);
  };
  if (o.stance === 'board') return (r3) => {
    r3.material('enamel');
    r3.box(0, 0.04, 0, 0.3, 0.035, 1.16, gear, 0.015);
    r3.box(0, 0.06, 0, 0.09, 0.012, 1.1, paint(o.trim), 0);
    for (const end of [-1, 1]) {
      r3.push();
      r3.translate(0, 0.04, end * 0.57);
      r3.rotateX(-end * 0.42);
      r3.box(0, 0, end * 0.1, 0.285, 0.033, 0.24, paint(o.trim), 0.014);
      r3.pop();
      r3.push();
      r3.translate(0, 0, end * 0.27);
      r3.rotateY(Math.PI / 2);
      r3.box(0, 0.09, 0, 0.17, 0.05, 0.36, INK, 0.02);
      r3.box(0, 0.17, 0, 0.18, 0.17, 0.34, paint(0xf4f7fb), 0.07);
      r3.pop();
    }
  };
  if (hero === 'louis') return (r3) => {
    r3.material('varnish');
    for (const side of [-1, 1]) {
      r3.box(side * 0.29, 0.05, 0, 0.07, 0.06, 1.24, gear, 0.02);
      r3.push();
      r3.translate(side * 0.29, 0.06, -0.62);
      r3.rotateX(0.75);
      r3.box(0, 0, -0.16, 0.07, 0.06, 0.36, gear, 0.02);
      r3.pop();
      for (const z of [-0.36, 0.36]) r3.box(side * 0.27, 0.16, z, 0.06, 0.2, 0.06, gear, 0.02);
    }
    for (let i = 0; i < 4; i++) r3.box(-0.24 + i * 0.16, 0.27, 0.04, 0.13, 0.04, 1.1, i % 2 ? paint(0xd9924c) : gear, 0.015);
    r3.box(0, 0.31, 0.12, 0.6, 0.06, 0.6, paint(0x2e9d6a), 0.03);
    r3.box(0, 0.3, -0.74, 0.62, 0.06, 0.06, paint(o.coat), 0.02);
  };
  return (r3) => {
    // The tray: a plate with a rim, and what is left of the lunch.
    r3.material('enamel');
    r3.cylinder(0, 0.05, 0, 0.62, 0.05, gear);
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      r3.push();
      r3.rotateY(angle);
      r3.translate(0, 0.1, 0.61);
      r3.rotateX(-0.35);
      r3.box(0, 0, 0, 0.35, 0.1, 0.045, gear, 0.02);
      r3.pop();
    }
    r3.cylinder(0, 0.08, 0, 0.52, 0.02, paint(0xffa45e));
    r3.material('ceramic');
    r3.cylinder(-0.36, 0.13, -0.3, 0.07, 0.12, WHITE);
    r3.sphere(0.4, 0.13, -0.24, 0.07, paint(0xe2453c));
  };
}

const partsOf = new Map<HeroId, Parts>();
function partsFor(hero: HeroId): Parts {
  const known = partsOf.get(hero);
  if (known) return known;
  const o = OUTFITS[hero];
  const [legs, coat, trim] = [o.legs, o.coat, o.trim].map(paint);
  const parts: Parts = {
    body: bodyOf(hero, o), head: headOf(hero, o), gear: gearOf(o, hero),
    thigh: limb(LEG[0], 0.145, 0.115, legs), shin: limb(LEG[1], 0.115, 0.1, legs),
    arm: limb(ARM[0], 0.115, 0.09, coat),
    glove(r3) {
      limb(ARM[1] * 0.7, 0.09, 0.09, coat)(r3);
      r3.material('cloth');
      r3.sphere(0, -ARM[1], 0, 0.115, trim);
      r3.cylinder(0, -ARM[1] * 0.72, 0, 0.1, 0.06, WHITE);
    },
    pole(r3) {
      r3.material('steel');
      r3.cylinder(0, -0.42, 0, 0.018, 1, STEEL);
      r3.material('enamel');
      r3.cylinder(0, 0.02, 0, 0.032, 0.16, INK);
      r3.cylinder(0, -0.84, 0, 0.07, 0.02, trim);
    },
  };
  partsOf.set(hero, parts);
  return parts;
}

/** Points the -y of the group from one place to another. */
function aim(r3: Renderer3D, x: number, y: number, z: number, tx: number, ty: number, tz: number) {
  const [dx, dy, dz] = [tx - x, ty - y, tz - z];
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  r3.translate(x, y, z);
  r3.rotateY(Math.atan2(-dx, -dz));
  r3.rotateX(Math.acos(clamp(-dy / length, -1, 1)));
}

/** Two bones from a joint to an end: the middle bends towards `bx, by, bz`. */
function reach(r3: Renderer3D, names: readonly [string, string], parts: readonly [Part, Part], bones: readonly [number, number],
  x: number, y: number, z: number, ex: number, ey: number, ez: number, bx: number, by: number, bz: number) {
  let [dx, dy, dz] = [ex - x, ey - y, ez - z];
  const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
  const length = clamp(far, 0.05, bones[0] + bones[1] - 0.002);
  dx /= far;
  dy /= far;
  dz /= far;
  const along = (bones[0] ** 2 - bones[1] ** 2 + length ** 2) / (2 * length);
  const off = Math.sqrt(Math.max(0, bones[0] ** 2 - along ** 2));
  const dot = bx * dx + by * dy + bz * dz;
  let [ox, oy, oz] = [bx - dot * dx, by - dot * dy, bz - dot * dz];
  const size = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1;
  ox *= off / size;
  oy *= off / size;
  oz *= off / size;
  const [mx, my, mz] = [x + dx * along + ox, y + dy * along + oy, z + dz * along + oz];
  r3.push();
  aim(r3, x, y, z, mx, my, mz);
  r3.still(names[0], bake, parts[0]);
  r3.pop();
  r3.push();
  aim(r3, mx, my, mz, x + dx * length, y + dy * length, z + dz * length);
  r3.still(names[1], bake, parts[1]);
  r3.pop();
}

/** The names of the models of each hero, made once. */
const named = new Map<HeroId, Record<keyof Parts, string>>();
const namesOf = (hero: HeroId) => {
  let names = named.get(hero);
  if (!names) named.set(hero, (names = Object.fromEntries(Object.keys(partsFor(hero)).map((part) => [part, `${hero} ${part}`])) as Record<keyof Parts, string>));
  return names;
};
const legNames = new Map<HeroId, readonly [string, string]>();
const armNames = new Map<HeroId, readonly [string, string]>();
const legParts = new Map<HeroId, readonly [Part, Part]>();
const armParts = new Map<HeroId, readonly [Part, Part]>();
const kept = <T>(map: Map<HeroId, T>, hero: HeroId, make: () => T): T => {
  let value = map.get(hero);
  if (value === undefined) map.set(hero, (value = make()));
  return value;
};

/** The figure in its own space: feet at 0, towards -z. */
export function drawFigure(r3: Renderer3D, hero: HeroId, pose: Pose): void {
  const parts = partsFor(hero);
  const names = namesOf(hero);
  const { stance } = OUTFITS[hero];
  const { crouch, arms, grab, breath, lean } = pose;
  const limbs = kept(legNames, hero, () => [names.thigh, names.shin] as const);
  const legs = kept(legParts, hero, () => [parts.thigh, parts.shin] as const);
  const armsOf = kept(armNames, hero, () => [names.arm, names.glove] as const);
  const armed = kept(armParts, hero, () => [parts.arm, parts.glove] as const);
  const sway = Math.sin(breath * 2.1) * 0.01;

  let [hip, hipZ, bow, side] = [0.8 - crouch * 0.3 - grab * 0.12, crouch * 0.13, 0.22 + crouch * 0.62 + grab * 0.3, 0];
  if (stance === 'ski') {
    for (const foot of [-1, 1]) {
      // The inside ski goes ahead, the outside leg is longer.
      const ahead = -foot * lean * 0.16;
      const out = foot * (0.17 + arms * 0.05);
      const up = Math.max(0, foot * lean) * 0.09 + grab * 0.1;
      r3.push();
      r3.translate(out, up, ahead);
      r3.rotateZ(foot * 0.02);
      r3.rotateX(grab * 0.35);
      if (grab > 0.02) r3.rotateY(foot * grab * 0.45);
      r3.still(names.gear, bake, parts.gear);
      r3.pop();
      reach(r3, limbs, legs, LEG, foot * 0.13, hip, hipZ, out, up + 0.27, ahead + 0.08, foot * 0.25, 0.1, -1);
    }
  } else if (stance === 'board') {
    r3.push();
    r3.translate(0, grab * 0.12, 0);
    r3.still(names.gear, bake, parts.gear);
    r3.pop();
    side = 1.05;
    bow = 0.14 + crouch * 0.42;
    hipZ = 0;
    for (const foot of [-1, 1]) reach(r3, limbs, legs, LEG, 0, hip - 0.02, foot * 0.13, 0, 0.22 + grab * 0.12, foot * 0.27, -1, 0.1, foot * 0.5);
  } else {
    r3.still(names.gear, bake, parts.gear);
    const bear = hero === 'louis';
    hip = bear ? 0.44 : 0.24;
    hipZ = bear ? 0.2 : 0.12;
    bow = bear ? -0.16 + crouch * 0.6 : 0.1 + crouch * 0.4 - arms * 0.2;
    for (const foot of [-1, 1]) {
      const kick = arms * 0.18 + Math.max(0, foot * lean) * 0.1;
      if (bear) reach(r3, limbs, legs, LEG, foot * 0.17, hip, hipZ - 0.05, foot * 0.24, 0.36 + kick, -0.55, foot * 0.4, 1, 0);
      else reach(r3, limbs, legs, LEG, foot * 0.14, hip, hipZ, foot * 0.16, 0.22 + kick, -0.46, foot * 0.8, 0.7, 0);
    }
  }

  r3.push();
  r3.translate(0, hip + sway, hipZ);
  if (side) r3.rotateY(-side);
  // The trunk stays upright while the skis lean.
  r3.rotateZ(lean * 0.42);
  r3.rotateX(-bow);
  r3.still(names.body, bake, parts.body);
  for (const hand of [-1, 1]) {
    const [sx, sy, sz] = [hand * 0.27, 0.43, 0];
    let [hx, hy, hz] = [hand * (0.5 - crouch * 0.28), 0.12 + crouch * 0.12, -0.32 - crouch * 0.12];
    if (stance === 'sit') [hx, hy, hz] = hero === 'louis' ? [hand * 0.28, 0.12, -0.42] : [hand * 0.5, 0.05, -0.08];
    if (stance === 'board') [hx, hy, hz] = [hand * 0.55, 0.16, -0.12];
    // The hand inside the bend goes down to the snow, the other one rises.
    const low = lean * hand;
    hy += -low * 0.16 + arms * (0.36 + 0.1 * Math.sin(breath * 9 + hand)) * (1 - grab);
    hx += hand * (Math.abs(low) * 0.12 + arms * 0.14 * (1 - grab));
    hz += arms * 0.2;
    if (hand > 0 && grab > 0) {
      hx += (0.3 - hx) * grab;
      hy += (-0.28 - hy) * grab;
      hz += (-0.1 - hz) * grab;
    }
    reach(r3, armsOf, armed, ARM, sx, sy, sz, hx, hy, hz, hand * 0.8, -0.5, 0.5);
    if (stance === 'ski') {
      r3.push();
      const dx = hx - sx;
      const dy = hy - sy;
      const dz = hz - sz;
      const fit = Math.min(1, (ARM[0] + ARM[1]) / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1));
      r3.translate(sx + dx * fit, sy + dy * fit, sz + dz * fit);
      // The poles trail behind, level with the slope when it is a tuck.
      r3.rotateX(bow + 0.55 + crouch * 0.55 - arms * 0.3);
      r3.rotateZ(hand * (0.22 + arms * 0.5));
      r3.still(names.pole, bake, parts.pole);
      r3.pop();
    }
  }
  r3.translate(0, 0.56, -0.02);
  r3.rotateX(bow * 0.82);
  r3.rotateZ(-lean * 0.2);
  if (side) r3.rotateY(side * 0.8);
  r3.still(names.head, bake, parts.head);
  r3.pop();
}

const [BALL, BALL_DARK] = [paint(0xf4f9ff), paint(0xd4e4f6)];
export const drawBall: Part = (r3) => {
  r3.material('felt');
  r3.sphere(0, 0, 0, 1, BALL);
  for (let i = 0; i < 9; i++) {
    const [a, b] = [i * 2.4, Math.acos(1 - (2 * (i + 0.5)) / 9)];
    r3.sphere(Math.sin(b) * Math.cos(a) * 0.72, Math.cos(b) * 0.72, Math.sin(b) * Math.sin(a) * 0.72, 0.36, i % 2 ? BALL : BALL_DARK);
  }
};

/** The skier of a ride, in the world, or the ball of snow of a fall. */
export function drawRider(r3: Renderer3D, { hero, x, s, y, heading, fall, spin, flip, wobble }: Rider, pose: Pose, slope: Slope): void {
  const { size, stance, scarf } = OUTFITS[hero];
  if (r3.level === 'low' || r3.level === 'plain') r3.shadow(x, slope.ground(x, s) + 0.03, -s, 1, 1.4);
  r3.push();
  if (fall > 0) {
    // It grows, rolls with an arm and a ski out, then opens.
    const ball = 0.45 + 0.5 * Math.min(1, fall * 2.2) + (fall > FALL - 0.12 ? (fall - FALL + 0.12) * 2 : 0);
    r3.translate(x, y + ball * 0.86, -s);
    r3.rotateY(-heading);
    r3.rotateX(-pose.roll);
    r3.push();
    r3.scale(ball);
    r3.still('ball', bake, drawBall);
    r3.pop();
    const names = namesOf(hero);
    const parts = partsFor(hero);
    r3.push();
    r3.translate(0, ball * 0.78, 0.1);
    r3.still(names.head, bake, parts.head);
    r3.pop();
    for (const side of [-1, 1]) {
      r3.push();
      r3.rotateZ(side * 1.35);
      r3.rotateX(side * 0.6);
      r3.translate(0, -ball * 0.82, 0);
      r3.still(names.glove, bake, parts.glove);
      r3.pop();
      r3.push();
      r3.rotateX(Math.PI + side * 0.5);
      r3.translate(side * 0.2, ball * 0.9, 0);
      if (stance === 'ski' || side > 0) r3.still(names.gear, bake, parts.gear);
      r3.pop();
    }
    r3.pop();
    return;
  }
  r3.translate(x, y + 0.02, -s);
  r3.rotateY(-heading - pose.twist * 0.25);
  r3.rotateX(pose.pitch);
  r3.rotateZ(pose.tilt * 0.8);
  // Somersaults turn around the hips.
  if (flip !== 0 || spin !== 0) {
    r3.translate(0, 0.75, 0);
    r3.rotateY(-spin);
    r3.rotateX(-flip);
    r3.translate(0, -0.75, 0);
  }
  r3.rotateZ(-pose.lean + (wobble > 0 ? Math.sin(pose.breath * 22) * wobble * 0.4 : 0));
  r3.rotateY(pose.turn);
  r3.scale(size);
  drawFigure(r3, hero, pose);
  r3.pop();

  // The scarf: short rolls, one after the other.
  const { tail } = pose;
  const cloth = scarves[hero] ??= paint(scarf);
  r3.push();
  r3.material('cloth');
  for (let i = 1; i < SCARF; i++) {
    const at = i * 3;
    r3.push();
    aim(r3, tail[at - 3], tail[at - 2], tail[at - 1], tail[at], tail[at + 1], tail[at + 2]);
    r3.cylinder(0, -0.085, 0, 0.075 - i * 0.004, 0.2, i % 2 ? cloth : WHITE);
    r3.pop();
  }
  r3.pop();
}
const scarves: Partial<Record<HeroId, Color>> = {};
