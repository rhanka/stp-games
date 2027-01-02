import { models, plainWalls } from '../cabinet';
import { hex, hourOf, Painter, plankRamp, sideAt, stand, wireRail, type Pen } from '../kit';
import { arch, squash } from '../motion';
import { curve, type World } from '../physics';
import table from '../tables/magicien-d-oz';
import { arrived, country, direction, heel, wheat } from './magicien-d-oz.journey';
import { animal, crest, FIELD, field, GOLD, INK, MINT, oval, person, rings, shoe, SILVER, TIMBER, WHEAT } from './magicien-d-oz.paint';
import type { Scenery } from './types';

const DAY = hourOf(['527ea0', '9dc7c9', 'f3dfb9'], [-0.53, 0.74, 0.43],
  [2.05, 1.87, 1.62], [0.42, 0.56, 0.66], [0.23, 0.53], [1, 0.83, 0.58], 1.06, 0.15);
const STORM = hourOf(['3b4d68', '8493a6', 'd7c7ab'], [-0.57, 0.7, 0.43],
  [1.58, 1.57, 1.54], [0.42, 0.54, 0.68], [0.23, 0.53], [1, 0.84, 0.61], 1.03, 0.16);
const EVENING = { ...hourOf(['232a51', '676a89', 'd79269'], [-0.66, 0.57, 0.51],
  [1.26, 0.93, 0.7], [0.33, 0.42, 0.65], [0.23, 0.53], [1, 0.54, 0.31], 1.02, 0.2),
  rim: { direction: [0.64, 0.46, -0.6], color: [1.27, 0.77, 0.53] },
} as const;
const colors = {
  body: 'wood', wood: TIMBER, brass: GOLD, shoulder: FIELD, wall: TIMBER, sling: hex('53657b'),
  rope: GOLD, flipper: WHEAT, band: TIMBER, apron: INK, quiet: hex('202c39'), arrowGlow: 0.53, goalLight: 1.32,
} as const;
const { road, home } = table.parts;
const ROOF = hex('74594b');
const PLASTER = hex('d1b997');
const WINDOW = hex('e7b96b');
const CORN = hex('e9bc57');

function cottage(w: Pen) {
  w.use('wood', PLASTER, 4);
  w.box(0, 0.79, 0, 2.42, 1.55, 1.62, 0.045);
  w.use('wood', ROOF, 2);
  for (const d of [-1, 1]) w.at(d * 0.67, 1.76, 0, () => w.box(0, 0, 0, 1.57, 0.14, 1.96, 0.048), 0, 0, -d * 0.48);
  w.box(0.68, 1.89, -0.45, 0.31, 0.83, 0.34, 0.045);
  w.use('wood', INK, 4);
  w.box(0.17, 0.57, 0.815, 0.47, 1.14, 0.055, 0.027);
  for (const x of [-0.71, 0.82]) {
    w.use('wood', ROOF, x);
    w.box(x, 0.96, 0.819, 0.48, 0.55, 0.069, 0.019);
    w.use('enamel', WINDOW, x, 0.18);
    w.box(x, 0.971, 0.864, 0.36, 0.43, 0.022, 0.017);
    w.use('wood', PLASTER, x);
    w.box(x, 0.971, 0.881, 0.036, 0.45, 0.016);
    w.box(x, 0.971, 0.881, 0.38, 0.035, 0.016);
  }
  w.use('stone', '97826b', 4);
  w.box(0.17, 0.083, 0.99, 0.69, 0.164, 0.35, 0.02);
  for (let row = 0; row < 6; row++) {
    const y = 0.17 + 0.21 * row;
    w.use('wood', row % 2 ? PLASTER : 'c2a58b', row);
    w.rod([-1.18, y, 0.811], [1.18, y, 0.811], 0.012, 5);
  }
}

