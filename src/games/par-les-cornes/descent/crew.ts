/**
 * The five riders, as recipes on one rig. A recipe says how thick each part is, what colours go where, what is sewn on, which board goes under,
 * and how the signature figure holds its limbs. It asks for no model file and no picture.
 */
import { JOINTS, PARENT, type Rig, PIVOT, type PreparedPoses } from './rig';
import { MODEL_FLOATS } from '../../../gl3d/renderer';
import type { RiderId } from '../riders';
import type { Material } from '../../../gl3d/materials';
import { mix, sewn, stuffOf, Tailor, type Tint, type Vec } from './tailor';

/** A point of the cloth: its place on the rig at rest, `side` -1 left 1 right, `back` true behind. */
interface Spot { readonly x: number; readonly y: number; readonly z: number; readonly side: number; readonly back: boolean }
type Cloth = number | ((p: Spot) => number);
interface Thick { chest?: number; belly?: number; hips?: number; arm?: number; forearm?: number; hand?: number; thigh?: number; shin?: number; boot?: number; head?: number; neck?: number; quilt?: number }
/** Turns of the limbs in the signature, from the rig at rest: [joint, x, y, z] in radians. Left is the side of the joints 6 to 12, right 14 to 20. */
type Hold = readonly (readonly [joint: number, x: number, y: number, z: number])[];
export interface Recipe {
  readonly size: number;
  readonly thick: Thick;
  readonly skin: number; readonly hair: number; readonly helmet: Cloth; readonly lens: readonly [number, number]; readonly strap: number; readonly frame: number;
  readonly jacket: Cloth; readonly sleeve: Cloth; readonly trousers: Cloth; readonly glove: Cloth; readonly boot: Cloth; readonly trim: number;
  readonly deck: Tint; readonly sole: Tint; readonly plank?: { long?: number; wide?: number; waist?: number; rise?: number; tail?: number };
  /** What the clothes are made of: cloth when nothing is said. */
  readonly fabric?: Material;
  /** A long tail on joints 3 and 4: drape() in play.ts. */
  readonly scarf?: boolean;
  readonly sew: (t: Tailor, fine: boolean) => void;
  readonly hold: Hold;
  /** How the whole body leans in the signature: forward, turned, to the side. */
  readonly lean?: Vec;
  /** What turns in the signature, in turns for the whole flight: flip, spin, roll; then the board alone. */
  readonly turns: readonly [flip: number, spin: number, roll: number, board?: number];
  /** How the free joints hang: joint, its parent, its pivot, how much it swings. */
  readonly loose?: readonly (readonly [joint: number, parent: number, pivot: Vec, swing: number, rest: number])[];
  /** Two colours of its light and of its track in the snow. */
  readonly glow: readonly [number, number];
}

const TAU = Math.PI * 2, { sin, cos, abs, max, min, floor, round } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
const bands = (v: number, ...colors: readonly number[]) => colors[((floor(v) % colors.length) + colors.length) % colors.length];
const HEAD = 1.47;

/* ---------- what several riders share ---------- */
const pompom = (t: Tailor, x: number, y: number, z: number, r: number, c: number, fine: boolean) => t.blob(x, y, z, r, r * .92, r, (u, v) => (round(u * 16) + round(v * 9)) % 2 ? c : mix(c, 0xffffff, .32), fine ? 12 : 8);
/** A lock of hair or a feather: from a root, towards a tip, flat. */
const leaf = (t: Tailor, root: Vec, tip: Vec, wide: number, bend: number, color: Tint, steps = 5) => t.net(steps, 2, (u, v) => {
  const w = wide * sin(Math.PI * (.12 + .88 * u)) * (v - .5) * 2, [dx, dy, dz] = [tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]], d = Math.hypot(dx, dz) || 1;
  return [root[0] + dx * u - dz / d * w, root[1] + dy * u + bend * sin(Math.PI * u) - abs(v - .5) * wide * .5, root[2] + dz * u + dx / d * w];
}, color, true);

