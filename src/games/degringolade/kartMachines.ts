import type { KartMesh } from './kartModels';
import { bake } from '../../gl3d/bake';
import { latheFaces } from '../../gl3d/faces';
import { soup } from '../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import type { Color } from '../../gl/types';
import { CHAINS, drawPilot, drawWheel, LOOKS } from './karts3d';
import { hex, paint, Solid, type Paint } from './solid';
import type { KartId, PilotId } from './state';

export type MachineId = KartId;
export const MACHINES = {
  frelon: { fr: 'Bras-en-l’Air', en: 'Hands Up', pilot: 'croc' },
  bulldog: { fr: 'Haltère', en: 'Deadlift', pilot: 'bison' },
  lame: { fr: 'Essorage', en: 'Spin Cycle', pilot: 'nox' },
  comete: { fr: 'Flambée', en: 'Cookout', pilot: 'remi' },
} as const satisfies Record<MachineId, { fr: string; en: string; pilot: PilotId }>;
export const MACHINE_IDS = Object.keys(MACHINES) as MachineId[];

export const ACTIONS = ['rest', 'speed', 'slide', 'slide 1', 'slide 2', 'slide 3', 'boost', 'jump', 'landing', 'hit', 'podium'] as const;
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
const iron = hex(0x393f4a);
const steel = hex(0x8794a6);
const zinc = hex(0xc3c6c3);
const chalk = hex(0xf3e9ce);
const stages = [hex(0x88defc), hex(0xf4ae43), hex(0xe284ff)];
const matte = paint(0x212734);
const alloy = paint(0x646f80, 'steel');
const hazard = paint(0xf4c430, 'enamel');
const lamp = paint(0xcce0ed, 'matte', 0.9);
const castIron = paint(0x393f4a);
const brushed = paint(0x8794a6, 'steel');
const chrome = paint(0xc3c6c3, 'steel');
const enamelWhite = paint(0xeef4f8, 'enamel');
const tyre = paint(0x151821, 'rubber');
const wood = paint(0xaa5925, 'wood');
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** A colour made transparent, for the glass ghost of a best race. */
const faint = (c: Color, alpha: number): Color => (alpha >= 1 ? c : [c[0], c[1], c[2], c[3] * alpha]);
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** An outline across the machine at the depth z, given by its right half from the bottom to the top. */
const section = (z: number, half: readonly (readonly [number, number])[], x = 0): Vec3[] =>
  [...half.map(([w, y]): Vec3 => [x + w, y, z]), ...[...half].reverse().map(([w, y]): Vec3 => [x - w, y, z])];
/** A ring of points around (x, y) at the depth z, for a tube that runs along z. */
const circle = (x: number, y: number, z: number, r: number, sides = 8): Vec3[] =>
  Array.from({ length: sides }, (_, i): Vec3 => [x + Math.cos((i / sides) * TAU) * r, y + Math.sin((i / sides) * TAU) * r, z]);
/** A ring of points around (x, z) at the height y, for a tube that stands up. */
const column = (x: number, y: number, z: number, r: number, sides = 8): Vec3[] =>
  Array.from({ length: sides }, (_, i): Vec3 => [x + Math.cos((i / sides) * TAU) * r, y, z + Math.sin((i / sides) * TAU) * r]);
/** A box between two opposite corners, in any order. */
const block = (s: Solid, p: Paint, a: Vec3, b: Vec3) =>
  s.bx(p, [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])], [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])]);

/** A stroke with explicit stops, including the settling pose. */
function stroke(time: number, ...keys: readonly (readonly [number, number])[]): number {
  return strokeAt(time, keys);
}

function strokeAt(time: number, keys: readonly (readonly [number, number])[]) {
  for (let i = 1; i < keys.length; i++) {
    const [end, value] = keys[i];
    if (time <= end) {
      const [start, before] = keys[i - 1];
      return mix(before, value, smooth((time - start) / (end - start)));
    }
  }
  return keys[keys.length - 1][1];
}

/** Ease into each new tier from the previous tier’s pose. */
export function slideMotion(action: Action, stage: number, age: number, side: number, calm: boolean) {
  if (!action.startsWith('slide')) return { charge: 0, steer: 0 };
  const t = calm ? 1 : smooth(age / 0.17);
  const charge = stage ? stage - 1 + t : 0;
  return { charge, steer: side * (stage ? 0.32 + charge * 0.20 : 0.32 * t) };
}

export interface MachineLife {
  /** Smoothed acceleration and braking, as shares of a strong push or stop. */
  throttle: number;
  brake: number;
  /** Time since a bump, landing or impact. */
  impact: number;
  /** Seconds until food returns to the grill. */
  refill: number;
  drumRate?: number;
  laundryAngle?: number;
  armRecovery?: number;
}

export type Motion = MachinePose & { stage: number; charge: number; steer: number; speed: number; calm: boolean; drum?: number; life?: MachineLife };

function box(r: Renderer3D, x: number, y: number, z: number, w: number, h: number, d: number, c: Color) {
  r.box(x, y, z, w, h, d, c, 0);
}

/** A hinged or telescoping link, with its ends given in machine coordinates. */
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

function clampPlate(r: Renderer3D, pilot: PilotId, x: number, y: number, z: number, trim: Color, alpha = 1) {
  r.push();
  r.translate(x, y, z);
  box(r, 0, 0, 0, 0.21, 0.11, 0.04, faint(iron, alpha));
  const index = Object.keys(LOOKS).indexOf(pilot);
  for (const i of SIDES) {
    r.push();
    r.translate(i * 0.065, 0, 0.025);
    r.rotateZ([0.32, i * 0.62, 0, 0, -0.42, 0, 0.2][index]);
    box(r, 0, 0, 0, index === 2 ? 0.09 : 0.036, 0.078 + (index >= 5 ? i * 0.022 : 0), 0.028, faint(trim, alpha));
    r.pop();
  }
  r.pop();
}

type Part = (r: Renderer3D, p: Motion, body: Color, trim: Color, pilot: PilotId, light: boolean) => void;

export function armState() {
  return { x: 0, y: 0, z: 0, pitch: 0, cuff: 1 };
}

