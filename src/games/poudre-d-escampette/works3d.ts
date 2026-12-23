/** What people and the frost have put on the mountain: chalets, lift, tunnel of ice, bridge, road, arches. Then the models that move, used many times. */
import type { Model } from '../../gl3d/renderer';
import { Sculptor } from './sculptor';
import { BRIDGE, cableAt, liftX, PIECE, ROAD, type Slope, type Thing, TUNNEL } from './slope';

const [SNOW, INK, RED, TEAL, YELLOW, WHITE] = [0xf4f9ff, 0x2b2f55, 0xff4a45, 0x1fb6c4, 0xffc62e, 0xffffff];
const WINDOW = 0xffc861;

/** A beam between two places that differ by their height and their depth, or across. */
function beam(o: Sculptor, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, thick: number) {
  const [dx, dy, dz] = [x1 - x0, y1 - y0, z1 - z0];
  const flat = Math.hypot(dx, dz);
  o.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(-dx, -dz));
  o.box(0, 0, 0, thick, thick, Math.hypot(flat, dy), -Math.atan2(dy, flat));
}

const PINE = { dark: 0x17544f, light: 0x2b7a62, trunk: 0x6a4a3a };
export function drawPine(o: Sculptor, x: number, y: number, z: number, size: number, tone: number) {
  o.at(x, y - 0.3, z, tone * 6.28, size);
  o.paint(PINE.trunk, 'earth').ring(0.26, 0, 0.2, 1.6, 5);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const share = i / tiers;
    const wide = 2.05 * (1 - share * 0.72) * (1 + 0.1 * Math.sin(tone * 40 + i * 2));
    const low = 1 + i * 1.32;
    const tall = 2.1 - share * 0.5;
    const middle = 0.52;
    o.paint(i % 2 ? PINE.light : PINE.dark, 'leaf').ring(wide, low, wide * middle, low + tall * (1 - middle), 8, 0.3);
    o.paint(SNOW, 'felt').ring(wide * (middle + 0.14), low + tall * (1 - middle) - 0.12, 0, low + tall, 8, 0.24);
  }
}

function drawChalet(o: Sculptor, x: number, y: number, z: number, size: number, turn: number, tone: number, lit: number) {
  const wood = [0xa8663a, 0x8a4f33, 0xb5743f][Math.floor(tone * 3)];
  o.at(x, y, z, turn, size);
  o.paint(0xa9b3c4, 'stone').box(0, 0.2, 0, 4.5, 2.4, 3.7);
  o.paint(wood, 'wood').box(0, 2.3, 0, 4.3, 2, 3.5);
  // The gable, in steps that the roof hides, then the roof under its snow.
  o.box(0, 3.55, 0, 2.7, 0.7, 3.3).box(0, 4.1, 0, 1.3, 0.6, 3.3);
  for (const side of [-1, 1]) {
    o.paint(0x5f3527, 'wood').box(side * 1.38, 3.92, 0, 3.3, 0.16, 4.7, 0, -side * 0.6);
    o.paint(SNOW, 'felt').box(side * 1.4, 4.18, 0, 3.25, 0.38, 4.8, 0, -side * 0.6);
  }
  o.paint(0x8b93a6, 'stone').box(1.1, 4.7, 0.6, 0.55, 1.5, 0.55);
  o.paint(SNOW, 'felt').box(1.1, 5.5, 0.6, 0.72, 0.24, 0.72);
  o.paint(0x5f3527, 'wood').box(0, 1.5, 2.15, 4.4, 0.12, 0.9).box(0, 1.95, 2.55, 4.4, 0.1, 0.08);
  for (let i = -2; i <= 2; i++) o.box(i * 1.05, 1.72, 2.55, 0.1, 0.5, 0.08);
  const shutter = [RED, TEAL, 0x3f9d5a][Math.floor(tone * 7) % 3];
  for (const [wx, wy, face] of [[-1.15, 2.4, 1], [1.15, 2.4, 1], [0, 3.6, 1], [-1.15, 2.4, -1], [1.15, 2.4, -1]] as const) {
    const wz = face * (wy > 3 ? 1.67 : 1.77);
    o.paint(WINDOW, 'matte', lit).box(wx, wy, wz, 0.75, 0.75, 0.06);
    if (wy < 3) o.paint(shutter, 'satin').box(wx - 0.55, wy, wz, 0.3, 0.85, 0.1).box(wx + 0.55, wy, wz, 0.3, 0.85, 0.1);
  }
  o.paint(0x5f3527, 'wood').box(0, 0.75, 1.88, 0.9, 1.4, 0.08);
}

