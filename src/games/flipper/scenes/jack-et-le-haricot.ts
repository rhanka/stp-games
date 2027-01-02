import type { Vec3 } from '../../../gl3d/types';
import { model, models, plainWalls } from '../cabinet';
import { arcOf, blend, hex, hourOf, lantern, Painter, type Pen, plankRamp, stand, wireRail } from '../kit';
import { arch, squash } from '../motion';
import { curve, type World } from '../physics';
import table from '../tables/jack-et-le-haricot';
import { ARCS, fold, growth, peck } from './jack-et-le-haricot.journey';
import { BLUE, CLAY, cow, FIELD, field, GOLD, harp, HEDGE, hen, INK, LEAF, LINEN, oval, person, token } from './jack-et-le-haricot.paint';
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
  rope: LINEN, flipper: CLAY, band: GOLD, apron: INK, quiet: HEDGE, arrowGlow: 0.72,
} as const;
const { stalk, egg, harp: spinner, purse, seed } = table.parts;

function hills(w: Pen, evening: boolean) {
  const moss = hex(evening ? '344c4e' : '527357');
  w.use('matte', moss, 1);
  w.box(0, -0.88, 17, 160, 0.2, 65);
  // Low ridges at the edge of the ground leave a stretch of sky at both camera angles.
  for (let i = 0; i < 16; i++) {
    const far = i < 9;
    const x = far ? (i - 4) * 8.2 : (i - 12) * 7.3;
    const z = far ? -17.8 + i % 3 * 0.27 : -14.3 - i % 3 * 0.51;
    const tone = hex(far ? (evening ? '665e72' : '829486') : (evening ? '40566b' : '5d806d'));
    const height = 0.59 + i % 4 * 0.24;
    w.use('matte', tone, i);
    w.at(x, -0.98, z, () => w.scaled(far ? 7.8 : 6.3, height, 2.23,
      () => w.lump(0, 0, 0, 1, i + 9, 18, 0.064)));
  }
  const furrows = new Painter(w.cut);
  for (const side of [-1, 1]) for (let i = 0; i < 19; i++) {
    const x = side * (5.5 + i * 1.33);
    for (let j = 0; j < 3; j++) {
      const z = 8 - j * 6.8 + (i % 3) * 0.42;
      furrows.line(x * (1 - j * 0.102), z, x * (0.933 - j * 0.102), z - 5.73, 0.086,
        blend(moss, i % 3 ? INK : LINEN, i % 3 ? 0.2 : 0.14));
    }
  }
  w.at(0, -0.766, 0, () => furrows.draw(w, 'matte'));
}

function house(w: Pen) {
  w.use('stone', 'b9a385', 4);
  for (const x of [-2.33, 2.33]) w.box(x, 0.92, 0, 0.67, 2.4, 0.94, 0.075);
  w.box(0, 0.15, 0, 5.25, 0.36, 1.45, 0.06);
  w.box(0, 2.12, -0.57, 5.25, 0.4, 0.77, 0.06);
  w.box(1.83, 2.42, -0.92, 0.31, 1.12, 0.42, 0.045);
  w.use('ceramic', BLUE, 5);
  w.at(0, 2.49, -0.43, () => w.box(0, 0, 0, 5.53, 0.14, 0.98, 0.035), 0, 0.41);
  w.at(0, 2.49, -1.29, () => w.box(0, 0, 0, 5.53, 0.14, 0.98, 0.035), 0, -0.41);
  for (let i = 0; i < 22; i++) {
    const x = (i - 10.5) * 0.243;
    w.rod([x, 2.38, 0.08], [x, 2.76, -0.86], 0.064, 7);
  }
  w.use('wood', CLAY, 4);
  w.box(1.16, 0.61, 0.06, 1.16, 0.23, 0.75, 0.05);
  w.box(1.16, 0.31, 0.14, 0.87, 0.45, 0.6, 0.07);
  for (let i = 0; i < 6; i++) {
    oval(w, blend(LINEN, BLUE, 0.32), (i - 2.5) * 0.93, -0.15 + i % 2 * 0.09, 0.06, 0.87, 0.32, 0.55);
  }
}

function vine(w: Pen) {
  for (let i = 0; i < 2; i++) {
    w.use('leaf', i ? LEAF : HEDGE, 3);
    const points: Vec3[] = Array.from({ length: 21 }, (_, j) => {
      const t = j / 20;
      return [0.23 * Math.sin(t * 12 + i * Math.PI), t * 4.1, 0.21 * Math.cos(t * 12 + i * Math.PI)];
    });
    w.tube(points, (t) => 0.165 - t * 0.075, 8);
  }
  for (let i = 0; i < 6; i++) {
    const d = i % 2 ? -1 : 1;
    const y = 0.65 + i * 0.63;
    w.use('leaf', i % 2 ? LEAF : HEDGE, i);
    w.sheet((u, v) => [u * 0.98 * d, y + u * 0.43 + 0.28 * Math.sin(Math.PI * u) * (2 * v - 1), 0.07 + 0.34 * Math.sin(Math.PI * u)], 9, 4);
    w.use('leaf', LEAF, i);
    w.rod([0, y, 0.075], [d * 0.42, y + 0.18, 0.41], 0.019, 6);
  }
}

