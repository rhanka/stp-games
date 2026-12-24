/** The line tester, with its cover, its screws and its fuse, and the signal lamp. In metres, about four times life size: the lights of the tables are made for that. */
import { lathe, plate, type Point2 } from '../../../gl3d/shapes';
import { tube } from '../../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { brushed, engraved, groove } from '../../../bench/engraving';
import { ARCH, cut, onWall, PAINT, rounded } from './shared';

export const HALF = { x: 1.7, y: 1.1, z: 0.68 };

let made: ReturnType<typeof make> | undefined;
const make = () => ({
  bezel: lathe([[0.5, 0], [0.62, 0], [0.64, 0.05], [0.62, 0.13], [0.57, 0.16], [0.53, 0.14], [0.52, 0.06], [0.5, 0.06]], 48),
  knob: lathe([[0, 0], [0.15, 0], [0.155, 0.02], [0.145, 0.15], [0.12, 0.175], [0, 0.175]], 36),
  stud: lathe([[0, 0], [0.07, 0], [0.07, 0.03], [0.045, 0.05], [0, 0.05]], 28),
  plinth: lathe([[0, 0], [0.21, 0], [0.205, 0.018], [0.19, 0.03], [0, 0.03]], 40),
  socket: lathe([[0, 0], [0.105, 0], [0.105, 0.05], [0.09, 0.07], [0, 0.07]], 28),
  pin: lathe([[0, 0], [0.035, 0], [0.03, 0.014], [0, 0.02]], 12),
  screw: lathe([[0, 0], [0.13, 0], [0.13, 0.03], [0.11, 0.065], [0.06, 0.082], [0, 0.086]], 28),
  shank: lathe([[0, -0.34], [0.035, -0.32], ...Array.from({ length: 12 }, (_, i): Point2 => [i % 2 ? 0.052 : 0.038, -0.3 + i * 0.025]), [0.05, 0], [0, 0]], 14),
  slot: groove([[[-0.095, 0], [0.095, 0]]], 0.034),
  washer: lathe([[0.1, 0], [0.17, 0], [0.17, 0.018], [0.1, 0.018]], 28),
  ticks: groove(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (0.9 - (i / 12) * 0.8); const from = i % 3 ? 0.4 : 0.35; return [[Math.cos(a) * from, Math.sin(a) * from - 0.12], [Math.cos(a) * 0.45, Math.sin(a) * 0.45 - 0.12]] as [number, number][]; }), 0.014),
  arc: groove([Array.from({ length: 25 }, (_, i): [number, number] => { const a = Math.PI * (0.9 - (i / 24) * 0.8); return [Math.cos(a) * 0.45, Math.sin(a) * 0.45 - 0.12]; })], 0.01),
  tag: plate(rounded(0.62, 0.17, 0.05), 0.03, 0.01),
  tagFace: brushed(0.6, 0.15, 0.04),
  coverFace: brushed(1.52, 0.92, 0.05),
  smallFace: brushed(0.43, 0.15, 0.04),
  line: engraved('L4', 0.22),
  cover: plate(rounded(1.55, 0.95, 0.06), 0.06, 0.018),
  frame: groove([[...rounded(1.42, 0.82, 0.12), rounded(1.42, 0.82, 0.12)[0]]], 0.022),
  small: plate(rounded(0.45, 0.17, 0.05), 0.03, 0.01),
  serial: engraved('N 0417', 0.2),
  year: engraved('1961', 0.13),
  mark: engraved('K2-E4', 0.15),
  lampYear: engraved('1952', 0.17),
  bulb: lathe([[0, 0], [0.07, 0.02], [0.13, 0.1], [0.15, 0.2], [0.12, 0.3], [0.06, 0.35], [0, 0.36]], 24),
  thread: lathe([[0, 0], [0.05, 0], ...Array.from({ length: 8 }, (_, i): Point2 => [i % 2 ? 0.082 : 0.07, 0.02 + i * 0.015]), [0.07, 0.14], [0, 0.14]], 20),
  wire: tube([[-0.05, 0, 0], [-0.03, 0.1, 0], [0, 0.06, 0], [0.03, 0.1, 0], [0.05, 0, 0]], 0.005, 5),
  handle: tube(ARCH.map((a): Vec3 => [-0.62 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6, 0.31 * Math.sin(a) ** 0.6, 0]), ARCH.map((a) => 0.04 + 0.035 * Math.sin(a) ** 3), 18),
  coil: tube(Array.from({ length: 73 }, (_, i): Vec3 => [-0.48 + i / 75, Math.sin(i * 0.7) * 0.045, Math.cos(i * 0.7) * 0.045]), 0.008, 5),
  clip: plate([[-0.17, 0.18], [-0.115, 0.09], [-0.138, 0], [-0.1, -0.1], [0, -0.14], [0.1, -0.1], [0.138, 0], [0.115, 0.09], [0.17, 0.18], [0.145, 0.19], [0.09, 0.09], [0.114, 0], [0.08, -0.08], [0, -0.112], [-0.08, -0.08], [-0.114, 0], [-0.09, 0.09], [-0.145, 0.19]], 0.1, 0.004),
  cap: lathe([[0, 0], [0.1, 0], [0.112, 0.015], [0.112, 0.15], [0.1, 0.165], [0, 0.165]], 24),
  dome: lathe([[0.34, 0], [0.33, 0.12], [0.27, 0.25], [0.17, 0.35], [0.08, 0.39], [0, 0.4]], 24),
  collar: lathe([[0.3, 0], [0.47, 0], [0.48, 0.04], [0.43, 0.12], [0.36, 0.16], [0.33, 0.1], [0.3, 0.1]], 40),
  base: lathe([[0, 0], [1.2, 0], [1.24, 0.03], [1.24, 0.13], [1.2, 0.17], [1.12, 0.18], [1.1, 0.22], [1.08, 0.36], [1.02, 0.44], [0.9, 0.46], [0, 0.46]], 64),
  hoop: lathe([[1.1, 0.17], [1.15, 0.17], [1.16, 0.2], [1.14, 0.23], [1.08, 0.235]], 64),
});
const shapes = () => (made ??= make());