/** Two pillars in stripes and a beam with squares: the start and the finish. */
function drawArch(o: Sculptor, slope: Slope, s: number, finish: boolean) {
  const middle = slope.centre(s);
  const wide = slope.half(s) + 0.6;
  let top = 0;
  for (const side of [-1, 1]) top = Math.max(top, slope.soil(middle + side * wide, s) + 6.6);
  for (const side of [-1, 1]) {
    const x = middle + side * wide;
    const y = slope.soil(x, s) - 0.3;
    o.at(x, y, -s);
    const parts = 6;
    for (let i = 0; i < parts; i++) {
      const tall = (top - y) / parts;
      o.paint(i % 2 ? WHITE : finish ? RED : TEAL, 'enamel').ring(0.55, i * tall, 0.55, (i + 1) * tall, 8);
    }
    o.paint(YELLOW, 'enamel').ball(0, top - y + 0.4, 0, 0.75);
  }
  o.at(middle, top, -s);
  const count = 14;
  const cell = (wide * 2) / count;
  for (let i = 0; i < count; i++) for (let j = 0; j < 2; j++) o.paint((i + j) % 2 ? INK : WHITE, 'cloth').box(-wide + (i + 0.5) * cell, -0.35 - j * 0.65, 0, cell, 0.65, 0.3);
  o.paint(finish ? RED : TEAL, 'cloth').box(0, 0.12, 0, wide * 2, 0.3, 0.4);
  if (!finish) return;
  // They came to see that: round people in bright coats.
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    const at = s - 12 + i * 1.05;
    const x = slope.centre(at) + side * (slope.half(at) + 1.9 + (i % 3) * 0.7);
    drawFan(o, x, slope.soil(x, at), -at, i);
  }
}

function drawFan(o: Sculptor, x: number, y: number, z: number, i: number) {
  o.at(x, y, z, x, 0.85 + (i % 4) * 0.12);
  o.paint([RED, TEAL, YELLOW, 0x7a4fe0, 0xff7fb0][i % 5], 'cloth').ring(0.42, 0, 0.3, 0.9, 7).ring(0.3, 0.9, 0, 1.05, 7);
  o.paint([0x9a6a42, 0xf0d2b4, 0x6b6f86, 0xf08a3c][i % 4], 'fur').ball(0, 1.2, 0, 0.3);
  o.paint([YELLOW, WHITE, RED][i % 3], 'cloth').ring(0.31, 1.27, 0.12, 1.55, 7).ball(0, 1.6, 0, 0.12);
  // Arms in the air, all of them.
  o.paint([RED, TEAL, YELLOW, 0x7a4fe0, 0xff7fb0][i % 5], 'cloth').box(-0.45, 1.1, 0, 0.16, 0.6, 0.16, 0, 0.5).box(0.45, 1.1, 0, 0.16, 0.6, 0.16, 0, -0.5);
}

