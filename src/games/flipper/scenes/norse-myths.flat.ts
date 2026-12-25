/**
 * The nine worlds seen from above: the same carved ice as in 3D, the ash with its globes beyond the arch, the lights of the sky, the serpent around the
 * table. Where everything is comes from norse-myths.journey.ts, for both views.
 */
import type { Color } from '../../../gl/types';
import { type Brush, type FlatTable, type FlatView, placing, PLAIN, shape, traced } from '../flat';
import { hex, times } from '../kit';
import { arch, hour, left, smooth, stands } from '../motion';
import table from '../tables/norse-myths';
import type { Place } from '../tables/types';
import { colored, COILS, flash, gallops, GLOBES, heaves, howls, lifts, lit, RAINBOW, RUNES, shines, SKIES, stride, WORLDS } from './norse-myths.journey';
import { BARK, DEEP, type FigureName, GOLD, GREEN, ice, ICE, IRON, limb, NIGHT, paint, RED, sign, SNOW, STONE, taper, world } from './norse-myths.paint';

const [FROST, GLASS, BLUE, FUR, EMBER, WATER, LEATHER, SIGNS] = ['bfe0ea', '6fa3ba', '4fa8ff', 'd9d2c6', 'ff8a2a', '163245', '7a3a24', '0f6f96'].map(hex);
const TINTS = ['5fe0a8', '8a7ae0', '6fd8d0'].map(hex);
const LEAVES = ['3f7a5a', '5b9a68', '2f6a58'].map(hex);
const BANDS = [-40, -6.5, -3.5].map((z) => [-40, z, 40, z, 40, 6, -40, 6]);
const LAKE = [-40, 0.4, 40, 0.4, 40, 40, -40, 40];
const PEAK = [-1, 0, 1, 0, 0.05, -1];
const CAP = [-0.32, -0.66, -0.1, -0.58, 0.12, -0.68, 0.36, -0.64, 0.05, -1];
/** The head of the hammer, up from its pivot: its edge, then its iron. */
const [HEAD, FACE] = [[0.4, 1.2, 2.06], [0.33, 1.27, 1.99]].map(([half, from, to]) => [-half, from, half, from, half, to, -half, to]);
const FLOE = [-1, 0.1, -0.4, 0.6, 0.6, 0.5, 1, -0.1, 0.4, -0.6, -0.5, -0.5];
const BOTH = [-1, 1] as const;
const COIL_IDS = ['coil1', 'coil2'] as const;
const GIANTS = ['giant1', 'giant2', 'giant3'] as const;
const RUNE_SPOTS = RUNES.map((id) => table.parts[id].p.map((place) => place));

