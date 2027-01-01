/**
 * The Thousand and One Nights seen from above: the same star-and-cross glazed tiles as in 3D, the moonlit domes and 40 lit windows beyond the arch,
 * the rock of the cave, the oil jars with blinking eyes, the flying carpet over the towers and the hatching Roc egg. Zero frame allocations.
 */
import type { Color } from '../../../gl/types';
import type { FlatTable, FlatTools } from '../flat';
import { along, arcOf, hex, lerp } from '../kit';
import { arch, hour, left, smooth } from '../motion';
import table from '../tables/arabian-nights';
import { blink, CARPET, CAVE, cracks, EGG, flown, hatched, JARS, LAMP, MONKEY, opened, shiver, signs, SKIES, smoke, TOWERS, unrolled, wantedTower, wing } from './arabian-nights.journey';
import { AMBER, CLAY, CREAM, crescent, CRIMSON, GOLD, INDIGO, NIGHT, PEARL, SANDSTONE, SILVER, SMOKE, star8, STRAW, sunEmblem, tiles, TURQUOISE, WALNUT, WINDOWS } from './arabian-nights.paint';

const [CITY0, CITY1, CITY2, COURT, FUR, FACE, CHICK, BEAK] = [
  '4a2f5a', '392652', '2a1f4a', '181533', '6b4a34', 'c9a47a', 'f2c95e', 'e8822a',
].map(hex);
const BANDS = [-40, -6.5, -3.5].map((z) => [-40, z, 40, z, 40, 6, -40, 6]);
const GROUND = [-40, 0.2, 40, 0.2, 40, 40, -40, 40];
const CARPET_RECT = [-0.75, -0.5, 0.75, -0.5, 0.75, 0.5, -0.75, 0.5];
const CARPET_TRIM = [-0.62, -0.38, 0.62, -0.38, 0.62, 0.38, -0.62, 0.38];
const CARPET_GEM = [0, -0.26, 0.26, 0, 0, 0.26, -0.26, 0];
const LANDING = [-0.65, 0.4, -0.02, 0.4, 1.15, 1.36, -1.77, 1.37];
/** Exit-gate cue positions inside the playfield arch for left, middle and right towers (visible even on wide low screens). */
const TOWER_GATES: readonly (readonly [number, number])[] = [[-2.55, 1.15], [0.15, 0.95], [2.35, 1.15]];
const BEACON_HEAD = [-0.52, -0.06, 0.52, -0.06, 0, 0.54];
const BEACON_STEM = [-0.21, -0.5, 0.21, -0.5, 0.21, -0.02, -0.21, -0.02];
const CAVE_RIDGE = [[-2.35, 5], [-2.3, 3.7], [-1.35, 3], [-0.4, 3.7], [-0.35, 5]] as const;
const BOTH = [-1, 1] as const;
const CITY_ROWS: readonly [number, number, Color, readonly number[]][] = [
  [-2.8, 2.2, CITY2, [-10, -6, -2, 2, 6, 10]],
  [-1.6, 2.0, CITY1, [-8, -4.2, -0.4, 3.4, 7.4]],
  [-0.5, 1.7, CITY0, [-6.4, -3.2, 0.2, 3.6, 6.8]],
];