/** A tube of ice, light at both ends. */
function drawTunnel(o: Sculptor, slope: Slope, k: number) {
  const from = k * PIECE + TUNNEL.from + 2;
  const long = 4;
  const count = Math.floor((TUNNEL.to - TUNNEL.from - 3) / long);
  const parts = 9;
  for (let i = 0; i < count; i++) {
    const s = from + (i + 0.5) * long;
    const x = slope.centre(s);
    const y = slope.soil(x, s);
    const tip = -Math.atan((slope.soil(slope.centre(s + 2), s + 2) - slope.soil(slope.centre(s - 2), s - 2)) / 4);
    const end = i === 0 || i === count - 1;
    const radius = end ? 6.5 : 6.1;
    o.at(x, y, -s, Math.atan(-slope.drift(s)));
    for (let n = 0; n < parts; n++) {
      const angle = ((n + 0.5) / parts) * Math.PI;
      const [px, py] = [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.92 + 0.35];
      o.paint(end ? SNOW : (n + i) % 2 ? 0x8fd6f4 : 0xb9e9fb, end ? 'felt' : 'enamel', end ? 0 : 0.2);
      o.box(px, py, 0, 0.7, (Math.PI * radius) / parts + 0.25, long + 0.15, tip, angle);
      if (n > 1 && n < 7) o.paint(SNOW, 'felt').box(px * 1.13, py * 1.13, 0, 0.7, (Math.PI * radius) / parts + 0.7, long + 0.15, tip, angle);
    }
    if (end) for (let n = 0; n < 7; n++) o.paint(0xc8effc, 'enamel', 0.15).ring(0, 3.6 - (n % 3) * 0.5 + (3 - Math.abs(n - 3)) * 0.35, 0.16, 5.4 - Math.abs(n - 3) * 0.2, 5, 0, -3.3 + n * 1.1);
    else for (const side of [-1, 1]) {
      // Crystals that shine by themselves.
      const at = side * 4.5;
      const color = [0xff7ad9, 0x5ff0e0, 0xffe27a][(i + (side > 0 ? 1 : 0)) % 3];
      o.paint(color, 'enamel', 0.7).ring(0.28, 0.9, 0, 2.2 + (i % 2) * 0.6, 5, 0, at, 0.4).ring(0.2, 0.9, 0, 1.7, 5, 0, at + side * 0.3, -0.4);
    }
  }
}

function drawBridge(o: Sculptor, slope: Slope, k: number) {
  for (const side of [-1, 1]) {
    let last: [number, number, number] | null = null;
    for (let at = BRIDGE.from - 1; at <= BRIDGE.to + 1; at += 4) {
      const s = k * PIECE + at;
      const x = slope.centre(s) + side * (BRIDGE.half + 0.15);
      const y = slope.soil(slope.centre(s), s);
      o.at(x, y, -s);
      o.paint(0x9b5a35, 'wood').box(0, 0.3, 0, 0.2, 2, 0.2);
      o.paint(SNOW, 'felt').box(0, 1.36, 0, 0.3, 0.16, 0.3);
      if (last) {
        o.paint(RED, 'cloth');
        for (const high of [0.6, 1.1]) beam(o, last[0], last[1] + high, last[2], x, y + high, -s, 0.09);
        // Ice that hangs under the deck.
        o.at(x, y, -s + 2);
        o.paint(0xa6e0f6, 'enamel', 0.1).ring(0, -4.5 - (at % 3), 0.9, -0.5, 6, 0, side * 0.5);
      }
      last = [x, y, -s];
    }
  }
}

