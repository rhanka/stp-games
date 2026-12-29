import { bake } from '../../gl3d/bake';
import { latheFaces } from '../../gl3d/faces';
import { soup } from '../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import type { Color } from '../../gl/types';
import { CHAINS, drawPilot, drawWheel, LOOKS, WHEELS } from './karts3d';
import { hex, paint, Solid } from './solid';
import type { KartId, PilotId } from './state';

export type MachineId = KartId | 'essorage' | 'flambee';
export const MACHINES = {
  frelon: { fr: 'Bras-en-l’Air', en: 'Hands Up', pilot: 'croc', nose: 1.36, width: 0.52, height: 0.48 },
  bulldog: { fr: 'Haltère', en: 'Deadlift', pilot: 'bison', nose: 1.30, width: 0.74, height: 0.53 },
  comete: { fr: 'Second souffle', en: 'Second Wind', pilot: 'moka', nose: 1.54, width: 0.64, height: 0.49 },
  lame: { fr: 'Essuie-vent', en: 'Wind Wiper', pilot: 'suie', nose: 1.64, width: 0.66, height: 0.45 },
  essorage: { fr: 'Essorage', en: 'Spin Cycle', pilot: 'nox', nose: 1.32, width: 0.72, height: 0.50 },
  flambee: { fr: 'Flambée', en: 'Flambé', pilot: 'remi', nose: 1.52, width: 0.61, height: 0.47 },
} as const satisfies Record<MachineId, { fr: string; en: string; pilot: PilotId; nose: number; width: number; height: number }>;
export const MACHINE_IDS = Object.keys(MACHINES) as MachineId[];

export const ACTIONS = ['rest', 'speed', 'slide 1', 'slide 2', 'slide 3', 'boost', 'jump', 'landing', 'hit', 'podium'] as const;
export type Action = typeof ACTIONS[number];
export interface MachinePose {
  action: Action;
  /** Seconds since the pose began, with a separate rolling clock for wheels and vibration. */
  age: number;
  clock: number;
  side?: -1 | 1;
  speed?: number;
}

const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const black = hex(0x151821);
const iron = hex(0x393f4a);
const steel = hex(0x8794a6);
const zinc = hex(0xc3c6c3);
const chalk = hex(0xf3e9ce);
const stages = [hex(0x88defc), hex(0xf4ae43), hex(0xe284ff)];
const matte = paint(0x212734);
const alloy = paint(0x646f80, 'steel');
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** A stroke with explicit stops, including the settling pose. */
function stroke(time: number, ...keys: readonly (readonly [number, number])[]): number {
  for (let i = 1; i < keys.length; i++) {
    const [end, value] = keys[i];
    if (time <= end) {
      const [start, before] = keys[i - 1];
      return mix(before, value, smooth((time - start) / (end - start)));
    }
  }
  return keys[keys.length - 1][1];
}

type Motion = MachinePose & { stage: number; steer: number; speed: number; calm: boolean };