export const CREW: Readonly<Record<RiderId, Recipe>> = {
  sacha: {
    size: 1, thick: { head: 1.16, hand: 1.25, boot: 1.12, thigh: 1.22, shin: 1.3, forearm: 1.15, chest: 1.08, belly: 1.14 },
    skin: 0xa9694c, hair: 0x2b1c2c, helmet: (p) => (abs(p.x) < .028 ? 0xffc53d : 0x5b1f5e), lens: [0xff7a3c, 0xffd25a], strap: 0xffc53d, frame: 0x2a1738,
    jacket: (p) => (p.y > 1.28 + .35 * p.x ? 0xe62e62 : p.y > 1.2 + .35 * p.x ? 0xffc53d : 0x6c2a86), sleeve: (p) => (p.y > 1.2 ? 0xe62e62 : 0x6c2a86),
    trousers: (p) => (abs(p.x) > .2 && p.y < .96 ? 0xffc53d : 0x322a5e), glove: 0xffc53d, boot: 0xe62e62, trim: 0xffc53d,
    deck: (u, v) => (abs(v - .5 - .32 * sin(u * 9)) < .13 ? 0xffc53d : u > .5 ? 0xe62e62 : 0x6c2a86), sole: 0xffc53d, scarf: true,
    sew(t, fine) {
      // The long scarf: a ring around the neck, then a tail on its two own joints.
      t.on(1).put(0, 1.452, -.004).turned([[.085, -.035], [.118, -.02], [.124, .012], [.1, .04], [.07, .05]], (u, _v) => bands(u * 12, 0xffc53d, 0xffe08a), fine ? 16 : 10);
      t.on((_, __, z) => [3, 4, clamp((z - .26) / .2)]).put().net(fine ? 16 : 8, 2, (u, v) => [-.075 - .05 * u + (v - .5) * .035, 1.462 + .03 * sin(u * 7) - .05 * u + (v - .5) * .165, .08 + .95 * u], (u) => bands(u * 9, 0xffc53d, 0xe62e62), true);
    },
    hold: [[9, 0, 0, -2.5], [17, 0, 0, 2.5], [10, -.5, 0, 0], [18, -.5, 0, 0], [6, .7, 0, .1], [14, .7, 0, -.1], [7, -1.2, 0, 0], [15, -1.2, 0, 0]],
    turns: [2, 2, 0], glow: [0xffc53d, 0xff4f7d],
  },

  tonnerre: {
    size: 1.04, thick: { head: 1.12, hand: 1.3, boot: 1.25, thigh: 1.2, shin: 1.25, chest: 1.32, belly: 1.52, hips: 1.4, arm: 1.42, forearm: 1.4, neck: 1.1 },
    skin: 0xe0a583, hair: 0xd9dfe8, helmet: (p) => (p.y > 1.74 ? 0x0f5a43 : 0x0b4132), lens: [0xffb648, 0xffe3a0], strap: 0x8a5a2b, frame: 0xd9a441,
    jacket: (p) => (!p.back && abs(abs(p.x) - .07) < .016 && (p.y * 14 % 1 + 1) % 1 < .5 ? 0xffd678 : p.y < 1.13 ? 0x0b4132 : 0x12694e), sleeve: (p) => (p.y < .955 ? 0xd9a441 : 0x12694e), trousers: 0x24324a, glove: 0xc8342c, boot: 0x3a2a22, trim: 0xd9a441,
    deck: (u, v) => (abs(v - .5) < .13 ? 0xe9edf2 : (u * 15 % 1) < .22 ? 0x8a5a2b : 0xc8342c), sole: 0x8f9bab, plank: { long: 1.12, wide: 1.06 },
    sew(t, fine) {
      // A driver's cap over the helmet, its badge, the braid, the red scarf, the skirt of the long coat and the whistle.
      const sides = fine ? 20 : 12;
      t.on(2).of('satin').put(0, 1.795, .005, -.05).turned([[.146, -.05], [.15, .0], [.176, .05], [.158, .078], [.06, .086], [0, .087]], (_u, v) => (v < .22 ? 0x0a2f25 : v < .3 ? 0xd9a441 : 0x12694e), sides);
      t.of('enamel').put(0, 1.752, -.125, .28).net(10, 3, (u, v) => [(u - .5) * .27, -.02 * v, -v * .1 * sin(Math.PI * (.14 + .72 * u))], 0x14181f, true);
      t.of('brass').put(0, 1.812, -.146, .05).blob(0, 0, 0, .03, .03, .012, 0xffd678, 8);
      t.of('cloth').put().tube([[.03, 1.6, .1], [.07, 1.5, .16], [.1, 1.36, .17], [.11, 1.2, .18], [.1, 1.08, .17]], (u) => (.036 - .016 * u) * (1 + .28 * abs(sin(u * 22))), 0xd9dfe8, 8, fine ? 7 : 4);
      t.on(1).put(0, 1.452, 0).turned([[.1, -.04], [.142, -.02], [.146, .02], [.11, .05]], 0xc8342c, sides);
      t.on((_, y) => [0, 5, clamp((.98 - y) / .4)]).put().net(sides, fine ? 6 : 3, (u, v) => { const a = .55 + u * (TAU - 1.1) - Math.PI / 2, r = .19 + .15 * v + .018 * sin(a * 7) * v; return [cos(a) * r * 1.02, 1.05 - .5 * v, sin(a) * r * .9]; }, (u, v) => (v > .9 ? 0xd9a441 : u < .04 || u > .96 ? 0xd9a441 : 0x12694e), true);
      t.on(1).of('brass').put(.12, 1.3, -.165, 0, 0, 1.3).tube([[0, 0, 0], [.05, 0, 0], [.1, .004, 0]], .014, 0xffd678, 7, 2);
    },
    hold: [[9, 3, 0, 0], [17, 3, 0, 0], [6, -.1, 0, 0], [14, -.1, 0, 0], [7, .05, 0, 0], [15, .05, 0, 0], [2, -.35, 0, 0]],
    lean: [-1.42, 0, 0], turns: [0, 0, 3], loose: [[5, 0, [0, 1.02, .06], .5, .1]], glow: [0xffd678, 0xffffff],
  },

  plume: {
    fabric: 'satin', size: .87, thick: { head: 1.28, hand: 1.15, boot: 1.25, thigh: .98, shin: 1.02, chest: 1.02, belly: .98, arm: 1.08, forearm: 1.1 },
    skin: 0xf0c4a4, hair: 0x19b9c4, helmet: (p) => (p.z > .02 ? 0x1f7fd6 : 0x19c6c9), lens: [0xff4fb0, 0xffd0ee], strap: 0xffc53d, frame: 0xffffff,
    jacket: (p) => { const k = ((p.y * 11 + (floor(p.x * 13) % 2) * .5) % 1 + 1) % 1; return k < .3 ? 0x7ff0e4 : 0x19c6c9; }, sleeve: 0x19c6c9, trousers: (p) => bands(p.y * 11, 0xff4fb0, 0x3b1d6e), glove: 0xff4fb0, boot: 0xffc53d, trim: 0xffc53d,
    deck: (u, v) => { const k = abs(v - .5) * 1.3 + u * 7; return bands(k * 1.15, 0x19c6c9, 0xff4fb0, 0xffc53d, 0x1f7fd6); }, sole: 0xff4fb0, plank: { long: .88, wide: .96, tail: .5 },
    sew(t, fine) {
      // A crest on the helmet, a beak for a visor, two wings from the arms to the hips, a tail.
      const tones = [0xff4fb0, 0xffc53d, 0x19c6c9, 0x1f7fd6, 0xff4fb0];
      for (let i = 0; i < 5; i++) t.on(2).put(), leaf(t, [0, 1.83 - i * .018, -.05 + i * .045], [(i % 2 ? .02 : -.02), 2.17 - i * .075, .12 + i * .085], .05, .05, (u) => mix(tones[i], 0xffffff, u > .82 ? .6 : 0), fine ? 7 : 4);
      t.on(2).put(0, 1.765, -.128, .45).net(8, 3, (u, v) => [(u - .5) * .13 * (1 - v * .86), .012 * sin(Math.PI * u) * (1 - v), -v * .13], 0xffc53d, true);
      for (const s of [-1, 1]) {
        // From the shoulder along the arm, feathers that hang; on a joint of their own that opens in the air.
        const joint = s < 0 ? 12 : 20;
        t.on((x) => [1, joint, clamp((abs(x) - .12) / .08)]).put().net(fine ? 14 : 8, fine ? 7 : 4, (u, v) => {
          const tip = .1 * (.5 + .5 * cos(u * 7 * TAU)) * v, y = 1.4 - .09 * u - v * (.64 - .34 * u - tip * .6);
          return [s * (.13 + .55 * u), y, .07 + .05 * v - .03 * u];
        }, (_u, v) => (v < .3 ? 0x19c6c9 : v < .58 ? 0x1f7fd6 : v < .82 ? 0xff4fb0 : 0xffc53d), true);
      }
      for (let i = -2; i <= 2; i++) t.on((_, __, z) => [0, 3, clamp((z - .1) / .15)]).put(), leaf(t, [i * .03, 1.0, .1], [i * .1, .78 + abs(i) * .03, .48], .045, .05, tones[i + 2], fine ? 6 : 4);
    },
    hold: [[9, 0, 0, -1.62], [17, 0, 0, 1.62], [10, 0, 0, .05], [18, 0, 0, -.05], [6, -.35, 0, 0], [14, -.35, 0, 0], [7, -.5, 0, 0], [15, -.5, 0, 0], [2, -.45, 0, 0]],
    lean: [-1.05, 0, 0], turns: [0, 0, 1], loose: [[12, 1, [-.13, 1.4, .06], .3, 0], [20, 1, [.13, 1.4, .06], .3, 0], [3, 0, [0, 1, .1], .45, 0]], glow: [0x38f0e4, 0xff6ec4],
  },

  tuba: {
    size: 1.03, thick: { head: 1.16, hand: 1.45, boot: 1.35, thigh: 1.3, shin: 1.2, chest: 1.1, belly: 1.2, arm: 1.2, forearm: 1.3 },
    skin: 0xd99a72, hair: 0x6b2a12, helmet: (p) => bands(Math.atan2(p.x, p.z) * 8 / TAU + .5, 0xff3d8f, 0x8be03a), lens: [0xffe14a, 0xff3d8f], strap: 0xffffff, frame: 0xffffff,
    jacket: (p) => (p.y < 1.16 ? 0xffffff : bands((p.x + .5) * 15, 0xff3d8f, 0x8be03a)), sleeve: (p) => bands(p.y * 13, 0xff3d8f, 0x8be03a), trousers: (p) => (p.side < 0 ? 0x8be03a : 0xff3d8f), glove: 0xffffff, boot: (p) => (p.side < 0 ? 0xff3d8f : 0x8be03a), trim: 0xffd24a,
    deck: (u, v) => bands(u * 14 + (v > .5 ? 1 : 0), 0xff3d8f, 0xffffff, 0x8be03a), sole: 0xffd24a, plank: { long: .9, rise: 1.9, tail: .8 },
    sew(t, fine) {
      // The great horn that goes around the body, its bell over the head; a tall hat with two tails on the helmet; a big bow tie.
      t.of('brass');
      const brass: Tint = (_, v) => mix(0xb9781a, 0xffe08a, .5 + .5 * cos((v - .3) * TAU)), sides = fine ? 12 : 8;
      t.on(1).put().tube([[.05, 1.12, -.2], [-.24, 1.08, -.1], [-.3, 1.14, .14], [0, 1.24, .28], [.3, 1.4, .18], [.33, 1.62, .07], [.27, 1.86, .05]], (u) => .024 + .05 * u ** 2.2, brass, sides, fine ? 6 : 4);
      t.put(.262, 1.84, .045, -1.0, 0, .22).turned([[.07, 0], [.084, .07], [.12, .14], [.2, .19], [.255, .205]], (u, _v) => mix(0xb9781a, 0xffe08a, .4 + .6 * abs(cos(u * Math.PI))), fine ? 22 : 12);
      t.turned([[.252, .206], [.19, .18], [.1, .11], [.0, .04]], (_u, v) => mix(0xff3d8f, 0x5a0f35, v), fine ? 22 : 12);
      t.of('satin');
      for (const s of [-1, 1]) {
        t.on(2).put().tube([[s * .05, 1.83, .02], [s * .15, 2.0, .03], [s * .27, 2.02, .06], [s * .34, 1.9, .08]], (u) => .075 * (1 - u) + .018, (u) => bands(u * 6, s < 0 ? 0xff3d8f : 0x8be03a, 0xffffff), sides, fine ? 5 : 3);
        pompom(t, s * .345, 1.87, .08, .045, 0xffd24a, fine);
        t.on(1).put(s * .065, 1.425, -.135, 0, 0, s * .1).net(4, 2, (u, v) => [s * (u - .5) * .12, (v - .5) * (.03 + .1 * (s < 0 ? u : u)), -.012], 0xffd24a, true);
      }
    },
    hold: [[9, 0, 0, -1.9], [17, 0, 0, 1.9], [10, 0, 0, -.2], [18, 0, 0, .2], [6, .2, 0, -1.05], [14, .2, 0, 1.05], [7, -.15, 0, 0], [15, -.15, 0, 0]],
    turns: [0, 0, 3], glow: [0xff5fa5, 0xa6ff4f],
  },

  banquise: {
    size: 1.16, thick: { head: 1.06, hand: 1.5, boot: 1.5, thigh: 1.72, shin: 1.9, chest: 1.72, belly: 2.05, hips: 1.95, arm: 2.05, forearm: 2, neck: 1.5, quilt: .022 },
    skin: 0xe9b596, hair: 0xffffff, helmet: 0xff6b57, lens: [0x2a66ff, 0x9fd4ff], strap: 0xffffff, frame: 0xffffff,
    jacket: (p) => mix(0x3f8fe0, 0xbfe8ff, (.5 + .5 * cos(p.y * 62)) ** .7), sleeve: (p) => mix(0x3f8fe0, 0xbfe8ff, (.5 + .5 * cos(p.y * 62)) ** .7), trousers: (p) => mix(0x173f8a, 0x2f6fc4, .5 + .5 * cos(p.y * 55)), glove: 0xff6b57, boot: 0xff6b57, trim: 0xffffff,
    deck: (u, v) => { const k = (floor(u * 9 + (floor(v * 4) % 2) * .5) + floor(v * 4)) % 3; return k ? 0xe4f6ff : 0x9fdcff; }, sole: 0xff6b57, plank: { long: 1.06, wide: 1.4, waist: .6 },
    sew(t, fine) {
      // A knitted hat with a great pompom, a collar of fur, a knitted scarf, patches on the knees.
      const sides = fine ? 22 : 12;
      t.on(2).put(0, 1.69, .012).turned([[.145, .02], [.152, .055], [.146, .1], [.12, .16], [.06, .2], [0, .21]], (u, v) => (v < .2 ? (round(u * 22) % 2 ? 0xffffff : 0xffe4dc) : (floor(u * 11) + floor(v * 7)) % 2 ? 0xff6b57 : 0xff8f7d), sides);
      pompom(t, 0, 1.95, .02, .092, 0xffffff, fine);
      t.on(1).put(0, 1.47, .01).net(sides, fine ? 8 : 5, (u, v) => { const a = -u * TAU, b = v * TAU, r = .062 * (1 + .22 * sin(a * 9) * sin(b * 3 + a * 4)); return [cos(a) * (.2 + cos(b) * r), sin(b) * r * .9, sin(a) * (.17 + cos(b) * r)]; }, (u, v) => ((round(u * 22) + round(v * 8)) % 2 ? 0xffffff : 0xdcefff));
      t.on(1).put().net(fine ? 10 : 6, 2, (u, v) => [.15 + (v - .5) * .11, 1.43 - .5 * u, -.235 - .035 * sin(u * 3.1)], (u) => bands(u * 8, 0xff6b57, 0xffffff), true);
    },
    hold: [[9, .9, 0, -.5], [17, .9, 0, .5], [10, 1.3, 0, .6], [18, 1.3, 0, -.6], [6, 1.75, 0, .2], [14, 1.75, 0, -.2], [7, -2.1, 0, 0], [15, -2.1, 0, 0], [1, .6, 0, 0], [2, .35, 0, 0]],
    turns: [3, 0, 0], glow: [0x9fe4ff, 0xff8f7d],
  },

};

