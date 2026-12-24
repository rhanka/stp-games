/** The machines and those who drive them. Bodies are cut like folded metal: flat faces, sharp edges. Forward is -z, the ground is y = 0. */
import { bake } from '../../gl3d/bake';
import { latheFaces, type Point2 } from '../../gl3d/faces';
import { soup } from '../../gl3d/surfaces';
import type { Color } from '../../gl/types';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import type { KartId, PilotId } from './state';
import { hex, type Paint, paint, Solid } from './solid';

const METAL = { dark: paint(0x20222e, 'enamel'), frame: paint(0x3a3e50, 'steel'), pipe: paint(0xb9c0d4, 'steel'), glass: paint(0x0c0f18, 'glass'), light: paint(0xf4f8ff, 'matte', 2.2), black: paint(0x14161f, 'rubber'), white: paint(0xf4f4ff, 'satin', 0.15) };

/** Body, its second colour, and the line of light at the tail, which says who it is. */
export const LOOKS: Readonly<Record<PilotId, { body: number; trim: number; tail: number; skin: number; suit: number }>> = {
  nox: { body: 0xe9edf6, trim: 0x1f2a48, tail: 0x37e0ff, skin: 0x8d93a8, suit: 0x1f2a48 },
  vesper: { body: 0x16171f, trim: 0xff2f7d, tail: 0xff2f7d, skin: 0x2a1420, suit: 0x23242f },
  bison: { body: 0xd97a12, trim: 0x2a1c14, tail: 0xff9d1e, skin: 0x4a2f22, suit: 0x33302e },
  moka: { body: 0x2f7d5b, trim: 0xe9e4d2, tail: 0x3dff9a, skin: 0x6c6f78, suit: 0x5b3f2a },
  suie: { body: 0x4a2fa8, trim: 0x101018, tail: 0xa06bff, skin: 0x14151f, suit: 0x191a26 },
  remi: { body: 0xf2c514, trim: 0x1d1f2a, tail: 0xffe14a, skin: 0xb97a55, suit: 0xd9dce6 },
  croc: { body: 0xb3202a, trim: 0xf0ede6, tail: 0xff3b30, skin: 0x5a8f2c, suit: 0x2b2f3a },
};
/** What changes the outline of a machine. */
const SHAPES: Readonly<Record<KartId, { nose: number; wide: number; tall: number; wing: number; wingUp: number; pods: number }>> = {
  lame: { nose: 1.62, wide: 1, tall: 0.92, wing: 0.86, wingUp: 0.98, pods: 1 },
  frelon: { nose: 1.36, wide: 0.86, tall: 1, wing: 0.62, wingUp: 1.12, pods: 0.7 },
  bulldog: { nose: 1.28, wide: 1.22, tall: 1.16, wing: 0.8, wingUp: 0.86, pods: 1.3 },
  comete: { nose: 1.52, wide: 0.94, tall: 1, wing: 0.74, wingUp: 1.06, pods: 1.1 },
};
export const WHEELS = [
  { x: -0.82, z: -0.86, r: 0.31, wide: 0.3 }, { x: 0.82, z: -0.86, r: 0.31, wide: 0.3 }, { x: -0.84, z: 0.8, r: 0.38, wide: 0.44 }, { x: 0.84, z: 0.8, r: 0.38, wide: 0.44 },
] as const;
export const PIPES = [-0.2, 0.2] as const;
export const PIPE = { y: 0.52, z: 1.3 };

/** An outline across the machine, given by its right half from the bottom to the top. */
const ring = (z: number, half: readonly (readonly [number, number])[], x = 0): Vec3[] =>
  [...half.map(([w, y]): Vec3 => [x + w, y, z]), ...[...half].reverse().map(([w, y]): Vec3 => [x - w, y, z])];

