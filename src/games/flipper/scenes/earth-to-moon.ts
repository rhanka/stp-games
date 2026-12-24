/**
 * From the Earth to the Moon: a foundry at night on a coast, in dark steel and fire. Four furnaces cast the gun; it sends the ball to the Moon, which comes
 * down over the table as a second floor with two small flippers. From section 10.8 of docs/PINBALL.md. No rocket and no face: a gun, a shell with a window.
 */
import type { Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import { arcOf, dice, eyes, hex, hourOf, lerp, moodsOf, Painter, type Pen, skyOf, stand, stars, times, upright, wall, wireRail } from '../kit';
import { arch, hour, left, smooth, squash, tilt } from '../motion';
import type { World } from '../physics';
import type { Place } from '../tables/types';
import { aims, blast, CRATERS, earthrise, FORGES, GLOBES, heat, MARKS, MOON, moonDown, rings, runs, SKIES, splash } from './earth-to-moon.journey';
import { BONE, COPPER, CYAN, DUST, FIRE, HOT, IRON, NIGHT, plan, sign, STEEL, WHITE } from './earth-to-moon.paint';
import type { Scenery } from './types';

const STEPS = 24;
const MOODS = moodsOf([
  hourOf(SKIES[0], [-0.25, 0.86, -0.42], [1.9, 1.7, 1.75], [0.3, 0.32, 0.5], [-0.2, 0.12], [0.75, 0.24, 0.08], 1.06, 0.24),
  hourOf(SKIES[1], [0.2, 0.84, -0.48], [1.55, 1.85, 2.4], [0.3, 0.38, 0.56], [0.15, 0.3], [0.2, 0.4, 0.6], 1.06, 0.22),
  hourOf(SKIES[2], [0, 0.94, -0.32], [1.75, 1.75, 2.3], [0.34, 0.3, 0.56], [0, 0.34], [0.4, 0.2, 0.7], 1.08, 0.26),
  hourOf(SKIES[3], [0.35, 0.84, -0.42], [1.5, 2, 2.35], [0.3, 0.44, 0.56], [0.3, 0.2], [0.15, 0.5, 0.6], 1.04, 0.2),
  hourOf(SKIES[4], [-0.4, 0.8, -0.45], [2.4, 1.95, 1.7], [0.46, 0.42, 0.52], [-0.1, 0.06], [0.8, 0.4, 0.25], 0.94, 0.12),
], STEPS);

const colors = {
  body: 'satin', wood: hex('1b2331'), brass: COPPER, shoulder: hex('27354c'), wall: hex('323d50'), sling: hex('c2441c'), rope: hex('dfe6ee'),
  flipper: hex('e2571e'), band: WHITE, apron: hex('1f2a3d'), quiet: hex('6f86a6'),
} as const;
const BOTH = [-1, 1] as const;

// ---------------------------------------------------------------------------------------------------------------- far away

/** The coast: sheds and chimneys of the foundry before the sky, windows lit. */
const coast = (w: Pen) => upright(w, (p) => {
  const chance = dice(7);
  const [far, near] = ['16203a', '0c1326'].map(hex);
  for (const [color, tall] of [[far, 1.5], [near, 1]] as const) {
    for (let i = 0; i < 26; i++) {
      const [x, half, high] = [(i - 12.5) * 1.7 + chance(-0.3, 0.3), chance(0.6, 1), tall * chance(0.6, 1.1)];
      p.fill([[x - half, 1.6], [x - half, -high], [x, -high - 0.35], [x + half, -high], [x + half, 1.6]], color);
      if (i % 4 === 1) p.fill([[x - 0.16, 0], [x - 0.12, -high - 1.5], [x + 0.12, -high - 1.5], [x + 0.16, 0]], color);
    }
    p.rise(1);
  }
  for (let i = 0; i < 34; i++) {
    const [x, y] = [(i - 16.5) * 1.25 + chance(-0.3, 0.3), chance(0.1, 0.7)];
    p.fill([[x - 0.07, -y], [x + 0.07, -y], [x + 0.07, 0.16 - y], [x - 0.07, 0.16 - y]], i % 3 ? HOT : FIRE);
  }
}, 0.012);
/** The lighthouse, dark steel, a lamp room on top. */
function tower(w: Pen) {
  w.use('stone', '39465c', 2);
  w.lathe(0, 0, 0, [[0.95, -0.4], [0.7, 0.05], [0.5, 0.1]], 14);
  w.use('satin', 'dfe6ee', 1);
  w.lathe(0, 0.05, 0, [[0.46, 0], [0.4, 0.8], [0.34, 0.8]], 16);
  w.use('satin', 'c2441c', 1);
  w.lathe(0, 0.85, 0, [[0.4, 0], [0.34, 0.8], [0.3, 0.8]], 16);
  w.use('satin', 'dfe6ee', 1);
  w.lathe(0, 1.65, 0, [[0.34, 0], [0.29, 0.6], [0, 0.6]], 16);
  w.use('brass', COPPER, 1);
  w.lathe(0, 2.25, 0, [[0.46, 0], [0.46, 0.08], [0.2, 0.08]], 16);
  w.lathe(0, 2.75, 0, [[0.36, 0], [0.2, 0.22], [0.04, 0.3], [0, 0.5]], 14);
  w.use('matte', HOT, 1, 1.2);
  w.cylinder(0, 2.54, 0, 0.2, 0.42);
}
/** An iron mast of four legs, with lamps: the crane of the foundry. */
function mast(w: Pen) {
  w.use('steel', STEEL, 2);
  const at = (i: number, up: number): Vec3 => [(i % 2 ? 1 : -1) * lerp(0.62, 0.16, up), -0.4 + 4 * up, (i > 1 ? 1 : -1) * lerp(0.4, 0.12, up)];
  for (let i = 0; i < 4; i++) w.rod(at(i, 0), at(i, 1), 0.06, 5);
  for (let k = 0; k < 5; k++) for (const [a, b] of [[2, 3], [0, 1]]) {
    w.rod(at(a, k / 5), at(b, (k + 1) / 5), 0.032, 4);
    w.rod(at(b, k / 5), at(a, (k + 1) / 5), 0.032, 4);
  }
  w.rod([-1.5, 3.62, 0], [0.7, 3.62, 0], 0.08, 5);
  w.rod([-1.4, 3.62, 0], [-1.4, 2.7, 0], 0.025, 4);
  w.use('matte', FIRE, 1, 1.3);
  for (const x of [-1.5, 0, 0.7]) w.lump(x, 3.74, 0, 0.1, 1, 8, 0);
}
/** The shell: a cone of aluminium with a round window, two rings of copper. Its foot is at 0. */
function shell(w: Pen) {
  w.use('steel', 'c7d0da', 1);
  w.lathe(0, 0, 0, [[0.42, 0], [0.46, 0.1], [0.46, 0.62], [0.4, 0.92], [0.24, 1.2], [0, 1.36]], 22);
  w.use('brass', COPPER, 1);
  for (const y of [0.08, 0.66]) w.lathe(0, y, 0, [[0.47, 0], [0.5, 0.03], [0.5, 0.08], [0.47, 0.11]], 22);
  w.at(0, 0.4, 0.45, () => w.lathe(0, 0, 0, [[0.19, 0], [0.19, 0.05], [0.12, 0.06]], 16), 0, Math.PI / 2);
  w.use('matte', CYAN, 1, 0.8);
  w.at(0, 0.4, 0.46, () => w.cylinder(0, 0.02, 0, 0.13, 0.03), 0, Math.PI / 2);
}
const earth = (w: Pen) => upright(w, (p) => {
  p.circle(0, 0, 1.12, hex('2a6fb0'), 36);
  p.circle(0, 0, 1, hex('3f97d8'), 36);
  p.rise(1);
  p.fill([[-0.7, -0.2], [-0.35, -0.7], [0.15, -0.55], [0.05, -0.1], [-0.3, 0.25]], hex('63c08e'));
  p.fill([[0.1, 0.2], [0.6, 0], [0.72, 0.35], [0.35, 0.75], [0.12, 0.6]], hex('63c08e'));
  p.rise(1);
  for (const [x, y, half] of [[-0.3, 0.45, 0.42], [0.35, -0.3, 0.45], [-0.1, -0.78, 0.35]]) p.line(x - half, y, x + half, y - 0.08, 0.12, WHITE);
}, 0.01, 0.35);

// ---------------------------------------------------------------------------------------------------------------- what the ball meets

/** The Moon, its floor at 0: stone with craters, a rim of light under it, the walls that lead to its flippers. */
function moon(w: Pen, { table }: World) {
  w.use('stone', BONE, 3);
  w.lathe(0, 0, 0, [[MOON.r - 0.45, -0.5], [MOON.r - 0.08, -0.26], [MOON.r, -0.1], [MOON.r - 0.06, 0], [0, 0]], 44);
  w.use('matte', CYAN, 1, 0.9);
  w.lathe(0, -0.2, 0, [[MOON.r - 0.03, 0], [MOON.r + 0.03, 0.03], [MOON.r - 0.02, 0.06]], 44);
  const p = new Painter(w.cut);
  for (const [x, z, r] of MARKS) {
    p.circle(x, z, r, WHITE, 18);
    p.circle(x + r * 0.08, z + r * 0.1, r * 0.8, DUST, 18);
    p.rise(1);
  }
  p.draw(w, 'satin', 0.001);
  const put = (places: readonly Place[]) => wall(w, places.map(([x, z]): Place => [x - MOON.x, z - MOON.z]), 0.34, 0.14, 'stone', hex('efece2'), { top: CYAN });
  for (const { p: places, floor } of table.walls!) if (floor) put(places);
  for (const { c, r, a, floor } of table.arcs!) if (floor) put(arcOf(c, r, a[0], a[1], w.few(24)));
}
/** A crater that kicks: a ring of rock with a light in it. */
function crater(w: Pen) {
  w.use('stone', 'c4c0b4', 4);
  w.lathe(0, 0, 0, [[0.6, 0], [0.5, 0.26], [0.44, 0.46], [0.34, 0.46], [0.26, 0.3], [0, 0.26]], 22);
}
const heart = (lit: boolean) => (w: Pen) => {
  w.use('matte', lit ? FIRE : CYAN, 1, lit ? 1.1 : 0.35);
  w.lathe(0, 0.27, 0, [[0.3, 0], [0.22, 0.05], [0, 0.07]], 18);
};
/** A lamp of glass on a foot of copper, with a cage: the globes of the works. */
function globe(w: Pen) {
  w.use('brass', COPPER, 1);
  w.lathe(0, 0, 0, [[0.6, 0], [0.6, 0.1], [0.44, 0.16], [0.4, 0.34], [0.5, 0.42]], 20);
  w.use('ceramic', HOT, 1, 0.55);
  w.lump(0, 0.68, 0, 0.42, 1, 18, 0);
  w.use('steel', IRON, 1);
  for (let i = 0; i < 4; i++) w.at(0, 0.68, 0, () => w.tube(times(9, (k): Vec3 => [0.46 * Math.cos((k * Math.PI) / 8), 0.46 * Math.sin((k * Math.PI) / 8), 0]), 0.026, 5), (i * Math.PI) / 4);
  w.lathe(0, 1.1, 0, [[0.16, 0], [0.14, 0.07], [0, 0.1]], 12);
}
/** The door of a furnace: iron, a grate through which the fire is seen. */
function door(w: Pen) {
  w.use('steel', IRON, 2);
  w.box(0, 0.4, 0, 0.68, 0.8, 0.12, 0.04);
  w.use('matte', FIRE, 1, 1.2);
  for (let i = 0; i < 3; i++) w.box((i - 1) * 0.18, 0.42, 0.055, 0.09, 0.42, 0.03, 0);
  w.use('brass', COPPER, 1);
  for (const x of [-0.27, 0.27]) for (const y of [0.1, 0.7]) w.lump(x, y, 0.07, 0.045, 1, 6, 0);
}
/** The telescope on its three legs, before it looks up: along +z. */
function telescope(w: Pen) {
  w.use('brass', COPPER, 2);
  w.rod([0, 0, -0.5], [0, 0, 0.45], 0.15, 14);
  w.rod([0, 0, 0.4], [0, 0, 0.72], 0.2, 14);
  w.use('steel', IRON, 1);
  w.rod([0, 0, -0.72], [0, 0, -0.48], 0.1, 10);
  for (const z of [-0.2, 0.36]) w.rod([0, 0, z], [0, 0, z + 0.06], 0.175, 14);
  w.use('matte', CYAN, 1, 0.9);
  w.rod([0, 0, 0.7], [0, 0, 0.735], 0.16, 14);
}
/** A sailor in his boat, who pushes the ball back with an oar: he looks towards +z. */
function sailor(w: Pen) {
  w.use('varnish', '8a3a1c', 1);
  w.scaled(1, 0.55, 1.4, () => w.lathe(0, 0, 0, [[0.2, 0], [0.42, 0.3], [0.5, 0.62], [0.42, 0.62], [0, 0.4]], 16));
  w.use('cloth', '27405a', 1);
  w.lathe(0, 0.2, -0.05, [[0.26, 0], [0.24, 0.35], [0.12, 0.5], [0, 0.52]], 14);
  w.use('ceramic', 'd9a27c', 1);
  w.lump(0, 0.86, -0.02, 0.2, 1, 12, 0);
  w.use('cloth', 'c2441c', 2);
  w.lathe(0, 0.92, -0.04, [[0.21, 0], [0.2, 0.1], [0.1, 0.18], [0, 0.2]], 14);
  eyes(w, 0.075, 0.88, 0.15, 0.04, WHITE, NIGHT);
  w.use('wood', 'c9965a', 2);
  w.rod([-0.3, 0.42, 0.1], [0.34, 0.6, 0.6], 0.035, 6);
  w.box(0.4, 0.62, 0.65, 0.2, 0.05, 0.3, 0.02);
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const FLASH: [number, number, number, number] = [1, 0.55, 0.2, 0];
const BEAM: [number, number, number, number] = [0.45, 0.9, 1, 0];
/** Where the Moon is seen in the sky, and its size there, then for the low camera of a wide screen. */
const SKY = [[0, 2.9, -4.6, 0.42], [0, 2.7, -5.2, 0.42]] as const;
const TOWER = [-4.9, -0.2, -1.9] as const;

export function earthToMoon(world: World): Scenery {
  const { byId } = world;
  const doors = FORGES.map((id) => {
    const [[ax, az], [bx, bz]] = byId[id].def.p!;
    return { id, x: (ax + bx) / 2, z: (az + bz) / 2, turn: Math.atan2(az - bz, bx - ax) };
  });
  const round = (id: string) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1], size: (byId[id].def.r ?? 0.62) / 0.6 });
  const [globes, craters] = [GLOBES.map(round), CRATERS.map(round)];
  const [gx, gz] = byId.gun.def.at!;
  const furnace = { at: [-2.1, 0.7, 7.9] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 2.6 };
  const mouth = { at: [gx, 0.8, gz + 0.3] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 3 };
  let [lit, hot] = [0, 0];
  const show = models({
    coast, mast, shell, earth, crater, globe, door, telescope, sailor,
    moon: (w) => moon(w, world),
    asked: heart(true),
    calm: heart(false),
    // Three rings at the bottom of the gun, one inside the other: lit from the smallest.
    rings: (w) => {
      const p = new Painter(w.cut);
      p.circle(gx, gz, 0.72, IRON, 26);
      for (let i = 2; i >= 0; i--) {
        p.circle(gx, gz, 0.24 + 0.16 * i, i < lit ? (i < 2 ? HOT : FIRE) : STEEL, 24);
        p.circle(gx, gz, 0.17 + 0.16 * i, NIGHT, 24);
      }
      p.draw(w, 'satin', 0.0012, lit ? 0.7 : 0);
    },
    // From each furnace to the foot of the gun.
    metal: (w) => {
      const p = new Painter(w.cut);
      doors.forEach(({ x, z }, i) => {
        if (hot & (1 << i)) for (const [wide, color] of [[0.2, FIRE], [0.1, HOT]] as const) p.path([[x, z + 0.3], [x * 0.7 - 0.1, 7.75], [gx + (x < gx ? -0.35 : 0.35), 7.5]], wide, color);
      });
      p.draw(w, 'matte', 0.001, 0.9);
    },
  });
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones)]))));

  return {
    mood: MOODS[0], lamps: [furnace, mouth], trail: hex('ffa24a'), reach: 0.9, colors, covered: 13.2, upper: (view) => (moonDown(view) === 1 ? MOON.y : 0), shine: () => 0.22,
    moodAt: (view) => MOODS[Math.round(STEPS * hour(view))],
    parts: Object.keys(world.table.parts).concat('telescope', 'sailor'),
    floor: plan,
    still(w) {
      plainWalls(w, world, { colors });
      // The mouth of the gun: iron, higher than the other walls, with a line of fire on it.
      const throat = world.table.walls!.find(({ p }) => p.length === 5)!.p;
      wall(w, throat, 0.8, 0.12, 'steel', hex('48505e'), { top: FIRE });
      w.use('brass', COPPER, 2);
      for (const [x, z] of throat) w.lathe(x, 0.78, z, [[0.13, 0], [0.13, 0.05], [0, 0.12]], 10);
      // Bricks on both sides of each door.
      for (const [x, z] of [[-2.78, 7.35], [-1.3, 6.86], [0.5, 6.86], [1.98, 7.35]] as const) {
        w.use('stone', '7a4030', 3);
        w.lathe(x, 0, z, [[0.09, 0], [0.09, 0.9], [0, 0.95]], 8);
      }
      wireRail(w, byId.fall.def.path!, COPPER, [0.42], { x: 4.2, height: 0.55 });
      // The sea around the table, streaks of light on it.
      const p = new Painter(w.cut);
      p.fill([[-60, -11], [60, -11], [60, 40], [-60, 40]], hex('0a1830'));
      p.rise(1);
      const chance = dice(3);
      for (let i = 0; i < 70; i++) {
        const [x, z, half] = [(i % 2 ? 1 : -1) * (6.4 + 14 * chance() ** 1.5), -3 + (i / 70) * 28, chance(0.3, 1.3)];
        p.line(x - half, z, x + half, z, 0.06, i % 3 ? hex('1d4470') : hex('3f7fae'));
      }
      w.at(0, -0.62, 0, () => p.draw(w, 'satin', 0.01));
      w.at(...TOWER, () => tower(w));
      // The plates that the ball hits: what is behind them answers.
      w.use('enamel', STEEL, 1);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
      for (const [x, z] of [[-4.75, 11.75]] as const) {
        w.use('wood', '6a4028', 1);
        for (let i = 0; i < 3; i++) w.rod([x + 0.28 * Math.cos(i * 2.1), 0, z + 0.28 * Math.sin(i * 2.1)], [x, 0.8, z], 0.04, 6);
      }
    },
    // The quays of the foundry on both sides: sheds with lit windows, chimneys, ingots that cool down.
    around(w) {
      const chance = dice(9);
      for (const [x, z, wide] of [[-10.5, 3.5, 2.6], [-12.5, 10, 3], [-10.2, 16, 2.2], [11, 5, 2.6], [13, 11.5, 3], [10.8, 17, 2.2]]) w.at(x, -0.62, z, () => {
        const tall = chance(1.1, 1.7);
        w.use('stone', '26324a', 2);
        w.box(0, 0.1, 0, wide + 1.2, 0.3, 3.4, 0.05);
        w.use('satin', '1b263b', 3);
        w.box(0, 0.25 + tall / 2, -0.3, wide, tall, 2, 0.05);
        w.use('satin', '34435f', 1);
        w.box(0, 0.32 + tall, -0.3, wide + 0.3, 0.16, 2.3, 0.05);
        w.use('stone', '5a3a34', 2);
        w.lathe(wide * 0.3, 0.3 + tall, -0.6, [[0.3, 0], [0.22, 1.7], [0.27, 1.75], [0.27, 1.9], [0, 1.9]], 10);
        w.use('matte', HOT, 1, 0.9);
        for (let i = -1; i < 2; i++) w.box(i * wide * 0.29, 0.25 + tall * 0.55, 0.71, 0.34, 0.42, 0.04, 0);
        w.use('matte', FIRE, 1, 0.8);
        for (let i = 0; i < 3; i++) w.box((i - 1) * 0.75, 0.33, 1.25, 0.5, 0.16, 0.24, 0.03);
      });
    },
    far: {
      state: (view) => Math.round(STEPS * hour(view)),
      draw(r, view) {
        const now = hour(view);
        if (r.level === 'plain') stand(r, skies[Math.round(now)], 0, -5, 0);
        stars(r, 1 - 0.8 * splash(view), r.keeps ? 0 : view.time);
        stand(r, show.coast, 0.4, -0.1, -6.6, 0, -0.3);
        stand(r, show.mast, 5.1, -0.2, -1.6, -0.3, -0.2);
      },
    },
    draw(r, view) {
      const { time } = view;
      const { clear, width, height } = r.free;
      const wide = clear === true && width > height;
      const down = moonDown(view);
      const [sx, sy, sz, size] = SKY[+wide];
      const rises = earthrise(view);
      if (rises > 0) stand(r, show.earth, 3.6, 0.4 + 3.2 * rises, -5.6, 0, -0.5, 0, wide ? 0.7 : 0.9);
      const ends = splash(view);
      if (ends > 0) stand(r, show.shell, -1.6, -1.6 + 1.7 * ends + 0.07 * Math.sin(time * 1.4), -2.3, 0.3, -0.25, 0.3 + 0.08 * Math.sin(time * 1.1), 0.95, 0.2);

      // The Moon turns its floor up while it comes down.
      r.push();
      r.translate(lerp(sx, MOON.x, down), lerp(sy, MOON.y, down), lerp(sz, MOON.z, down));
      r.rotateX(lerp(0.75, 0, down));
      r.scale(lerp(size, 1, down));
      show.moon(r);
      for (const { id, x, z, size: large } of craters) {
        const age = view.age(id);
        const tall = squash(age);
        const [cx, cz] = [x - MOON.x, z - MOON.z];
        r.push();
        r.translate(cx, 0, cz);
        r.scale((1.5 - tall / 2) * large, tall * large, (1.5 - tall / 2) * large);
        r.glow(0.4 * left(age, 0.3));
        show.crater(r);
        (view.left(id) > 0 ? show.asked : show.calm)(r);
        r.pop();
        const dust = left(age, 0.9);
        if (dust > 0) {
          FLASH[3] = 0.5 * dust;
          r.halo(cx, 0.4, cz, 1.2 + 2 * (1 - dust), FLASH);
        }
      }
      r.pop();

      const warm = heat(view);
      hot = 0;
      doors.forEach(({ id, x, z, turn }, i) => {
        const up = view.up(id);
        if (runs(view, id) > 0.05) hot |= 1 << i;
        if (up > 0) stand(r, show.door, x, 0.02 - 0.85 * (1 - up), z, turn, 0.5 * (up - 1), 0, 1, 0.5 * left(view.age(id), 0.3));
      });
      if (hot) stand(r, () => show.metal(r, hot), 0, 0.02, 0);
      lit = rings(view);
      stand(r, () => show.rings(r, lit), 0, 0.018, 0);
      const fire = blast(view);
      if (fire > 0) {
        FLASH[3] = 0.9 * fire;
        r.halo(gx, 0.9, gz, 2 + 4 * (1 - fire), FLASH);
      }

      for (const { id, x, z, size: large } of globes) {
        const age = view.age(id);
        const tall = squash(age);
        r.push();
        r.translate(x, 0, z);
        r.scale((1.5 - tall / 2) * large, tall * large, (1.5 - tall / 2) * large);
        r.glow(0.7 * left(age, 0.35));
        show.globe(r);
        r.pop();
      }
      const looks = aims(view);
      stand(r, show.telescope, -4.75, 0.92, 11.75, lerp(0.5, 2.7, looks), lerp(0.1, -0.6, looks) - 2 * tilt(view.age('telescope')), 0, 0.85, 0.4 * left(view.age('telescope'), 0.35));
      const pushes = arch(left(view.age('sailor'), 0.45));
      stand(r, show.sailor, 3.86 - 0.1 * pushes, 0.05 + 0.02 * Math.sin(time * 1.6), 11.86, -0.75, 0.3 * pushes, 0, 0.8);

      // The light of the tower goes round; the comet leaves its light over the right lane.
      const turnOf = time * 0.9 + 5 * smooth(1 - left(view.age('tower'), 1.2));
      for (const s of BOTH) {
        BEAM[3] = 0.28 + 0.5 * left(view.age('tower'), 1.2);
        for (let i = 1; i < 4; i++) r.halo(TOWER[0] + s * Math.cos(turnOf) * i * 0.7, TOWER[1] + 2.55, TOWER[2] + s * Math.sin(turnOf) * i * 0.7, 0.55 + 0.25 * i, BEAM);
      }
      const tail = left(view.age('comet'), 1.4);
      if (tail > 0) for (let i = 0; i < 7; i++) {
        BEAM[3] = tail * (0.9 - 0.1 * i);
        r.halo(3.7, 0.4, 3.6 + 5 * tail + 0.42 * i, 1.1 - 0.1 * i, BEAM);
      }
      for (let i = 0; i < 3; i++) {
        furnace.color[i] = [2.6, 0.9, 0.22][i] * warm * (0.94 + 0.06 * Math.sin(time * 9));
        mouth.color[i] = [2.4, 1, 0.3][i] * (0.25 * lit + 1.6 * fire);
      }
    },
    icon(w, step) {
      w.use('enamel', step === 2 ? NIGHT : WHITE, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      sign(p, step);
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled: (view) => 2 * view.step + (view.since < 2.4 ? 20 : 0) + (view.told > 0.9 ? 40 : 0) + (moonDown(view) === 1 ? 80 : 0),
  };
}
