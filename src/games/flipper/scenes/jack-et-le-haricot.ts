import type { Vec3 } from '../../../gl3d/types';
import { model, models, plainWalls } from '../cabinet';
import { arcOf, blend, hex, hourOf, lantern, Painter, type Pen, plankRamp, stand, wireRail } from '../kit';
import { arch, smooth, squash } from '../motion';
import { curve, type World } from '../physics';
import table from '../tables/jack-et-le-haricot';
import { ARCS, fold, growth, peck } from './jack-et-le-haricot.journey';
import { BLUE, CLAY, cow, cowHead, cowTail, FIELD, field, GOLD, harp, HEDGE, hen, INK, LEAF, LINEN, oval, person, token } from './jack-et-le-haricot.paint';
import type { Scenery } from './types';

const DAY = hourOf(['426d93', 'a8cec8', 'fae3b5'], [-0.51, 0.75, 0.45],
  [2.13, 1.9, 1.59], [0.47, 0.58, 0.65], [0.23, 0.53], [1, 0.8, 0.54], 1.04, 0.15);
const EVENING = {
  ...hourOf(['1b2d57', '5a6087', 'd49275'], [-0.68, 0.52, 0.51],
    [1.28, 0.88, 0.63], [0.28, 0.35, 0.59], [0.23, 0.52], [1, 0.47, 0.27], 1.02, 0.22),
  rim: { direction: [0.64, 0.46, -0.6], color: [1.32, 0.74, 0.43] },
} as const;
const colors = {
  body: 'wood', wood: CLAY, brass: GOLD, shoulder: HEDGE, wall: FIELD, sling: CLAY,
  rope: LINEN, flipper: CLAY, band: GOLD, apron: INK, quiet: hex('142b26'), arrowGlow: 0.72, goalLight: 1.38,
} as const;
const { stalk, egg, harp: spinner, purse, seed } = table.parts;

const SOIL = hex('795038');
const STONE = hex('a59b9a');
const CLOUD = hex('dedbee');
const CLOUD_SHADE = hex('899bbb');
const ROOF = hex('944a40');
const LIME = hex('aec665');

function cottage(w: Pen) {
  w.use('stone', 'e6cca5', 6);
  w.box(0, 0.67, 0, 2.56, 1.37, 1.65, 0.065);
  w.box(0.78, 1.72, -0.41, 0.36, 1.2, 0.41, 0.04);
  w.use('wood', ROOF, 4);
  for (const d of [-1, 1]) w.at(d * 0.72, 1.64, 0, () => w.box(0, 0, 0, 1.8, 0.16, 1.94, 0.065), 0, 0, -d * 0.49);
  for (let i = 0; i < 9; i++) {
    const x = 0.16 + i * 0.15;
    for (const d of [-1, 1]) w.rod([d * x, 2.04 - x * 0.54, -0.98], [d * x, 2.04 - x * 0.54, 0.99], 0.032, 6);
  }
  w.use('wood', INK, 3);
  w.box(0, 0.48, 0.83, 0.47, 0.92, 0.12, 0.025);
  for (const x of [-0.78, 0.78]) {
    w.box(x, 0.84, 0.85, 0.51, 0.47, 0.094, 0.035);
    w.use('enamel', GOLD, 1);
    w.box(x, 0.84, 0.91, 0.34, 0.31, 0.035, 0.012);
    w.use('wood', INK, 3);
    w.bar([x - 0.21, 0.949], [x + 0.21, 0.949], 0.817, 0.045, 0.04);
  }
  w.use('stone', STONE, 8);
  w.box(0, 0.085, 1.01, 0.73, 0.17, 0.34, 0.025);
}