function chassis(id: MachineId, pilot: PilotId, r: Renderer3D) {
  const { nose, width: w, height: h } = MACHINES[id];
  const { body, trim, tail } = LOOKS[pilot];
  const enamel = paint(body, 'enamel');
  const stripe = paint(trim, 'enamel');
  const solid = new Solid();
  const noseRing = (z: number, x: number, y: number, floor: number): Vec3[] =>
    [[-x, floor, z], [x, floor, z], [x * 0.95, y * 0.72, z], [x * 0.58, y, z], [-x * 0.58, y, z], [-x * 0.95, y * 0.72, z]];
  solid.loft(enamel, [noseRing(-nose + 0.03, w * 0.7, 0.22, 0.14), noseRing(-1.0, w * 0.96, h * 0.76, 0.16), noseRing(-0.38, w, h, 0.17)]);
  solid.loft(stripe, [noseRing(-nose, w, 0.14, 0.10), noseRing(-nose + 0.38, w * 0.9, 0.16, 0.11)]);
  solid.loft(stripe, [noseRing(-nose + 0.10, 0.06, 0.244, 0.21), noseRing(-1, 0.09, h * 0.78, h * 0.65), noseRing(-0.38, 0.135, h + 0.012, h * 0.8)]);
  solid.box(matte, [-0.43, 0.13, -1.08], [0.43, 0.23, 1.19]);
  solid.loft(enamel, [noseRing(0.37, w * 0.84, 0.60, 0.23), noseRing(0.82, w * 0.80, 0.64, 0.22), noseRing(1.17, w * 0.71, 0.49, 0.22)]);
  solid.loft(matte, [noseRing(0.20, 0.27, 0.95, 0.32), noseRing(0.35, 0.235, 0.89, 0.30)]);
  for (const side of SIDES) {
    const x = side * 0.57;
    solid.loft(enamel, [-0.63, -0.14, 0.54].map((z, i): Vec3[] => {
      const reach = [0.095, 0.14, 0.075][i];
      return [[x - reach, 0.19, z], [x + reach, 0.19, z], [x + reach, 0.31, z], [x - reach * 0.75, 0.37, z]];
    }));
    solid.box(alloy, [x - 0.09, 0.205, 0.49], [x + 0.09, 0.25, 0.59]);
    const lamp = side * w * 0.55;
    solid.box(paint(0xcce0ed, 'matte', 0.9), [lamp - 0.08, 0.25, -1.07], [lamp + 0.08, 0.283, -0.97]);
  }
  solid.box(alloy, [-0.83, 0.24, -0.92], [0.83, 0.30, -0.79]);
  solid.box(alloy, [-0.87, 0.29, 0.74], [0.87, 0.37, 0.87]);
  solid.box(matte, [-0.65, 0.22, 1.12], [0.65, 0.37, 1.26]);
  solid.box(paint(tail, 'matte', 1.8), [-0.59, 0.278, 1.25], [0.59, 0.335, 1.28]);
  for (const x of [-0.24, 0.24]) {
    solid.box(alloy, [x - 0.09, 0.38, 0.99], [x + 0.09, 0.51, 1.30]);
    solid.box(matte, [x - 0.065, 0.40, 1.295], [x + 0.065, 0.49, 1.315]);
  }
  solid.draw(r);
  drawPilot(r, pilot, 'all');
}

function box(r: Renderer3D, x: number, y: number, z: number, w: number, h: number, d: number, c: Color) {
  r.box(x, y, z, w, h, d, c, 0);
}

/** A hinged or telescoping link, with its ends given in chassis coordinates. */
function link(r: Renderer3D, a: Vec3, b: Vec3, w: number, d: number, c: Color) {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  r.push();
  r.translate(...a);
  r.rotateZ(-Math.atan2(x, y));
  r.rotateX(Math.atan2(z, Math.hypot(x, y)));
  const length = Math.hypot(x, y, z) + 0.032;
  box(r, 0, (length - 0.032) / 2, 0, w, length, d, c);
  r.pop();
}

function clampPlate(r: Renderer3D, pilot: PilotId, x: number, y: number, z: number, trim: Color) {
  r.push();
  r.translate(x, y, z);
  box(r, 0, 0, 0, 0.21, 0.11, 0.04, iron);
  const index = Object.keys(LOOKS).indexOf(pilot);
  for (const i of SIDES) {
    r.push();
    r.translate(i * 0.065, 0, 0.025);
    r.rotateZ([0.32, i * 0.62, 0, 0, -0.42, 0, 0.2][index]);
    box(r, 0, 0, 0, index === 2 ? 0.09 : 0.036, 0.078 + (index >= 5 ? i * 0.022 : 0), 0.028, trim);
    r.pop();
  }
  r.pop();
}

type Part = (r: Renderer3D, p: Motion, body: Color, trim: Color, pilot: PilotId) => void;

