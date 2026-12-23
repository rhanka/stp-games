/** The street without its town: road, kerbs, hay, ramps, boards in the bends, the hill, the sea and the boat. All of it is placed once. */
import type { Color } from '../../gl/types';
import { type Mesh, sheet } from '../../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { PAINT } from './kit';
import { clamp, sign } from './maths';
import { CELL, HALF, type Place, placeAt, STREET } from './street';

const RAMP = { length: 3.6, high: 0.6, falls: 9 };
/** The pier goes on after the finish. */
export const PIER = STREET.length + 6;
const START = -30;
/** Of the joints over the road, in metres: a face of the road twists by up to 1.5 centimetres. */
const LIFT = 0.03;
const DEPTH = 2.8;
/** Height of the sea, in the world. */
export const SEA = placeAt({ x: 0, y: 0, z: 0, heading: 0, pitch: 0 }, STREET.length).y - DEPTH;
/** Middle of the hay, on both sides: a car stops at 6.5 m, and it is half a metre wide on each side. */
const HAY = 7.95;
/** Drawn behind the car and ahead of it, in metres. */
const BEHIND = 14;

/** A box in the world, or rather its middle. */
interface Block {
  s: number; far: number;
  x: number; y: number; z: number;
  heading: number; pitch: number; roll: number;
  width: number; height: number; depth: number;
  color: Color;
}

const place: Place = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };

/** Height of the ramps over the road. The rules throw a car from the road itself: this gives back what the eye expects. */
export function rampAt(s: number): number {
  for (const ramp of STREET.ramps) {
    const past = s - ramp.s;
    if (past > -RAMP.length && past <= 0) return RAMP.high * (1 + past / RAMP.length);
    if (past > 0 && past < RAMP.falls) return RAMP.high * (1 - past / RAMP.falls);
  }
  return 0;
}

/** Places along the street where the surface needs a line of points: often where it turns or tips, seldom elsewhere. */
function rowsOf(): number[] {
  const rows = [START, 0];
  let [heading, slope, last] = [0, STREET.at(0).slope, 0];
  for (let i = 1; i * CELL < STREET.length; i++) {
    const s = i * CELL;
    const now = STREET.line.heading[i];
    if (Math.abs(now - heading) < 0.11 && Math.abs(STREET.at(s).slope - slope) < 0.012 && s - last < 14) continue;
    rows.push(s);
    [heading, slope, last] = [now, STREET.at(s).slope, s];
  }
  rows.push(STREET.length, PIER);
  return rows;
}

const point = (s: number, d: number, y: number): Vec3 => {
  const { x, y: height, z } = placeAt(place, s, d, y);
  return [x, height, z];
};

function buildHill(): Mesh {
  const step = 40;
  const margin = 170;
  const { x, y, z } = STREET.line;
  const [left, right] = [Math.min(...x) - margin, Math.max(...x) + margin];
  const [near, away] = [Math.max(...z) + margin, Math.min(...z) - 60];
  /** Under every piece of the street around it, and lower and lower away from it. */
  const high = (px: number, pz: number) => {
    let height = Infinity;
    let nearest = Infinity;
    for (let i = 0; i < x.length; i += 8) {
      const far = Math.hypot(x[i] - px, z[i] - pz);
      nearest = Math.min(nearest, far);
      // The end of the street is a pier.
      const over = i * CELL > STREET.length - 60 ? SEA - 9 : y[i] - 3.5;
      height = Math.min(height, over + 0.45 * Math.max(0, far - step * 1.5));
    }
    return Math.max(SEA - 9, height - 0.3 * Math.max(0, nearest - 60));
  };
  const rows: Vec3[][] = [];
  for (let pz = near; pz > away - step; pz -= step) {
    const row: Vec3[] = [];
    for (let px = left; px < right + step; px += step) row.push([px, high(px, pz), pz]);
    rows.push(row);
  }
  return sheet(rows);
}