/** The post bus waits: it has seen others. */
function drawRoad(o: Sculptor, slope: Slope, k: number) {
  const s = k * PIECE + ROAD.from + ROAD.long / 2;
  const middle = slope.centre(s);
  const y = slope.soil(middle, s);
  o.paint(WHITE, 'satin');
  for (let i = -5; i <= 5; i++) {
    const x = middle + i * 3;
    o.at(x, slope.soil(x, s) + 0.02, -s).box(0, 0, 0, 1.5, 0.04, 0.22);
  }
  const side = k % 2 ? 1 : -1;
  const x = middle + side * (slope.half(s) + 7);
  o.at(x, Math.max(y, slope.soil(x, s)) + 0.1, -s + 1.8, side * 0.05);
  o.paint(YELLOW, 'enamel').box(0, 1.35, 0, 7, 1.9, 2.5).paint(WHITE, 'enamel').box(0, 2.45, 0, 6.8, 0.5, 2.4);
  o.paint(SNOW, 'felt').box(0, 2.85, 0, 6.6, 0.3, 2.3);
  for (let i = 0; i < 5; i++) o.paint(0x39466f, 'enamel').box(-2.6 + i * 1.3, 1.75, 0, 1, 0.8, 2.56);
  o.box(0, 1.75, 0, 7.06, 0.8, 2);
  o.paint(RED, 'enamel').box(0, 0.75, 0, 7.05, 0.2, 2.56);
  for (const wx of [-2.2, 2.2]) o.paint(INK).box(wx, 0.45, 0, 0.9, 0.9, 2.6);
}

function drawLift(o: Sculptor, slope: Slope, k: number) {
  const s = k * PIECE;
  const x = liftX(slope, s);
  const y = slope.soil(x, s);
  const top = cableAt(slope, s);
  const next = s + PIECE;
  o.at(x, y, -s);
  o.paint(0x5d6b8c, 'steel').ring(0.34, -0.5, 0.2, top - y + 0.2, 6);
  o.paint(YELLOW, 'enamel').box(0, top - y + 0.25, 0, 3.4, 0.28, 0.4).paint(INK).box(-1.5, top - y + 0.02, 0, 0.12, 0.22, 1.2).box(1.5, top - y + 0.02, 0, 0.12, 0.22, 1.2);
  o.paint(SNOW, 'felt').box(0, top - y + 0.48, 0, 3.5, 0.18, 0.5);
  o.paint(0x3a4468);
  for (const side of [-1.5, 1.5]) beam(o, x + side, top, -s, liftX(slope, next) + side, cableAt(slope, next), -next, 0.075);
}

export function drawWorks(o: Sculptor, slope: Slope, k: number, night: boolean) {
  const { idea, ramp } = slope.piece(k);
  const last = Math.floor(slope.length / PIECE);
  drawLift(o, slope, k);
  if (k === 0) drawArch(o, slope, 13, false);
  if (k === last) drawArch(o, slope, slope.length, true);
  if (idea === 'u') drawTunnel(o, slope, k);
  else if (idea === 'p') drawBridge(o, slope, k);
  else if (idea === 'x') drawRoad(o, slope, k);
  if (!ramp) return;
  const steps = 6;
  // Boxes that overlap: a lip of packed snow with a bright edge.
  o.at(0, 0, 0);
  for (let i = 0; i < steps; i++) {
    const s = ramp.s + ((i + 0.5) * ramp.long) / steps;
    const [a, b] = [slope.ground(ramp.x, s - 0.6), slope.ground(ramp.x, Math.min(s + 0.6, ramp.s + ramp.long))];
    const edge = i === steps - 1;
    o.paint(edge ? 0xff4f7b : i % 2 ? 0xc3dbf8 : 0xd9e8fb, edge ? 'enamel' : 'felt', edge && night ? 0.4 : 0);
    o.box(ramp.x, (a + b) / 2 - 0.9, -s, ramp.half * 2, 1.8, ramp.long / steps + 0.12, -Math.atan2(b - a, 1.2));
  }
  // Arrows on small flags: it is seen from far away.
  for (const side of [-1, 1]) {
    const x = ramp.x + side * (ramp.half + 0.3);
    o.at(x, slope.soil(x, ramp.s + 6), -ramp.s - 6);
    o.paint(INK).ring(0.05, 0, 0.05, 2.9, 5);
    o.paint(0xff4f7b, 'cloth', night ? 0.5 : 0).box(side * 0.4, 2.5, 0, 0.8, 0.7, 0.05);
  }
}

