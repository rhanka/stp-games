/** The toolbox with its four wheels, the telephone with its crank, and the emergency magneto. Same scale as the tester. */
import { lathe, plate, type Point2 } from '../../../gl3d/shapes';
import { tube } from '../../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { brushed, engraved, groove } from '../../../bench/engraving';
import { ARCH, cut, onWall, PAINT, rounded } from './shared';
import { drawClips, drawFuse } from './tester';

const arc = (cx: number, cy: number, radius: number, from: number, to: number, parts: number): Point2[] =>
  Array.from({ length: parts + 1 }, (_, i) => { const a = from + ((to - from) * i) / parts; return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]; });

let made: ReturnType<typeof make> | undefined;
const make = () => ({
  tag: plate(rounded(0.46, 0.17, 0.05), 0.03, 0.01),
  tagFace: brushed(0.44, 0.15, 0.04),
  long: plate(rounded(0.86, 0.17, 0.05), 0.03, 0.01),
  longFace: brushed(0.84, 0.15, 0.04),
  pin: lathe([[0, 0], [0.035, 0], [0.03, 0.014], [0, 0.02]], 12),
  boss: lathe([[0, 0], [0.24, 0], [0.24, 0.05], [0.2, 0.09], [0.13, 0.1], [0, 0.1]], 36),
  // The toolbox.
  lock: plate(rounded(0.92, 0.32, 0.07), 0.05, 0.015),
  lockFace: brushed(0.9, 0.3, 0.06),
  wheel: lathe([[0, -0.13], [0.17, -0.13], [0.19, -0.115], [0.19, 0.115], [0.17, 0.13], [0, 0.13]], 28),
  digits: Object.fromEntries([...'01279'].map((digit) => [digit, engraved(digit, 0.19, 0.03)])),
  label: groove([[[-0.42, 0.02], [0.42, 0.02]], [[-0.42, -0.1], [0.36, -0.1]], [[-0.42, -0.22], [0.1, -0.22]]], 0.016),
  code: engraved('CODE', 0.14, 0.022),
  grip: tube(ARCH.map((a): Vec3 => [-0.3 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6, 0.17 * Math.sin(a) ** 0.6, 0]), 0.035, 12),
  // The telephone.
  body: plate([...arc(1.13, 0.1, 0.1, -Math.PI / 2, 0, 4), [1.17, 0.35], [1.02, 0.8], ...arc(0.72, 1, 0.16, 0.2, Math.PI / 2, 4), ...arc(-0.72, 1, 0.16, Math.PI / 2, Math.PI - 0.2, 4), [-1.02, 0.8], [-1.17, 0.35], ...arc(-1.13, 0.1, 0.1, Math.PI, Math.PI * 1.5, 4)], 1.3, 0.05),
  phoneLine: engraved('L2', 0.2),
  phoneMark: engraved('K3-E1', 0.15),
  phoneYear: engraved('1927', 0.18),
  neck: tube(Array.from({ length: 21 }, (_, i): Vec3 => { const u = i / 10 - 1; return [u * 0.98, 0.16 * (1 - u ** 4), 0]; }), Array.from({ length: 21 }, (_, i) => 0.085 + 0.035 * (1 - (i / 10 - 1) ** 2)), 18),
  ear: lathe([[0, -0.2], [0.24, -0.2], [0.29, -0.17], [0.29, -0.12], [0.22, -0.05], [0.13, 0.03], [0.1, 0.1], [0, 0.12]], 32),
  fork: tube([[-0.17, 0.2, 0.24], [-0.1, 0.06, 0.2], [0, 0, 0.12], [0, 0, -0.12], [-0.1, 0.06, -0.2], [-0.17, 0.2, -0.24]], 0.032, 10),
  post: lathe([[0, 0], [0.13, 0], [0.12, 0.04], [0.06, 0.08], [0.06, 0.24], [0, 0.24]], 24),
  bell: lathe([[0.27, 0], [0.3, 0], [0.28, 0.08], [0.2, 0.18], [0.06, 0.24], [0, 0.24]], 36),
  // The crank.
  hub: lathe([[0.05, 0], [0.12, 0], [0.12, 0.17], [0.1, 0.19], [0.05, 0.19]], 24),
  arm: plate([...arc(0, 0, 0.1, Math.PI / 2, Math.PI * 1.5, 8), ...arc(0.62, 0, 0.075, -Math.PI / 2, Math.PI / 2, 8)], 0.055, 0.015),
  handle: lathe([[0, 0], [0.07, 0], [0.085, 0.05], [0.1, 0.18], [0.095, 0.3], [0.06, 0.36], [0, 0.37]], 24),
  // The magneto.
  arch: plate([...arc(0, 1.42, 0.95, 0, Math.PI, 22), [-0.95, 0.5], [-0.58, 0.5], ...arc(0, 1.42, 0.58, Math.PI, 0, 22), [0.58, 0.5], [0.95, 0.5]], 0.34, 0.03),
  coil: lathe([[0, -0.44], [0.2, -0.44], ...Array.from({ length: 45 }, (_, i): Point2 => [i % 2 ? 0.335 : 0.315, -0.42 + i * 0.019]), [0.2, 0.44], [0, 0.44]], 32),
  flange: lathe([[0, -0.03], [0.37, -0.03], [0.39, -0.015], [0.39, 0.015], [0.37, 0.03], [0, 0.03]], 36),
  help: engraved('SECOURS', 0.17),
  magnetoYear: engraved('1938', 0.17),
  hatch: plate(rounded(0.6, 0.22, 0.04), 0.03, 0.01),
  hatchFace: brushed(0.58, 0.2, 0.03),
  knob: lathe([[0, 0], [0.04, 0], [0.035, 0.05], [0.075, 0.08], [0.075, 0.11], [0.05, 0.13], [0, 0.13]], 24),
});
const shapes = () => (made ??= make());