function prairie(w: Pen, land: number, dark: boolean) {
  const green = land > 0;
  const ground = hex(dark ? ['5d574f', '374c60', '47634f'][land] : ['9b927a', '6d8ba4', '6d8658'][land]);
  w.use('matte', ground, 2);
  w.box(0, -0.89, 8, 160, 0.2, 50, 0);
  for (let i = 0; i < 10; i++) {
    const far = i < 6;
    const tone = (far ? ['a8a499', '9db9c8', '859b8b'] : ['83887d', '6c8eaa', '639373'])[land];
    w.use('matte', dark ? far ? '655b76' : '586373' : tone, i);
    w.at((i - (far ? 2.5 : 7.5)) * 9, -0.92, far ? -17.9 + 0.27 * (i % 3) : -14.1 - 0.51 * (i % 2), () =>
      w.scaled(far ? 8.7 : 9.8, 0.64 + i % 3 * 0.32, 3.3, () => w.lump(0, 0, 0, 1, 8 + i, 15, 0.04)));
  }
  const p = new Painter(w.cut);
  for (const s of [-1, 1]) {
    const earth = hex(dark ? ['706044', '4d5d6e', '626848'][land] : ['b69c66', '829db2', '928a59'][land]);
    p.fill([[s * 5.7, -3], [s * 14, -7], [s * 25, 14], [s * 7.6, 14]], earth);
    for (let i = 0; i < 11; i++) {
      const x = s * (5.85 + i * 0.66);
      const z = -3.12 - i * 0.34;
      p.line(x, z, x * 1.59, 13.9, 0.15 + i * 0.015, i % 2 ? ground : hex(green ? '696c48' : '776548'));
      for (let j = 0; j < 6 && !w.cut; j++) {
        const t = (j + 1) / 7;
        const a = x * (1 + 0.59 * t), b = z + (13.9 - z) * t;
        w.use('leaf', land === 1 ? '849db2' : green ? '638752' : WHEAT, i + j);
        w.rod([a, -0.78, b], [a + 0.075, -0.41 + 0.04 * (j % 3), b + 0.08], 0.029, 5);
      }
    }
  }
  if (green) {
    p.fill([[-2.9, -0.1], [-0.65, -0.1], [1.45, -6.2], [3.92, -10.9], [3.2, -11], [0.42, -6.25]], CORN);
    for (let i = 0; i < 10; i++) {
      const t = i / 10;
      const x = -1.78 + 5.24 * t;
      const size = 1.02 - 0.64 * t;
      p.line(x - size, -11 * t, x + size, -11 * t, 0.051, ROOF);
    }
  }
  w.at(0, -0.78, 0, () => p.draw(w, 'matte'));
}

function cyclone(w: Pen) {
  const radius = (t: number) => 0.16 + 1.64 * t ** 1.43;
  const centre = (t: number) => -2.05 * t * t;
  const point = (a: number, t: number, fold: number) => {
    const r = radius(t) * (1 + 0.075 * Math.cos(3 * a + t * 9) + fold);
    return [centre(t) + r * Math.cos(a), 4.9 * t + 0.12 * t * Math.sin(a), 0.76 * r * Math.sin(a)] as const;
  };
  // A continuous skin with a thread of lighter air running along the twist.
  for (let i = 0; i < 8; i++) {
    w.use('satin', ['8b8c94', 'a6a7ad', '94979f', '777c85'][i % 4], i);
    w.sheet((u, v) => {
      const t = (i + v) / 8;
      return point(2 * Math.PI * u + t * 16, t, 0.075 * Math.sin(Math.PI * v));
    }, 24, 5);
  }
  w.use('satin', 'aeb0b6', 9);
  const turns = w.few(88, 26);
  w.tube(Array.from({ length: turns + 1 }, (_, i) => {
    const t = 0.09 + 0.88 * i / turns;
    return point(1.2 - 22 * t, t, 0.092);
  }), (t) => 0.022 + 0.051 * t, 6);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.27;
    oval(w, i % 2 ? 'a69a82' : '958a74', 0.54 * Math.cos(a), 0.11 + 0.045 * (i % 3), 0.46 * Math.sin(a), 0.63, 0.15, 0.47);
  }
  oval(w, '818995', -2.13, 4.88, 0.06, 1.77, 0.38, 1.27);
  oval(w, '9298a4', -2.58, 5.16, -0.29, 1.47, 0.43, 1.04);
  oval(w, '9197a2', -1.18, 5.02, -0.56, 0.96, 0.37, 0.79);
}