export function drawStanding(o: Sculptor, slope: Slope, { kind, x, s, size, tone }: Thing, night: boolean): boolean {
  const y = slope.soil(x, s);
  const side = x > slope.centre(s) ? 1 : -1;
  if (kind === 'chalet') drawChalet(o, x, y - 0.4, -s, size, -side * (0.75 + 0.5 * tone), tone, night ? 0.95 : 0.35);
  else if (kind === 'torch') {
    o.at(x, y, -s);
    o.paint(0x7a4a30, 'wood').ring(0.08, -0.2, 0.12, 1.7, 5);
    o.paint(INK).ring(0.12, 1.65, 0.2, 1.85, 6);
    o.paint(0xff9a2a, 'matte', 1).ring(0.17, 1.85, 0.2, 2.05, 6).ring(0.2, 2.05, 0, 2.6, 6);
  } else if (kind === 'post') {
    o.at(x, y, -s);
    o.paint(INK).ring(0.05, -0.2, 0.05, 1.3, 5);
    o.paint(side > 0 ? 0xff5a3c : 0x24b8c8, 'enamel').ring(0.13, 1.3, 0.13, 1.75, 6);
  } else return false;
  return true;
}

// Used many times: made once ----------------------------------------------------------------------------------------------

const once = (draw: (o: Sculptor) => void) => () => {
  const o = new Sculptor(600);
  draw(o);
  return o.model();
};

const flag = (color: number): (() => Model) => once((o) => {
  o.paint(color, 'enamel').ring(0.05, -0.3, 0.05, 1.9, 6);
  o.box(0.45, 1.35, 0, 0.8, 0.85, 0.04).paint(WHITE, 'enamel').box(0.45, 1.35, 0, 0.82, 0.22, 0.055);
});