const plateWith = (r3: Renderer3D, kind: 'tag' | 'long', text: ReturnType<typeof engraved>, x: number, y: number, z: number) => {
  const its = shapes();
  r3.material('brass');
  r3.mesh(its[kind], x, y, z + 0.015, PAINT.brass);
  r3.mesh(its[`${kind}Face`], x, y, z + 0.0315, PAINT.brass);
  cut(r3, text, x, y, z + 0.031);
};
/** Turned so that what is drawn towards z is seen on a side. */
const facing = (r3: Renderer3D, turn: number, draw: () => void) => {
  r3.push();
  r3.rotateY(turn);
  draw();
  r3.pop();
};
const [RIGHT, BACK, LEFT] = [Math.PI / 2, Math.PI, -Math.PI / 2];

/** `lid` from 0, shut, to 1, open. */
export function drawToolbox(r3: Renderer3D, lid: number): void {
  const its = shapes();
  const [w, h, d, wall] = [1.45, 1.1, 0.78, 0.1];
  r3.material('varnish', 11);
  r3.box(0, wall / 2 + 0.03, 0, w * 2, wall, d * 2, PAINT.chest, 0.03);
  for (const side of [-1, 1]) r3.box(0, h / 2 + 0.03, side * (d - wall / 2), w * 2, h, wall, PAINT.chest, 0.03);
  r3.material('varnish', 4);
  for (const side of [-1, 1]) r3.box(side * (w - wall / 2), h / 2 + 0.03, 0, wall, h, d * 2 - 0.02, PAINT.chest, 0.03);
  r3.material('felt', 1);
  r3.box(0, 0.16, 0, w * 2 - 0.22, 0.05, d * 2 - 0.22, PAINT.wine, 0);
  // Two brass bands, all around.
  r3.material('brass');
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) r3.box(side * 1.12, h / 2 + 0.03, z * (d + 0.005), 0.16, h, 0.03, PAINT.brass, 0.01);
    for (const y of [0, 0.35, 0.7]) onWall(r3, side * 1.12, 0.2 + y, d + 0.02, () => r3.mesh(its.pin, 0, 0, 0, PAINT.steel));
  }
  // The lock: four wheels behind their plate, one digit in sight on each.
  r3.mesh(its.lock, 0, 0.62, d + 0.02, PAINT.brass);
  r3.mesh(its.lockFace, 0, 0.62, d + 0.0465, PAINT.brass);
  [...(lid ? '1927' : '0000')].forEach((digit, i) => {
    const x = (i - 1.5) * 0.4;
    r3.material('steel');
    r3.box(x, 0.62, d + 0.035, 0.32, 0.36, 0.04, PAINT.washer, 0.01);
    r3.push();
    r3.translate(x, 0.62, d - 0.06);
    r3.rotateZ(Math.PI / 2);
    r3.material('ceramic');
    r3.mesh(its.wheel, 0, 0, 0, PAINT.ivory);
    r3.pop();
    r3.material('matte');
    r3.mesh(its.digits[digit], x, 0.62, d + 0.136, PAINT.ink);
  });
  // The label, and an iron handle on each side.
  facing(r3, BACK, () => {
    r3.material('matte');
    r3.box(0, 0.6, d + 0.006, 1.3, 0.72, 0.012, PAINT.ivory, 0);
    r3.mesh(its.code, 0, 0.78, d + 0.016, PAINT.ink);
    r3.mesh(its.label, 0, 0.6, d + 0.016, PAINT.ink);
  });
  for (const turn of [RIGHT, LEFT]) facing(r3, turn, () => {
    r3.push();
    r3.translate(0, 0.62, w);
    r3.rotateX(Math.PI * 0.72);
    r3.material('steel');
    r3.mesh(its.grip, 0, 0, 0, PAINT.washer);
    r3.pop();
  });
  r3.push();
  r3.translate(0, h + 0.03, -d);
  r3.rotateX(-lid * 1.75);
  r3.material('varnish', 8);
  r3.box(0, 0.12, d, w * 2, 0.22, d * 2, PAINT.chest, 0.05);
  r3.material('brass');
  for (const side of [-1, 1]) r3.box(side * 1.12, 0.12, d, 0.16, 0.26, d * 2 + 0.03, PAINT.brass, 0.02);
  r3.pop();
}