function city(w: Pen) {
  w.use('stone', '397f73', 4);
  w.box(0, 0.5, 0, 5.17, 1.04, 1.59, 0.08);
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.77, z = -0.44 - (i % 2) * 0.72;
    const h = 1.25 + (3 - Math.abs(i - 3)) * 0.48;
    const c = ['63a99d', '519789', '7db9a5'][i % 3];
    w.use('ceramic', c, i);
    w.lathe(x, 0, z, [[0.48, 0], [0.455, h - 0.16], [0.5, h], [0.35, h + 0.12], [0.04, h + 0.64], [0, h + 0.68]], 8);
    w.use('enamel', 'cfdfb1', i, 0.15);
    w.box(x, h * 0.71, z + 0.416, 0.165, 0.47, 0.035, 0.035);
  }
  w.use('stone', INK, 1);
  w.box(0, 0.43, 0.81, 0.72, 0.87, 0.075, 0.093);
  w.use('ceramic', MINT, 5);
  for (const x of [-0.48, 0.48]) w.box(x, 0.51, 0.83, 0.18, 1.02, 0.19, 0.036);
  w.box(0, 1.07, 0.83, 1.12, 0.17, 0.19, 0.037);
}

export function ozTable(world: World): Scenery {
  const climb = curve(road.path.slice(0, 7), 0.3);
  const lamp = { at: [-4.57, 0.43, -2.15] as const, color: [0.23, 0.16, 0.11] as [number, number, number], reach: 1.8 };
  const show = models({
    litWindow(w) {
      w.use('enamel', WINDOW, 2, 0.46);
      w.box(0, 0, 0, 0.29, 0.35, 0.019, 0.025);
    },
    fieldDay: (w) => prairie(w, 0, false), fieldEvening: (w) => prairie(w, 0, true),
    roadDay: (w) => prairie(w, 1, false), roadEvening: (w) => prairie(w, 1, true),
    cityDay: (w) => prairie(w, 2, false), cityEvening: (w) => prairie(w, 2, true),
    kansas: (w) => paintedBoard(w, 0), blue: (w) => paintedBoard(w, 1), emerald: (w) => paintedBoard(w, 2),
    cyclone, city, shoe,
    girl: (w) => person(w, 0), girlFarm: (w) => person(w, 0, false), scarecrow: (w) => person(w, 1), woodman: (w) => person(w, 2),
    dog: (w) => animal(w, false), lion: (w) => animal(w, true),
    outward: (w) => inlays(w, 1), stillAir: (w) => inlays(w, 0), inward: (w) => inlays(w, -1),
    strip(w) {
      const p = new Painter(w.cut);
      p.fill([[-4.15, 0], [0, 0.28], [3.99, 0.07], [3.96, 0.25], [0, 0.5], [-4.15, 0.22]], WHEAT, [0, 0.36]);
      p.draw(w, 'satin');
    },
    bumper(w) {
      w.use('stone', FIELD, 4);
      w.lathe(0, 0, 0, [[0.54, 0], [0.41, 0.17], [0.39, 0.63], [0.51, 0.66]], 16);
      w.use('enamel', SILVER, 5);
      w.lathe(0, 0, 0, [[0.51, 0.66], [0.56, 0.76], [0.38, 0.91], [0, 0.96]], 16);
      w.use('satin', GOLD, 2);
      w.lathe(0, 0, 0, [[0.15, 0.946], [0.12, 0.981], [0, 0.981]], 12);
    },
    home(w) {
      w.use('matte', INK, 1);
      w.lathe(0, 0.008, 0, [[home.r, 0], [0, 0]], 20);
      w.use('brass', GOLD, 2);
      w.lathe(0, 0.012, 0, [[home.r + 0.092, 0], [home.r + 0.04, 0.04], [home.r, 0.03], [home.r - 0.027, 0]], 20);
      const p = new Painter(w.cut);
      crest(p, 3, 0, -1.02, 0.72);
      p.draw(w, 'satin');
    },
  });
  function paintedBoard(w: Pen, palette: number) {
    const p = new Painter(w.cut);
    field(p, palette);
    p.draw(w, 'satin');
  }
  const boards = [show.kansas, show.blue, show.emerald];
  const days = [show.fieldDay, show.roadDay, show.cityDay];
  const evenings = [show.fieldEvening, show.roadEvening, show.cityEvening];
  function inlays(w: Pen, sign: number) {
    const p = new Painter(w.cut);
    rings(p, sign);
    p.draw(w, 'satin');
  }
  const bumpers = ['a', 'b', 'c'] as const;
  const shoes = world.byId.shoes.def.p!;
  const dog = world.byId.dog.def.p!;
  return {
    mood: DAY, colors, lamps: [lamp], trail: GOLD, open: ['road'], floorRGB: [5, 8, 12],
    moodAt(v, cut) {
      const warm = v.dark && !cut;
      lamp.color[0] = warm ? 1.23 : 0.23;
      lamp.color[1] = warm ? 0.65 : 0.16;
      lamp.color[2] = warm ? 0.26 : 0.11;
      return v.dark ? EVENING : v.step === 0 ? STORM : DAY;
    },
    parts: ['shoes', 'dog', ...bumpers, 'road', 'p1', 'p2', 'p3', 'wind1', 'wind2', 'wind3', 'dew1', 'dew2', 'dew3', 'home'],
    floor() {},
    still(w, room) {
      plainWalls(w, world, { colors });
      for (const [[a, b], color] of [[shoes, SILVER], [dog, WHEAT]] as const) {
        w.use('wood', FIELD, 1);
        w.bar(a, b, 0, 0.35, 0.105);
        w.use('enamel', color, 2);
        w.bar(a, b, 0.33, 0.08, 0.126);
      }
      if (room !== false) w.at(-4.73, -0.79, -3.08, () => cottage(w), -0.21);
      plankRamp(w, climb, 1.24, CORN, GOLD, 3, 1.72);
      w.use('stone', 'b48742', 3);
      for (let i = 1; i < climb.length; i++) {
        const seam = i % 2 ? -0.19 : 0.19;
        const [nx, nz] = sideAt(climb, i);
        const [x, y, z] = climb[i];
        const [a, b, c] = climb[i - 1];
        w.rod([a + seam * nx, b + 0.003, c + seam * nz], [x + seam * nx, y + 0.003, z + seam * nz], 0.015, 5);
      }
      wireRail(w, road.path.slice(4), GOLD, [], undefined, undefined, 15);
      w.use('brass', GOLD, 2);
      for (const id of ['west', 'east']) for (const [x, z] of world.byId[id].def.p!) w.cylinder(x, 0.23, z, 0.042, 0.46);
    },
    around(w) {
      w.use('wood', ROOF, 6);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const z = -1.1 + i * 1.48;
          const x = s * (6.3 + i * 0.29);
          w.rod([x, -0.78, z], [x, 0.18, z], 0.062, 6);
          if (i < 6) for (const y of [-0.47, -0.11]) w.rod([x, y, z], [x + s * 0.29, y, z + 1.48], 0.044, 6);
        }
      }
    },
    far: {
      state: (v) => +!!v.dark + 2 * country(v),
      draw(r, v) {
        if (v.arcade) return;
        const land = country(v);
        stand(r, (v.dark ? evenings : days)[land], 0, 0, 0);
        stand(r, boards[land], 0, 0, 0);
        if (v.dark) stand(r, show.litWindow, -4.1, 0.18, -2.035, -0.21);
      },
    },
    draw(r, v) {
      const wide = r.free.width >= r.free.height * 1.2;
      if (!v.arcade) {
        const swing = Math.sin(v.time * 1.8);
        const start = arch(v.since / 0.65);
        const back = arrived(v.told);
        const scale = wide ? 1.39 : 1.36;
        const behind = -3.05;
        if (v.step === 0) stand(r, show.cyclone, wide ? 6.7 : 2.75, -0.77, wide ? -1.4 : -5.6, v.time * 1.13, 0, -0.15, wide ? 0.93 : 1.2);
        if (v.step === 3 && back < 1) stand(r, show.city, 1.7, -0.78 - 0.45 * back, -7.88 - back * 4, -0.14, 0, 0,
          (wide ? 1.09 : 1.44) * (1 - 0.56 * back));
        const girlX = (wide ? -6.96 : [-2.25, -1.92, -2.83, -1.92][v.step]) - 0.96 * back;
        const girlZ = wide ? 0.4 : behind + 0.12;
        stand(r, v.step === 0 || back === 1 ? show.girlFarm : show.girl, girlX, -0.78 + 0.04 * swing, girlZ, 0.42 - 0.28 * back, 0, 0.04 * swing + 0.1 * start, scale);
        stand(r, show.dog, girlX + (wide ? 1.34 : 1.14), -0.79 + 0.035 * swing, girlZ + 0.15, 0.63 + 0.18 * swing, 0.025 * swing, 0, 0.7 * scale);
        if (v.step === 1 || (v.told >= 0 && back < 1)) {
          const close = heel(v.told);
          const x = wide ? 7.87 : v.told >= 0 ? 2.74 : 1.54;
          const z = wide ? 0.28 : v.told >= 0 ? -2.72 : -5.1;
          for (const s of [-1, 1]) stand(r, show.shoe, x + s * (1.23 - 0.48 * close),
            -0.75 + 0.10 * start, z, 0.32 + s * (0.29 - 0.12 * close), -0.12, 0, wide ? 4.23 : 4.25);
        }
        if (v.step >= 2 && back < 1) {
          const bow = (id: string) => 0.23 * arch(v.reached(id) / 0.67);
          const walk = v.step === 3 ? 0.72 + back * 2.5 : 0;
          stand(r, show.scarecrow, wide ? 8.62 : 3.42, -0.77, (wide ? 0.6 : behind) - walk,
            -0.32 + 0.12 * swing, bow('p3'), -0.048 * swing, scale);
          stand(r, show.woodman, wide ? 6.3 : 1.25, -0.77, (wide ? -0.53 : behind - 0.43) - walk,
            -0.2 + 0.11 * swing, bow('p2'), 0.025 * swing, scale);
          stand(r, show.lion, wide ? -9.15 : -0.27, -0.73, (wide ? 0.85 : behind + 0.19) - walk,
            0.92 + 0.13 * swing, 0.4 * bow('p1'), 0.028 * swing, scale);
        }
      }
      if (v.arcade) stand(r, show.blue, 0, 0, 0);
      const sign = direction(v);
      stand(r, sign > 0 ? show.outward : sign < 0 ? show.inward : show.stillAir, 0, 0.024, 0);
      for (let i = 0; i < wheat(v.told); i++) stand(r, show.strip, 0, 0.013, 9.2 + i * 1.79);
      for (const id of bumpers) stand(r, show.bumper, table.parts[id].at[0], 0, table.parts[id].at[1], 0, 0, 0, squash(v.age(id)));
      if (v.on('home')) stand(r, show.home, home.at[0], 0.008, home.at[1]);
    },
    icon(w, step) {
      const p = new Painter(w.cut);
      crest(p, step);
      p.draw(w, 'satin');
    },
    settled: (v) => v.step * 4 + wheat(v.told),
  };
}