export const MODELS = {
  red: flag(0xff3b4e),
  blue: flag(0x2468f2),
  chair: once((o) => {
    o.paint(0x3a4468, 'steel').box(0, -0.9, 0, 0.08, 1.8, 0.08).box(0, -1.8, 0.1, 1.9, 0.08, 0.08);
    o.paint(RED, 'cloth').box(0, -2.5, 0, 1.9, 0.14, 0.6).box(0, -2.1, 0.32, 1.9, 0.8, 0.12);
    for (const side of [-0.93, 0.93]) o.paint(0x3a4468, 'steel').box(side, -2.15, 0.1, 0.07, 0.8, 0.07);
    for (const [x, coat, fur] of [[-0.45, TEAL, 0xf0d2b4], [0.45, YELLOW, 0x9a6a42]]) {
      o.paint(coat, 'cloth').box(x, -2.1, -0.02, 0.5, 0.7, 0.4).paint(fur, 'fur').ball(x, -1.55, 0, 0.26);
      o.paint(coat, 'cloth').ring(0.27, -1.5, 0, -1.2, 7, 0, x);
      for (const leg of [-0.12, 0.12]) o.paint(INK).box(x + leg, -2.7, -0.4, 0.16, 0.6, 0.2).paint(coat, 'enamel').box(x + leg, -3, -0.5, 0.12, 0.05, 1.1);
    }
  }),
  snowman: once((o) => {
    o.paint(0xf6faff, 'felt').ball(0, 0.5, 0, 0.62).ball(0, 1.3, 0, 0.45).ball(0, 1.9, 0, 0.33);
    o.paint(0xff8a1f, 'matte').box(0, 1.88, 0.45, 0.1, 0.1, 0.5);
    o.paint(INK).ball(-0.12, 2, 0.28, 0.05).ball(0.12, 2, 0.28, 0.05).box(0, 2.2, 0, 0.75, 0.05, 0.75).box(0, 2.42, 0, 0.44, 0.42, 0.44);
    o.paint(RED, 'cloth').ring(0.4, 1.55, 0.36, 1.72, 8).box(0.2, 1.3, 0.4, 0.16, 0.5, 0.08);
    o.paint(0x7a4a30, 'wood').box(-0.65, 1.5, 0, 0.75, 0.07, 0.07, 0, -0.5).box(0.65, 1.5, 0, 0.75, 0.07, 0.07, 0, 0.5);
  }),
  chamois: once((o) => {
    // Looks to the right, x: it crosses.
    o.paint(0x9b6238, 'fur').box(0, 0.98, 0, 1.15, 0.52, 0.42).box(0.62, 1.38, 0, 0.26, 0.62, 0.26, 0, -0.45);
    o.paint(0xf1dcb8, 'fur').box(0.88, 1.66, 0, 0.5, 0.26, 0.26, 0, -0.2).box(0, 0.76, 0, 1, 0.12, 0.36).ball(-0.62, 1.1, 0, 0.15);
    o.paint(INK).box(0.86, 1.72, 0, 0.36, 0.08, 0.28, 0, -0.2);
    for (const side of [-0.13, 0.13]) {
      o.paint(INK).box(0.74, 1.98, side * 0.7, 0.06, 0.4, 0.06, 0, 0.12);
      o.paint(0x5d3a28, 'fur').box(0.42, 0.4, side, 0.13, 0.84, 0.13, 0, 0.35).box(-0.42, 0.4, side, 0.13, 0.84, 0.13, 0, -0.35);
    }
    // It has a scarf, like everybody here.
    o.paint(RED, 'cloth').box(0.6, 1.33, 0, 0.4, 0.16, 0.34, 0, -0.45);
  }),
  chalet: once((o) => drawChalet(o, 0, -1, 0, 1, 0, 0.4, 0.3)),
  pine: once((o) => drawPine(o, 0, 0, 0, 1, 0.3)),
  /** The best run of the player: snow and frost. */
  ghost: once((o) => {
    o.paint(0xdff4ff, 'enamel', 0.45).ball(0, 0.95, 0.05, 0.34).ball(0, 1.45, -0.12, 0.26).ring(0.3, 1.5, 0, 1.95, 7);
    for (const side of [-0.17, 0.17]) o.box(side, 0.45, 0, 0.18, 0.7, 0.2, 0.25).paint(0x8fd6f4, 'enamel', 0.5).box(side, 0.05, 0, 0.12, 0.05, 1.5).paint(0xdff4ff, 'enamel', 0.45);
    o.paint(0x6cc6f0, 'enamel', 0.5).box(0, 1.2, 0.35, 0.16, 0.12, 0.7);
  }),
  balloon: once((o) => {
    const [parts, rows] = [16, 7];
    // In slices of four colours, from the mouth to the top.
    for (let n = 0; n < parts; n++) for (let j = 0; j < rows; j++) {
      o.paint([RED, YELLOW, TEAL, WHITE][n % 4], 'cloth', 0.25);
      const point = (i: number, row: number) => {
        const [turn, t] = [(i * 2 * Math.PI) / parts, row / rows];
        const out = 9 * Math.sin(Math.PI * (0.1 + 0.9 * t)) ** 0.8 * (0.62 + 0.38 * t);
        const [x, y, z] = [Math.sin(turn) * out, -9 + 20 * t ** 0.9, Math.cos(turn) * out];
        return o.vertex(x, y, z, x, y - 2, z);
      };
      const [a, b, c, d] = [point(n, j), point(n + 1, j), point(n + 1, j + 1), point(n, j + 1)];
      o.triangle(a, b, c);
      o.triangle(d, a, c);
    }
    o.paint(0x9b5a35, 'wood').box(0, -13.4, 0, 2.6, 2, 2.6);
    for (const x of [-1.1, 1.1]) for (const z of [-1.1, 1.1]) o.box(x, -11, z, 0.12, 4.4, 0.12);
  }),
} satisfies Record<string, () => Model>;