function buildBody(kart: KartId, pilot: PilotId): Solid {
  const { nose, wide: w, tall: t, wing, wingUp, pods } = SHAPES[kart];
  const look = LOOKS[pilot];
  const solid = new Solid();
  const [body, trim, tail] = [paint(look.body, 'enamel'), paint(look.trim, 'enamel'), paint(look.tail, 'matte', 1.7)];
  // The belly, the nose like a blade, the cockpit, the engine.
  solid.loft(METAL.dark, [ring(-1.05, [[0.4, 0.13], [0.46, 0.22]]), ring(1.12, [[0.5, 0.13], [0.56, 0.24]])]);
  solid.loft(body, [
    ring(-nose, [[0.2 * w, 0.16], [0.16 * w, 0.2]]), ring(-1.0, [[0.36 * w, 0.17], [0.36 * w, 0.28], [0.2 * w, 0.4 * t]]),
    ring(-0.42, [[0.46 * w, 0.18], [0.48 * w, 0.4], [0.32 * w, 0.62 * t]]),
  ]);
  solid.loft(trim, [ring(-nose + 0.1, [[0.05, 0.2], [0.05, 0.225]]), ring(-1.0, [[0.09, 0.3], [0.08, 0.42 * t]]), ring(-0.42, [[0.12, 0.4], [0.1, 0.645 * t]])]);
  solid.loft(METAL.glass, [ring(-0.44, [[0.3 * w, 0.58 * t], [0.24 * w, 0.62 * t]]), ring(-0.3, [[0.24 * w, 0.6 * t], [0.18 * w, 0.8 * t]])]);
  solid.loft(body, [ring(0.34, [[0.46 * w, 0.2], [0.44 * w, 0.56], [0.26 * w, 0.84 * t]]), ring(0.74, [[0.44 * w, 0.2], [0.4 * w, 0.56], [0.22 * w, 0.78 * t]]), ring(1.16, [[0.34 * w, 0.26], [0.3 * w, 0.44], [0.16 * w, 0.52]])]);
  // Side pods, open at the front, with a line of the second colour.
  for (const side of [-1, 1]) {
    const x = side * 0.62;
    solid.loft(body, [
      ring(-0.42, [[0.15 * pods, 0.2], [0.17 * pods, 0.44]], x), ring(0.1, [[0.2 * pods, 0.17], [0.22 * pods, 0.4], [0.12 * pods, 0.54 * t]].slice(0, 2) as [number, number][], x), ring(0.42, [[0.12 * pods, 0.18], [0.1 * pods, 0.42]], x * 0.92),
    ]);
    solid.box(METAL.black, [x - 0.12 * pods, 0.24, -0.45], [x + 0.12 * pods, 0.4, -0.41]);
    solid.box(METAL.light, [side * 0.36 * w - 0.07, 0.27, -1.09], [side * 0.36 * w + 0.07, 0.34, -1.02]);
    // Arms to the wheels.
    for (const { x: wx, z, r } of WHEELS) if (wx * side > 0) solid.box(METAL.frame, [Math.min(side * 0.3, wx), r - 0.05, z - 0.05], [Math.max(side * 0.3, wx), r + 0.03, z + 0.05]);
    // The wing in front, and its ends.
    solid.box(trim, [side > 0 ? 0.62 * w : -0.72 * w, 0.1, -nose - 0.02], [side > 0 ? 0.72 * w : -0.62 * w, 0.3, -nose + 0.32]);
  }
  solid.box(trim, [-0.66 * w, 0.11, -nose - 0.02], [0.66 * w, 0.15, -nose + 0.26]);
  // The wing behind: it carries the line of light.
  const up = wingUp * t;
  for (const side of [-1, 1]) {
    solid.loft(METAL.frame, [ring(0.92, [[0.03, 0.5], [0.03, 0.6]], side * 0.3), ring(1.22, [[0.03, up - 0.08], [0.03, up]], side * 0.3)]);
    solid.loft(trim, [ring(0.94, [[0.025, up - 0.06], [0.025, up + 0.1]], side * wing), ring(1.42, [[0.025, up - 0.16], [0.025, up + 0.2]], side * wing)]);
  }
  solid.loft(body, [ring(0.96, [[wing, up - 0.02], [wing, up + 0.01]]), ring(1.36, [[wing, up + 0.05], [wing, up + 0.12]])]);
  solid.box(tail, [-wing + 0.03, up + 0.035, 1.35], [wing - 0.03, up + 0.115, 1.4]);
  solid.box(METAL.dark, [-0.62, 0.2, 1.1], [0.62, 0.36, 1.24]);
  for (const side of [-1, 1]) solid.box(tail, [side > 0 ? 0.34 : -0.6, 0.25, 1.22], [side > 0 ? 0.6 : -0.34, 0.31, 1.26]);
  for (const x of PIPES) for (const [r, z0, z1, p] of [[0.075, 0.95, PIPE.z, METAL.pipe], [0.055, PIPE.z - 0.05, PIPE.z + 0.006, METAL.black]] as const) {
    const pipe = (z: number) => Array.from({ length: 8 }, (_, i): Vec3 => [x + Math.cos((i / 8) * Math.PI * 2) * r, PIPE.y + Math.sin((i / 8) * Math.PI * 2) * r, z]);
    solid.loft(p, [pipe(z0), pipe(z1)]);
  }
  // The seat.
  solid.loft(METAL.dark, [ring(0.24, [[0.24, 0.3], [0.27, 0.5], [0.2, 0.98]]), ring(0.34, [[0.22, 0.3], [0.25, 0.5], [0.17, 0.96]])]);
  return solid;
}