export function armPose(m: Motion, t: number, side: number, out = armState()) {
  const { action, age, calm, clock, life, speed, steer } = m;
  const push = calm ? Number((life?.throttle ?? 0) > 0.12) : life?.throttle ?? 0;
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  const wind = (calm ? Number(speed > 0.05) * 0.32 : speed * 0.43) + push * 0.30;
  const impact = life?.impact ?? Infinity;
  const travel = impact - t * (calm || action !== 'landing' ? 0.15 : 0.11) - (calm || action !== 'landing' || side < 0 ? 0 : 0.075);
  const wave = calm ? (impact < 0.35 ? 0.12 * t : 0) : travel > 0 && travel < 0.43
    ? (action === 'landing' ? 0.53 : 0.25) * Math.sin(travel * 26) * (1 - travel / 0.43) : 0;
  const stunned = action === 'hit' ? (calm ? 0.65 : Math.sin(Math.PI * smooth(age / 0.74))) : 0;
  const fold = Math.max(brake, stunned);
  const lift = action === 'jump' ? 0.13 * Math.min(1, age * 8) : 0;
  const cheer = action === 'podium' ? (calm ? 0.15 : Math.sin(age * (side > 0 ? 8 : 11)) * 0.20) : 0;
  const flutter = calm ? 0 : Math.sin(clock * (20 + push * 17) - t * 5 + side) * (0.018 + 0.064 * push + 0.064 * brake);
  const outside = -steer * (calm || !life ? 0.43 : 0.93);
  out.x = t * t * (outside + flutter + cheer - side * fold * 0.13);
  out.y = t * (0.20 * push + lift + cheer - 0.49 * t * fold + wave * 0.5);
  out.z = t * t * (wind - 0.94 * fold) + t * (wave + flutter);
  out.pitch = t * (wind - fold * 1.24) + wave + flutter;
  out.cuff = 1 + t * (0.11 * push - 0.30 * fold);
  if (calm || !life) return out;

  const recovery = life.armRecovery ?? 1;
  const rebound = smooth((recovery - 0.06) / 0.13) * (1 - smooth((recovery - 0.27) / 0.34));
  const inflate = Math.max(smooth(push / 0.75), rebound);
  const forearm = smooth((t - 0.35) / 0.65);
  const wrinkle = Math.sin(t * 17 + side + clock * 27) * fold;
  out.x += t * (side * (0.16 * inflate + 0.09 * wrinkle) + wave * 0.8);
  out.y += t * (0.24 * inflate + 0.25 * rebound - 0.56 * forearm * fold + wave * 0.16);
  out.z += t * (0.65 * inflate - fold * (0.27 + 0.49 * forearm) + 0.07 * wrinkle);
  out.pitch += t * (0.54 * inflate - 0.78 * forearm * fold + 0.19 * wrinkle);
  out.cuff = 1 + smooth(t * 2) * (0.35 * inflate - fold * (0.61 + 0.07 * wrinkle));
  return out;
}

const sleeveScratch = armState();
const hands: Part = (r, p, body, trim, pilot, light) => {
  const { action, age, clock, charge, steer, speed, calm } = p;
  for (const side of SIDES) {
    const t = Math.max(0, age - (side > 0 ? 0.055 : 0));
    const fall = action === 'hit' ? stroke(t, [0, 0], [0.2, 1], [0.32, 0.90], [0.70, 0])
      : action === 'landing' ? stroke(t, [0, -0.12], [0.15, 0.77], [0.32, -0.21], [0.50, 0]) : 0;
    const lift = action === 'jump' ? 0.20 * smooth(t / 0.18) : 0;
    const whip = action === 'boost' ? stroke(t, [0, speed], [0.17, 1], [0.4, 0.82], [0.7, speed]) : speed * 0.35;
    const wave = action === 'podium' ? Math.sin(t * (side > 0 ? 11 : 8)) * Math.sin(Math.PI * smooth(t % 1.7 / 1.7)) * 0.25 : 0;
    const sway = action === 'rest' && !calm ? 0.08 * Math.sin(clock * TAU * 1.8 + side) : 0;
    r.material('cloth');
    let last: Vec3 = [side * 0.34, 0.85, 0.56];
    const links = light ? 3 : 5;
    const live = p.life && !calm;
    for (let i = 1; i <= links; i++) {
      const u = i / links;
      if (live) {
        const { x, y, z, cuff } = armPose(p, u, side, sleeveScratch);
        const next: Vec3 = [side * (0.34 + 0.39 * u) + x, 0.85 + 0.83 * u + y, 0.56 + 0.038 * u + z];
        link(r, last, next, 0.18 * cuff, 0.148 * cuff, i % 2 ? trim : body);
        last = next;
        continue;
      }
      const flop = calm ? 0 : Math.sin(clock * 32 - u * 5 + side) * (action === 'boost' ? 0.043 : 0.029 * smooth(charge - 2));
      const reach = side * (0.34 + 0.42 * u - fall * u * 0.55 - lift * u) +
        steer * u * (side === Math.sign(steer) ? 0.08 : 0.39) + wave * u * (side === 1 ? 0.35 : 1) + (sway + flop) * u;
      const next: Vec3 = [
        Math.min(0.89, Math.max(-0.89, reach)),
        0.85 + (0.83 - whip * 0.30 + lift - fall * 0.71) * u + Math.sin(u * Math.PI * 2) * 0.046 + wave * u,
        0.56 + whip * u * 0.85 - fall * u * 0.14,
      ];
      link(r, last, next, (pilot === 'bison' ? 0.205 : 0.164) - fall * 0.065, 0.148, i % 2 ? trim : body);
      last = next;
    }
    r.push();
    r.translate(...last);
    r.rotateX(live ? sleeveScratch.pitch : whip * 0.93);
    if (live) r.scale(sleeveScratch.cuff, 1, sleeveScratch.cuff);
    r.rotateZ(-side * 0.28 + fall * side);
    r.material('cloth');
    box(r, 0, 0.054, 0, 0.182, 0.13, 0.082, chalk);
    const curl = Math.max(0, 1 - Math.abs(charge - 1), smooth((fall - 0.30) / 0.25));
    box(r, -side * 0.107, 0.074, 0, 0.064, 0.078, 0.076, chalk);
    for (let finger = 0; finger < (links === 3 ? 2 : 4); finger++) {
      const low = links === 3;
      const x = (finger - (low ? 0.5 : 1.5)) * (low ? 0.088 : 0.047);
      box(r, x, mix(0.158, 0.129, curl), 0.041 * curl, low ? 0.07 : 0.035,
        mix(0.106 - Math.abs(x) * 0.31, 0.054, curl), 0.065, chalk);
    }
    r.pop();
  }
};