const hands: Part = (r, p, body, trim, pilot) => {
  const { action, age, clock, stage, steer, speed, calm } = p;
  box(r, 0, 0.63, 0.94, 0.78, 0.32, 0.50, body);
  for (const side of SIDES) {
    const t = Math.max(0, age - (side > 0 ? 0.055 : 0));
    const fall = action === 'hit' ? stroke(t, [0, 0], [0.2, 1], [0.32, 0.90], [0.70, 0])
      : action === 'landing' ? stroke(t, [0, -0.12], [0.15, 0.77], [0.32, -0.21], [0.50, 0]) : 0;
    const lift = action === 'jump' ? 0.20 * smooth(t / 0.18) : 0;
    const whip = action === 'boost' ? stroke(t, [0, speed], [0.17, 1], [0.4, 0.82], [0.7, speed]) : speed * 0.35;
    const wave = action === 'podium' ? Math.sin(t * (side > 0 ? 11 : 8)) * Math.sin(Math.PI * smooth(t / 1.7)) * 0.25 : 0;
    r.material('steel');
    r.cylinder(side * 0.41, 0.75, 0.93, 0.19, 0.20, steel);
    r.cylinder(side * 0.41, 0.86, 0.93, 0.153, 0.045, iron);
    r.material('cloth');
    let last: Vec3 = [side * 0.41, 0.87, 0.93];
    const links = r.level === 'low' || r.level === 'plain' ? 3 : 5;
    for (let i = 1; i <= links; i++) {
      const u = i / links;
      const flop = calm ? 0 : Math.sin(clock * 32 - u * 5 + side) * (stage === 3 ? 0.029 : action === 'boost' ? 0.043 : 0);
      const reach = side * (0.41 + 0.40 * u - fall * u * 0.55 - lift * u) +
        steer * u * (side === Math.sign(steer) ? 0.08 : 0.39) + wave * u * (side === 1 ? 0.35 : 1) + flop * u;
      const next: Vec3 = [
        Math.min(0.89, Math.max(-0.89, reach)),
        0.87 + (0.84 - whip * 0.30 + lift - fall * 0.71) * u + Math.sin(u * Math.PI * 2) * 0.046 + wave * u,
        0.93 + whip * u * 0.85 - fall * u * 0.14,
      ];
      link(r, last, next, (pilot === 'bison' ? 0.205 : 0.164) - fall * 0.065, 0.148, i % 2 ? trim : body);
      last = next;
    }
    r.push();
    r.translate(...last);
    r.rotateX(whip * 0.93);
    r.rotateZ(-side * 0.28 + fall * side);
    r.material('cloth');
    box(r, 0, 0.054, 0, 0.182, 0.13, 0.082, chalk);
    const closed = stage === 1 || fall > 0.45;
    box(r, -side * 0.107, 0.074, 0, 0.064, 0.078, 0.076, chalk);
    for (let finger = 0; finger < (links === 3 ? 2 : 4); finger++) {
      const low = links === 3;
      const x = (finger - (low ? 0.5 : 1.5)) * (low ? 0.088 : 0.047);
      box(r, x, closed ? 0.129 : 0.158, closed ? 0.041 : 0, low ? 0.07 : 0.035, closed ? 0.054 : 0.106 - Math.abs(x) * 0.31, 0.065, chalk);
    }
    r.pop();
  }
};

