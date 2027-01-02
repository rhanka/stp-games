/** The peach and island are a small carved landscape behind the working parts. */
import type { Mood } from '../../../gl3d/moods';
import type { Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import { arcOf, blend, hourOf, Painter, type Pen, plankRamp, skyOf, stand, wireRail } from '../kit';
import { squash } from '../motion';
import { curve, type World } from '../physics';
import { CHEST, CUPS, GATE, gateDown, home, leafOpen, PEACH, peachOpen, RELEASES } from './momotaro.journey';
import { BAMBOO, BLUE, BLUSH, child, CREAM, DEEP, emblem, GOLD, INK, JADE, LEAF, PEEL, peach, RIM, river, WAKE, WATER, WOOD } from './momotaro.paint';
import type { Scenery } from './types';

const SKY = ['6d9da7', 'bad6c5', 'f9cc9b'];
const DUSK = ['102842', '284b62', '966b72'];
const DAY = hourOf(SKY, [-0.48, 0.82, -0.42], [2.08, 1.87, 1.57], [0.48, 0.57, 0.61], [0.25, 0.24], [1, 0.78, 0.52], 0.94, 0.14);
const NIGHT: Mood = {
  ...hourOf(DUSK, [-0.48, 0.82, -0.42], [0.85, 0.97, 1.15], [0.22, 0.28, 0.42], [0.27, 0.24], [0.55, 0.51, 0.62], 0.92, 0.24),
  rim: { direction: [0.64, 0.42, -0.63], color: [1.52, 0.85, 0.62] },
};
const colors = {
  body: 'wood', wood: WOOD, brass: GOLD, shoulder: JADE, wall: RIM, sling: BLUE, rope: CREAM,
  flipper: PEEL, band: GOLD, apron: DEEP, quiet: WAKE, arrowGlow: 0.78,
} as const;
const LEAVES = [[-1.55, 2.32, -2.01], [-0.75, 2.81, -2.07], [0.16, 3.03, -2.13]] as const;
const LEAF_PAINT = blend(JADE, LEAF, 0.65);

function bamboo(w: Pen, x: number, z: number, height: number, lean: number) {
  const stalk = (y: number): Vec3 => [x + lean * y / height, y, z];
  w.use('wood', BAMBOO, x);
  w.rod(stalk(-0.5), stalk(height), 0.071, 8);
  w.use('wood', JADE, z);
  for (let y = 0.25; y < height - 0.05; y += 0.49) w.rod(stalk(y), stalk(y + 0.035), 0.088, 8);
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const y = height - 0.12 - i * 0.33;
    const [a] = stalk(y);
    w.use('leaf', side > 0 ? LEAF : LEAF_PAINT, i);
    w.tube([[a, y, z], [a + side * 0.32, y + 0.13, z + 0.06], [a + side * (0.77 - i * 0.09), y + 0.11, z - 0.05]], (t) => 0.09 * Math.sin(Math.PI * t) + 0.013, 5);
  }
}
function banks(w: Pen, dark: boolean) {
  const water = dark ? BLUE : WATER;
  w.use('matte', water, 0);
  w.box(0, -0.76, -13, 160, 0.18, 93, 0);
  for (let i = 0; i < 5; i++) {
    w.use('matte', blend(water, dark ? DEEP : WAKE, 0.12 * (i + 1)), i);
    w.box(0, -0.672, -17 - i * 7, 151, 0.007, 7.02, 0);
  }
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 3.9;
    w.use('matte', blend(JADE, WAKE, i % 2 ? 0.54 : 0.74), i);
    w.at(x, -0.65, -14.2 - i % 3 * 1.3, () => w.scaled(3.9, 1.22 + i % 4 * 0.29, 0.79, () => w.lump(0, 0, 0, 1, i + 1, 16, 0.08)));
  }
  const currents = new Painter(w.cut);
  for (let i = 0; i < 73; i++) {
    const x = (i * 31 % 93) / 2.7 - 18;
    const z = (i * 47 % 67) / 6 - 10;
    currents.line(x, z, x + 0.42 + i % 4 * 0.17, z + 0.045, 0.03, i % 3 ? WAKE : DEEP);
  }
  w.at(0, -0.657, 0, () => currents.draw(w, 'matte'));
}
/** A riverbank tree with a low fork and clusters of leaves, behind the island. */
function tree(w: Pen, x: number, z: number, scale: number) {
  w.at(x, -0.38, z, () => w.scaled(scale, scale, scale, () => {
    w.use('wood', WOOD, 18);
    w.tube([[0, 0, 0], [0.18, 0.73, 0], [-0.07, 1.31, 0.02], [-0.33, 1.98, 0.06]], (t) => 0.17 - 0.093 * t, 8);
    w.tube([[-0.04, 1.1, 0], [0.48, 1.62, -0.14], [0.78, 2, 0.08]], (t) => 0.097 - 0.06 * t, 7);
    for (const [a, y, b, size] of [[-0.42, 2.22, 0.02, 0.87], [0.6, 2.13, -0.07, 0.78], [0.05, 2.62, -0.43, 0.81], [1.04, 2.44, -0.13, 0.56]] as const) {
      w.use('leaf', b < -0.3 ? LEAF : LEAF_PAINT, 9 + y);
      w.at(a, y, b, () => w.scaled(1.23, 0.59, 1, () => w.lump(0, 0, 0, size, 70 + size * 31, 13, 0.18)));
    }
  }));
}