/** Its hole is at the origin, its axle along x, its arm towards z. */
function drawCrank(r3: Renderer3D): void {
  const its = shapes();
  r3.push();
  r3.rotateZ(-Math.PI / 2);
  r3.material('steel');
  r3.mesh(its.hub, 0, 0, 0, PAINT.steel);
  r3.push();
  r3.translate(0, 0.13, 0);
  r3.rotateX(Math.PI / 2);
  r3.rotateZ(Math.PI / 2);
  r3.mesh(its.arm, 0, 0, 0, PAINT.steel);
  r3.pop();
  r3.material('varnish', 3);
  r3.mesh(its.handle, 0, 0.15, 0.62, PAINT.chest);
  r3.pop();
}
/** A brass boss and the square end of an axle, along x from here. */
function drawAxle(r3: Renderer3D): void {
  onSide(r3, () => {
    r3.material('brass');
    r3.mesh(shapes().boss, 0, 0, 0, PAINT.brass);
  });
  r3.material('steel');
  r3.box(0.2, 0, 0, 0.34, 0.1, 0.1, PAINT.steel, 0.01);
}
const onSide = (r3: Renderer3D, draw: () => void) => {
  r3.push();
  r3.rotateZ(-Math.PI / 2);
  draw();
  r3.pop();
};

/** Each from 0 to 1. `crank`: 1 taken away; `back`: 1 in its place again. */
export function drawTelephone(r3: Renderer3D, { pin, crank, back }: { pin: number; crank: number; back: number }): void {
  const its = shapes();
  const front = 0.65;
  r3.material('ceramic');
  r3.mesh(its.body, 0, 0.04, 0, PAINT.night);
  r3.material('rubber');
  for (const x of [-0.95, 0.95]) for (const z of [-0.45, 0.45]) r3.cylinder(x, 0.03, z, 0.1, 0.06, PAINT.black);
  plateWith(r3, 'tag', its.phoneLine, 0, 0.42, front);
  // The cradle, and the handset on it.
  r3.material('brass');
  for (const side of [-1, 1]) {
    r3.mesh(its.post, side * 0.5, 1.19, 0, PAINT.brass);
    r3.push();
    r3.translate(side * 0.5, 1.42, 0);
    if (side < 0) r3.rotateY(Math.PI);
    r3.mesh(its.fork, 0, 0, 0, PAINT.brass);
    r3.pop();
  }
  r3.push();
  r3.translate(0, 1.56, 0);
  r3.material('ceramic');
  r3.mesh(its.neck, 0, 0, 0, PAINT.night);
  for (const side of [-1, 1]) {
    r3.push();
    r3.translate(side * 0.98, -0.03, 0);
    r3.rotateZ(side * 0.22);
    r3.mesh(its.ear, 0, 0, 0, PAINT.night);
    r3.material('brass');
    r3.cylinder(0, -0.145, 0, 0.297, 0.03, PAINT.brass);
    r3.material('ceramic');
    r3.pop();
  }
  r3.pop();
  facing(r3, BACK, () => {
    r3.material('brass');
    for (const side of [-1, 1]) onWall(r3, side * 0.36, 0.86, front, () => r3.mesh(its.bell, 0, 0, 0, PAINT.brass));
    plateWith(r3, 'tag', its.phoneYear, 0, 0.36, front);
  });
  facing(r3, LEFT, () => {
    r3.push();
    r3.translate(0, 0.46, 1.15);
    r3.rotateX(-0.3);
    plateWith(r3, 'tag', its.phoneMark, 0, 0, 0);
    r3.pop();
  });
  r3.push();
  r3.translate(1.1, 0.6, 0);
  drawAxle(r3);
  const away = Math.max(0, crank - back);
  if (away < 1) {
    r3.push();
    r3.translate(0.13 + away * 1.6, away * 0.6, 0);
    r3.rotateX(0.5);
    drawCrank(r3);
    r3.pop();
  }
  if (pin < 1) {
    r3.push();
    r3.translate(0.26, 0.16 + pin * 1.3, 0);
    r3.material('brass');
    r3.cylinder(0, -0.1, 0, 0.022, 0.4, PAINT.brass);
    r3.sphere(0, 0.12, 0, 0.05, PAINT.brass);
    r3.pop();
  }
  r3.pop();
}