const deadlift: Part = (r, p, body, trim, pilot) => {
  const { action, age, clock, stage, steer, speed } = p;
  const heave = action === 'boost' ? stroke(age, [0, 0], [0.08, -0.045], [0.32, 0.28], [0.48, 0.17], [0.71, 0.19])
    : action === 'jump' ? 0.27 * smooth(age / 0.22)
    : action === 'landing' ? stroke(age, [0, 0.17], [0.10, -0.15], [0.24, 0.105], [0.45, 0])
    : action === 'hit' ? stroke(age, [0, 0], [0.17, -0.07], [0.31, 0.057], [0.49, 0])
    : action === 'podium' ? stroke(age, [0, 0], [0.36, 0.29], [0.70, 0], [0.98, 0.12], [1.13, -0.09], [1.32, 0])
    : 0.037 * speed;
  const tilt = stage ? steer * (0.055 + stage * 0.042)
    : action === 'hit' ? stroke(age, [0, 0], [0.09, 0.20], [0.19, -0.17], [0.32, 0.07], [0.49, 0])
    : action === 'boost' && !p.calm ? Math.sin(clock * 32) * 0.024 * Math.sin(Math.PI * smooth(age / 0.57)) : 0;
  const y = 1.16 + heave;
  for (const side of SIDES) {
    const x = side * 0.56;
    box(r, x, 0.63, 1.1, 0.15, 0.25, 0.25, body);
    link(r, [x, 0.61, 1.07], [x * Math.cos(tilt), y + x * Math.sin(tilt), 1.19], 0.081, 0.088, zinc);
  }
  r.push();
  r.translate(0, y, 1.19);
  r.rotateZ(tilt);
  r.material('steel');
  box(r, 0, 0, 0, 1.98, 0.086, 0.10, zinc);
  for (const side of SIDES) {
    r.push();
    r.rotateZ(Math.PI / 2);
    r.cylinder(0, side * 0.865, 0, 0.274, 0.26, iron);
    r.cylinder(0, side * 0.730, 0, 0.203, 0.045, body);
    r.cylinder(0, side * 0.989, 0, 0.129, 0.056, trim);
    r.pop();
  }
  clampPlate(r, pilot, 0.49, 0, 0.062, trim);
  r.pop();
};

const bellows: Part = (r, p, body, trim, pilot) => {
  const { action, age, stage, speed } = p;
  for (const side of SIDES) {
    const t = Math.max(0, age - (side > 0 ? 0.105 : 0));
    const breath = stage ? (stage - 0.25) * 0.103 * smooth(age / 0.17)
      : action === 'boost' ? stroke(age, [0, 0], [0.14, -0.28], [0.24, -0.25], [0.54, 0.02], [0.67, 0])
      : action === 'jump' ? 0.24 * smooth(age / 0.19)
      : action === 'landing' ? stroke(t, [0, 0.14], [0.115, -0.26], [0.32, 0.06], [0.51, 0])
      : action === 'hit' ? stroke(t, [0, 0], [0.11, -0.23], [0.26, 0.15], [0.45, 0])
      : action === 'podium' ? Math.sin(age * 8) * side * 0.29 * Math.sin(Math.PI * smooth(age / 1.7)) : 0.09 * speed;
    const high = (0.69 + breath) / 4;
    const skew = action === 'hit' ? breath * side * 0.11 : 0;
    r.material('enamel');
    box(r, side * 0.755, 0.58, 0.48, 0.51, 0.26, 0.56, body);
    for (let i = 0; i < 4; i++) {
      const x = (j: number) => side * (j % 2 ? 0.535 : 0.975) + skew * j / 4;
      const y = 0.68 + high * i;
      r.material(i % 2 ? 'rubber' : 'steel');
      link(r, [x(i), y, 0.48], [x(i + 1), y + high, 0.48], 0.082, 0.50, i % 2 ? iron : zinc);
    }
    r.material('enamel');
    const y = 0.73 + high * 4;
    box(r, side * 0.76 + skew, y, 0.48, 0.54, 0.09, 0.58, body);
    if (side === 1) clampPlate(r, pilot, side * 0.76 + skew, y, 0.785, trim);
  }
};