/* ---------- the cutting table ---------- */
const paint = (c: Cloth, p: Spot) => (typeof c === 'number' ? c : c(p));
const axisOf = (joint: number, y: number): [number, number] => {
  // The middle of a limb at this height: from its joint to the next one.
  const next = [-1, -1, -1, -1, -1, -1, 7, 8, -1, 10, 11, -1, -1, -1, 15, 16, -1, 18, 19, -1, -1, -1][joint];
  const [ax, ay, az] = [PIVOT[joint * 3], PIVOT[joint * 3 + 1], PIVOT[joint * 3 + 2]];
  if (next < 0) return [ax, az];
  const [bx, by, bz] = [PIVOT[next * 3], PIVOT[next * 3 + 1], PIVOT[next * 3 + 2]], t = clamp((ay - y) / (ay - by));
  return [ax + (bx - ax) * t, az + (bz - az) * t];
};
const [CLOTH, SKIN, HAIR, SHELL, GLASS, RUBBER] = (['cloth', 'skin', 'matte', 'enamel', 'ceramic', 'satin'] as const).map(stuffOf);
const halfFloat = (v: number) => { const e = (v >> 10) & 31, m = v & 1023; return (v & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024); };

/** The rig in the clothes of a recipe, prepared in batches. */
export function* dress({ model, poses }: Rig, recipe: Recipe, craft: 'board' | 'skis', fine: boolean): Generator<undefined, Rig> {
  const source = model.vertices, vertices = source.slice(), bytes = new Uint8Array(vertices.buffer), shorts = new Uint16Array(vertices.buffer), signed = new Int8Array(vertices.buffer);
  const count = vertices.length / MODEL_FLOATS, { thick: k } = recipe, drop = new Uint8Array(count);
  const wide = (joint: number, y: number): number => {
    const arm = k.arm ?? 1, forearm = k.forearm ?? arm, thigh = k.thigh ?? 1, shin = k.shin ?? thigh, chest = k.chest ?? 1, belly = k.belly ?? chest, hips = k.hips ?? belly;
    if (joint === 0) return hips + (belly - hips) * clamp((y - .95) / .14);
    if (joint === 1) return y > 1.4 ? chest + ((k.neck ?? 1) - chest) * clamp((y - 1.4) / .07) : belly + (chest - belly) * clamp((y - 1.1) / .2);
    if (joint === 6 || joint === 14) return thigh + (hips - thigh) * clamp((y - .82) / .16) * .6;
    if (joint === 7 || joint === 15) return shin;
    if (joint === 9 || joint === 17) return arm;
    return joint === 10 || joint === 18 ? forearm : 1;
  };
  const fabric = recipe.fabric ? stuffOf(recipe.fabric) : CLOTH;
  for (let i = 0; i < count; i++) {
    if (i % 256 === 0) yield;
    const v = i * MODEL_FLOATS, b = v * 4, h = v * 2, [x, y, z] = [vertices[v], vertices[v + 1], vertices[v + 2]];
    const joint = Math.round(halfFloat(shorts[h + 18])), other = Math.round(halfFloat(shorts[h + 16])), share = halfFloat(shorts[h + 17]);
    const [r0, g0, b0] = [bytes[b + 20], bytes[b + 21], bytes[b + 22]], top = max(r0, g0, b0), low = min(r0, g0, b0), teal = g0 > r0 + 40, gold = r0 > 170 && b0 < 150 && g0 > 110, red = r0 > g0 * 1.9 && r0 > 90;
    const p: Spot = { x, y, z, side: Math.sign(x), back: z > .02 };
    let color: number | null = null, stuff = fabric, [nx, ny, nz] = [x, y, z];
    if (joint === 2) {
      // The head: skin, hair, helmet, goggles.
      const size = k.head ?? 1, skin = r0 > 110 && r0 - b0 > 42 && r0 - b0 < 125 && g0 > 60 && g0 < 130, front = z < -.075 && y > 1.6 && y < 1.735;
      stuff = SHELL;
      if (teal) color = recipe.strap;
      else if (front && !skin && (red || (b0 > 90 && b0 > g0) || gold)) stuff = GLASS, color = mix(recipe.lens[0], recipe.lens[1], clamp((y - 1.62) / .09 + x * 2.4));
      else if (front && !skin && y < 1.725) color = recipe.frame;
      else if (skin) stuff = SKIN, color = mix(recipe.skin, 0, clamp(.05 - (top - 157) / 420, 0, .25));
      else if (gold && y < 1.5) color = recipe.trim;
      else if (y > 1.685) color = paint(recipe.helmet, p);
      else stuff = HAIR, color = recipe.hair;
      [nx, ny, nz] = [x * size, HEAD + (y - HEAD) * size, z * size];
    } else if (joint === 3 || joint === 4) drop[i] = 1;
    else if (joint === 5) {
      // The old board goes; its bindings stay.
      stuff = RUBBER;
      if (y < .074 || abs(x) > .46) drop[i] = 1;
      else color = teal || gold ? recipe.trim : 0x232838;
    } else if (joint === 13 || joint === 21) drop[i] = 1;
    else if (joint === 12 || joint === 20) stuff = SHELL, color = y < .06 || teal ? recipe.trim : 0x232838;
    else if (joint === 8 || joint === 16) {
      stuff = RUBBER;
      const s = k.boot ?? 1, [cx, cz] = [PIVOT[joint * 3], 0];
      color = teal || gold ? recipe.trim : y < .085 ? 0x1d2130 : paint(recipe.boot, p);
      [nx, ny, nz] = [cx + (x - cx) * s, .05 + (y - .05) * (1 + (s - 1) * .5), cz + (z - cz) * (1 + (s - 1) * .7)];
    } else if (joint === 11 || joint === 19) {
      const s = k.hand ?? 1, j = joint * 3;
      color = paint(recipe.glove, p);
      [nx, ny, nz] = [PIVOT[j] + (x - PIVOT[j]) * s, PIVOT[j + 1] + (y - PIVOT[j + 1]) * s, PIVOT[j + 2] + (z - PIVOT[j + 2]) * s];
    } else {
      const arm = joint === 9 || joint === 10 || joint === 17 || joint === 18, leg = joint === 6 || joint === 7 || joint === 14 || joint === 15;
      const neck = joint === 1 && y > 1.452;
      color = neck && r0 > 130 && g0 > 70 && b0 > 50 ? recipe.skin : arm ? paint(recipe.sleeve, p) : leg ? paint(recipe.trousers, p) : joint === 0 && y < 1.02 ? paint(recipe.trousers, p) : paint(recipe.jacket, p);
      const a = wide(joint, y), c = share > .02 ? wide(other, y) : a, w = a + (c - a) * share;
      const [ax, az] = arm || leg ? axisOf(joint, y) : [0, 0];
      const quilt = (k.quilt ?? 0) * (arm || leg ? .7 : 1) * cos(y * (leg ? 55 : 62));
      const d = Math.hypot(x - ax, z - az) || 1;
      nx = ax + (x - ax) * (w + quilt / d); nz = az + (z - az) * (w + quilt / d);
      // Broad shoulders push the arms out.
      if (arm) nx += Math.sign(x) * .1 * ((k.chest ?? 1) - 1);
      ny = y;
    }
    // Under the folds and towards the ground the cloth is darker; the rest of the modelling comes from the light.
    if (color !== null) {
      const fold = clamp((signed[b + 13] / 127 + .55) * .9, 0, 1), dark = 1 - .2 * (1 - fold), lift = top < 75 ? 1 : 1 + .06 * ((top - low) / 255);
      bytes[b + 20] = min(255, (color >> 16) * dark * lift); bytes[b + 21] = min(255, ((color >> 8) & 255) * dark * lift); bytes[b + 22] = min(255, (color & 255) * dark * lift);
    }
    vertices[v] = nx; vertices[v + 1] = ny; vertices[v + 2] = nz; shorts[h + 12] = stuff;
  }
  const kept: number[] = [];
  for (let i = 0; i < model.indices.length; i += 3) {
    if (i % 3072 === 0) yield;
    const [a, b, c] = [model.indices[i], model.indices[i + 1], model.indices[i + 2]];
    if (!(drop[a] || drop[b] || drop[c])) kept.push(a, b, c);
  }
  yield;
  const t = new Tailor(4096), plank = recipe.plank ?? {}, rise = plank.rise ?? 1;
  const curve = (tail: number) => (s: number) => { const u = s < 0 ? -s * tail : s; return .145 * rise * max(0, (u - .72) / .28) ** 1.7; };
  t.of('ceramic');
  if (craft === 'board') {
    // Along x; the nose is on the side that leads.
    const waist = .02 * (plank.waist ?? 1), w = .146 * (plank.wide ?? 1);
    t.on(5).put(0, .043, 0).plank(1.6 * (plank.long ?? 1), (s) => (w - waist * (1 - s * s)) * (1 - max(0, (abs(s) - .78) / .22) ** 2.4 * .82), curve(plank.tail ?? 1), recipe.deck, recipe.sole);
  } else for (const [joint, x] of [[13, -.157], [21, .157]] as const) {
    const w = .052 * (plank.wide ?? 1);
    t.on(joint).put(x, .038, -.03, 0, Math.PI / 2, 0).plank(1.74 * (plank.long ?? 1), (s) => (w - .007 * (1 - s * s)) * (1 - max(0, (s - .8) / .2) ** 2 * .78 - max(0, (-s - .93) / .07) * .2), curve(plank.tail ?? .35), recipe.deck, recipe.sole, .013);
  }
  t.put().of('cloth'); recipe.sew(t, fine);
  const out = sewn({ vertices, indices: Uint32Array.from(kept) }, t.model());
  return { poses, model: { ...out, joints: new Float32Array(JOINTS * 12) } };
}