/** The trunk and the arms on the wheel; and a head that one knows from behind, with a face for who stands in front. */
function drawPilot(r3: Renderer3D, id: PilotId, part: 'all' | 'trunk' | 'head'): void {
  const look = LOOKS[id];
  const [suit, skin, tail, trim] = [paint(look.suit, 'cloth'), paint(look.skin, id === 'croc' ? 'skin' : 'fur'), paint(look.tail, 'matte', 1.1), paint(look.trim, 'enamel')];
  const solid = new Solid();
  const big = id === 'bison' ? 1.28 : id === 'suie' ? 0.88 : 1;
  if (part !== 'head') {
  solid.loft(suit, [0.42, 0.72, 0.98].map((y, i): Vec3[] => {
    const [w, d] = [[0.17, 0.13], [0.24, 0.15], [0.17, 0.1]][i];
    return [[-w * big, y, 0.06 - d], [w * big, y, 0.06 - d], [w * big, y, 0.06 + d], [-w * big, y, 0.06 + d]];
  }));
  for (const side of [-1, 1]) {
    const limb = (paint: Paint, from: Vec3, to: Vec3, r: number) => solid.loft(paint, [from, to].map(([x, y, z]): Vec3[] => [[x - r, y, z], [x, y + r, z], [x + r, y, z], [x, y - r, z]]));
    limb(suit, [side * 0.25 * big, 0.88, 0.02], [side * 0.33 * big, 0.7, -0.2], 0.085 * big);
    limb(suit, [side * 0.33 * big, 0.7, -0.2], [side * 0.15, 0.76, -0.42], 0.07 * big);
    solid.box(METAL.black, [side * 0.15 - 0.055, 0.71, -0.48], [side * 0.15 + 0.055, 0.82, -0.38]);
  }
  // A stripe on the back, in the colour of the tail.
  solid.box(tail, [-0.025, 0.5, 0.2], [0.025, 0.94, 0.215]);
  }
  if (part === 'trunk') {
    solid.draw(r3);
    return;
  }
  const y = 1.2 + (big - 1) * 0.2;
  const spike = (paint: Paint, foot: Vec3, tip: Vec3, r: number, thin = r) => solid.loft(paint, [[[foot[0] - r, foot[1], foot[2] - thin], [foot[0] + r, foot[1], foot[2] - thin], [foot[0] + r, foot[1], foot[2] + thin], [foot[0] - r, foot[1], foot[2] + thin]],
    [[tip[0] - 0.012, tip[1], tip[2] - 0.012], [tip[0] + 0.012, tip[1], tip[2] - 0.012], [tip[0] + 0.012, tip[1], tip[2] + 0.012], [tip[0] - 0.012, tip[1], tip[2] + 0.012]]]);
  /** A helmet: flat sides, a chin, a dark visor. */
  const helmet = (shell: Paint, r: number) => {
    const at = (h: number, w: number, front: number, back: number): Vec3[] => [[-w * 0.55, y + h, -front], [w * 0.55, y + h, -front], [w, y + h, -front * 0.4], [w, y + h, back * 0.5], [w * 0.55, y + h, back], [-w * 0.55, y + h, back], [-w, y + h, back * 0.5], [-w, y + h, -front * 0.4]];
    solid.loft(shell, [at(-0.2, r * 0.68, r * 1.05, r * 0.7), at(-0.08, r, r * 1.12, r), at(0.1, r, r, r * 1.06), at(0.2, r * 0.76, r * 0.62, r * 0.8), at(0.245, r * 0.4, r * 0.3, r * 0.42)]);
    solid.loft(METAL.glass, [at(-0.07, r * 1.01, r * 1.16, -r * 0.2), at(0.09, r * 1.01, r * 1.05, -r * 0.2)]);
    solid.loft(tail, [at(-0.02, r * 1.015, -r * 0.5, r * 1.07), at(0.02, r * 1.015, -r * 0.5, r * 1.07)]);
  };
  /** The head of a beast: a skull and a snout. */
  const head = (r: number, snout: number) => {
    const at = (z: number, w: number, h: number, up = 0): Vec3[] => [[-w, y - h * 0.8 + up, z], [w, y - h * 0.8 + up, z], [w * 1.05, y + up, z], [w * 0.6, y + h + up, z], [-w * 0.6, y + h + up, z], [-w * 1.05, y + up, z]];
    solid.loft(skin, [at(-r - snout, r * 0.34, r * 0.34, -0.06), at(-r * 0.8, r * 0.6, r * 0.6, -0.03), at(-r * 0.4, r, r * 0.95), at(r * 0.5, r, r), at(r, r * 0.6, r * 0.65)]);
  };
  /** Two eyes, half closed: nobody here is impressed. */
  const eyes = (z: number, up: number, apart: number, light: Paint, size = 1) => {
    for (const side of [-1, 1]) {
      solid.box(METAL.white, [side * apart - 0.06 * size, y + up - 0.035 * size, z - 0.012], [side * apart + 0.06 * size, y + up + 0.04 * size, z + 0.05]);
      solid.box(light, [side * apart - 0.026 * size, y + up - 0.035 * size, z - 0.022], [side * apart + 0.026 * size, y + up + 0.026 * size, z + 0.04]);
      solid.box(skin, [side * apart - 0.075 * size, y + up + 0.012 * size, z - 0.034], [side * apart + 0.075 * size, y + up + 0.06 * size, z + 0.05]);
    }
  };
  if (id === 'nox') {
    helmet(paint(look.body, 'enamel'), 0.235);
    for (const side of [-1, 1]) {
      spike(skin, [side * 0.15, y + 0.17, 0.02], [side * 0.23, y + 0.5, 0.05], 0.075, 0.045);
      spike(METAL.black, [side * 0.225, y + 0.43, 0.05], [side * 0.25, y + 0.62, 0.07], 0.018);
    }
  } else if (id === 'vesper') {
    helmet(paint(0x1b1c26, 'enamel'), 0.235);
  } else if (id === 'bison') {
    head(0.27, 0.16);
    eyes(-0.27, 0.03, 0.13, METAL.black, 0.9);
    for (const side of [-1, 1]) solid.box(METAL.black, [side * 0.05 - 0.022, y - 0.15, -0.46], [side * 0.05 + 0.022, y - 0.1, -0.42]);
    solid.box(METAL.pipe, [-0.06, y - 0.24, -0.47], [0.06, y - 0.2, -0.43]); // a ring in the nose
    for (const side of [-1, 1]) {
      const horn = [[0.24, 0.1, 0.075], [0.42, 0.13, 0.06], [0.5, 0.36, 0.015]] as const;
      solid.loft(paint(0xe9dcc0, 'satin'), horn.map(([x, up, r]): Vec3[] => [[side * x - r, y + up - r, -r], [side * x + r, y + up + r, -r], [side * x + r, y + up + r, r], [side * x - r, y + up - r, r]]));
    }
  } else if (id === 'moka') {
    head(0.24, 0.13);
    solid.box(paint(0x23242c, 'fur'), [-0.255, y - 0.07, -0.26], [0.255, y + 0.06, -0.02]);
    solid.box(paint(0x7a4a22, 'cloth'), [-0.265, y + 0.05, -0.2], [0.265, y + 0.12, 0.25]);
    for (const side of [-1, 1]) spike(skin, [side * 0.16, y + 0.15, 0.03], [side * 0.22, y + 0.34, 0.03], 0.07, 0.04);
    eyes(-0.27, 0, 0.1, METAL.black);
    solid.box(METAL.black, [-0.04, y - 0.12, -0.41], [0.04, y - 0.05, -0.35]);
  } else if (id === 'suie') {
    head(0.2, 0.05);
    eyes(-0.215, 0.06, 0.1, METAL.black, 1.1);
    solid.loft(paint(0xd9a21c, 'satin'), [[[-0.07, y - 0.08, -0.22], [0.07, y - 0.08, -0.22], [0.05, y + 0.04, -0.22], [-0.05, y + 0.04, -0.22]], [[-0.01, y - 0.09, -0.5], [0.01, y - 0.09, -0.5], [0.01, y - 0.07, -0.5], [-0.01, y - 0.07, -0.5]]]);
    for (let i = 0; i < 4; i++) spike(i % 2 ? tail : skin, [0, y + 0.13 - i * 0.03, -0.08 + i * 0.09], [0, y + 0.46 - i * 0.07, 0.12 + i * 0.13], 0.05, 0.04);
  } else if (id === 'remi') {
    head(0.215, 0.01);
    eyes(-0.2, 0.0, 0.085, METAL.black, 0.8);
    solid.box(paint(0x7a3f30, 'skin'), [-0.05, y - 0.12, -0.235], [0.07, y - 0.105, -0.2]);
    solid.loft(paint(0x22262f, 'cloth'), [[0.05, 0.24], [0.17, 0.225], [0.25, 0.12]].map(([up, r]): Vec3[] => [[-r, y + up, -r], [r, y + up, -r], [r, y + up, r], [-r, y + up, r]]));
    solid.box(paint(0x22262f, 'cloth'), [-0.16, y + 0.05, 0.2], [0.16, y + 0.085, 0.42]); // worn backwards
    for (const side of [-1, 1]) solid.box(trim, [side > 0 ? 0.21 : -0.31, y - 0.13, -0.08], [side > 0 ? 0.31 : -0.21, y + 0.11, 0.12]);
    solid.box(tail, [-0.27, y + 0.24, -0.02], [0.27, y + 0.285, 0.05]);
  } else {
    head(0.235, 0.34);
    eyes(-0.2, 0.17, 0.12, METAL.black, 1.1);
    for (let i = 0; i < 4; i++) spike(paint(0xd9c23a, 'satin'), [0, y + 0.17 - i * 0.1, 0.0 + i * 0.08], [0, y + 0.38 - i * 0.12, 0.14 + i * 0.12], 0.05, 0.07);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) spike(METAL.light, [side * 0.09, y - 0.17, -0.34 - i * 0.07], [side * 0.09, y - 0.24, -0.34 - i * 0.07], 0.018);
  }
  solid.draw(r3);
}