const wiper: Part = (r, p, body, trim, pilot) => {
  const { action, age, stage, steer, speed } = p;
  const park = mix(0.37, 0.29, speed);
  const angle = stage ? mix(park, steer > 0 ? 0.35 + stage * 0.03 : 0.37 - stage * 0.19, smooth(age / 0.18))
    : action === 'boost' ? stroke(age, [0, park], [0.12, -0.29], [0.29, 0.70], [0.48, park])
    : action === 'jump' ? mix(park, -0.13, smooth(age / 0.17))
    : action === 'landing' ? stroke(age, [0, -0.13], [0.085, 0.74], [0.20, 0.18], [0.34, park])
    : action === 'hit' ? stroke(age, [0, park], [0.09, -0.36], [0.29, -0.36], [0.35, 0.23], [0.41, -0.25], [0.48, 0.31], [0.61, park])
    : action === 'podium' ? park - Math.sin(age * 20) * 0.49 * Math.sin(Math.PI * smooth(age / 1.14)) : park;
  box(r, 0.28, 0.58, 1.01, 0.52, 0.23, 0.49, body);
  clampPlate(r, pilot, 0.28, 0.56, 1.272, trim);
  r.push();
  r.translate(0.29, 0.72, 1.17);
  r.rotateZ(-Math.max(-0.62, Math.min(0.445, angle)));
  r.material('steel');
  box(r, 0, 0.275, 0, 0.11, 0.66, 0.083, steel);
  box(r, 0, -0.052, 0.014, 0.19, 0.18, 0.12, iron);
  r.translate(0.03, 0.50, 0.032);
  r.rotateZ(-0.16);
  box(r, 0, 0.29, 0.032, 0.197, 0.72, 0.08, zinc);
  r.material('rubber');
  box(r, 0.068, 0.30, 0.061, 0.113, 0.76, 0.089, black);
  box(r, -0.027, 0.54, 0.078, 0.067, 0.18, 0.011, trim);
  r.pop();
};

function ring(r: Renderer3D, radius: number, band: number, depth: number, c: Color, count = 12) {
  for (let i = 0; i < count; i++) {
    r.push();
    r.rotateZ(TAU * (i + 0.5) / count);
    box(r, 0, radius, 0, 2 * Math.tan(Math.PI / count) * (radius + band / 2), band, depth, c);
    r.pop();
  }
}

const washer: Part = (r, p, body, trim, pilot) => {
  const { action, age, clock, stage, speed, calm } = p;
  const slam = action === 'landing' ? stroke(age, [0, 0], [0.14, 1.2], [0.34, 1.0], [0.58, 0])
    : action === 'hit' ? stroke(age, [0, 0], [0.13, 1.62], [0.25, 0.1], [0.42, 1.44], [0.73, 0])
    : action === 'podium' ? 1.27 * smooth((age - 0.38) / 0.55) : 0;
  const shake = calm ? 0 : action === 'boost' ? Math.sin(clock * 47) * 0.064 * Math.sin(Math.PI * smooth(age / 0.90)) : 0;
  const hop = action === 'jump' ? 0.14 * smooth(age / 0.21) : 0;
  r.push();
  r.translate(shake, 0.88 + hop, 1.11);
  r.rotateZ(shake * 0.71);
  r.material('steel');
  box(r, 0, 0.06, -0.38, 1.06, 0.99, 0.60, steel);
  box(r, 0, 0.524, -0.34, 1.13, 0.18, 0.69, body);
  box(r, 0, -0.467, -0.34, 1.09, 0.13, 0.68, iron);
  clampPlate(r, pilot, -0.32, 0.527, 0.015, trim);
  box(r, 0.31, 0.53, 0.02, 0.13, 0.058, 0.034, iron);
  r.push();
  r.rotateX(Math.PI / 2);
  r.cylinder(0, 0, 0, 0.439, 0.19, iron);
  r.cylinder(0, 0.104, 0, 0.363, 0.026, black);
  r.pop();
  r.push();
  r.translate(0, 0, 0.13);
  const phase = calm || action === 'jump' ? 0.59 : action === 'boost' ? age * TAU * (2.1 + age * 2.0) : action === 'podium' ? Math.min(age, 0.74) * (5 - 2 * Math.min(age, 0.74)) : clock * (2.3 + speed * 6);
  r.rotateZ(phase);
  r.material('cloth');
  for (let i = 0; i < 3; i++) {
    r.rotateZ(TAU / 3);
    const out = stage ? 0.16 + stage * 0.026 : action === 'jump' ? 0.095 : 0.15;
    box(r, 0, out, 0.025, 0.24, 0.12, 0.10, [chalk, trim, body][i]);
    if (stage && i < stage) box(r, 0.14, 0.30 + stage * 0.022, 0.082, 0.085, 0.075, 0.085, stages[stage - 1]);
  }
  r.pop();
  r.push();
  r.translate(-0.39, 0, 0.14);
  r.rotateY(-slam);
  r.translate(0.39, 0, 0);
  r.material('steel');
  ring(r, 0.399, 0.103, 0.106, zinc, r.level === 'low' ? 8 : 12);
  box(r, 0.420, 0.012, 0.038, 0.13, 0.155, 0.075, black);
  r.pop();
  r.pop();
  const end: Vec3 = [0.69 + shake, 0.51 + Math.min(slam, 0.65) * 0.19, 1.14];
  r.material('rubber');
  link(r, [0.44, 0.68, 0.54], [0.65, 0.57, 0.69], 0.115, 0.115, iron);
  link(r, [0.65, 0.57, 0.69], [0.73, 0.39, 0.92], 0.115, 0.115, iron);
  link(r, [0.73, 0.39, 0.92], end, 0.115, 0.115, iron);
};