function hills(w: Pen, evening: boolean) {
  const moss = hex(evening ? '526640' : '667b4d');
  w.use('matte', moss, 1);
  w.box(0, -0.88, 17, 160, 0.2, 65);
  for (let i = 0; i < 16; i++) {
    const far = i < 9;
    const x = far ? (i - 4) * 8.2 : (i - 12) * 7.3;
    const z = far ? -17.8 + i % 3 * 0.27 : -14.3 - i % 3 * 0.51;
    w.use('matte', far ? (evening ? '665e72' : '829486') : (evening ? '40566b' : '5d806d'), i);
    w.at(x, -0.98, z, () => w.scaled(far ? 7.8 : 6.3, 0.59 + i % 4 * 0.24, 2.23,
      () => w.lump(0, 0, 0, 1, i + 9, 18, 0.064)));
  }
  const ground = new Painter(w.cut);
  ground.fill([[-4.6, -1.9], [-3.85, -1.9], [-5.4, 1.22], [-6.75, 4.9], [-8.35, 8.5], [-8.98, 8.4], [-7.4, 4.44], [-6.07, 0.84]], hex('bd996d'));
  ground.fill([[4.5, -6.95], [10.1, -7.51], [18.3, 6.95], [6.61, 8.09]], SOIL);
  ground.fill([[-14.6, -3.28], [-8.7, -3.1], [-9.95, 7.94], [-21, 7.74]], hex('8f623f'));
  if (evening) for (const side of [-1, 1]) {
    ground.fill([[side * 6, 8.2], [side * 16.8, 7.3], [side * 18.4, 15.5],
      [side * 11.4, 18.2], [side * 6.4, 14.9]], hex('69794c'));
    ground.fill([[side * 9.1, 8.1], [side * 16.8, 7.3], [side * 18.4, 15.5],
      [side * 14.7, 14.2], [side * 11.6, 10.6]], hex('647258'));
    for (let i = 0; i < 7; i++) {
      const x = side * (6.6 + i * 1.42);
      const z = 8.28 + i * 0.16;
      oval(w, hex(i % 3 ? '526b3c' : '82844e'), x, -0.71, z,
        0.87 + i % 2 * 0.18, 0.25 + i % 3 * 0.06, 0.53);
    }
  }
  w.at(0, -0.764, 0, () => ground.draw(w, 'matte'));
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) {
    const x = side * (side > 0 ? 4.9 + i * 0.54 : 9.12 + i * 0.54);
    const z = side > 0 ? -6.64 : -2.89;
    w.use('stone', i % 2 ? SOIL : 'a07549', i);
    w.tube([[x, -0.762, z], [x * 1.25, -0.736, 0.2], [x * 1.61, -0.746, 7.05]], 0.138, 6);
    if (side < 0 || i % 3 === 0) for (let j = 0; j < 7; j++) {
      const t = (j + 0.5) / 7;
      w.use('leaf', i % 2 ? 'baaa65' : '88904e', j);
      w.rod([x * (1 + 0.58 * t), -0.72, z + (7 - z) * t],
        [x * (1 + 0.58 * t) + 0.085, -0.46 - (j % 3) * 0.04, z + (7 - z) * t + 0.12], 0.058, 5);
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = -11 + i * 0.46;
    const z = -3.9 + i * 0.15;
    oval(w, i % 3 ? HEDGE : hex('948c50'), x, -0.44, z, 0.46, 0.48 + (i % 4) * 0.08, 0.46);
  }
}

function castle(w: Pen) {
  w.use('stone', STONE, 4);
  w.box(0, 0.76, -0.49, 4.9, 1.6, 1.19, 0.09);
  w.box(0.48, 1.42, -0.96, 1.28, 2.42, 1.72, 0.06);
  const turrets = [[-2.13, -0.35, 1.96], [1.99, -0.33, 2.27], [-0.62, -1.66, 2.58]];
  for (const [x, z, h] of turrets) {
    w.use('stone', STONE, x);
    w.lathe(x, 0, z, [[0.48, 0], [0.41, h - 0.2], [0.54, h - 0.11], [0.54, h]], 12);
    w.use('ceramic', BLUE, z);
    w.lathe(x, h, z, [[0.63, 0], [0.61, 0.11], [0.36, 0.33], [0.035, 0.95]], 13);
    w.use('matte', INK, x);
    w.box(x, h * 0.7, z + 0.434, 0.13, 0.4, 0.059, 0.018);
    w.use('enamel', GOLD, 2);
    w.cylinder(x, h + 0.99, z, 0.07, 0.12);
  }
  w.use('wood', INK, 5);
  w.box(0.18, 0.37, 0.126, 0.83, 0.78, 0.13, 0.1);
  for (const x of [-1.23, 1.14]) w.box(x, 1.14, 0.136, 0.14, 0.38, 0.07, 0.02);
  for (let i = 0; i < 9; i++) {
    w.use('stone', i % 3 ? STONE : '89869d', i);
    w.box(-1.95 + i * 0.46, 1.59, 0.08, 0.26, 0.33, 0.24, 0.022);
  }
}