function stage(w: Pen) {
  for (const [x, z, width] of [[-2.75, -1.75, 2.75], [2.3, -1.72, 2.6]] as const) {
    w.use('stone', DEEP, x);
    w.at(x, -0.13, z, () => w.scaled(width, 0.65, 1.05, () => w.lump(0, 0, 0, 1, 7, 17, 0.12)));
    w.use('wood', JADE, x);
    w.lathe(x, 0.13, z, [[width * 0.83, 0], [width * 0.76, 0.18], [0, 0.19]], 22);
  }
  for (let i = 0; i < 8; i++) bamboo(w, -5.35 + (i % 4) * 0.45, -2.5 - Math.floor(i / 4) * 0.52, 2.6 + (i * 7 % 5) * 0.29, -0.45 + i * 0.16);
  tree(w, 4.62, -3.13, 1.2);
  w.use('wood', LEAF, 1);
  w.tube([[-2.2, 0.29, -2.04], [-2.25, 1.48, -2.1], ...LEAVES], 0.043, 7);
}
function lobe(w: Pen, side: number) {
  w.use('ceramic', side < 0 ? PEEL : BLUSH, 2);
  const width = side < 0 ? 0.91 : 0.78;
  w.at(side * 0.4, 0, 0, () => w.scaled(width, 1.1, 0.6, () => w.lump(0, 0, 0, 1, 2, 21, 0.028)));
  w.use('satin', side < 0 ? CREAM : PEEL, 1);
  w.at(side * 0.68, 0.35, 0.47, () => w.scaled(0.22, 0.13, 0.035, () => w.lump(0, 0, 0, 1, 1, 10, 0)));
}
function leaf(w: Pen, color = LEAF) {
  w.use('leaf', color, 1);
  w.sheet((u, v) => [u * 0.89, 0.22 + 0.34 * Math.sin(u * 2.6) * (0.84 + 0.16 * v), (2 * v - 1) * 0.24 * Math.sin(Math.PI * u)], 9, 3);
}
function island(w: Pen) {
  w.use('stone', RIM, 2);
  for (const d of [-1, 1]) {
    w.box(d * 1.05, 0.95, 0, 0.3, 1.9, 0.42, 0.045);
    w.box(d * 1.25, 0.19, 0.02, 0.75, 0.39, 0.65, 0.04);
  }
  w.use('wood', WOOD, 2);
  w.box(0, 1.91, 0, 2.52, 0.22, 0.51, 0.025);
  w.use('ceramic', BLUE, 1);
  w.box(0, 2.11, 0, 2.9, 0.17, 0.85, 0.035);
  for (let n = 0; n < 12; n++) w.rod([-1.36 + n * 0.246, 2.12, -0.44], [-1.36 + n * 0.246, 2.18, 0.43], 0.052, 7);
}
function doors(w: Pen) {
  w.use('wood', WOOD, 3);
  w.box(0, 0.87, 0, 1.8, 1.73, 0.16, 0.02);
  w.use('wood', PEEL, 2);
  for (let n = 0; n < 6; n++) w.box((n - 2.5) * 0.3, 0.87, 0.091, 0.02, 1.66, 0.018, 0);
  w.use('brass', GOLD, 1);
  for (const y of [0.38, 1.21]) w.box(0, y, 0.102, 1.76, 0.095, 0.032, 0.015);
}
function treasure(w: Pen) {
  w.use('wood', WOOD, 2);
  w.box(0, 0.32, 0, 1.42, 0.65, 0.86, 0.05);
  w.use('wood', PEEL, 3);
  w.box(0, 0.68, -0.37, 1.48, 0.18, 0.23, 0.03);
  w.use('brass', GOLD, 2);
  for (const x of [-0.5, 0.5]) w.box(x, 0.32, 0.44, 0.1, 0.59, 0.035, 0.018);
  for (const [i, x] of [-0.43, -0.14, 0.16, 0.47].entries()) w.cylinder(x, 0.64 + (i % 3) * 0.035, 0.03, 0.17, 0.14 + i * 0.024);
}
function stamp(w: Pen) {
  w.use('wood', WOOD, 3);
  w.lathe(0, 0, 0, [[0.53, 0], [0.56, 0.09], [0.44, 0.17], [0.36, 0.58], [0.55, 0.67]], 16);
  w.use('rubber', JADE, 2);
  w.lathe(0, 0.65, 0, [[0.52, 0], [0.56, 0.08], [0.5, 0.16]], 16);
  w.use('enamel', PEEL, 2);
  w.lathe(0, 0.8, 0, [[0.48, 0], [0.44, 0.15], [0.3, 0.2], [0, 0.22]], 16);
  w.use('ceramic', CREAM, 1);
  w.lathe(0, 1.023, 0, [[0.15, 0], [0.075, 0.03], [0, 0.035]], 12);
}
function cup(w: Pen, r: number, lit: boolean) {
  w.use('ceramic', lit ? GOLD : RIM, 2, lit ? 0.32 : 0);
  w.lathe(0, 0, 0, [[r + 0.08, 0], [r + 0.045, 0.035], [r, 0.033], [r - 0.022, 0.01]], 22);
  w.use('matte', INK, 0);
  w.lathe(0, 0.007, 0, [[r, 0], [0, 0]], 22);
}
function medallion(w: Pen, i: number) {
  const p = new Painter(w.cut);
  p.circle(0, 0, 0.54, INK);
  p.circle(0, 0, 0.48, JADE);
  emblem(p, i, 0, 0, 0.415);
  p.draw(w, 'satin', 0.003);
}