function buildBlocks(rows: readonly number[]): Block[] {
  const blocks: Block[] = [];
  const add = (far: number, s: number, d: number, y: number, [width, height, depth]: Vec3, color: Color, turn: Partial<Pick<Block, 'heading' | 'pitch' | 'roll'>> = {}) => {
    const { x, y: up, z, heading, pitch } = placeAt(place, s, d, y);
    blocks.push({ s, far, x, y: up, z, heading, pitch, roll: 0, width, height, depth, color, ...turn });
  };
  /** Something flat: it lies on the faces of the road, which are straight from one row of points to the next. */
  const lay = (far: number, s: number, d: number, size: Vec3, color: Color) => {
    const next = Math.max(1, rows.findIndex((row) => row > s));
    const [from, to] = [rows[next - 1], rows[next]];
    const [a, b] = [point(from, d, 0), point(to, d, 0)];
    const share = (s - from) / (to - from);
    add(far, s, d, 0, size, color, { pitch: Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])) });
    const block = blocks[blocks.length - 1];
    block.x = a[0] + (b[0] - a[0]) * share;
    block.y = a[1] + (b[1] - a[1]) * share + LIFT - size[1] / 2;
    block.z = a[2] + (b[2] - a[2]) * share;
  };
  /** Metres at `d` for each metre of the middle line. */
  const stretch = (s: number, d: number) => 1 - STREET.at(s).bend * d;

  // Cobbles: a joint across, then short ones that jump from one row to the next. They are what shows the speed.
  for (let s = -12, row = 0; s < PIER; s += 2.4, row++) {
    lay(55, s, 0, [HALF * 2, 0.08, 0.12], PAINT.seam);
    for (let d = row % 2 ? -4.125 : -2.75; d < HALF; d += 2.75) lay(27, s + 1.2, d, [0.11, 0.08, 2.4 * stretch(s, d)], PAINT.seam);
  }
  for (const side of [-1, 1]) {
    for (let s = -11, i = 0; s < PIER; s += 2.6, i++) {
      add(90, s, side * (HALF + 0.14), 0.04, [0.32, 0.22, 2.6 * stretch(s, side * HALF) + 0.04], i % 2 ? PAINT.cream : PAINT.red);
    }
    for (let s = -10, i = 0; s < STREET.length; s += 3, i++) {
      // Not two bales alike.
      add(100, s, side * (HAY + 0.12 * (i % 3)), 0.42, [1.3, 0.95 + 0.14 * ((i * 2) % 3), 3 * stretch(s, side * HAY) - 0.16], PAINT.hay);
    }
  }
  // Boards on the outside of the bends: they say from afar to which side it turns.
  for (let s = 0, next = 0; s < STREET.length; s += CELL) {
    const { bend } = STREET.at(s);
    if (Math.abs(bend) < 1 / 30 || s < next) continue;
    next = s + 5;
    const side = -sign(bend);
    const { heading } = placeAt(place, s);
    const turn = { heading: heading + side * (Math.PI / 2 - 0.5), pitch: 0 };
    const d = side * 9.2;
    add(150, s, d, 1.75, [2.5, 1.2, 0.1], PAINT.cream, turn);
    for (const half of [-1, 1]) {
      add(150, s, d - side * 0.09, 1.75 + half * 0.24, [0.95, 0.26, 0.1], PAINT.red, { ...turn, roll: half * side * 0.62 });
    }
  }
  for (const { s } of STREET.ramps) {
    const planks = 4;
    const long = RAMP.length / planks;
    const tilt = Math.atan(RAMP.high / RAMP.length);
    for (let i = 0; i < planks; i++) {
      const at = s - RAMP.length + (i + 0.5) * long;
      add(140, at, 0, rampAt(at) - 0.05, [HALF * 2, 0.12, long + 0.02], i % 2 ? PAINT.cream : PAINT.orange, { pitch: placeAt(place, at).pitch + tilt });
    }
  }
  // The finish: a chequered line under a band.
  for (let i = 0; i < 20; i++) {
    add(110, STREET.length + (i % 2 ? 0.55 : -0.55), -HALF + 0.55 + Math.floor(i / 2) * 1.1, 0.01, [1.1, 0.06, 1.1], (i + Math.floor(i / 2)) % 2 ? PAINT.ink : PAINT.white);
  }
  for (const side of [-1, 1]) add(300, STREET.length, side * 6.3, 2.6, [0.4, 5.4, 0.4], PAINT.cream);
  add(300, STREET.length, 0, 4.7, [13, 1.1, 0.3], PAINT.red);
  for (let i = 0; i < 6; i++) add(300, STREET.length - 0.18, -5 + i * 2, 4.7, [1, 1.1, 0.1], PAINT.cream);
  return blocks.sort((a, b) => a.s - b.s);
}

let made: { road: Mesh; side: Mesh; hill: Mesh; blocks: Block[] } | null = null;

export function buildStreet() {
  const rows = rowsOf();
  const under = -0.07;
  return {
    road: sheet(rows.map((s) => [point(s, -HALF, 0), point(s, HALF, 0)])),
    side: sheet(rows.map((s) => {
      const foot = s > STREET.length - 90 ? 0.4 : 5; // a wall along the pier, a bank elsewhere
      return [point(s, -8.8 - foot, -24), point(s, -8.8, under), point(s, 8.8, under), point(s, 8.8 + foot, -24)];
    })),
    hill: buildHill(),
    blocks: buildBlocks(rows),
  };
}

/** Draws what is seen from `at`, in metres down the street. */
export function drawStreet(r3: Renderer3D, at: number, clock: number): void {
  made ??= buildStreet();
  const { road, side, hill, blocks } = made;
  r3.material('matte');
  r3.mesh(road, 0, 0, 0, PAINT.road);
  r3.mesh(side, 0, 0, 0, PAINT.sand);
  r3.mesh(hill, 0, 0, 0, PAINT.grass);

  let [low, high] = [0, blocks.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (blocks[middle].s < at - BEHIND) low = middle + 1;
    else high = middle;
  }
  for (let i = low; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.s - at > 300) break;
    if (block.s - at > block.far) continue;
    r3.push();
    r3.translate(block.x, block.y, block.z);
    r3.rotateY(-block.heading);
    if (block.pitch !== 0) r3.rotateX(block.pitch);
    if (block.roll !== 0) r3.rotateZ(block.roll);
    r3.box(0, 0, 0, block.width, block.height, block.depth, block.color, 0);
    r3.pop();
  }

  const end = placeAt(place, STREET.length + 46, -13);
  r3.push();
  r3.material('water');
  r3.box(end.x, SEA - 0.5, end.z, 5200, 1, 5200, PAINT.sea, 0);
  r3.pop();
  r3.push();
  r3.translate(end.x, SEA + clamp(Math.sin(clock * 1.3), -1, 1) * 0.12, end.z);
  r3.rotateY(-end.heading - 0.5);
  r3.rotateZ(Math.sin(clock * 0.9) * 0.03);
  r3.box(0, 0.7, 0, 5, 2.2, 13, PAINT.tomato, 0);
  r3.box(0, 1.95, 0, 5.3, 0.4, 13.4, PAINT.cream, 0);
  r3.box(0, 3.1, 1.5, 3.4, 2, 5, PAINT.white, 0);
  r3.box(0, 4.9, 2, 1.2, 2, 1.2, PAINT.tomato, 0);
  r3.box(0, 6, 2, 1.3, 0.4, 1.3, PAINT.ink, 0);
  r3.pop();
}