function clouds(w: Pen) {
  const puffs = [[-3.4, -0.17, -0.28, 1.9], [-1.9, -0.34, 0.42, 1.83], [0.13, -0.19, 0.69, 2.16], [2.25, -0.22, 0.51, 1.92],
    [3.62, -0.19, -0.03, 1.65], [-1.92, 0.05, -0.74, 2.08], [0.47, 0.03, -0.91, 2.38], [2.48, 0.12, -0.64, 1.65]];
  for (const [x, y, z, size] of puffs) {
    w.use('matte', y < 0 ? blend(CLOUD_SHADE, CLOUD, 0.57) : CLOUD, x);
    w.at(x, y, z, () => w.scaled(size, 0.42 + size * 0.17, size * 0.52, () => w.lump(0, 0, 0, 1, x + 19, 18, 0.08)));
  }
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 0.91;
    const y = 0.13 + i % 3 * 0.11;
    const z = -1.06 - 0.33 * (i % 2);
    w.use('matte', i % 2 ? CLOUD : blend(CLOUD_SHADE, CLOUD, 0.79), i + 22);
    w.at(x, y, z, () => w.scaled(0.88 + i % 3 * 0.16, 0.53 + i % 3 * 0.18, 0.72,
      () => w.lump(0, 0, 0, 1, i + 36, 15, 0.08)));
  }
}

const SKIN = hex('ce9971');
const LEATHER = hex('44303a');

function boots(w: Pen) {
  for (const d of [-1, 1]) {
    const x = d * 0.68;
    w.use('wood', '56506b', d);
    w.box(x, 1.29, -0.2, 0.87, 1.26, 0.88, 0.15);
    oval(w, LEATHER, x, 0.65, -0.13, 0.54, 0.71, 0.54);
    oval(w, LEATHER, x + 0.05 * d, 0.23, 0.51, 0.58, 0.28, 0.96);
    oval(w, hex('8a5c48'), x + 0.05 * d, 0.098, 0.58, 0.6, 0.11, 0.96);
    w.use('brass', GOLD, 3);
    w.box(x, 0.76, 0.36, 0.29, 0.17, 0.076, 0.025);
  }
}

function hand(w: Pen) {
  oval(w, BLUE, 0.24, 0.68, -0.69, 0.57, 0.42, 0.82);
  oval(w, hex('887495'), 0.065, 0.55, -0.43, 0.63, 0.31, 0.3);
  oval(w, SKIN, 0, 0.52, -0.13, 0.69, 0.29, 0.58);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.284;
    oval(w, SKIN, x, 0.23, 0.41 - Math.abs(x) * 0.27, 0.139, 0.41, 0.245);
    oval(w, hex('e7b992'), x, 0.08, 0.596 - Math.abs(x) * 0.27, 0.075, 0.095, 0.035);
  }
  oval(w, SKIN, -0.66, 0.29, -0.02, 0.24, 0.22, 0.37);
}

function giantFace(w: Pen) {
  const hair = hex('594252');
  oval(w, BLUE, 0.14, 0.55, -0.88, 1.58, 0.63, 0.75);
  oval(w, hair, 0, 0.57, -0.16, 1.02, 0.99, 0.66);
  oval(w, SKIN, 0, 0.44, 0.12, 0.94, 0.85, 0.68);
  for (const d of [-1, 1]) {
    oval(w, SKIN, d * 0.93, 0.42, 0.04, 0.235, 0.31, 0.18);
    oval(w, LINEN, d * 0.37, 0.65, 0.728, 0.216, 0.125, 0.094);
    oval(w, INK, d * 0.36, 0.625, 0.809, 0.068, 0.077, 0.038);
    oval(w, hair, d * 0.37, 0.87, 0.71, 0.28, 0.089, 0.123);
    oval(w, hair, d * 0.54, 0.13, 0.64, 0.42, 0.29, 0.23);
  }
  oval(w, SKIN, 0, 0.41, 0.81, 0.22, 0.23, 0.26);
  oval(w, hair, 0, 0.035, 0.63, 0.69, 0.26, 0.37);
  oval(w, hex('975643'), 0, 0.16, 0.958, 0.26, 0.064, 0.044);
  for (let i = 0; i < 5; i++) oval(w, hair, 0.39 * (i - 2), 1.23 - i % 2 * 0.12, 0.41, 0.3, 0.24, 0.43);
}