/** Made once when a round opens. */
export function arabianNightsFlat({ placing, traced }: FlatTools): Partial<FlatTable> {
  const move = placing();
  const skies = SKIES.map((tones) => tones.map(hex));
  const moonShape = traced((p) => crescent(p, 0, 0, 0.42, SILVER, 10));
  const moonSky = traced((p) => crescent(p, 0, 0, 0.85, hex('f7ecc8'), 10));
  const sunShape = traced((p) => sunEmblem(p, 0, 0, 0.42, GOLD));
  const starGlow = traced((p) => star8(p, 0, 0, 0.44, AMBER));
  const spot: [number, number, number, number] = [0, 0, 0, 0];
  const rimPts = arcOf([0, 0], 0.82, 0, 330, 12);
  const block = [-0.5, -1, 0.5, -1, 0.5, 0, -0.5, 0];

  return {
    far: hex(SKIES[0][0]), around: COURT, floor: INDIGO, ink: NIGHT, frame: WALNUT, trim: GOLD, shoulder: hex('4e3040'), wall: hex('5c3d42'),
    target: GOLD, drop: SANDSTONE, door: SANDSTONE, bumper: CLAY, bumperTop: TURQUOISE, sling: TURQUOISE, flipper: CRIMSON, band: CREAM,
    ramp: CREAM, wire: GOLD, hole: NIGHT, spot: GOLD, trail: AMBER,
    behind(b, view) {
      const { time } = view;
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      for (let i = 0; i < 3; i++) b.poly(BANDS[i], b.mix(skies[from][i], skies[from + 1][i], now - from));
      // Twinkling stars & silver crescent moon in the night sky.
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 37) % 53) * 0.45 - 11.5;
        const sz = -6.2 + ((i * 19) % 23) * 0.24;
        b.disc(sx, sz, 0.06 + 0.025 * (i % 3), b.withAlpha(PEARL, 0.55 + 0.35 * Math.sin(time * 1.4 + i * 2.1)));
      }
      moonSky(move(b, 4.6, -4.4, 1));
      // Three rows of moonlit palace silhouettes and domes.
      for (const [rz, tall, color, xs] of CITY_ROWS) {
        for (let i = 0; i < xs.length; i++) {
          move(b, xs[i], rz + 1.2, 2.6, tall).poly(block, color);
          if (i % 2 === 0) b.disc(xs[i], rz + 1.2 - tall, 0.85, color);
        }
      }
      // 40 glowing amber windows across the skyline.
      for (let i = 0; i < WINDOWS.length; i++) {
        const [wx, wy, wz] = WINDOWS[i];
        const sy = -0.2 - wy * 0.65 + (wz + 2.4) * 0.25;
        b.disc(wx * 0.72, sy, 0.11, AMBER);
      }
      b.poly(GROUND, COURT);
      // Three ivory palace towers behind the arch, with an amber glow around the wanted tower during the carpet step.
      const wanted = wantedTower(view);
      const riding = !!view.riding('carpet');
      for (let i = 0; i < TOWERS.length; i++) {
        const [tx, , tz] = TOWERS[i];
        if (i === wanted) {
          const pulse = time > 0 ? 0.85 + 0.15 * Math.sin(time * 6) : 1;
          b.disc(tx, tz, (riding ? 1.05 : 0.78) * pulse, b.withAlpha(AMBER, riding ? 0.52 : 0.34));
          b.disc(tx, tz, (riding ? 0.95 : 0.72) * pulse, AMBER, 0.1);
        }
        b.disc(tx, tz, 0.5, NIGHT);
        b.disc(tx, tz, 0.44, CREAM);
        b.disc(tx, tz, 0.34, TURQUOISE, 0.08);
        b.disc(tx, tz, 0.2, AMBER);
      }
    },
    ground: traced(tiles),
    things(b, view) {
      const { time } = view;
      const litSigns = signs(view);
      // Star floor spot glows brightly once reached in order.
      if (litSigns >= 2) starGlow(move(b, -1.35, 7.4, 1 + 0.15 * left(view.age('star'), 0.5), 1 + 0.15 * left(view.age('star'), 0.5), time * 0.35));

      // Cave sandstone walls & golden hoard tucked inside the back curve.
      for (let i = 0; i + 1 < CAVE_RIDGE.length; i++) {
        b.line(CAVE_RIDGE[i][0], CAVE_RIDGE[i][1], CAVE_RIDGE[i + 1][0], CAVE_RIDGE[i + 1][1], 0.34, SANDSTONE);
      }
      for (let i = 0; i < 6; i++) b.disc(-1.95 + i * 0.24, 3.45 - 0.15 * Math.sin((i / 5) * Math.PI), 0.11, i % 2 ? GOLD : AMBER);
      const open = opened(view);
      const spill = Math.max(open, view.step === 1 && view.told < 0 ? smooth(view.since / 0.4) * 0.45 : 0);
      if (spill > 0.02) b.disc(CAVE[0], CAVE[1] + 0.75, 0.78, b.withAlpha(AMBER, 0.42 * spill));

      // Three glazed terracotta oil jars; eyes peek and blink in the middle jar (jar2).
      for (let i = 0; i < JARS.length; i++) {
        const id = JARS[i];
        const part = table.parts[id];
        const [jx, jz] = part.at;
        const r = 'r' in part ? (part.r as number) : 0.62;
        const jump = 0.08 * arch(view.age(id) / 0.22);
        b.disc(jx, jz, r * 0.78, TURQUOISE, 0.09);
        const eyesOpen = i === 1 ? blink(time, view.age(id)) : 0;
        b.disc(jx, jz - jump - 0.08 * eyesOpen, r * 0.46, CLAY);
        b.disc(jx, jz - jump - 0.08 * eyesOpen, 0.11, GOLD);
        if (eyesOpen > 0.05) {
          for (const s of BOTH) {
            b.disc(jx + s * 0.13, jz + 0.16, 0.085, CREAM);
            b.disc(jx + s * 0.13, jz + 0.18, 0.045, NIGHT);
          }
        }
      }

      // Engraved brass oil lamp on the left + curling turquoise smoke (no genie).
      const rockAngle = 0.22 * arch(view.age('lamp') / 0.24);
      b.line(LAMP[0] - 0.35, LAMP[1] + 0.15, LAMP[0] + 0.45, LAMP[1] - 0.22 - rockAngle, 0.22, GOLD);
      b.disc(LAMP[0], LAMP[1], 0.28, GOLD);
      b.disc(LAMP[0], LAMP[1], 0.17, TURQUOISE, 0.06);
      const wisp = smoke(view);
      if (wisp > 0.02) {
        for (let i = 0; i < 6; i++) {
          const u = (time * 0.45 + i / 6) % 1;
          b.disc(lerp(LAMP[0] + 0.45, 1.1, u * 0.55) + 0.16 * Math.sin(time * 4 + i * 1.4), lerp(LAMP[1], 7.4, u * 0.55), 0.16 + 0.16 * u, b.withAlpha(SMOKE, 0.65 * wisp * Math.sin(Math.PI * u)));
        }
      }

      // Sinbad's monkey on the right kickback plate, coconut in paw.
      const lunge = 0.18 * arch(left(view.age('monkey'), 0.45));
      const mx = MONKEY[0] - lunge;
      const mz = MONKEY[1] + lunge;
      b.disc(mx + 0.18, mz - 0.18, 0.3, FUR);
      b.disc(mx, mz, 0.22, FUR);
      b.disc(mx - 0.05, mz + 0.06, 0.13, FACE);
      for (const s of BOTH) b.disc(mx + s * 0.08 - 0.04, mz + 0.02, 0.04, NIGHT);
      b.disc(mx - 0.24, mz + 0.18, 0.11, WALNUT);

      // Step 4: giant white egg of the Roc, glowing cracks, and hatching golden chick on told.
      if (view.on('egg')) {
        const shake = 0.09 * left(view.age('egg'), 0.34) * Math.sin(view.age('egg') * 38);
        const ex = EGG[0] + shake;
        const ez = EGG[1];
        for (let i = 0; i < rimPts.length; i += 2) {
          const a = rimPts[i];
          const c = rimPts[(i + 1) % rimPts.length];
          b.line(EGG[0] + a[0], EGG[1] + a[1], EGG[0] + c[0], EGG[1] + c[1], 0.12, STRAW);
        }
        b.disc(ex, ez, 0.82, NIGHT);
        b.disc(ex, ez, 0.76, CREAM);
        const n = cracks(view);
        if (n >= 1) b.line(ex - 0.1, ez - 0.42, ex + 0.08, ez + 0.38, 0.08, AMBER);
        if (n >= 2) b.line(ex + 0.24, ez - 0.34, ex + 0.42, ez + 0.24, 0.07, AMBER);
        if (n >= 3) b.line(ex - 0.28, ez - 0.32, ex - 0.44, ez + 0.22, 0.07, AMBER);
        const hatch = hatched(view);
        if (hatch > 0.05) {
          b.disc(ex, ez - 0.35 * hatch, 0.42 * hatch, CHICK);
          for (const s of BOTH) b.disc(ex + s * 0.14 * hatch, ez - 0.35 * hatch, 0.06 * hatch, NIGHT);
          b.disc(ex, ez - 0.18 * hatch, 0.1 * hatch, BEAK);
        }
      }
    },
    // Everything higher than a ball on the floor: celestial lane arches, raised rock slab, and the flying carpet!
    over(b, view) {
      const litSigns = signs(view);
      // Moon arch over left lane [-5..-4, 6.4].
      b.line(-5, 6.4, -4, 6.4, 0.12, GOLD);
      moonShape(move(b, -4.5, 6.4, litSigns >= 1 ? 1.05 : 0.9));
      if (litSigns >= 1) b.disc(-4.5, 6.4, 0.38, b.withAlpha(SILVER, 0.28));
      // Sun arch over right lane [3.2..4.2, 6.2].
      b.line(3.2, 6.2, 4.2, 6.2, 0.12, GOLD);
      sunShape(move(b, 3.7, 6.2, litSigns >= 3 ? 1.05 : 0.9));
      if (litSigns >= 3) b.disc(3.7, 6.2, 0.42, b.withAlpha(AMBER, 0.32));

      // Sandstone rock slab closing or raised above the cave mouth [-2.35..-0.35, 5.05].
      const open = opened(view);
      const buzz = 0.03 * shiver(view);
      const rz = 5.05;
      const thick = 0.28 * (1 - 0.3 * open);
      b.line(-2.35 + buzz, rz, -0.35 + buzz, rz, thick + 0.08, NIGHT);
      b.line(-2.35 + buzz, rz, -0.35 + buzz, rz, thick, SANDSTONE);
      if (open < 0.8) b.disc(-1.35 + buzz, rz, 0.16, GOLD);

    },
    carriers(b, view) {
      b.poly(LANDING, TURQUOISE);
      // The wanted-tower beacon stays inside the arch and below the ball.
      const wanted = wantedTower(view);
      if (wanted >= 0) {
        const [gx, gz] = TOWER_GATES[wanted];
        const riding = !!view.riding('carpet');
        const pulse = view.time > 0 ? (riding ? 1 + 0.12 * Math.sin(view.time * 6) : 0.94 + 0.08 * Math.sin(view.time * 3)) : 1;
        const ring = (riding ? 0.95 : 0.74) * pulse;
        b.disc(gx, gz, ring, b.withAlpha(AMBER, riding ? 0.36 : 0.22));
        b.disc(gx, gz, ring, AMBER, riding ? 0.12 : 0.09);
        b.disc(gx, gz, riding ? 0.66 : 0.56, NIGHT);
        const brush = move(b, gx, gz, riding ? 1.04 : 0.88);
        brush.poly(BEACON_HEAD, AMBER);
        brush.poly(BEACON_STEM, AMBER);
      }
      // Crimson and gold flying carpet above the fixed rails.
      along(CARPET, flown(view), spot);
      const brush = move(b, spot[0], spot[2], unrolled(view), 1, -spot[3]);
      brush.poly(CARPET_RECT, CRIMSON);
      brush.poly(CARPET_TRIM, GOLD);
      brush.poly(CARPET_GEM, TURQUOISE);
    },
    roofs(b, view) {
      const sweep = wing(view);
      if (sweep < 0) return;
      const cx = lerp(-6.5, 6.5, sweep);
      const cz = lerp(4.5, 13.5, sweep);
      const fade = Math.sin(Math.PI * sweep);
      for (let i = -2; i <= 2; i++) b.disc(cx + i * 1.15, cz - Math.abs(i) * 0.75, 1.35 * fade, b.withAlpha(NIGHT, 0.38 * fade));
    },
  };
}