/** The whole machine with who drives it: one model. */
export function drawMachine(r3: Renderer3D, kart: KartId, pilot: PilotId): void {
  r3.still(`${kart}-${pilot}`, bake, (into) => {
    buildBody(kart, pilot).draw(into);
    drawPilot(into, pilot, 'all');
  }, 0);
}
/** The same, with a head that turns by itself: `turn` is in radians, to the right. */
/** The best race of before: its machine as clear glass. */
export function createGhost(kart: KartId, pilot: PilotId): (r3: Renderer3D) => void {
  const solid = buildBody(kart, pilot);
  return (r3) => {
    solid.draw(r3, 0.3);
    const tail = hex(LOOKS[pilot].tail, 0.35);
    r3.material('matte');
    for (const { x, z, r, wide } of WHEELS) r3.box(x, r, z, wide, r * 1.5, r * 1.5, tail, 0.3);
  };
}
export function drawMachineAlive(r3: Renderer3D, kart: KartId, pilot: PilotId, turn: number, tilt: number): void {
  r3.still(`${kart}-${pilot}-open`, bake, (into) => {
    buildBody(kart, pilot).draw(into);
    drawPilot(into, pilot, 'trunk');
  }, 0);
  r3.push();
  r3.translate(0, 1, 0);
  r3.rotateY(-turn);
  r3.rotateZ(-tilt);
  r3.translate(0, -1, 0);
  r3.still(`head-${pilot}`, bake, (into) => drawPilot(into, pilot, 'head'), 0);
  r3.pop();
}

