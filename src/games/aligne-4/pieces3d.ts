/**
 * The frame with its forty-two holes, and the discs that slide in it, one unit per cell. As in 2D, one side carries a ring and the other a
 * cross, in relief on both faces: they are told apart without the colour, from the front and from behind.
 */
import { mix } from '../../gl/color';
import type { Color } from '../../gl/types';
import { type Point2, lathe, plate } from '../../gl3d/shapes';
import type { Material } from '../../gl3d/materials';
import type { Renderer3D } from '../../gl3d/types';
import { ROWS, type Player } from './rules';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];

const BLACK = hex(0);
/** Smaller than the discs: they are held in the thickness of the frame. */
const HOLE = 0.41;
export const RADIUS = 0.45;
const THICK = 0.3;
/** Of the frame, along z. */
export const DEPTH = 0.58;
/** Top of the frame over its cells. */
export const HEAD = ROWS + 0.12;
export const SIDE = 0.07;
const BEVEL = 0.035;
const STEPS = 11;
/** The parts of the frame overlap by this much, so that no groove shows between them. */
const LAP = 0.04;
const TURN = Math.PI + 2 * Math.asin(LAP / HOLE);

/** The holes of the column at `x`, cut in an upright edge `LAP` beyond their middles. `way` 1 goes up and cuts to the left, -1 goes down and cuts to the right. */
function bites(x: number, way: 1 | -1): Point2[] {
  const points: Point2[] = [];
  for (let i = 0; i < ROWS; i++) {
    const middle = (way > 0 ? i : ROWS - 1 - i) + 0.5;
    for (let step = 0; step <= STEPS; step++) {
      const angle = (step / STEPS - 0.5) * TURN;
      points.push([x - way * HOLE * Math.cos(angle), middle + way * HOLE * Math.sin(angle)]);
    }
  }
  return points;
}

const once = <T>(make: () => T) => {
  let made: T | null = null;
  return () => (made ??= make());
};
/** Between the middles of two columns. */
const web = once(() => plate([[-0.5 - LAP, 0], [0.5 + LAP, 0], ...bites(0.5, 1), [0.5 + LAP, HEAD], [-0.5 - LAP, HEAD], ...bites(-0.5, -1)], DEPTH, BEVEL));
/** From the middle of the last column to the side: on the left, the same one turned around. */
const end = once(() => plate([[-LAP, 0], [0.5 + SIDE, 0], [0.5 + SIDE, HEAD], [-LAP, HEAD], ...bites(0, -1)], DEPTH, BEVEL));

const LOW = 0.035;
const disc = once(() => lathe([
  [0, LOW], [0.34, LOW], [0.365, 0], [RADIUS - 0.03, 0], [RADIUS, 0.03], [RADIUS, THICK - 0.03], [RADIUS - 0.03, THICK], [0.365, THICK], [0.34, THICK - LOW], [0, THICK - LOW],
], 32));
const ring = once(() => lathe([[0.155, 0.02], [0.17, 0], [0.24, 0], [0.255, 0.02], [0.255, THICK - 0.02], [0.24, THICK], [0.17, THICK], [0.155, THICK - 0.02], [0.155, 0.02]], 28));

/** `line`: around both faces, inside the hole, where the grid is too dark to show the edge of the disc. */
export interface DiscColors { body: Color; mark: Color; line?: Color }
const rim = once(() => lathe([[0.42, THICK + 0.003], [0.36, THICK + 0.003]], 32));
export const DISCS: Readonly<Record<Player, DiscColors>> = {
  1: { body: hex(0xad2416), mark: hex(0xfff8ea) },
  2: { body: hex(0xf6bb35), mark: hex(0x4a2a14) },
};

/** Upright, its middle on the origin. */
export function drawDisc3D(r3: Renderer3D, player: Player, { body, mark, line }: DiscColors, material: Material = 'enamel'): void {
  r3.push();
  r3.rotateX(Math.PI / 2);
  r3.translate(0, -THICK / 2, 0);
  if (line) {
    r3.push();
    r3.material('brass');
    r3.mesh(rim(), 0, 0, 0, line);
    r3.translate(0, THICK, 0);
    r3.rotateX(Math.PI);
    r3.mesh(rim(), 0, 0, 0, line);
    r3.pop();
  }
  r3.material(material);
  r3.mesh(disc(), 0, 0, 0, body);
  if (player === 1) {
    r3.mesh(ring(), 0, 0, 0, mark);
  } else {
    r3.rotateY(Math.PI / 4);
    r3.box(0, THICK / 2, 0, 0.5, THICK, 0.115, mark, 0.02);
    r3.box(0, THICK / 2, 0, 0.115, THICK, 0.5, mark, 0.02);
  }
  r3.pop();
}

/** The plate of the grid, its foot at height 0. `far` is the face away from the eye, 1 or -1 along z: a thin panel closes the holes there. */
export function drawGrid(r3: Renderer3D, columns: number, color: Color, hollow: Color, far: number, even = false): void {
  const last = (columns - 1) / 2;
  r3.push();
  // Its light is its own: a shadow of the frame would be cut into large steps there.
  if (even) r3.glow(3);
  r3.box(0, HEAD / 2, far * (DEPTH / 2 - 0.06), columns + SIDE, HEAD - 0.1, 0.05, even ? mix(hollow, BLACK, 0.5) : hollow, 0);
  r3.pop();
  for (let i = 0; i < columns - 1; i++) r3.mesh(web(), i + 0.5 - last, 0, 0, color);
  r3.mesh(end(), last, 0, 0, color);
  r3.push();
  r3.rotateY(Math.PI);
  r3.mesh(end(), last, 0, 0, color);
  r3.pop();
}