const kettleMesh = (() => {
  const { points, indices } = latheFaces([[0, 0], [0.405, 0], [0.46, 0.08], [0.37, 0.26], [0.22, 0.38], [0, 0.415]], 12);
  return soup(points.flatMap(point => point.slice(0, 3)), points.flatMap(point => point.slice(3)), indices);
})();

const barbecue: Part = (r, p, body, trim, pilot) => {
  const { action, age, clock, stage, speed, calm } = p;
  const lift = action === 'hit' ? stroke(age, [0, 0], [0.19, 0.43], [0.38, 0.25], [0.56, 0.04], [0.73, 0]) : 0;
  const open = action === 'boost' ? stroke(age, [0, 0], [0.12, 1.22], [0.25, 0.53], [0.47, 0.62], [0.60, 0.14], [0.68, 0.27], [0.82, 0])
    : action === 'landing' ? stroke(age, [0, 0], [0.13, 0.73], [0.29, 0.07], [0.41, 0.27], [0.56, 0])
    : action === 'jump' ? 0.47 * smooth(age / 0.22)
    : action === 'hit' ? stroke(age, [0, 0], [0.19, 2.0], [0.44, -0.18], [0.60, 0.14], [0.8, 0])
    : action === 'podium' ? 1.41 * smooth(age / 0.47)
    : stage ? stage * (0.13 + (calm ? 0 : 0.047 * Math.sin(clock * 33))) * smooth(age / 0.14) : 0.055 * speed;
  r.material('steel');
  for (const x of [-0.35, 0.35]) link(r, [x * 1.3, 0.32, 0.67], [x, 0.65, 0.87], 0.075, 0.08, zinc);
  r.push();
  r.translate(0, 0.82, 0.89);
  r.rotateX(Math.PI);
  r.scale(1.37, 1.10, 1.05);
  drawKettle(r, hex(0x242932));
  r.pop();
  r.material('steel');
  box(r, 0, 0.829, 0.89, 1.08, 0.062, 0.77, steel);
  const embers = stage ? stages[stage - 1] : hex(0xf8842c);
  r.material('matte');
  r.glow(0.86);
  for (const x of [-0.33, -0.11, 0.11, 0.33]) box(r, x, 0.852, 1.25, 0.139, 0.036, 0.075, embers);
  r.glow(0);
  const food = action === 'jump' ? 0.35 * smooth(age / 0.24)
    : action === 'landing' ? stroke(age, [0, 0.26], [0.13, 0.03], [0.25, 0.16], [0.4, 0]) : 0;
  r.material('steel');
  for (const x of [-0.34, -0.17, 0, 0.17, 0.34]) box(r, x, 0.868, 0.89, 0.025, 0.032, 0.65, zinc);
  r.material('wood');
  box(r, 0, 0.928 + food, 0.89, 0.45, 0.096, 0.15, hex(pilot === 'remi' ? 0xe7af24 : 0xaa5925));
  box(r, 0, 0.941 + food, 0.89, 0.29, 0.10, 0.104, hex(0xb06a29));
  r.push();
  r.translate(0, 0.878 + lift, 0.53);
  r.rotateX(-open);
  r.translate(0, 0, 0.37);
  r.scale(1.37, 1.07, 1.05);
  drawKettle(r, body);
  r.material('steel');
  for (const x of [-0.09, 0.09]) link(r, [x * 0.7, 0.40, 0.08], [x + 0.08, 0.53, 0.12], 0.049, 0.075, zinc);
  r.material('wood');
  box(r, 0.08, 0.554, 0.12, 0.30, 0.069, 0.10, trim);
  r.pop();
};