/** What floats behind each one: a scarf, a braid, a tail. Links of a chain: how many, how large, their colours, and where the first one holds. */
export const CHAINS: Readonly<Record<PilotId, { count: number; wide: number; tall: number; long: number; colors: readonly Color[]; y: number; z: number; drop: number }>> = {
  nox: { count: 5, wide: 0.17, tall: 0.03, long: 0.2, colors: [hex(0x37e0ff), hex(0x1fa9cf)], y: 0.99, z: 0.2, drop: 0.05 },
  vesper: { count: 6, wide: 0.13, tall: 0.11, long: 0.15, colors: [hex(0xff2f7d), hex(0xc91d5e)], y: 1.06, z: 0.24, drop: 0.16 },
  bison: { count: 3, wide: 0.24, tall: 0.04, long: 0.18, colors: [hex(0xb3202a), hex(0xe9dcc0)], y: 1.0, z: 0.24, drop: 0.1 },
  moka: { count: 6, wide: 0.2, tall: 0.18, long: 0.16, colors: [hex(0x8d9099), hex(0x23242c)], y: 0.66, z: 0.42, drop: -0.24 },
  suie: { count: 4, wide: 0.2, tall: 0.03, long: 0.22, colors: [hex(0xa06bff), hex(0x6a3fd0)], y: 1.0, z: 0.18, drop: 0.02 },
  remi: { count: 5, wide: 0.18, tall: 0.03, long: 0.17, colors: [hex(0xf4f4ff), hex(0x16171f)], y: 0.98, z: 0.2, drop: 0.06 },
  croc: { count: 6, wide: 0.24, tall: 0.18, long: 0.18, colors: [hex(0x5a8f2c), hex(0x4a7a22)], y: 0.62, z: 0.42, drop: -0.12 },
};