function harpInlay(w: Pen, lit: boolean) {
  const [[a, z], [b]] = spinner.p;
  const neck = (t: number) => z + 0.28 - 1.73 * t + 0.25 * Math.sin(5.5 * t);
  const p = new Painter(w.cut);
  p.line(a - 0.02, z + 0.57, b + 0.03, z + 0.57, 0.16, CLAY);
  p.line(a - 0.02, z + 0.57, a - 0.02, neck(0), 0.17, GOLD);
  p.line(b + 0.03, z + 0.57, b + 0.03, neck(1), 0.2, GOLD);
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const x = a + (b - a) * t;
    if (i > 0) p.line(x - (b - a) / 9, neck((i - 1) / 9), x, neck(t), 0.13, GOLD);
  }
  w.at(0, 0.024, 0, () => p.draw(w, 'satin', 0.004));
  w.use('brass', lit ? LINEN : 'b49862', 1, lit ? 0.65 : 0);
  for (let i = 1; i <= 9; i++) {
    const t = i / 10;
    const x = a + (b - a) * t;
    w.rod([x, 0.035, z + 0.53], [x, 0.035, neck(t) + 0.055], 0.019, 5);
  }
}

function vine(w: Pen) {
  const xAt = (y: number) => 0.48 * Math.sin(y * 0.91) + 0.21 * Math.sin(y * 2.1);
  for (let i = 0; i < 3; i++) {
    const phase = i * 2.094;
    w.use('leaf', [HEDGE, hex('52824c'), hex('709451')][i], i + 9);
    const points: Vec3[] = Array.from({ length: 34 }, (_, j) => {
      const y = j / 3;
      return [xAt(y) + 0.26 * Math.sin(y * 2.4 + phase), y, 0.24 * Math.cos(y * 2.4 + phase)];
    });
    w.tube(points, (t) => 0.45 - t * 0.24, w.few(10, 6));
  }
  for (let i = 0; i < 10; i++) {
    const y = 0.63 + i * 1.08;
    const d = i % 2 ? -1 : 1;
    const width = 1.94 - 0.075 * i;
    w.use('leaf', i % 3 ? LEAF : LIME, i + 4);
    w.sheet((u, v) => [xAt(y) + u * width * d, y + u * 0.68 + 0.48 * Math.sin(Math.PI * u) * (2 * v - 1),
      0.17 + 0.5 * Math.sin(Math.PI * u) + d * 0.16 * u], w.few(9, 4), 4);
    w.use('leaf', LIME, i);
    w.tube([[xAt(y), y, 0.22], [xAt(y) + d * width * 0.49, y + 0.33, 0.67], [xAt(y) + d * width * 0.86, y + 0.6, 0.43]], 0.029, 5);
  }
}