// Both halves share one instance batch.
function drawKettle(r: Renderer3D, color: Color) {
  r.material('enamel');
  r.mesh(kettleMesh, 0, 0, 0, color);
}

const PARTS: Record<MachineId, Part> = { frelon: hands, bulldog: deadlift, comete: bellows, lame: wiper, essorage: washer, flambee: barbecue };

export function drawWorkshopKart(r: Renderer3D, id: MachineId, pilot: PilotId, pose: MachinePose, fullWheels: boolean, effects = true) {
  const { clock, action, age } = pose;
  const calm = r.reducedMotion;
  const stage = action === 'slide 1' ? 1 : action === 'slide 2' ? 2 : action === 'slide 3' ? 3 : 0;
  const speed = pose.speed ?? (action === 'rest' || action === 'podium' ? 0 : 1);
  const steer = (pose.side ?? 1) * (0.32 + stage * 0.20) * Number(stage > 0) * smooth(age / 0.17);
  const look = LOOKS[pilot];
  const trim = hex(look.trim);
  const motion = { ...pose, speed, age: calm ? 0.35 : age, steer, stage, calm };
  for (const { x, z, r: radius, wide } of WHEELS) {
    r.push();
    r.translate(x, radius, z);
    if (z < 0) r.rotateY(steer * 0.21);
    if (!calm) r.rotateX(-clock * speed * 60);
    r.scale(wide, radius, radius);
    drawWheel(r, !fullWheels);
    r.pop();
  }
  r.push();
  if (!calm) {
    r.rotateZ(-steer * 0.012);
    r.rotateX(action === 'boost' ? -0.045 * Math.sin(Math.PI * smooth(age / 0.64))
      : action === 'landing' ? 0.085 * Math.sin(Math.PI * smooth(age / 0.35)) : 0);
  }
  r.still(`workshop-${id}-${pilot}`, bake, into => chassis(id, pilot, into), 0);
  if (effects && id !== 'essorage' && id !== 'flambee') {
    const chain = CHAINS[pilot];
    const count = id === 'bulldog' || id === 'comete' ? 3 : chain.count;
    r.material('cloth');
    for (let i = 0; i < count; i++) {
      const t = i / count;
      box(r, -steer * t * 0.21, chain.y - t * (chain.drop + 0.18) + (calm ? 0 : Math.sin(clock * 13 - i) * t * 0.055),
        chain.z + (i + 0.5) * chain.long, chain.wide, chain.tall, chain.long * 1.06, chain.colors[i % chain.colors.length]);
    }
  }
  r.material('enamel');
  PARTS[id](r, motion, hex(look.body), trim, pilot);
  if (effects && action === 'boost') {
    r.material('matte');
    r.glow(2.2);
    for (const x of [-0.24, 0.24]) {
      r.push();
      r.translate(x, 0.446, 1.48);
      r.rotateX(Math.PI / 2);
      r.cone(0, 0, 0, 0.071, 0.32 + 0.23 * (calm ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 48 + x)), hex(0x88ddff));
      r.pop();
    }
  }
  r.pop();
}