/**
 * A dressed rider for the distance: points of the same joint that share a small cube become one. The cube grows until the triangles are few enough,
 * clothes, hat and horn included. From twelve metres away the shape is the same.
 */
export function* thin({ poses, model }: Rig, middle: (rig: Rig) => void): Generator<undefined, Rig> {
  const { vertices, indices } = model, shorts = new Uint16Array(vertices.buffer, vertices.byteOffset), count = vertices.length / MODEL_FLOATS, to = new Uint32Array(count);
  let madeMiddle = false;
  for (let cell = .016; ; cell *= 1.14) {
    yield; // the one who waits for it can rest
    const cubes = new Map<number, number>(), kept: number[] = [];
    for (let i = 0; i < count; i++) {
      if (i && i % 256 === 0) yield;
      const v = i * MODEL_FLOATS, key = ((shorts[v * 2 + 18] * 1024 + round(vertices[v] / cell) + 512) * 1024 + round(vertices[v + 1] / cell) + 512) * 1024 + round(vertices[v + 2] / cell) + 512, first = cubes.get(key);
      if (first === undefined) cubes.set(key, i);
      to[i] = first ?? i;
    }
    const seen = new Set<number>();
    for (let i = 0; i < indices.length; i += 3) {
      if (i % 1536 === 0) yield;
      const [a, b, c] = [to[indices[i]], to[indices[i + 1]], to[indices[i + 2]]];
      if (a === b || b === c || a === c) continue;
      const low = min(a, b, c), key = a === low ? (a * count + b) * count + c : b === low ? (b * count + c) * count + a : (c * count + a) * count + b;
      if (!seen.has(key)) seen.add(key), kept.push(a, b, c);
    }
    const far = kept.length <= 1200 * 3;
    if (!far && (madeMiddle || kept.length > 2700 * 3)) continue;
    // Only the points that are used, one after the other.
    const used = [...new Set(kept)], place = new Map(used.map((old, i) => [old, i])), out = new Float32Array(used.length * MODEL_FLOATS);
    used.forEach((old, i) => out.set(vertices.subarray(old * MODEL_FLOATS, (old + 1) * MODEL_FLOATS), i * MODEL_FLOATS));
    const rig = { poses, model: { vertices: out, indices: Uint32Array.from(kept, (old) => place.get(old)!), joints: new Float32Array(JOINTS * 12) } };
    if (!madeMiddle) { middle(rig); madeMiddle = true; }
    if (far) return rig;
    yield;
  }
}