/** A glass fuse lying along x. */
export function drawFuse(r3: Renderer3D, dead = false): void {
  const { cap, coil } = shapes();
  r3.material('brass');
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.64, 0, 0);
    r3.rotateZ(side * Math.PI / 2);
    r3.mesh(cap, 0, -0.165, 0, PAINT.brass);
    r3.pop();
  }
  r3.material(dead ? 'matte' : 'steel');
  r3.mesh(coil, 0, 0, 0, dead ? PAINT.ink : PAINT.steel);
  r3.push();
  r3.rotateZ(Math.PI / 2);
  r3.material('glass');
  r3.cylinder(0, 0, 0, 0.092, 1, PAINT.glass);
  r3.pop();
}

export interface TesterState {
  /** Each from 0, in its place, to 1, out. */
  screws: readonly [number, number];
  cover: number;
  fuse: number;
  /** 0: no power. */
  needle: number;
}

/** Stands on `y` 0, its front towards z. */
export function drawTester(r3: Renderer3D, { screws, cover, fuse, needle }: TesterState): void {
  const its = shapes();
  const { x, y, z } = HALF;
  const wall = 0.12;
  r3.push();
  r3.translate(0, y + 0.08, 0);
  // Four feet, the case, the brass on its corners.
  r3.material('rubber');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) r3.cylinder(sx * (x - 0.3), -y - 0.04, sz * (z - 0.22), 0.11, 0.1, PAINT.black);
  r3.material('varnish', 2);
  r3.box(0, y - wall / 2, 0, x * 2, wall, z * 2, PAINT.walnut, 0.05);
  r3.box(0, -y + wall / 2, 0, x * 2, wall, z * 2, PAINT.walnut, 0.05);
  r3.material('varnish', 5);
  for (const side of [-1, 1]) r3.box(side * (x - wall / 2), 0, 0, wall, y * 2 - 0.02, z * 2 - 0.02, PAINT.walnut, 0.05);
  r3.material('brass');
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    r3.box(sx * (x - 0.095), sy * (y - 0.095), sz * (z - 0.095), 0.216, 0.216, 0.216, PAINT.brass, 0.045);
    r3.push();
    r3.translate(sx * (x - 0.09), sy * (y - 0.09), sz * (z + 0.012));
    r3.rotateX(sz * Math.PI / 2);
    r3.mesh(its.pin, 0, 0, 0, PAINT.steel);
    r3.pop();
  }
  // The front: a black panel, the dial, two terminals, a tag.
  r3.material('enamel');
  r3.box(0, 0, z - 0.1, x * 2 - 0.2, y * 2 - 0.2, 0.12, PAINT.black, 0.02);
  const face = z - 0.04;
  onWall(r3, -0.72, 0.16, face, () => {
    r3.material('brass');
    r3.mesh(its.bezel, 0, 0, 0, PAINT.brass);
    r3.material('satin');
    r3.cylinder(0, 0.03, 0, 0.53, 0.05, PAINT.ivory);
  });
  r3.push();
  r3.translate(-0.72, 0.16, face + 0.055);
  r3.material('matte');
  r3.mesh(its.ticks, 0, 0, 0.004, PAINT.ink);
  r3.mesh(its.arc, 0, 0, 0.004, PAINT.ink);
  r3.push();
  r3.translate(0, -0.12, 0.02);
  r3.rotateZ(1.05 - needle * 1.05);
  r3.material('enamel');
  r3.box(0, 0.2, 0, 0.018, 0.44, 0.012, PAINT.red, 0);
  r3.pop();
  onWall(r3, 0, -0.12, 0, () => r3.cylinder(0, 0.02, 0, 0.055, 0.05, PAINT.ink));
  r3.pop();
  onWall(r3, -0.72, 0.16, face, () => {
    r3.material('glass');
    r3.cylinder(0, 0.125, 0, 0.53, 0.01, [0.8, 0.9, 0.95, 0.09]);
  });
  for (const [at, ink] of [[0.45, PAINT.red], [1.15, PAINT.ivory]] as const) onWall(r3, at, 0.3, face, () => {
    r3.material('brass');
    r3.mesh(its.plinth, 0, 0, 0, PAINT.brass);
    r3.material('ceramic');
    r3.mesh(its.knob, 0, 0.03, 0, ink);
    r3.material('brass');
    r3.mesh(its.stud, 0, 0.2, 0, PAINT.brass);
  });
  r3.material('brass');
  r3.mesh(its.tag, 0.8, -0.42, face + 0.015, PAINT.brass);
  r3.mesh(its.tagFace, 0.8, -0.42, face + 0.0315, PAINT.brass);
  cut(r3, its.line, 0.8, -0.42, face + 0.03);
  // The handle, on top.
  r3.material('brass');
  for (const side of [-1, 1]) r3.mesh(its.socket, side * 0.62, y - 0.002, 0, PAINT.brass);
  r3.material('cloth');
  r3.mesh(its.handle, 0, y + 0.05, 0, PAINT.leather);
  // A mark on the left side.
  r3.push();
  r3.rotateY(-Math.PI / 2);
  r3.material('brass');
  r3.mesh(its.small, 0, 0.1, x + 0.012, PAINT.brass);
  r3.mesh(its.smallFace, 0, 0.1, x + 0.0285, PAINT.brass);
  cut(r3, its.mark, 0, 0.1, x + 0.027);
  r3.pop();
  // The back: the lining, the clips and the fuse, then the cover over them.
  r3.push();
  r3.rotateY(Math.PI);
  r3.material('felt', 1);
  r3.box(0, 0, -z + 0.6, x * 2 - 0.24, y * 2 - 0.24, 0.06, PAINT.wine, 0);
  r3.push();
  r3.translate(0, 0.05, -z + 0.92);
  r3.material('ceramic');
  r3.box(0, 0, -0.18, 1.5, 0.42, 0.12, PAINT.ivory, 0.04);
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.55, 0, 0);
    r3.rotateY(Math.PI / 2);
    r3.rotateZ(-Math.PI / 2);
    r3.material('brass');
    r3.mesh(its.clip, 0, 0, 0, PAINT.brass);
    r3.pop();
  }
  if (fuse < 1) {
    r3.translate(0, fuse * 0.5, fuse * 1.6);
    drawFuse(r3);
  }
  r3.pop();
  if (cover < 1) {
    r3.push();
    r3.translate(cover * 0.2, cover * 2.6, z - 0.02 + Math.min(1, cover * 3) * 0.6);
    r3.rotateX(-cover * 0.5);
    r3.material('brass');
    r3.mesh(its.cover, 0, 0, 0, PAINT.brass);
    r3.mesh(its.coverFace, 0, 0, 0.0315, PAINT.brass);
    cut(r3, its.serial, 0, 0.08, 0.03);
    cut(r3, its.year, 0, -0.3, 0.03);
    cut(r3, its.frame, 0, 0, 0.03);
    r3.pop();
  }
  screws.forEach((out, i) => {
    if (out >= 1) return;
    onWall(r3, i ? 1.18 : -1.18, 0, z + 0.012, () => {
      r3.translate(0, out * 0.5, 0);
      r3.material('steel');
      r3.mesh(its.washer, 0, 0, 0, PAINT.washer);
      r3.mesh(its.screw, 0, 0.012, 0, PAINT.steel);
      if (out) r3.mesh(its.shank, 0, 0, 0, PAINT.steel);
      r3.push();
      r3.translate(0, 0.098, 0);
      r3.rotateX(-Math.PI / 2);
      r3.material('steel');
      r3.mesh(its.slot, 0, 0, 0.002, PAINT.ink);
      r3.pop();
    }, (i ? 0.5 : -0.9) - out * Math.PI * 6);
  });
  r3.pop();
  r3.pop();
}