/** Made once when a round opens. */
export function norseMythsFlat(): FlatTable {
  const move = placing();
  const at = (x: number, z: number): Place => [x, z];
  const [horse, wolf, serpent, bolt] = (['horse', 'wolf', 'serpent', 'bolt'] as FigureName[]).map((name) => traced((p) => paint(p, name, at)));
  const skies = SKIES.map((tones) => tones.map(hex));
  const tree = traced((p) => {
    for (let i = 0; i < 17; i++) {
      const [a, far] = [Math.PI * (i / 16), i % 2 ? 1.35 : 2.05];
      p.circle(-Math.cos(a) * far * 1.12, -0.25 - Math.sin(a) * far * 0.62, 0.55, LEAVES[i % 3], 20);
    }
    p.fill(times(16, (i): Place => [1.6 * Math.cos(i * 0.4), 2.45 + 0.4 * Math.sin(i * 0.4)]), SNOW);
    p.fill([[-0.42, 2.4], [0.42, 2.4], [0.26, 0.3], [-0.26, 0.3]], BARK);
    for (const [i, [x, y]] of GLOBES.entries()) taper(p, limb([(i - 4) * 0.05, 0.7], [x, -y]), 0.3, 0.1, BARK);
  });
  // The nine of the crown, then the nine of the ice: each one dark, then lit.
  const globes = GLOBES.map(([x, y], i) => [false, true].map((on) => traced((p) => world(p, i, x, -y, on ? 0.24 : 0.2, on))));
  const lights = WORLDS.map(([x, z], i) => traced((p) => world(p, i, x, z, 0.33, true)));
  const signs = RUNES.map((_, i) => [SNOW, SIGNS].map((color) => traced((p) => sign(p, i, 0, 0, 1, color))));
  const spot: [number, number] = [0, 0];
  const ash = (b: Brush, view: FlatView, x: number, z: number, size: number) => {
    const count = lit(hour(view));
    tree(move(b, x, z, size));
    for (let i = 0; i < 9; i++) globes[i][+(i < count)](move(b, x, z, size));
  };

  return {
    ...PLAIN, far: hex(SKIES[0][0]), around: WATER, floor: ICE, ink: NIGHT, frame: hex('4a3026'), trim: GOLD, shoulder: hex('38505e'), wall: hex('5a3a2a'), target: IRON,
    drop: STONE, bumper: GLASS, bumperTop: FROST, sling: RED, flipper: hex('a8382e'), band: SNOW, ramp: hex('6fa3ba'), wire: GOLD, hole: BLUE, trail: hex('9fe8ff'),
    stripes: { colors: RAINBOW.map(hex), share: (view, i) => (i < colored(view) ? 0.8 : 0.3) + 0.2 * shines(view) },
    paddle(b, { x, z, ux, uz, len, base }) {
      const on = (from: number, to: number, wide: number, color: Color) => b.line(x + ux * from, z + uz * from, x + ux * to, z + uz * to, wide, color);
      b.disc(x, z, base, NIGHT);
      on(0, len - 0.3, 0.42, NIGHT);
      on(0, len - 0.3, 0.34, LEATHER);
      for (let i = 0; i < 3; i++) on(0.42 + i * 0.3, 0.5 + i * 0.3, 0.38, GOLD);
      const turn = Math.atan2(ux, -uz);
      shape(b, x, z, turn, HEAD, NIGHT);
      shape(b, x, z, turn, FACE, IRON);
      for (const s of BOTH) b.line(x + ux * (len - 0.4) - uz * s * 0.2, z + uz * (len - 0.4) + ux * s * 0.2, x + ux * (len + 0.3) - uz * s * 0.2, z + uz * (len + 0.3) + ux * s * 0.2, 0.08, GOLD);
      b.disc(x, z, base * 0.7, GOLD);
    },
    behind(b, view) {
      const { time } = view;
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      for (let i = 0; i < 3; i++) b.poly(BANDS[i], b.mix(skies[from][i], skies[from + 1][i], now - from));
      // Lights of the sky: strips that sway side by side, stronger at the foot.
      const open = Math.max(0.16, 1 - now, now - 3);
      for (let i = 0; i < 30; i++) {
        const x = -14.5 + i;
        const z = -4.4 + 0.5 * Math.sin(i * 0.6 + time) + (i % 3) * 0.3;
        for (let k = 0; k < 2; k++) b.line(x, z, x + 0.3, z - (1.6 + k * 1.7) * (0.7 + 0.5 * open), 1.05, b.withAlpha(TINTS[Math.floor(i / 10)], 0.28 * open));
      }
      for (let i = -7; i < 8; i++) {
        const high = move(b, i * 2.6 + 0.5, 0.6, 2.2, 3.4 + (i & 1) * 1.1);
        high.poly(PEAK, DEEP);
        high.poly(CAP, SNOW);
      }
      if (!view.wide) ash(b, view, 0, -2.3, 1.35);
      gallops(time, spot);
      const call = arch(left(view.age('horse'), 1.6));
      const [size, x, z] = [0.7 + 0.2 * call, spot[0] * 7.5, 0.2 + 2.2 * (1 - spot[1]) - 0.12 * Math.abs(Math.sin(time * 9)) - 0.4 * call];
      for (let i = 0; i < 8; i++) {
        const hip = x + ((i % 4 > 1 ? 0.35 : -0.95) + 0.3 * (i % 2)) * size;
        b.line(hip, z - size, hip + Math.sin(stride(time, i)) * 0.95 * size, z - size + 0.95 * size, 0.13 * size, i > 3 ? GOLD : SNOW);
      }
      horse(move(b, x, z, size));
      for (let i = -8; i < 9; i++) {
        const low = move(b, i * 2.1, 1.3, 1.7, 1.5 + (i & 1) * 0.5);
        low.poly(PEAK, WATER);
        low.poly(CAP, FROST);
      }
      const strike = flash(view);
      if (strike > 0) bolt(move(b, -5.2, -0.6, 1.3 + 0.4 * strike));
      b.poly(LAKE, WATER);
      for (let i = 0; i < 44; i++) {
        const side = i % 2 ? 1 : -1;
        move(b, side * (6.7 + ((i * 37) % 17) * 0.62) + 0.1 * Math.sin(time + i), 1.2 + i * 0.6, 0.5 + 0.13 * (i % 5), 0.55 + 0.1 * (i % 4)).poly(FLOE, i % 3 ? ICE : SNOW);
      }
      if (view.wide) ash(b, view, 10.8, 5.4, 1.35);
      const deep = stands(now, 2);
      if (deep > 0) {
        for (let i = 0; i < COILS.length; i++) {
          const [cx, cz] = COILS[i];
          const half = 0.95 * deep * heaves(time, i);
          b.line(cx, cz - half, cx, cz + half, 0.95, NIGHT);
          b.line(cx, cz - half, cx, cz + half, 0.8, GREEN);
          for (let k = -2; k < 3; k++) b.line(cx - 0.36, cz + k * 0.36 * half, cx + 0.36, cz + k * 0.36 * half, 0.07, GOLD);
        }
        serpent(move(b, 6.1, 2 + 2.6 * (1 - deep), -1.1, 1.1, 0.06 * Math.sin(time * 1.3)));
      }
      const cold = stands(now, 3);
      if (cold > 0) wolf(move(b, -6.75, 7 + 2.6 * (1 - cold), 0.85, 0.95 * cold, -0.35 * smooth(howls(view) * 2)));
      if (cold > 0) for (let i = 0; i < 46; i++) {
        // The golden ratio less one: its multiples, without their whole part, are spread evenly.
        const fall = (i * 0.618 + time * (0.1 + 0.02 * (i % 4))) % 1;
        const across = ((i * 37) % 53) / 2.9 - 9;
        b.disc(across + 0.3 * Math.sin(time + i), -7 + 22 * fall, 0.07 + 0.02 * (i % 3), b.withAlpha(SNOW, 0.9 * cold));
      }
    },
    ground: traced(ice),
    things(b, view) {
      const { time } = view;
      const now = hour(view);
      for (let i = 0; i < lit(now); i++) lights[i](b);
      // The old root, the ring of the well and its light.
      b.disc(0.35, 3.7, 0.95, NIGHT);
      b.disc(0.35, 3.7, 0.88, BARK);
      for (let i = 0; i < 3; i++) b.disc(0.35, 3.7, 0.62 - i * 0.2, FUR, 0.04);
      const drunk = left(view.age('well'), 1.5);
      b.disc(0.35, 5.15, 0.62, STONE, 0.14);
      b.disc(0.35, 5.15, 0.36 + 0.03 * Math.sin(time * 2) + 0.12 * drunk, b.withAlpha(SNOW, 0.35 + 0.4 * drunk));

      for (let i = 0; i < 3; i++) {
        const [[ax, az], [bx, bz]] = RUNE_SPOTS[i];
        const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
        if (view.on(RUNES[i]) && now < 1) {
          b.line(ax + 0.06, z - 0.08, bx - 0.06, z - 0.08, 0.66, NIGHT);
          b.line(ax + 0.1, z - 0.08, bx - 0.1, z - 0.08, 0.58, STONE);
          signs[i][0](move(b, x, z - 0.08, 0.5));
        } else signs[i][1](move(b, x + 0.16, z + 0.62, 0.52));
      }
      for (const id of GIANTS) {
        const [x, z] = table.parts[id].at;
        const cross = left(view.age(id), 0.8);
        for (const s of BOTH) {
          b.disc(x + s * 0.17, z - 0.02, 0.09, SNOW);
          b.disc(x + s * 0.17, z, 0.05, NIGHT);
          b.line(x + s * 0.05, z - 0.13 + 0.05 * cross, x + s * 0.3, z - 0.22 + 0.02 * cross, 0.08, NIGHT);
        }
        for (let k = -1; k < 2; k++) b.line(x + k * 0.13, z + 0.17, x + k * 0.11, z + 0.42 - 0.06 * Math.abs(k), 0.1, SNOW);
      }
      for (const id of COIL_IDS) {
        if (!view.on(id)) continue;
        const [[ax, az], [bx, bz]] = table.parts[id].p;
        const push = 0.1 * arch(view.age(id) / 0.5);
        b.line(ax, az, bx, bz, 0.62, SNOW);
        b.line(ax, az, bx, bz, 0.5, DEEP);
        b.line(ax - push, az - push, bx - push, bz - push, 0.34, GREEN);
        for (let k = 1; k < 5; k++) b.disc(ax + (bx - ax) * k * 0.2 - push, az + (bz - az) * k * 0.2 - push, 0.09, GOLD);
      }
      // The anvil and its embers, the goat that lowers its horns.
      b.disc(-4.55, 11.95, 0.4, BARK);
      b.line(-4.85, 12.1, -4.3, 11.7, 0.36, IRON);
      for (let i = 0; i < 4; i++) b.disc(-4.75 + i * 0.12, 11.35 + 0.07 * (i % 2), 0.09 + 0.04 * left(view.age('anvil'), 0.4), EMBER);
      const butts = 0.16 * arch(left(view.age('goat'), 0.45));
      b.disc(4, 11.6, 0.36, FUR);
      const [gx, gz] = [3.78 - butts, 11.9 + butts];
      b.disc(gx, gz, 0.25, FUR);
      for (const s of BOTH) {
        b.line(gx + s * 0.12, gz - 0.12, gx + s * 0.34, gz - 0.3, 0.1, GOLD);
        b.disc(gx + s * 0.1, gz, 0.045, NIGHT);
      }
    },
    // The gate of the bridge, under its beam: once up, only their edge is seen from above, and the ball goes under them.
    roofs(b, view) {
      b.line(-3.95, 7.3, -2.81, 7.3, 0.34, NIGHT);
      b.line(-3.95, 7.3, -2.81, 7.3, 0.22, IRON);
      const foot = 7.58 - 0.24 * lifts(view);
      for (let i = 0; i < 5; i++) b.line(-3.8 + i * 0.21, 7.32, -3.8 + i * 0.21, foot, 0.17, i % 2 ? BARK : LEATHER);
    },
  };
}