export function momotaroTable(world: World): Scenery {
  const road = world.byId.road.def.path!;
  const climb = curve(road.slice(0, 7), 0.3);
  const warm = { at: [-2.9, 1.7, -0.6] as const, color: [0.42, 0.29, 0.21] as [number, number, number], reach: 2.2 };
  const lamps = [warm, { at: [2.45, 2.21, -0.58] as const, color: [0.58, 0.91, 1.28] as const, reach: 2 }];
  const sides = ['bamboo', 'tree'].map((id) => world.byId[id].def.p!);
  const bumpers = (['a', 'b', 'c'] as const).map((id) => ({ id, at: world.byId[id].def.at! }));
  const show = models({
    banks: (w) => banks(w, false), eveningBanks: (w) => banks(w, true), leftPeach: (w) => lobe(w, -1), rightPeach: (w) => lobe(w, 1), green: (w) => leaf(w), gold: (w) => leaf(w, GOLD),
    child: (w) => { const p = new Painter(w.cut); child(p, 0, 0, 0.96); w.at(0, 0, 0, () => p.draw(w, 'matte', 0.004), 0, Math.PI / 2); },
    day: skyOf(SKY), night: skyOf(DUSK), doors, treasure, stamp,
    lid: (w) => {
      w.use('wood', PEEL, 2);
      w.box(0, 0.048, 0.39, 1.49, 0.14, 0.91, 0.053);
      w.use('brass', GOLD, 1);
      for (const x of [-0.5, 0.5]) w.box(x, 0.128, 0.39, 0.085, 0.024, 0.79, 0.012);
    },
    bowl: (w) => cup(w, 0.57, false), litBowl: (w) => cup(w, 0.57, true), chestCup: (w) => cup(w, 0.68, true),
    dog: (w) => medallion(w, 0), monkey: (w) => medallion(w, 1), bird: (w) => medallion(w, 2),
    peachMark: (w) => { const p = new Painter(w.cut); peach(p, 0, 0, 0.68); p.draw(w, 'satin'); },
    plate: (w) => {
      const length = Math.hypot(GATE[1][0] - GATE[0][0], GATE[1][1] - GATE[0][1]);
      w.use('wood', WOOD, 1);
      w.bar(...GATE, 0, 0.42, 0.12);
      w.use('brass', GOLD, 1);
      w.bar(...GATE, 0.33, 0.065, 0.139);
      for (const [x, z] of GATE) w.cylinder(x, 0.21, z, 0.056, 0.42);
      w.use('wood', PEEL, 2);
      for (let i = 1; i < 6; i++) w.at(GATE[0][0] + i * (GATE[1][0] - GATE[0][0]) / 6, 0.16, GATE[0][1] + i * (GATE[1][1] - GATE[0][1]) / 6, () => w.box(0, 0, 0, length * 0.024, 0.23, 0.132, 0), -0.33);
    },
    light: (w) => {
      w.use('wood', WOOD, 1);
      w.box(0, 0.22, 0, 0.3, 0.45, 0.32, 0.037);
      w.use('matte', GOLD, 1, 0.85);
      w.box(0, 0.44, 0, 0.25, 0.3, 0.25, 0.025);
      w.use('wood', WOOD, 1);
      w.box(0, 0.62, 0, 0.39, 0.09, 0.39, 0.028);
    },
    dashes: (w) => {
      const p = new Painter(w.cut);
      for (const dashes of RELEASES) for (const [[x, z], [u, v]] of dashes) p.line(x, z, u, v, 0.044, GOLD);
      p.draw(w, 'satin');
    },
  });
  return {
    mood: DAY, floorRGB: [4, 9, 12],
    moodAt(view, cut) {
      const warmLight = view.dark && !cut;
      warm.color[0] = warmLight ? 1.28 : 0.42;
      warm.color[1] = warmLight ? 0.69 : 0.29;
      warm.color[2] = warmLight ? 0.34 : 0.21;
      return view.dark ? NIGHT : DAY;
    },
    colors, trail: GOLD, open: ['road'],
    lamps,
    floor(p) {
      p.fill([...arcOf([0, 5], 5, 180, 0, 40), [5, 21.4], [-5, 21.4]], BLUE, [0, 8]);
      river(p);
    },
    parts: Object.keys(world.table.parts).concat('bamboo', 'tree'),
    still(w) {
      plainWalls(w, world, { colors });
      stage(w);
      sides.forEach(([a, b], i) => {
        w.use('wood', i ? WOOD : BAMBOO, 1);
        w.bar(a, b, 0, 0.57, 0.12);
        for (const y of [0.17, 0.42]) {
          w.use('wood', i ? PEEL : JADE, 1);
          w.rod([a[0], y, a[1]], [b[0], y, b[1]], 0.072, 10);
        }
      });
      w.at(2.5, 0.24, -1.61, () => island(w));
      w.use('ceramic', JADE, 2);
      for (const [x, z] of [[-5, 6.4], [-4, 6.4], [3.2, 6.2], [4.2, 6.2]]) w.cylinder(x, 0.28, z, 0.075, 0.53);
      plankRamp(w, climb, 1.1, WOOD, GOLD, 3, 1.72);
      wireRail(w, road.slice(4), GOLD, [0.546, 0.765, 0.86], { x: -5, height: 0.85 }, undefined, 15);
    },
    around(w) {
      for (const [x, z, n] of [[-9.2, -2.8, 0], [-7.4, 1.1, 1], [-11.2, 3.2, 2], [8.5, -1.9, 3], [11.1, 4.8, 4]] as const) {
        w.use('stone', n % 2 ? RIM : JADE, n);
        w.at(x, -0.67, z, () => w.scaled(1.55, 0.33, 1.03, () => w.lump(0, 0, 0, 1, 32 + n, 14, 0.16)));
        if (x < 0) for (let i = 0; i < 4; i++) bamboo(w, x + i * 0.27 - 0.5, z - i * 0.21, 2.12 + 0.23 * (i + n), -0.22 + i * 0.14);
        else tree(w, x, z, 0.82 + 0.1 * n);
      }
    },
    far: {
      state: (view) => +(view.dark === true),
      draw(r, view) {
        if (view.arcade) return;
        if (r.level === 'plain') stand(r, view.dark ? show.night : show.day, 0, 0, 0);
        stand(r, view.dark ? show.eveningBanks : show.banks, 0, 0, 0);
        if (view.dark) {
          r.material('matte');
          r.glow(0.42);
          r.sphere(-5.8, 4.7, -19.5, 0.43, CREAM);
          r.glow(0);
        }
      },
    },
    draw(r, view) {
      if (view.dark) {
        stand(r, show.light, -4.62, 0.38, -0.77);
        stand(r, show.light, 3.99, 0.38, -0.91);
      }
      const split = peachOpen(view);
      stand(r, show.leftPeach, -3.2 - split * 0.46, 1.39 - split * 0.19, -1.54, 0, 0, split * 0.41);
      stand(r, show.rightPeach, -3.2 + split * 0.375, 1.39 - split * 0.19, -1.54, 0, 0, -split * 0.46);
      stand(r, show.green, -3.1, 2.34 - split * 0.23, -1.57, 0.25, 0, split * 0.41, 0.83);
      if (split > 0) stand(r, show.child, -3.2, 1.29 + 0.57 * split, -0.67, 0, 0, 0, 0.83 * split);
      LEAVES.forEach(([x, y, z], i) => {
        const open = leafOpen(view, CUPS[i].id);
        stand(r, open > 0.5 ? show.gold : show.green, x, y, z, 0.25, 0.12, -0.8 + 0.65 * open, 0.5 + 0.22 * open);
      });
      const lowered = gateDown(view);
      if (lowered < 1) stand(r, show.doors, 2.5, 0.24 - 1.8 * lowered, -1.52);
      if (view.step === 3) {
        stand(r, show.treasure, 2.5, 0.33, -0.58);
        const open = view.left('chest') ? 0 : Math.max(home(view), 1 - Math.exp(-15 * view.reached('chest')));
        stand(r, show.lid, 2.5, 1.09, -0.97, 0, -1.3 * open);
      }
      const gathered = home(view);
      if (gathered > 0) CUPS.forEach(({ id }, i) => {
        stand(r, show[id], 2.5 + (i - 1) * (0.72 + (1 - gathered) * 0.6), 1.4, -0.72, 0, Math.PI / 2, 0, 0.64 * gathered);
      });
      for (const { id, at: [x, z] } of bumpers) stand(r, show.stamp, x, 0, z, 0, 0, 0, squash(view.age(id)));
      if (view.on('peach')) stand(r, show.peachMark, PEACH[0], 0.014, PEACH[1]);
      if (view.step === 1) {
        const next = CUPS.find(({ id }) => view.left(id) > 0)?.id;
        stand(r, show.dashes, 0, 0.021, 0);
        for (const { id, at: [x, z] } of CUPS) {
          if (!view.on(id)) continue;
          const lit = next === id;
          stand(r, lit ? show.litBowl : show.bowl, x, 0.013, z);
          stand(r, show[id], x + 0.01, 0.014, z - 0.91, 0, 0, 0, 0.62, lit ? 0.4 : 0);
          if (lit) stand(r, show[id], -0.25, 1.57, -1.1, 0, Math.PI / 2, 0, 0.93);
        }
      }
      if (view.on('gate')) show.plate(r);
      if (view.on('chest')) stand(r, show.chestCup, CHEST[0], 0.012, CHEST[1]);
    },
    icon(w, step) {
      const p = new Painter(w.cut);
      if (!step) peach(p, 0, 0.08, 0.54);
      else if (step === 1) {
        child(p, 0, -0.17, 0.43);
        for (let i = 0; i < 3; i++) emblem(p, i, (i - 1) * 0.38, 0.37, 0.16);
      } else if (step === 2) {
        for (const x of [-0.43, 0.43]) p.line(x, -0.38, x, 0.43, 0.16, GOLD);
        p.fill([[-0.65, -0.35], [-0.51, -0.55], [0.51, -0.55], [0.65, -0.35]], PEEL);
        p.line(-0.42, 0.08, 0.42, 0.08, 0.09, WOOD);
      } else {
        p.fill([[-0.57, -0.04], [-0.34, -0.44], [0.46, -0.44], [0.57, -0.04]], PEEL);
        p.fill([[-0.57, -0.03], [0.57, -0.03], [0.51, 0.39], [-0.51, 0.39]], WOOD);
        p.line(-0.5, 0.27, 0.5, 0.27, 0.08, GOLD);
        p.fill([[-0.12, -0.08], [0.12, -0.08], [0.12, 0.16], [-0.12, 0.16]], GOLD);
      }
      w.at(0, 0.06, 0, () => p.draw(w, 'satin', 0.003));
    },
    settled: (view) => view.step * 2 + +(view.told >= 0),
  };
}