/* ---------- the signature ---------- */
const quat = (x: number, y: number, z: number): number[] => {
  const [a, b, c] = [x / 2, y / 2, z / 2], [sx, cx, sy, cy, sz, cz] = [sin(a), cos(a), sin(b), cos(b), sin(c), cos(c)];
  return [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz];
};
const times = (a: ArrayLike<number>, b: ArrayLike<number>): number[] => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** The carve to the left is never used in the air: its place takes the signature, the limbs of `hold` on a body that stands. */
export const SIGNED = 1;
export function signed(poses: PreparedPoses, hold: Hold): PreparedPoses {
  const quats = poses.quats.slice(), roots = poses.roots.slice(), [from, to] = [0, SIGNED];
  quats.copyWithin(to * JOINTS * 4, from * JOINTS * 4, (from + 1) * JOINTS * 4);
  roots.copyWithin(to * JOINTS * 3, from * JOINTS * 3, (from + 1) * JOINTS * 3);
  for (let j = 0; j < JOINTS; j++) if (PARENT[j] >= 0) quats.set([0, 0, 0, 1], (to * JOINTS + j) * 4);
  for (const [j, x, y, z] of hold) {
    const at = (to * JOINTS + j) * 4, turn = quat(x, y, z);
    quats.set(PARENT[j] < 0 ? times(quats.subarray(at, at + 4), turn) : turn, at);
  }
  return { quats, roots };
}