export function jackTable(world: World): Scenery {
  const climb = curve(stalk.path.slice(0, 7), 0.3);
  const lamp = { at: [2.88, 2.62, -2.39] as const, color: [0.38, 0.26, 0.19] as [number, number, number], reach: 1.75 };
  const show = models({
    dayHills: (w) => hills(w, false), eveningHills: (w) => hills(w, true), vine,
    windowLight: (w) => lantern(w, 0, 0, 0, GOLD, LINEN),
    jack: (w) => person(w, false), giant: (w) => person(w, true), cow, hen, harp,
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
    },
    plate(w) {
      w.use('brass', CLAY, 1);
      w.bar(...egg.p, 0, 0.31, 0.09);
      w.use('brass', GOLD, 2);
      w.bar(...egg.p, 0.255, 0.061, 0.102);
      oval(w, GOLD, 0.55, 0.19, 6.917, 0.21, 0.26, 0.078);
    },
    strings(w) {
      const [[a, z], [b]] = spinner.p;
      w.use('brass', GOLD, 3);
      for (const x of [a - 0.05, b + 0.05]) w.cylinder(x, 0.012, z, 0.082, 0.024);
      w.rod([a, 0.016, z], [b, 0.016, z], 0.014, 7);
      for (let i = 0; i < 10; i++) {
        const x = a + 0.14 + i * 0.23;
        w.rod([x, 0.014, z + 0.26], [x, 0.014, z], 0.012, 6);
      }
    },
  });
  const returnMarks = ARCS.map((points, i) => model(`grooves ${i}`, (w: Pen) => {
      const p = new Painter(w.cut);
      for (let n = 1; n < points.length; n++) p.line(...points[n - 1], ...points[n], 0.043, GOLD);
      for (let n = 0; n <= i; n++) p.line(3.45 + n * 0.15, 13.36, 3.41 + n * 0.15, 14.03, 0.064, GOLD);
      p.draw(w, 'satin');
  }));
  const stages = [show.beans, show.sack, show.hen, show.harp];
  const bumpers = ['a', 'b', 'c'].map((id) => ({ id, at: world.byId[id].def.at! }));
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
      w.at(0.85, 1.48, -2.9, () => house(w));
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
        if (view.dark) r.halo(...lamp.at, 0.72, [1, 0.63, 0.28, 0.46]);
      },
    },
    draw(r, view) {
      if (view.dark) stand(r, show.windowLight, lamp.at[0], 2.23, lamp.at[2], 0, 0, 0, 0.85);
      const grow = growth(view);
      const fallen = fold(view);
      // Lower as the stem folds, so the sweep never cuts across the models or playfield.
      stand(r, show.vine, -2.3, 0.1, -1.17, 0, -1.33 * fallen, 0, grow * (1 - fallen * 0.23));
      stand(r, show.cow, -3.65, 0.03, -1.05, -0.29 + 0.18 * arch(view.age('cow') / 0.7), 0, 0, 1.04);
      const high = view.step > 0 ? 1 - fallen : 0;
      stand(r, show.jack, -1.43 - 0.23 * high, 0.04 + (0.5 + 2.05 * grow) * high, -0.88, 0.52 * high - 0.28, 0, 0, 0.84);
      stand(r, show.giant, 0.17, 1.86, -2.39, -0.12 + 0.14 * Math.sin(view.time * 0.82), 0, 0, 1.47);
      if (view.step) {
        stand(r, stages[view.step], 2, 2.22, -2.57, -0.2, peck(view.age('egg')) * Number(view.step === 2), 0, 1.06);
        stand(r, returnMarks[view.step - 1], 0, 0.015, 0);
      }
      for (const { id, at: [x, z] } of bumpers) stand(r, show.button, x, 0, z, 0, 0, 0, squash(view.age(id)));
      if (view.on('seed')) stand(r, show.beans, seed.at[0], 0.015, seed.at[1]);
      if (view.on('purse')) stand(r, show.bowl, purse.at[0], 0.015, purse.at[1]);
      if (view.on('egg')) show.plate(r);
      if (view.on('harp')) show.strings(r);
    },
    icon(w, step) {
      const p = new Painter(w.cut);
      token(p, step);
      p.draw(w, 'satin', 0.006);
    },
    settled: (view) => view.step * 2 + +(view.told >= 0),
  };
}