/** The mesh of `lathe`, without what a finger needs: nobody touches a wheel, and the game does not download the rest of `shapes.ts`. */
function turned(profile: readonly Point2[], sides: number) {
  const { points, indices } = latheFaces(profile, sides);
  return soup(points.flatMap((point) => point.slice(0, 3)), points.flatMap((point) => point.slice(3)), indices);
}

/** A tyre of radius 1 and width 1, along x. `light`: a quarter of the triangles, for a machine that is far away and for a slow device. */
export function drawWheel(r3: Renderer3D, light = false): void {
  const sides = light ? 9 : 18;
  r3.still(light ? 'wheel-light' : 'wheel', bake, (into) => {
    into.rotateZ(Math.PI / 2);
    into.material('rubber');
    into.mesh(turned(light ? [[0.62, -0.5], [1, -0.42], [1, 0.42], [0.62, 0.5]] : [[0.62, -0.5], [0.88, -0.5], [1, -0.34], [1, 0.34], [0.88, 0.5], [0.62, 0.5]], sides), 0, 0, 0, hex(0x262a38));
    // A pale line on the side of the tyre: the wheel reads on a dark road.
    if (!light) for (const side of [-1, 1]) into.mesh(turned([[0.7, -0.012], [0.8, -0.012], [0.8, 0.012], [0.7, 0.012], [0.7, -0.012]], sides), 0, side * 0.505, 0, hex(0xc9d2ea));
    into.material('steel');
    into.mesh(turned([[0, -0.36], [0.62, -0.42], [0.62, 0.42], [0, 0.36]], light ? 5 : 9), 0, 0, 0, hex(0x8a93ab));
    // Five spokes: one sees that it turns.
    for (let i = 0; i < (light ? 3 : 5); i++) {
      into.push();
      into.rotateY((i / (light ? 3 : 5)) * Math.PI * 2);
      into.box(0.32, 0, 0, 0.5, 0.94, light ? 0.2 : 0.13, hex(0x2a2e3b), 0);
      into.pop();
    }
  }, 0);
}