const deadlift: Part = (r, p, body, trim, pilot, light) => {
  const { action, age, clock, charge, steer, speed } = p;
  const heave = action === 'boost' ? stroke(age, [0, 0], [0.08, -0.045], [0.32, 0.28], [0.48, 0.17], [0.71, 0.19])
    : action === 'jump' ? 0.27 * smooth(age / 0.22)
    : action === 'landing' ? stroke(age, [0, 0.17], [0.10, -0.15], [0.24, 0.105], [0.45, 0])
    : action === 'hit' ? stroke(age, [0, 0], [0.17, -0.07], [0.31, 0.057], [0.49, 0])
    : action === 'podium' ? stroke(age, [0, 0], [0.36, 0.29], [0.70, 0], [0.98, 0.12], [1.13, -0.09], [1.32, 0])
    : action === 'rest' ? (p.calm ? 0 : 0.015 * Math.sin(clock * TAU)) : 0.037 * speed;
  const tilt = action.startsWith('slide') ? steer * (0.055 + charge * 0.042)
    : action === 'hit' ? stroke(age, [0, 0], [0.09, 0.20], [0.19, -0.17], [0.32, 0.07], [0.49, 0])
    : action === 'rest' && !p.calm ? 0.02 * Math.sin(clock * TAU)
    : action === 'boost' && !p.calm ? Math.sin(clock * 32) * 0.024 * Math.sin(Math.PI * smooth(age / 0.57)) : 0;
  const y = 1.28 + heave;
  for (const side of SIDES) {
    link(r, [side * 0.54, 0.70, 0.70], [side * 0.54 * Math.cos(tilt), y + side * 0.54 * Math.sin(tilt), 0.82], 0.09, 0.10, zinc);
  }
  r.push();
  r.translate(0, y, 0.82);
  r.rotateZ(tilt);
  r.material('steel');
  box(r, 0, 0, 0, 2.06, 0.09, 0.10, zinc);
  for (const side of SIDES) {
    r.push();
    r.rotateZ(Math.PI / 2);
    r.cylinder(0, side * 0.84, 0, 0.30, 0.14, iron);
    if (!light) {
      r.cylinder(0, side * 0.96, 0, 0.22, 0.08, body);
      r.cylinder(0, side * 1.02, 0, 0.13, 0.06, trim);
    }
    r.pop();
  }
  if (!light) clampPlate(r, pilot, 0.45, 0, 0.062, trim);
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

export function washerState() {
  return { door: 0, phase: 0, cling: 0, laundry: 0, dry: 0, tilt: 0, surge: 0, slosh: 0 };
}

export function washerPose(m: Motion, out = washerState()) {
  const { action, age, calm, life, steer } = m;
  const impact = life?.impact ?? Infinity;
  const bump = Math.min(impact, action === 'landing' ? age : Infinity);
  const open = Math.min(bump, action === 'hit' ? age : Infinity);
  out.door = action === 'podium' ? 1.27 * smooth((age - 0.38) / 0.55)
    : calm && action === 'hit' ? 1.6 * smooth(age / 0.12) * (1 - smooth((age - 0.28) / 0.38))
    : calm ? (bump < 0.57 ? 1.35 : 0)
    : 2.48 * smooth(open / 0.12) * (1 - smooth((open - 0.32) / 0.17))
      + 0.24 * smooth((open - 0.49) / 0.04) * (1 - smooth((open - 0.53) / 0.08));
  const rate = life?.drumRate ?? 0;
  const brake = calm ? Number((life?.brake ?? 0) > 0.26) : life?.brake ?? 0;
  out.cling = calm ? Number((life?.throttle ?? 0) > 0.12 || action === 'boost')
    : smooth((rate - 6) / 19) * (1 - smooth(brake / 0.68));
  out.phase = calm ? 1.85 * out.cling : (m.drum ?? 0) + (action === 'podium' ? Math.min(age, 0.74) * (5 - 2 * Math.min(age, 0.74)) : 0);
  out.laundry = calm || action === 'podium' ? out.phase : (life?.laundryAngle ?? out.phase) * (1 - smooth(brake));
  out.dry = calm ? Number(bump < 0.57) : smooth((bump - 0.055) / 0.32) * (1 - smooth((bump - 0.52) / 0.90));
  out.slosh = calm ? 0 : brake * (0.74 + 0.26 * Math.sin(m.clock * 26));
  out.tilt = -steer * 0.38 + out.slosh * 0.29;
  out.surge = brake * (calm ? 0.64 : 0.95);
  return out;
}

const laundryColors = [0xffb53e, 0xf77578, 0x75eff6, 0xffedc4, 0x79a8ff, 0xef8bc9].map(c => {
  const [r, g, b] = hex(c);
  return [r, g, b, 0] as [number, number, number, number];
});
const washCrest: [number, number, number, number] = [0.65, 0.93, 1, 0];
const washScratch = washerState();

function washerWindow(r: Renderer3D, p: Motion) {
  if (!p.life || p.calm) return;
  const { phase, cling, slosh, dry, door } = washerPose(p, washScratch);
  r.push();
  r.translate(0, 0.54, 0.835);
  if (cling > 0.06) {
    for (const color of laundryColors) color[3] = cling * 0.98;
    r.push();
    r.rotateZ(phase);
    r.material('cloth');
    r.glow(0.38);
    for (let segment = 0; segment < 12; segment++) {
      r.box(0, 0.257, 0, 0.146, 0.102, 0.018, laundryColors[segment % laundryColors.length], 0);
      r.rotateZ(TAU / 12);
    }
    r.pop();
  }
  if (slosh > 0.05 && dry < 0.8 && door < 0.2) {
    r.rotateZ(-0.46 * Math.sin(p.clock * 24) * slosh);
    r.material('satin');
    r.glow(0.82);
    washCrest[3] = 0.94 * slosh * (1 - dry);
    r.box(0, -0.21 + slosh * 0.23, 0.070, 0.50, 0.060, 0.013, washCrest, 0);
    r.box(0.105, -0.21 + slosh * 0.30, 0.072, 0.23, 0.049, 0.013, washCrest, 0);
    r.box(0.15, -0.21 + slosh * 0.46, 0.073, 0.067, 0.045, 0.013, washCrest, 0);
    r.box(-0.12, -0.21 + slosh * 0.38, 0.073, 0.049, 0.033, 0.013, washCrest, 0);
  }
  r.pop();
}

export const washer = (r: Renderer3D, p: Motion, body: Color, trim: Color, light = false, glass = true) => {
  const { action, age, clock, stage, speed, calm } = p;
  const wash = p.life && !calm ? washerPose(p, washScratch) : undefined;
  const slam = wash?.door ?? (action === 'landing' ? stroke(age, [0, 0], [0.14, 1.2], [0.34, 1.0], [0.58, 0])
    : action === 'hit' ? stroke(age, [0, 0], [0.13, 1.62], [0.25, 0.1], [0.42, 1.44], [0.73, 0])
    : action === 'podium' ? 1.27 * smooth((age - 0.38) / 0.55) : 0);
  // The door, hinged on the left of the porthole: it opens towards the camera.
  r.push();
  r.translate(-0.41, 0.54, 0.88);
  r.rotateY(-slam);
  r.translate(0.41, 0, 0);
  r.material('steel');
  ring(r, 0.405, 0.07, 0.06, zinc, light ? 8 : 12);
  // The smoked pane is set into the hinged ring, in front of the laundry.
  if (glass) {
    r.material('glass');
    r.push();
    r.rotateX(Math.PI / 2);
    r.cylinder(0, 0, 0, 0.38, 0.022, hex(0x202837, 0.32));
    r.pop();
  }
  r.material('steel');
  if (!light) {
    r.push();
    r.translate(-0.15, 0.23, 0.035);
    r.rotateZ(0.55);
    box(r, 0, 0, 0, 0.18, 0.024, 0.014, chalk);
    r.pop();
  }
  box(r, 0.30, 0, 0.05, 0.10, 0.14, 0.05, iron);
  r.pop();
  // The laundry, tumbling in the drum, seen through the glass from behind.
  r.push();
  const spill = !wash && action === 'hit' ? 0.48 * Math.sin(slam) : 0;
  r.translate(0, 0.54 - spill * 0.3 - (wash?.surge ?? 0) * 0.15, 0.78 + spill);
  const phase = wash?.laundry ?? (calm ? 0.59
    : action === 'podium' ? (p.drum ?? 0) + Math.min(age, 0.74) * (5 - 2 * Math.min(age, 0.74))
    : action === 'rest' ? 0.59 + 0.314 * Math.sin(clock * TAU / 0.9)
    : p.drum ?? (action === 'jump' ? 0.59 : action === 'boost' ? age * TAU * 4.5 : clock * (2.3 + speed * 6)));
  if (!wash || wash.surge < 0.4) r.rotateZ(phase);
  r.material('cloth');
  for (let i = 0; i < 3; i++) {
    const heap = wash && wash.surge >= 0.4;
    if (!heap) r.rotateZ(TAU / 3);
    const out = stage ? 0.13 + stage * 0.02 : action === 'jump' ? 0.08 : 0.12;
    box(r, heap ? (i - 1) * 0.14 : 0, heap ? -0.02 : out, 0, 0.18, 0.09, 0.06, i === 0 ? chalk : i === 1 ? trim : body);
    if (!light && stage && i < stage) box(r, 0.10, 0.20 + stage * 0.015, 0.03, 0.07, 0.06, 0.06, stages[stage - 1]);
  }
  r.pop();
  if (wash && wash.dry < 0.98) {
    r.push();
    r.translate(0, 0.36 - wash.dry * 0.10, 0.823);
    r.rotateZ(wash.tilt);
    r.material('glass');
    box(r, 0, 0, 0, 0.49 - wash.dry * 0.29, 0.13 * (1 - wash.dry), 0.03, washWater);
    r.pop();
  }
};

const washWater = hex(0x55cfee, 0.65);

const kettleMesh = (() => {
  const { points, indices } = latheFaces([[0, 0], [0.405, 0], [0.46, 0.08], [0.37, 0.26], [0.22, 0.38], [0, 0.415]], 12);
  return soup(points.flatMap(point => point.slice(0, 3)), points.flatMap(point => point.slice(3)), indices);
})();

const grill = { y: 0.79, z: 1.06, depth: 1.17 };
const brakeLid = [[0, 0], [0.11, 0.96], [0.39, 0.91], [0.55, -0.31], [0.66, 0.21], [0.80, 0],
  [1.05, 0.44], [1.83, 0.44], [2, 0]] as const;
export function grillPose(p: Motion) {
  const { action, age, clock, charge, speed, calm, life } = p;
  const lift = action === 'hit' ? stroke(age, [0, 0], [0.19, 0.43], [0.38, 0.25], [0.56, 0.04], [0.73, 0]) : 0;
  const chatter = calm ? 0 : 0.14 * Math.sin(clock * 42) * Math.sin(Math.PI * smooth(age / 0.82));
  const open = action === 'boost' ? stroke(age, [0, 0], [0.12, 1.22], [0.25, 0.53], [0.47, 0.62], [0.60, 0.14], [0.68, 0.27], [0.82, 0]) + chatter
    : action === 'landing' ? stroke(age, [0, 0.47], [0.13, 0], [0.24, 0.28], [0.42, 0])
    : action === 'jump' ? 0.47 * smooth(age / 0.22)
    : action === 'hit' ? stroke(age, [0, 0], [0.19, 2.0], [0.44, -0.18], [0.60, 0.14], [0.8, 0])
    : action === 'podium' ? 1.41 * smooth(age / 0.47)
    : action.startsWith('slide') ? charge * (0.13 + (calm ? 0 : 0.047 * Math.sin(clock * 33))) : action === 'rest' && !calm ? 0.08 * Math.max(0, Math.sin(TAU * clock / 1.1)) ** 6 : 0.055 * speed;
  const impact = life?.impact ?? Infinity;
  const clap = action === 'landing' || action === 'hit' ? 0 : stroke(calm && impact < 0.36 ? 0.08 : impact, [0, 0], [0.07, 0.46], [0.18, -0.22], [0.27, 0.12], [0.36, 0]);
  const refill = life?.refill ?? 0;
  const food = action === 'jump' ? 0.35 * smooth(age / 0.24)
    : action === 'landing' ? stroke(age, [0, 0.26], [0.13, 0.03], [0.25, 0.16], [0.4, 0])
    : action === 'podium' ? 0.22 * Math.abs(Math.sin(Math.PI * smooth((age - 0.38) / 0.7))) : 0;
  const roll = action.startsWith('slide') ? p.steer * (calm ? 1 : 1 + 0.32 * Math.sin(clock * 18)) : 0;
  const brakeClap = calm || refill === 0 ? 0 : strokeAt(2 - refill, brakeLid);
  return { lid: Math.max(-0.20, (open + clap) * 0.78 + brakeClap + (life ? 0.10 * (calm ? Number(life.throttle > 0.1) : life.throttle) : 0)), lift, food, roll, away: refill > 0 };
}

/** Delay the three replacements so each falls through the open lid in turn. */
export function grillRestock(refill: number, slot: number, calm: boolean) {
  if (refill === 0) return 0;
  const time = 2 - refill - 1.06 - slot * 0.24;
  if (calm || time < 0) return -1;
  if (time < 0.32) return 1.25 * (1 - (time / 0.32) ** 2);
  return 0.12 * Math.sin(Math.PI * smooth((time - 0.32) / 0.14));
}

const barbecue: Part = (r, p, _body, _trim, _pilot, light) => {
  const { action, clock, stage, calm, life } = p;
  const { lid, lift, food, roll } = grillPose(p);
  // A bed of coals just below the grate.
  const { y, z, depth } = grill;
  const embers = stage ? stages[stage - 1] : hex(0xf8842c);
  r.material('matte');
  r.glow((action === 'rest' && !calm ? 0.73 + 0.13 * Math.sin(TAU * clock / 1.1) : 0.86) + (life?.throttle ?? 0));
  box(r, 0, y - 0.045, z, 0.52, 0.035, 0.42, embers);
  if (!light) for (const x of [-0.22, 0, 0.22]) box(r, x, y - 0.019, z + 0.22, 0.13, 0.045, 0.13, embers);
  r.glow(0);
  // The sausages; they float on a jump and drop back on a landing.
  r.material('matte');
  for (let slot = 0; slot < 3; slot++) {
    const drop = grillRestock(life?.refill ?? 0, slot, calm);
    if (drop < 0) continue;
    const x = (slot - 1) * 0.15;
    r.push();
    r.translate(x + roll * 0.09, y + 0.074 + food + drop, z + x * 0.3);
    r.rotateZ(roll * 4);
    r.rotateX(Math.PI / 2);
    r.cylinder(0, 0, 0, 0.065, 0.40, hex(action === 'podium' ? 0xe7af24 : 0xba5025));
    r.pop();
  }
  // Hinge the lid on the front lip so the race camera sees into the grate.
  r.push();
  r.translate(0, y + lift, z - 0.46);
  r.rotateX(-(0.49 + lid));
  r.push();
  r.translate(0, 0, 0.46);
  r.scale(1.09, 0.55, depth);
  drawKettle(r, hex(0xa42e23));
  r.pop();
  r.material('steel');
  if (!light) for (const side of SIDES) link(r, [side * 0.075, 0.12, 0.78], [side * 0.075, 0.20, 0.80], 0.04, 0.05, zinc);
  r.material('wood');
  box(r, 0, 0.20, 0.80, 0.28, 0.07, 0.085, zinc);
  r.material('steel');
  r.cylinder(0, 0.235, 0.50, 0.0825, 0.13, steel);
  r.pop();
};

// Both halves share one instance batch.
function drawKettle(r: Renderer3D, color: Color) {
  r.material('enamel');
  r.mesh(kettleMesh, 0, 0, 0, color);
}

export interface Wheel { x: number; z: number; r: number; wide: number }
export interface Flame { x: number; y: number; z: number; tilt: number }
/** What makes a machine its own architecture: its wheels, its seat, its static body, its flames, its chain. */
export interface Architecture {
  wheels: readonly Wheel[];
  /** Where the driver sits, and how far the seat leans back, in radians. */
  seat: { x: number; y: number; z: number; tilt: number };
  /** The static body, baked into one model; the driver is seated by the caller. `alpha` makes it glass, for the ghost of a best race. */
  build: (into: Renderer3D, pilot: PilotId, alpha?: number) => void;
  flames: readonly Flame[];
  /** Where a pilot's chain holds, or null when the machine carries none. */
  chain: { y?: number; z?: number; maxLinks?: number } | null;
  /** A shake of the whole body, in metres: [across, up]. */
  rattle?: (p: Motion) => readonly [number, number];
}

/** Bras-en-l’Air: a reverse trike, two wide front wheels and a single rear wheel, a dart nose, and two inflated arms on a hazard-yellow blower. */
function buildFrelon(into: Renderer3D, pilot: PilotId, alpha = 1): void {
  const look = LOOKS[pilot];
  const [body, trim, tail] = [paint(look.body, 'enamel'), paint(look.trim, 'enamel'), paint(look.tail, 'matte', 1.7)];
  const s = new Solid();
  block(s, matte, [-0.22, 0.07, -0.55], [0.22, 0.13, 0.85]);
  s.lo(body, [
    section(-1.24, [[0.04, 0.21], [0.06, 0.29]]),
    section(-0.88, [[0.17, 0.15], [0.14, 0.37]]),
    section(-0.50, [[0.28, 0.12], [0.23, 0.45]]),
  ]);
  s.lo(body, [
    section(-0.50, [[0.28, 0.12], [0.23, 0.45]]),
    section(-0.05, [[0.29, 0.11], [0.25, 0.50]]),
    section(0.45, [[0.27, 0.13], [0.23, 0.52]]),
    section(0.72, [[0.30, 0.16], [0.26, 0.54]]),
  ]);
  s.lo(trim, [section(-0.44, [[0.05, 0.45], [0.05, 0.49]]), section(0.68, [[0.05, 0.54], [0.05, 0.58]])]);
  block(s, lamp, [-0.05, 0.22, -1.26], [0.05, 0.28, -1.20]);
  for (const side of SIDES) {
    block(s, alloy, [side * 0.16, 0.20, -0.84], [side * 0.80, 0.27, -0.72]);
    block(s, alloy, [side * 0.15, 0.22, 0.64], [side * 0.19, 0.31, 1.00]);
  }
  s.lo(hazard, [
    section(0.36, [[0.20, 0.36], [0.18, 0.70]]),
    section(0.58, [[0.28, 0.30], [0.26, 0.80]]),
    section(0.80, [[0.20, 0.36], [0.18, 0.70]]),
  ]);
  for (const side of SIDES) {
    s.lo(brushed, [column(side * 0.34, 0.63, 0.56, 0.16), column(side * 0.34, 0.81, 0.56, 0.16)]);
    s.lo(castIron, [column(side * 0.34, 0.81, 0.56, 0.13), column(side * 0.34, 0.85, 0.56, 0.13)]);
    s.lo(castIron, [circle(side * 0.24, 0.52, 0.75, 0.11), circle(side * 0.24, 0.52, 1.04, 0.045)]);
  }
  block(s, tail, [-0.14, 0.60, 0.80], [0.14, 0.68, 0.84]);
  s.lo(matte, [section(-0.24, [[0.15, 0.44], [0.13, 0.50]]), section(0.16, [[0.16, 0.46], [0.14, 0.64]])]);
  s.dr(into, alpha);
  clampPlate(into, pilot, 0, 0.76, 0.42, hex(look.trim), alpha);
}

/** Haltère: a squat four-wheel gym tractor, a blunt bench nose, two tractor stacks, and a cast-iron barbell overhead on two struts. */
function buildBulldog(into: Renderer3D, pilot: PilotId, alpha = 1): void {
  const look = LOOKS[pilot];
  const [body, tail] = [paint(look.body, 'enamel'), paint(look.tail, 'matte', 1.7)];
  const s = new Solid();
  block(s, body, [-0.62, 0.16, -0.69], [0.62, 0.52, 0.79]);
  for (const side of SIDES) block(s, castIron, [side * 0.62, 0.23, -0.38], [side * 0.67, 0.45, 0.48]);
  s.lo(matte, [section(-1.20, [[0.50, 0.18], [0.44, 0.40]]), section(-0.64, [[0.59, 0.16], [0.52, 0.48]])]);
  block(s, chrome, [-0.68, 0.10, -1.23], [0.68, 0.26, -1.01]);
  for (const side of SIDES) {
    block(s, lamp, [side * 0.30, 0.28, -1.22], [side * 0.44, 0.36, -1.18]);
    block(s, alloy, [side * 0.30, 0.22, -0.80], [side * 0.86, 0.27, -0.72]);
    block(s, alloy, [side * 0.40, 0.30, 0.66], [side * 0.84, 0.42, 0.78]);
    s.lo(castIron, [column(side * 0.52, 0.49, 0.48, 0.07), column(side * 0.52, 0.95, 0.48, 0.07)]);
    block(s, body, [side * 0.46, 0.52, 0.62], [side * 0.62, 0.72, 0.78]);
  }
  s.lo(matte, [section(-0.44, [[0.20, 0.50], [0.18, 0.56]]), section(0.04, [[0.21, 0.52], [0.19, 0.72]])]);
  block(s, tail, [-0.30, 0.40, 0.79], [0.30, 0.48, 0.83]);
  s.dr(into, alpha);
}

/** The drum and the chrome ring of Essorage's porthole, on the back of the cabinet; drawn alone for the tests that see it from behind. */
export function lamePortholeFace(s: Solid): void {
  s.lo(tyre, [circle(0, 0.54, 0.70, 0.37, 12), circle(0, 0.54, 0.86, 0.37, 12)], false);
  s.lo(tyre, [circle(0, 0.54, 0.73, 0.365, 12), circle(0, 0.54, 0.70, 0.365, 12)]);
  s.lo(chrome, [
    circle(0, 0.54, 0.88, 0.37, 12), circle(0, 0.54, 0.88, 0.44, 12),
    circle(0, 0.54, 0.78, 0.44, 12), circle(0, 0.54, 0.78, 0.37, 12),
  ], false);
}

/** Essorage: a washing machine turned around — the glass porthole and its drum on the back, facing the camera, the soap drawer and the dial above it, a bonnet nose in front, and the driver on a low saddle. */
function buildLame(into: Renderer3D, pilot: PilotId, alpha = 1): void {
  const look = LOOKS[pilot];
  const [body, trim, tail] = [paint(look.body, 'enamel'), paint(look.trim, 'enamel'), paint(look.tail, 'matte', 1.7)];
  const s = new Solid();
  block(s, matte, [-0.44, 0.06, -0.90], [0.44, 0.16, 0.60]);
  // The cabinet: the porthole face is at the back, the bonnet nose at the front.
  s.lo(enamelWhite, [
    section(-0.41, [[0.56, 0.12], [0.52, 1.00]]),
    section(0.69, [[0.52, 0.10], [0.50, 0.98]]),
  ]);
  s.lo(body, [
    section(-0.45, [[0.58, 0.98], [0.54, 1.10]]),
    section(0.73, [[0.54, 0.96], [0.50, 1.06]]),
  ]);
  s.lo(body, [section(-0.41, [[0.36, 0.18], [0.34, 0.50]]), section(-0.96, [[0.24, 0.22], [0.22, 0.40]])]);
  // The porthole on the back: a dark drum with its closed end inside, and a chrome ring around the opening, 0.88 m wide.
  lamePortholeFace(s);
  // The soap drawer and the dial, above the porthole, and the line of light under them.
  block(s, trim, [-0.32, 1.06, 0.46], [-0.04, 1.18, 0.70]);
  block(s, castIron, [-0.26, 1.10, 0.70], [-0.10, 1.14, 0.74]);
  s.lo(trim, [column(0.26, 1.06, 0.58, 0.07), column(0.26, 1.14, 0.58, 0.07)]);
  block(s, tail, [-0.20, 1.00, 0.74], [0.20, 1.04, 0.78]);
  // Four lights around the porthole, and one on the nose.
  for (const [lx, ly] of [[0.35, 0.89], [-0.35, 0.89], [0.35, 0.19], [-0.35, 0.19]] as const)
    block(s, lamp, [lx - 0.05, ly - 0.05, 0.78], [lx + 0.05, ly + 0.05, 0.84]);
  block(s, lamp, [-0.10, 0.28, -0.99], [0.10, 0.36, -0.95]);
  // The drain hose, out to the right of the porthole.
  s.lo(castIron, [
    circle(0.46, 0.28, 0.58, 0.08), circle(0.54, 0.36, 0.80, 0.08),
    circle(0.50, 0.28, 1.02, 0.08), circle(0.42, 0.22, 1.16, 0.08),
  ]);
  // The saddle on the bonnet, and the bars the driver holds.
  s.lo(matte, [section(-0.98, [[0.14, 0.30], [0.12, 0.44]]), section(-0.52, [[0.17, 0.40], [0.15, 0.62]])]);
  block(s, castIron, [-0.03, 0.40, -0.92], [0.03, 0.98, -0.88]);
  block(s, castIron, [-0.22, 0.96, -1.00], [0.22, 1.02, -0.94]);
  for (const side of SIDES) {
    block(s, alloy, [side * 0.30, 0.10, -0.78], [side * 0.56, 0.16, -0.70]);
    block(s, alloy, [side * 0.30, 0.20, 0.72], [side * 0.66, 0.26, 0.84]);
    block(s, trim, [side * 0.52, 0.30, -0.30], [side * 0.56, 0.36, 0.60]);
  }
  s.dr(into, alpha);
  clampPlate(into, pilot, 0.30, 0.70, -0.43, hex(look.trim), alpha);
}

/** Flambée: a long low dragster, a skewer nose between two exposed rails, and a kettle barbecue for an engine, its lid hinged at the front rim. */
function buildComete(into: Renderer3D, pilot: PilotId, alpha = 1): void {
  const look = LOOKS[pilot];
  const [body, trim, tail] = [paint(look.body, 'enamel'), paint(look.trim, 'enamel'), paint(look.tail, 'matte', 1.7)];
  const s = new Solid();
  for (const side of SIDES) {
    block(s, chrome, [side * 0.40, 0.18, -1.38], [side * 0.47, 0.27, 0.30]);
    block(s, alloy, [side * 0.34, 0.20, -0.02], [side * 0.42, 0.25, 0.02]);
  }
  s.lo(wood, [section(-1.41, [[0.26, 0.19], [0.24, 0.30]]), section(-0.79, [[0.32, 0.18], [0.30, 0.32]])]);
  block(s, chrome, [-0.47, 0.28, -1.45], [0.47, 0.33, -1.40]);
  for (const side of SIDES) s.lo(chrome, [circle(side * 0.40, 0.30, -1.44, 0.035, 6), circle(side * 0.45, 0.46, -1.44, 0.02, 6)]);
  s.lo(body, [
    section(-0.64, [[0.30, 0.12], [0.26, 0.34]]),
    section(-0.12, [[0.39, 0.10], [0.34, 0.38]]),
    section(0.40, [[0.36, 0.12], [0.30, 0.36]]),
  ]);
  s.lo(trim, [section(-0.60, [[0.32, 0.20], [0.32, 0.24]]), section(0.36, [[0.38, 0.20], [0.38, 0.24]])]);
  s.lo(matte, [section(-0.36, [[0.17, 0.34], [0.15, 0.42]]), section(0.08, [[0.18, 0.36], [0.16, 0.66]])]);
  block(s, matte, [-0.17, 0.36, -0.30], [0.17, 0.50, 0.10]);
  block(s, chrome, [-0.03, 0.34, -0.46], [0.03, 0.78, -0.42]);
  block(s, chrome, [-0.17, 0.74, -0.47], [0.17, 0.80, -0.41]);
  for (const side of SIDES) {
    block(s, alloy, [side * 0.26, 0.18, -1.22], [side * 0.76, 0.23, -1.14]);
    block(s, alloy, [side * 0.28, 0.24, 0.36], [side * 0.76, 0.35, 0.94]);
  }
  block(s, tail, [-0.20, 0.24, 0.40], [0.20, 0.32, 0.44]);
  const { y, z, depth } = grill;
  for (const side of SIDES) {
    s.lo(chrome, [column(side * 0.40, 0.26, z + 0.28, 0.044, 6), column(side * 0.23, y - 0.28, z + 0.16, 0.036, 6)]);
  }
  block(s, castIron, [-0.35, 0.28, z - 0.10], [0.35, 0.34, z + 0.28]);
  block(s, chrome, [-0.93, y - 0.02, z - 0.14], [-0.84, y + 0.04, z + 0.14]);
  for (const end of [-0.14, 0.08]) block(s, chrome, [-0.87, y - 0.02, z + end], [-0.44, y + 0.04, z + end + 0.06]);
  for (const slat of [0, 0.105, 0.21]) {
    block(s, wood, [0.47, y, z - 0.16 + slat], [1.02, y + 0.09, z - 0.075 + slat]);
  }
  block(s, chrome, [0.40, y - 0.04, z - 0.12], [0.97, y, z + 0.12]);
  for (const x of [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36]) {
    const half = Math.sqrt(0.46 ** 2 - x ** 2);
    block(s, chrome, [x - 0.015, y + 0.012, z - half], [x + 0.015, y + 0.036, z + half]);
  }
  s.dr(into, alpha);
  into.push();
  into.translate(0, y, z);
  into.rotateX(Math.PI);
  into.scale(1.17, 1.07, depth);
  drawKettle(into, faint(hex(0x34333c), alpha));
  into.pop();
  clampPlate(into, pilot, 0, 0.36, -0.90, hex(look.trim), alpha);
}

export const ARCHITECTURES: Record<MachineId, Architecture> = {
  frelon: {
    wheels: [
      { x: -0.82, z: -0.78, r: 0.25, wide: 0.18 }, { x: 0.82, z: -0.78, r: 0.25, wide: 0.18 },
      { x: 0, z: 0.92, r: 0.31, wide: 0.26 },
    ],
    seat: { x: 0, y: 0.14, z: -0.02, tilt: 0.49 },
    build: buildFrelon,
    flames: [{ x: -0.24, y: 0.52, z: 1.02, tilt: Math.PI / 2 }, { x: 0.24, y: 0.52, z: 1.02, tilt: Math.PI / 2 }],
    chain: { y: 0.58, z: 0.72 },
  },
  bulldog: {
    wheels: [
      { x: -0.88, z: -0.76, r: 0.27, wide: 0.26 }, { x: 0.88, z: -0.76, r: 0.27, wide: 0.26 },
      { x: -0.86, z: 0.72, r: 0.42, wide: 0.38 }, { x: 0.86, z: 0.72, r: 0.42, wide: 0.38 },
    ],
    seat: { x: 0, y: 0.06, z: -0.18, tilt: 0.25 },
    build: buildBulldog,
    flames: [{ x: -0.52, y: 0.95, z: 0.48, tilt: 0 }, { x: 0.52, y: 0.95, z: 0.48, tilt: 0 }],
    chain: { y: 0.56, z: 0.84, maxLinks: 3 },
  },
  lame: {
    wheels: [
      { x: -0.56, z: -0.74, r: 0.16, wide: 0.14 }, { x: 0.56, z: -0.74, r: 0.16, wide: 0.14 },
      { x: -0.64, z: 0.78, r: 0.26, wide: 0.14 }, { x: -0.46, z: 0.78, r: 0.26, wide: 0.14 },
      { x: 0.46, z: 0.78, r: 0.26, wide: 0.14 }, { x: 0.64, z: 0.78, r: 0.26, wide: 0.14 },
    ],
    seat: { x: 0, y: 0.07, z: -0.85, tilt: 0.35 },
    build: buildLame,
    flames: [{ x: 0.42, y: 0.22, z: 1.20, tilt: Math.PI / 2 }],
    chain: null,
    rattle: (p) => [
      p.calm ? 0 : p.action === 'boost' ? Math.sin(p.clock * 47) * 0.064 * Math.sin(Math.PI * smooth(p.age / 0.90)) : 0,
      p.action === 'jump' ? 0.14 * smooth(p.age / 0.21) : 0,
    ],
  },
  comete: {
    wheels: [
      { x: -0.78, z: -1.18, r: 0.23, wide: 0.11 }, { x: 0.78, z: -1.18, r: 0.23, wide: 0.11 },
      { x: -0.85, z: 0.88, r: 0.35, wide: 0.38 }, { x: 0.85, z: 0.88, r: 0.35, wide: 0.38 },
    ],
    seat: { x: 0, y: 0.15, z: -0.26, tilt: 0.35 },
    build: buildComete,
    flames: [{ x: -0.15, y: 0.45, z: 1.32, tilt: Math.PI / 2 }, { x: 0.15, y: 0.45, z: 1.32, tilt: Math.PI / 2 }],
    chain: null,
  },
};

const PARTS: Record<MachineId, Part> = { frelon: hands, bulldog: deadlift, lame: (r, p, body, trim, _pilot, light) => washer(r, p, body, trim, light), comete: barbecue };

/** The saved ghost has the body and signature part in their rest pose, with an empty seat. */
export function buildGhostMachine(r: Renderer3D, id: MachineId, pilot: PilotId): void {
  const machine = ARCHITECTURES[id];
  const look = LOOKS[pilot];
  machine.build(r, pilot);
  r.material('enamel');
  const rest: Motion = { action: 'rest', age: 0, clock: 0, speed: 0, stage: 0, charge: 0, steer: 0, calm: true };
  if (id === 'lame') washer(r, rest, hex(look.body), hex(look.trim), false, false);
  else PARTS[id](r, rest, hex(look.body), hex(look.trim), pilot, false);
  r.material('matte');
  for (const { x, z, r: radius, wide } of machine.wheels) {
    r.box(x, radius, z, wide, radius * 1.5, radius * 1.5, hex(look.tail), 0.3);
  }
}

/** How the wheels of a machine are driven from outside: spin in radians, steer of the front wheels, bounce in metres. */
export interface WheelDrive { spin: number; steer: number; bounce: (wheel: number) => number }

/** Hold the most readable moment of each moving part when motion is reduced. */
const CALM_AGE: Record<MachineId, Partial<Record<Action, number>>> = {
  frelon: { boost: 0.20, jump: 0.24, landing: 0.18, hit: 0.23, podium: 0.53 },
  bulldog: { boost: 0.32, jump: 0.22, landing: 0.10, hit: 0.19, podium: 0.36 },
  lame: { jump: 0.21, landing: 0.14, hit: 0.13, podium: 0.95 },
  comete: { boost: 0.12, jump: 0.24, landing: 0.25, hit: 0.19, podium: 0.73 },
};

/** What every drawing of a machine shares: its own wheels, its baked body and driver, and its motion part.
 * `body` leans the body alone, after the wheels — the race's springs; zero in the workshop.
 * `inside` draws more in the body's frame, after the motion part: the workshop's chain and flames. */
function machineCore(r: Renderer3D, id: MachineId, pilot: PilotId, m: Motion, drive: WheelDrive, light: boolean,
  body = { lean: 0, dive: 0, drop: 0 }, inside?: (r: Renderer3D) => void, mesh?: KartMesh): void {
  // Hold a clear pose for each action. The wheels still respond to steering.
  if (m.calm) m = { ...m, age: CALM_AGE[id][m.action] ?? 0, clock: 0 };
  const machine = ARCHITECTURES[id];
  const look = LOOKS[pilot];
  const rattle = machine.rattle?.(m);
  const x = rattle?.[0] ?? 0;
  const y = rattle?.[1] ?? 0;
  const drop = m.calm ? 0 : body.drop;
  const lean = m.calm ? 0 : body.lean - m.steer * 0.012;
  const dive = m.calm ? 0 : body.dive + (m.action === 'boost' ? -0.045 * Math.sin(Math.PI * smooth(m.age / 0.64))
    : m.action === 'landing' ? 0.085 * Math.sin(Math.PI * smooth(m.age / 0.35)) : 0);
  const imported = mesh?.(r, m, drive, x, y, drop, lean, dive);
  if (!imported) machine.wheels.forEach(({ x, z, r: radius, wide }, wheel) => {
    r.push();
    r.translate(x, radius + (m.calm ? 0 : drive.bounce(wheel)), z);
    if (z < 0) r.rotateY(drive.steer);
    if (!m.calm) r.rotateX(-drive.spin);
    r.scale(wide, radius, radius);
    drawWheel(r, light);
    r.pop();
  });
  r.push();
  r.translate(0, drop, 0);
  r.rotateZ(lean);
  r.rotateX(dive);
  r.translate(x, y, 0);
  if (!imported) {
    r.still(`machine-${id}-${pilot}`, bake, (into) => {
      machine.build(into, pilot);
      into.push();
      into.translate(machine.seat.x, machine.seat.y, machine.seat.z);
      into.rotateX(machine.seat.tilt);
      drawPilot(into, pilot, 'all');
      into.pop();
    }, 0);
    r.material('enamel');
    PARTS[id](r, m, hex(look.body), hex(look.trim), pilot, light);
  }
  if (id === 'lame') washerWindow(r, m);
  inside?.(r);
  r.pop();
}

/** A machine in the race: its wheels turned by the race, its body and driver baked, its motion part driven by the race's state. */
export function drawRaceMachine(r: Renderer3D, id: MachineId, pilot: PilotId, m: Motion, drive: WheelDrive, light: boolean,
  body = { lean: 0, dive: 0, drop: 0 }, inside?: (r: Renderer3D) => void, mesh?: KartMesh): void {
  machineCore(r, id, pilot, m, drive, light, body, inside, mesh);
}

export function drawWorkshopKart(r: Renderer3D, id: MachineId, pilot: PilotId, pose: MachinePose, fullWheels: boolean, effects = true) {
  const { clock, action, age } = pose;
  const calm = r.reducedMotion;
  const stage = action === 'slide 1' ? 1 : action === 'slide 2' ? 2 : action === 'slide 3' ? 3 : 0;
  const speed = pose.speed ?? (action === 'rest' || action === 'podium' ? 0 : 1);
  const { charge, steer } = slideMotion(action, stage, age, pose.side ?? 1, calm);
  const motion = { ...pose, speed, age, steer, stage, charge, calm };
  const machine = ARCHITECTURES[id];
  machineCore(r, id, pilot, motion, { spin: clock * speed * 60, steer: steer * 0.21, bounce: () => 0 }, !fullWheels, undefined, (r) => {
    if (effects && machine.chain) {
      const chain = CHAINS[pilot];
      const count = Math.min(chain.count, machine.chain.maxLinks ?? chain.count);
      const y = machine.chain.y ?? chain.y;
      const z = machine.chain.z ?? chain.z;
      r.material('cloth');
      for (let i = 0; i < count; i++) {
        const t = i / count;
        box(r, -steer * t * 0.21, y - t * (chain.drop + 0.18) + (calm ? 0 : Math.sin(clock * 13 - i) * t * 0.055),
          z + (i + 0.5) * chain.long, chain.wide, chain.tall, chain.long * 1.06, chain.colors[i % chain.colors.length]);
      }
    }
    if (effects && action === 'boost') {
      r.material('matte');
      r.glow(2.2);
      for (const { x, y, z, tilt } of machine.flames) {
        const long = 0.32 + 0.23 * (calm ? 0.5 : 0.5 + 0.5 * Math.sin(clock * 48 + x));
        r.push();
        r.translate(x, y, z);
        r.rotateX(tilt);
        r.cone(0, long / 2, 0, 0.071, long, hex(0x88ddff));
        r.pop();
      }
      r.glow(0);
    }
  });
}