export function jackTable(world: World): Scenery {
  const climb = curve(stalk.path.slice(0, 7), 0.3);
  const lamp = { at: [-4.12, 0.18, -1.75] as const, color: [0.38, 0.26, 0.19] as [number, number, number], reach: 1.75 };
  const show = models({
    dayHills: (w) => hills(w, false), eveningHills: (w) => hills(w, true), vine, castle, clouds, boots, hand, giantFace,
    display(w) {
      w.use('stone', STONE, 8);
      w.lathe(0, 0, 0, [[1.04, 0], [1.04, 0.17], [0.92, 0.24], [0.92, 0.37], [1.06, 0.42], [1.06, 0.58], [0, 0.58]], 15);
    },
    windowLight: (w) => lantern(w, 0, 0, 0, GOLD, LINEN),
    jack: person, cow, head: (w) => w.at(-0.5, -0.78, -0.1, () => cowHead(w)),
    tail: (w) => w.at(0.76, -0.78, 0.02, () => cowTail(w)), hen, harp: (w) => harp(w, false), harpLit: (w) => harp(w, true),
    goldenEgg: (w) => oval(w, GOLD, 0, 0.31, 0, 0.26, 0.34, 0.26),
    stump(w) {
      w.use('wood', HEDGE, 0);
      w.rod([0, 0, 0], [-0.08, 0.66, 0], 0.49, 11);
      w.use('wood', LINEN, 3);
      w.cylinder(-0.08, 0.66, 0, 0.46, 0.05);
      w.use('wood', CLAY, 1);
      w.lathe(-0.08, 0.688, 0, [[0.24, 0], [0.25, 0], [0.26, 0]], 13);
    },
    sack(w) {
      oval(w, CLAY, 0, 0.32, 0, 0.38, 0.35, 0.29);
      oval(w, CLAY, 0, 0.65, 0, 0.225, 0.13, 0.19);
      w.use('brass', GOLD, 2);
      w.lathe(0, 0.55, 0, [[0.167, 0], [0.19, 0.035], [0.16, 0.071]], 16);
      w.rod([0.11, 0.59, 0.145], [0.25, 0.41, 0.243], 0.026);
    },
    button(w) {
      w.use('wood', FIELD, 1);
      w.lathe(0, 0, 0, [[0.56, 0], [0.51, 0.17], [0.38, 0.25], [0.36, 0.66]], 16);
      w.use('enamel', HEDGE, 2);
      w.lathe(0, 0, 0, [[0.46, 0.57], [0.56, 0.67], [0.52, 0.78], [0.37, 0.9], [0, 0.95]], 16);
      w.use('satin', GOLD, 3);
      w.lathe(0, 0, 0, [[0.11, 0.95], [0.083, 0.98], [0, 0.985]], 12);
    },
    beans(w) {
      const p = new Painter(w.cut);
      token(p, 0);
      p.draw(w, 'satin');
    },
    bowl(w) {
      w.use('brass', GOLD, 2);
      const r = purse.r;
      w.lathe(0, 0, 0, [[r + 0.11, 0], [r + 0.06, 0.048], [r, 0.037], [r - 0.02, 0]], 24);
      w.use('matte', INK, 1);
      w.lathe(0, 0.005, 0, [[r, 0], [0, 0]], 24);
      const p = new Painter(w.cut);
      token(p, 1, 0, -1.13, 0.87);
      w.at(0, 0.024, 0, () => p.draw(w, 'satin', 0.003));
    },
    plate(w) {
      w.use('brass', CLAY, 1);
      w.bar(...egg.p, 0, 0.31, 0.09);
      w.use('brass', GOLD, 2);
      w.bar(...egg.p, 0.255, 0.061, 0.102);
      oval(w, GOLD, 0.55, 0.19, 6.917, 0.21, 0.26, 0.078);
      const p = new Painter(w.cut);
      token(p, 2, 0.49, 6.27, 0.98);
      w.at(0, 0.024, 0, () => p.draw(w, 'satin', 0.003));
    },
    harpInlay: (w) => harpInlay(w, false),
    harpInlayLit: (w) => harpInlay(w, true),
  });
  const returnMarks = ARCS.map((points, i) => model(`grooves ${i}`, (w: Pen) => {
      const p = new Painter(w.cut);
      for (let n = 1; n < points.length; n++) p.line(...points[n - 1], ...points[n], 0.043, GOLD);
      for (let n = 0; n <= i; n++) p.line(3.45 + n * 0.15, 13.36, 3.41 + n * 0.15, 14.03, 0.064, GOLD);
      p.draw(w, 'satin');
  }));
  const stages = [show.beans, show.sack, show.hen, show.harp];
  const collectors = ['seed', 'purse', 'egg', 'harp'];
  const wide = (r: { free: { width: number; height: number } }) => r.free.width >= 1.2 * r.free.height;
  const bumpers = ['a', 'b', 'c'].map((id) => ({ id, at: world.byId[id].def.at! }));
  const sky = (r: Parameters<NonNullable<Scenery['draw']>>[0], short: boolean) => {
    const cloudY = short ? 2.12 : 4.9;
    const scale = short ? 0.71 : 1;
    stand(r, show.castle, 1.85, cloudY + 0.15, -4.15, -0.1, 0, 0, scale);
    stand(r, show.clouds, 1.03, cloudY, -3.86, 0, 0, 0, scale);
    stand(r, show.clouds, -4.2, short ? 1.44 : 3.39, -5.05, -0.19, 0, 0, 0.51);
  };
  return {
    colors, mood: DAY, floorRGB: [5, 9, 8],
    moodAt(view, cut) {
      const bright = view.dark && !cut;
      lamp.color[0] = bright ? 1.36 : 0.38;
      lamp.color[1] = bright ? 0.73 : 0.26;
      lamp.color[2] = bright ? 0.27 : 0.19;
      return view.dark ? EVENING : DAY;
    },
    lamps: [lamp],
    trail: GOLD, open: ['stalk'],
    parts: ['a', 'b', 'c', 'cow', 'leaf', 'seed', 'stalk', 'purse', 'egg', 'harp'],
    floor(p) {
      p.fill([...arcOf([0, 5], 5, 180, 0, 40), [5, 21.4], [-5, 21.4]], FIELD, [0, 8]);
      field(p);
    },
    still(w) {
      plainWalls(w, world, { colors });
      for (const id of ['cow', 'leaf']) {
        const [a, b] = world.byId[id].def.p!;
        w.use('wood', id === 'cow' ? CLAY : HEDGE, 2);
        w.bar(a, b, 0, 0.48, 0.11);
        w.use('brass', GOLD, 1);
        w.bar(a, b, 0.37, 0.07, 0.128);
      }
      w.at(-4.12, -0.76, -2.71, () => cottage(w), -0.17);
      plankRamp(w, climb, 1.24, HEDGE, LEAF, 3, 1.72);
      wireRail(w, stalk.path.slice(4), HEDGE, [], undefined, undefined, 15);
      w.use('wood', FIELD, 3);
      for (const [x, z] of [[3.95, 5.2], [3.76, 7.9]]) w.rod([4.99, 0.61, z], [x, 1.31, z], 0.045);
      for (const id of ['west', 'east']) for (const [x, z] of world.byId[id].def.p!) w.cylinder(x, 0.22, z, 0.043, 0.44);
    },
    around(w) {
      for (const side of [-1, 1]) {
        w.use('wood', CLAY, 2);
        for (let i = 0; i < 6; i++) {
          const x = side * (7.8 + 0.56 * i);
          const z = -0.1 + 1.59 * i;
          w.rod([x, -0.77, z], [x, 0.12, z], 0.062, 7);
          if (i < 5) for (const y of [-0.21, -0.51]) w.rod([x, y, z], [x + side * 0.56, y, z + 1.59], 0.059, 7);
        }
        for (let i = 0; i < 3; i++) {
          const x = side * (7.48 + i * 2.4);
          const z = -6.6 - i * 1.9;
          w.use('wood', CLAY, i);
          w.rod([x, -0.77, z], [x - 0.23, 1.05, z], 0.104, 8);
          oval(w, HEDGE, x - 0.31, 1.12, z, 0.83, 0.97, 0.82);
          oval(w, LEAF, x + 0.23, 1.48, z - 0.13, 0.6, 0.65, 0.65);
        }
      }
    },
    far: {
      state: (view) => Number(view.dark),
      draw(r, view) {
        if (view.arcade) return;
        stand(r, view.dark ? show.eveningHills : show.dayHills, 0, 0, 0);
        sky(r, wide(r));
        if (view.dark) r.halo(...lamp.at, 0.72, [1, 0.63, 0.28, 0.46]);
      },
    },
    draw(r, view) {
      if (view.dark) stand(r, show.windowLight, lamp.at[0], -0.14, lamp.at[2], 0, 0, 0, 0.85);
      const short = view.arcade || wide(r);
      if (view.arcade) sky(r, short);
      const grow = growth(view);
      const fallen = fold(view);
      const height = (0.68 + 12.3 * (grow - 0.15) + 1.5 * smooth((grow - 0.7) / 0.3)) * (short ? 0.53 : 1);
      const at = -1.96;
      if (fallen > 0) stand(r, show.stump, at, -0.35, -0.93);
      r.push();
      r.translate(at - 0.54 * fallen, -0.32 - 0.28 * fallen, -0.93 - 3.05 * fallen);
      r.rotateX(-0.19 * fallen);
      r.rotateZ(1.49 * fallen + 0.055 * arch(view.reached('stalk') / 0.54));
      r.scale(0.48 + grow * 0.61, height / 11 * (1 - 0.17 * fallen), 0.77 + 0.2 * grow);
      show.vine(r);
      r.pop();
      const cowTurn = Math.sin(view.time * 1.8) * 0.11 + 0.29 * arch(view.age('cow') / 0.62);
      r.push();
      r.translate(-5.21 + cowTurn * 0.25, -0.74, 0.52);
      r.rotateY(-0.48 + cowTurn * 0.26);
      r.scale(1.16);
      show.cow(r);
      stand(r, show.head, 0.5, 0.78, 0.1, 0.19 + cowTurn * 0.85, -0.1 * cowTurn, -0.1 + cowTurn);
      stand(r, show.tail, -0.76, 0.78, -0.02, 0, 0.37 * Math.sin(view.time * 2.7));
      r.pop();
      const heightOfJack = Math.min(height * 0.52, short ? 2 : 4.22);
      const high = view.step > 0 ? 1 - fallen : 0;
      const reach = view.step ? arch(view.since / 0.64) : 0;
      stand(r, show.jack, -3.71 + 2.5 * high, -0.72 + high * (heightOfJack + 0.46) + 0.16 * reach, 0.39 - 1.27 * high,
        0.52 * high - 0.28, -0.21 * reach, 0, 0.76);
      const cloudY = short ? 2.12 : 4.9;
      const giantScale = short ? 0.76 : 1.16;
      if (view.step < 2) stand(r, show.boots, 0.91, cloudY - 0.08, -2.96, 0.18, 0, 0, giantScale);
      if (view.step >= 2) {
        const lean = view.step === 3 ? smooth(view.since / 0.55) * (1 - 0.37 * fallen) : 0;
        stand(r, show.hand, 2.89 + lean * 0.52, cloudY - 0.27, -2.3, -0.51, lean * 0.28, -0.19, giantScale);
        if (lean > 0) stand(r, show.giantFace, 1.12, cloudY + 0.09, -3.22 + 0.66 * lean, -0.26, -0.09 + 0.16 * lean, -0.16, giantScale * lean);
      }
      if (view.step) {
        const id = collectors[view.step];
        const shown = view.step === 3 && view.left('stalk') === 0 && view.left(id) > 0 ? show.harpLit : stages[view.step];
        const z = -1.55;
        stand(r, show.display, 3.6, -0.25, z);
        const entry = arch(view.since / 0.57);
        const answer = arch(view.age(id) / 0.43);
        stand(r, shown, 3.28, 0.29 + 0.29 * entry + 0.12 * answer, z,
          -0.24 + 0.18 * entry, view.step === 2 ? peck(view.age('egg')) : 0, 0.12 * answer, view.step === 3 ? 1.69 : 1.43);
        if (view.step === 2) stand(r, show.goldenEgg, 4.27, 0.29 + 0.37 * entry + 0.21 * answer, z + 0.25, 0, 0, 0.15 * entry);
        stand(r, returnMarks[view.step - 1], 0, 0.015, 0);
      }
      for (const { id, at: [x, z] } of bumpers) stand(r, show.button, x, 0, z, 0, 0, 0, squash(view.age(id)));
      if (view.on('seed')) stand(r, show.beans, seed.at[0], 0.015, seed.at[1]);
      if (view.on('purse')) stand(r, show.bowl, purse.at[0], 0.015, purse.at[1]);
      if (view.on('egg')) show.plate(r);
      if (view.on('harp')) (view.left('stalk') === 0 && view.left('harp') > 0 ? show.harpInlayLit : show.harpInlay)(r);
    },
    icon(w, step) {
      const p = new Painter(w.cut);
      token(p, step);
      p.draw(w, 'satin', 0.006);
    },
    settled: (view) => view.step * 2 + +(view.told >= 0),
  };
}