/** Each from 0 to 1. `turns`: the crank has made its ten turns. */
export function drawMagneto(r3: Renderer3D, { hatch, fuse, crank, turns, taken }: { hatch: number; fuse: number; crank: number; turns: number; taken: number }): void {
  const its = shapes();
  r3.material('varnish', 9);
  r3.box(0, 0.27, 0, 3.3, 0.46, 1.7, PAINT.walnut, 0.06);
  r3.material('rubber');
  for (const x of [-1.4, 1.4]) for (const z of [-0.65, 0.65]) r3.cylinder(x, 0.02, z, 0.1, 0.06, PAINT.black);
  // Three magnets side by side, with their brass clamps, and the coil between their legs.
  for (const z of [-0.38, 0, 0.38]) {
    r3.material('enamel');
    r3.mesh(its.arch, 0, 0, z, PAINT.magnet);
  }
  r3.material('brass');
  for (const side of [-1, 1]) r3.box(side * 0.765, 0.6, 0, 0.46, 0.2, 1.2, PAINT.brass, 0.03);
  r3.box(0, 2.19, 0, 0.3, 0.46, 1.16, PAINT.brass, 0.03);
  r3.push();
  r3.translate(0, 1.12, 0);
  r3.rotateX(turns * Math.PI * 12);
  onSide(r3, () => {
    r3.material('brass');
    r3.mesh(its.coil, 0, 0, 0, PAINT.copper);
    r3.material('ceramic');
    for (const side of [-1, 1]) r3.mesh(its.flange, 0, side * 0.47, 0, PAINT.bakelite);
  });
  r3.pop();
  plateWith(r3, 'long', its.help, 0, 0.28, 0.85);
  facing(r3, BACK, () => plateWith(r3, 'tag', its.magnetoYear, 0, 0.28, 0.85));
  // On the right, the axle.
  r3.push();
  r3.translate(0.94, 1.12, 0);
  drawAxle(r3);
  if (crank > 0 && taken < 1) {
    r3.push();
    r3.translate(0.13 + (1 - crank) * 1.6 + taken * 1.6, (1 - crank) * 0.6 + taken * 0.6, 0);
    r3.rotateX(0.5 + turns * Math.PI * 12);
    drawCrank(r3);
    r3.pop();
  }
  r3.pop();
  // On the left, a small case for the fuse, behind its hatch.
  facing(r3, LEFT, () => {
    r3.push();
    r3.translate(0, 0.88, 1.3);
    r3.material('ceramic');
    r3.box(0, 0, -0.26, 1.5, 0.66, 0.06, PAINT.ivory, 0.02);
    for (const side of [-1, 1]) {
      r3.box(0, side * 0.33, 0, 1.56, 0.08, 0.58, PAINT.bakelite, 0.02);
      r3.box(side * 0.74, 0, 0, 0.08, 0.6, 0.58, PAINT.bakelite, 0.02);
    }
    r3.push();
    r3.translate(0, 0, -0.1);
    r3.rotateX(Math.PI / 2);
    drawClips(r3);
    if (fuse > 0) {
      r3.translate(0, 0.05 + (1 - fuse) * 1.4, 0);
      drawFuse(r3);
    }
    r3.pop();
    r3.translate(-0.7, 0, 0.3);
    r3.rotateY(-hatch * 2);
    r3.translate(0.7, 0, 0);
    r3.scale(1.14, 1.3, 1);
    r3.material('brass');
    r3.mesh(its.hatch, 0, 0, 0, PAINT.brass);
    r3.mesh(its.hatchFace, 0, 0, 0.0165, PAINT.brass);
    onWall(r3, 0.44, 0, 0.015, () => r3.mesh(its.knob, 0, 0, 0, PAINT.steel));
    r3.pop();
  });
}