/** The signal lamp. `globe` and `bulb`: from 0, in their place, to 1, taken. Its fuse is dead. */
export function drawSignal(r3: Renderer3D, { globe, bulb }: { globe: number; bulb: number }): void {
  const its = shapes();
  r3.material('ceramic');
  r3.mesh(its.base, 0, 0, 0, PAINT.bakelite);
  r3.material('brass');
  r3.mesh(its.hoop, 0, 0, 0, PAINT.brass);
  for (const side of [-1, 1]) r3.mesh(its.stud, side * 0.92, 0.45, -0.1, PAINT.brass);
  r3.push();
  r3.translate(0, 0.46, -0.32);
  r3.material('brass');
  r3.mesh(its.collar, 0, 0, 0, PAINT.brass);
  r3.mesh(its.socket, 0, 0.02, 0, PAINT.brass);
  if (globe && bulb < 1) {
    r3.push();
    r3.translate(0, bulb * 1.2, 0);
    r3.scale(1.6);
    r3.mesh(its.thread, 0, 0.06, 0, PAINT.brass);
    r3.material('steel');
    r3.mesh(its.wire, 0, 0.3, 0, PAINT.steel);
    r3.material('glass');
    r3.mesh(its.bulb, 0, 0.17, 0, PAINT.glass);
    r3.pop();
  }
  if (globe < 1) {
    r3.push();
    r3.translate(globe * 0.5, globe * 2.4, 0);
    r3.rotateY(-globe * 9);
    r3.material('ceramic');
    r3.mesh(its.dome, 0, 0.1, 0, PAINT.jewel);
    r3.pop();
  }
  r3.pop();
  // The year, on a small plate that leans at the back.
  r3.push();
  r3.rotateY(Math.PI);
  r3.translate(0, 0.45, 0.92);
  r3.rotateX(-0.95);
  r3.material('brass');
  r3.mesh(its.small, 0, 0, 0, PAINT.brass);
  r3.mesh(its.smallFace, 0, 0, 0.0165, PAINT.brass);
  cut(r3, its.lampYear, 0, 0, 0.016);
  r3.pop();
  r3.push();
  r3.translate(0, 0.62, 0.55);
  r3.material('ceramic');
  r3.box(0, -0.12, 0, 1.5, 0.1, 0.4, PAINT.ivory, 0.03);
  drawClips(r3);
  r3.translate(0, 0.05, 0);
  drawFuse(r3, true);
  r3.pop();
}

/** Two clips that hold a fuse along x, open towards y. */
export function drawClips(r3: Renderer3D): void {
  r3.material('brass');
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.55, 0.05, 0);
    r3.rotateY(Math.PI / 2);
    r3.mesh(shapes().clip, 0, 0, 0, PAINT.brass);
    r3.pop();
  }
}
