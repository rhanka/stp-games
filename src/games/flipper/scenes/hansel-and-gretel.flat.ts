/**
 * Hansel and Gretel seen from above (2D flat view): deep fir-forest clearing with breadcrumbs and stream, gingerbread gable with opening wafer
 * roof leaves, Father's lit cottage lamp, two stacked locks with near-edge notches, hazelnut bumpers, white duck gliding on the stream, and
 * crossing notches. Zero per-frame allocations.
 */
import type { Color } from '../../../gl/types';
import type { FlatTable, FlatTools } from '../flat';
import { hex } from '../kit';
import { arch, hour, left } from '../motion';
import { curve } from '../physics';
import table from '../tables/hansel-and-gretel';
import type { Place, Point } from '../tables/types';
import {
  BIRD, birdFlutter, BOLT_ANGLE, BOLT_LEN, BOLT_MID, cageLift, childCrossed, CRUMB, CRUST_ANGLE, CRUST_LEN, CRUST_MID, CUES, DUCK_BANK, duckPose,
  FATHER_AT, GABLE_AT, homeSettle, HOUSE, MARK_INDICES, NUT_PLACES, NUTS, roofOpen, SKIES, STALL, STREAM_MARKS, wantedCue,
} from './hansel-and-gretel.journey';
import {
  BARK, BEAK, BERRY, BIRD_WING, CRUST, DUCK_WHITE, FLOOR, forestFloor, GINGER, HONEY, ICING, IRON, IRON_LIGHT, MINT, MOON, MOSS, NIGHT, PATH,
  PINE, PINE_DARK, STREAM, SUGAR, WAFER,
} from './hansel-and-gretel.paint';

const [GROUND_COLOR, NUT_SHELL, NUT_CAP, SHOULDER] = ['0f2524', '8c522c', '54301a', '5c3a28'].map(hex);
const RAMP_TINT: Color = [0.82, 0.64, 0.36, 0.36];
const BANDS = Array.from({ length: 13 }, (_, i) => {
  const z = -7 + i * 0.62;
  return [-40, z, 40, z, 40, 3, -40, 3];
});
const GROUND = [-40, 1.4, 40, 1.4, 40, 40, -40, 40];
const FIRS = Array.from({ length: 25 }, (_, i) => {
  const x = -18 + i * 1.55 + 0.35 * Math.sin(i * 2.7);
  const top = -4.0 + Math.cos(i * 3.15) * 1.1 + Math.sin(i * 2.3) * 0.7;
  return [x, top, x + 1.55, 1.4, x - 1.65, 1.4];
});
const HOUSE_WALL = [-1.95, -1.25, 1.95, -1.25, 1.95, 0.12, -1.95, 0.12];
const HOUSE_GABLE = [-2.05, -1.25, 0, -2.25, 2.05, -1.25];
const ROOF_LEFT = [-2.12, -1.25, 0, -2.32, 0, -1.72, -1.85, -1.08];
const ROOF_RIGHT = [0, -2.32, 2.12, -1.25, 1.85, -1.08, 0, -1.72];
const FATHER_BODY = [-0.88, -1.05, 0.88, -1.05, 0.88, 0.1, -0.88, 0.1];
const FATHER_ROOF = [-1.02, -1.05, 0, -1.72, 1.02, -1.05];
const CRUST_BAR = [-CRUST_LEN / 2, -0.1, CRUST_LEN / 2, -0.1, CRUST_LEN / 2, 0.1, -CRUST_LEN / 2, 0.1];
const CRUST_NOTCH = [-CRUST_LEN * 0.36, 0.04, CRUST_LEN * 0.36, 0.04, CRUST_LEN * 0.36, 0.14, -CRUST_LEN * 0.36, 0.14];
const BOLT_BAR = [-BOLT_LEN / 2, -0.09, BOLT_LEN / 2, -0.09, BOLT_LEN / 2, 0.09, -BOLT_LEN / 2, 0.09];
const BOLT_NOTCH = [-BOLT_LEN * 0.34, 0.03, BOLT_LEN * 0.34, 0.03, BOLT_LEN * 0.34, 0.13, -BOLT_LEN * 0.34, 0.13];
const DUCK_BODY = [-0.5, -0.14, -0.18, -0.34, 0.34, -0.32, 0.56, -0.04, 0.34, 0.32, -0.22, 0.32];
const WINDOWS = [[-1.12, -0.58], [1.12, -0.58], [0, -1.48]] as const;
const PANE = [-0.2, -0.2, 0.2, -0.2, 0.2, 0.2, -0.2, 0.2];
const FIR = [0, -1.7, 1.03, 0.53, 0, 0.73, -1.03, 0.53];
const LANE_POSTS: readonly Place[] = [[-5.0, 6.4], [-4.0, 6.4], [3.2, 6.2], [4.2, 6.2]];
const FIR_XS = [-6.2, -5.0, -2.7, 2.7, 4.4, 5.8] as const;
const WIDE_FIRS: readonly [number, number, number][] = [
  [-8.6, 2.6, 1.35], [-10.2, 6.8, 1.5], [-8.8, 11.4, 1.3], [-9.8, 16.5, 1.4],
  [8.6, 2.8, 1.35], [10.2, 7.2, 1.5], [8.8, 12.0, 1.3], [9.8, 16.8, 1.4],
];

const sample2d = (path: readonly Point[]): Place[] => curve(path, 0.34).map(([x, , z]): Place => [x, z]);
const DUCK_CLIMB = sample2d((table.parts.duck.path as readonly Point[]).slice(0, 6));
const DUCK_WIRE = sample2d((table.parts.duck.path as readonly Point[]).slice(5).filter(([, y]) => y > 0.86));

/** Made once when a round opens. */
export function hanselAndGretelFlat({ placing, traced }: FlatTools): Partial<FlatTable> {
  const move = placing();
  const skies = SKIES.map((tones) => tones.map(hex));
  const duckAt: [number, number, number] = [0, 0, 0];

  const drawPath = (b: Parameters<NonNullable<FlatTable['over']>>[0], pts: readonly Place[], width: number, color: Color) => {
    for (let i = 0; i + 1 < pts.length; i++) b.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], width, color);
  };
  const drawHouse = (b: Parameters<NonNullable<FlatTable['behind']>>[0], hx: number, hz: number, scale: number, open: number) => {
    move(b, hx, hz, scale).poly(HOUSE_WALL, GINGER);
    move(b, hx, hz, scale).poly(HOUSE_GABLE, CRUST);
    if (open > 0.05) b.disc(hx, hz - 1.45 * scale, 0.62 * scale, b.withAlpha(SUGAR, 0.7 * open));
    for (const [wx, wz] of WINDOWS) {
      const x = hx + wx * scale;
      const z = hz + wz * scale;
      move(b, x, z, scale * 1.22).poly(PANE, CRUST);
      move(b, x, z, scale).poly(PANE, SUGAR);
      b.line(x, z - 0.19 * scale, x, z + 0.19 * scale, 0.042 * scale, WAFER);
    }
    b.disc(hx, hz - 0.32 * scale, 0.24 * scale, BARK);
    const spread = 0.72 * open * scale;
    move(b, hx - spread, hz, scale, scale, -0.65 * open).poly(ROOF_LEFT, WAFER);
    move(b, hx + spread, hz, scale, scale, 0.65 * open).poly(ROOF_RIGHT, WAFER);
    for (let i = -4; i <= 4; i++) {
      b.disc(hx + i * 0.43 * scale, hz - 1.06 * scale, 0.115 * scale, ICING);
      b.disc(hx + i * 0.43 * scale, hz - 0.91 * scale, 0.092 * scale, i % 2 ? BERRY : MINT);
    }
  };
  const drawFather = (b: Parameters<NonNullable<FlatTable['behind']>>[0], fx: number, fz: number, scale: number, home: number) => {
    move(b, fx, fz, scale).poly(FATHER_BODY, BARK);
    move(b, fx, fz, scale).poly(FATHER_ROOF, CRUST);
    b.disc(fx + 0.3 * scale, fz - 0.52 * scale, 0.22 * scale, SUGAR);
    b.disc(fx + 0.78 * scale, fz - 0.32 * scale, (0.24 + 0.3 * home) * scale, b.withAlpha(HONEY, 0.55 + 0.4 * home));
    b.disc(fx + 0.78 * scale, fz - 0.32 * scale, 0.15 * scale, SUGAR);
    if (home > 0.02) {
      b.disc(fx - 0.16 * scale, fz + 0.36 * scale, 0.11 * scale, HONEY);
      b.disc(fx + 0.18 * scale, fz + (0.36 + 0.36 * (1 - home)) * scale, 0.11 * home * scale, HONEY);
    }
  };

  return {
    far: hex(SKIES[0][0]), around: GROUND_COLOR, floor: FLOOR, ink: NIGHT, frame: BARK, trim: HONEY, shoulder: SHOULDER, wall: hex('63402c'),
    target: WAFER, drop: IRON, door: WAFER, bumper: NUT_SHELL, bumperTop: HONEY, sling: MOSS, flipper: GINGER, band: ICING,
    ramp: RAMP_TINT, wire: HONEY, hole: NIGHT, spot: HONEY, trail: HONEY,
    behind(b, view) {
      const { time } = view;
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      const top = b.mix(skies[from][0], skies[from + 1][0], now - from);
      for (let i = 0; i < BANDS.length; i++) {
        b.poly(BANDS[i], b.mix(top, GROUND_COLOR, i / (BANDS.length - 1)));
      }
      // Moon & stars in the woodland night sky.
      if (!view.wide) b.disc(4.8, -5.22, 0.55, MOON);
      for (let i = 0; i < 10; i++) {
        const sx = -5.6 + ((i * 29) % 37) * 0.31;
        const sz = -4.8 + (i % 3) * 0.72;
        b.disc(sx, sz, 0.07, b.withAlpha(HONEY, 0.45 + 0.45 * Math.sin(time * 2 + i * 1.7)));
      }
      for (let i = 0; i < FIRS.length; i++) b.poly(FIRS[i], i % 3 ? PINE_DARK : GROUND_COLOR);
      b.poly(GROUND, GROUND_COLOR);
      // Night fir crowns flanking the clearing behind the arch.
      for (let i = 0; i < FIR_XS.length; i++) move(b, FIR_XS[i], -2.52 - (i % 2) * 0.6, 1.1).poly(FIR, i % 2 ? PINE_DARK : PINE);
      if (view.wide) for (let i = 0; i < WIDE_FIRS.length; i++) {
        const [x, z, radius] = WIDE_FIRS[i];
        move(b, x, z, radius).poly(FIR, i % 2 ? PINE_DARK : PINE);
        move(b, x - 0.57, z + 0.67, radius * 0.63).poly(FIR, i % 2 ? GROUND_COLOR : MOSS);
      }
      if (view.wide) b.disc(10.6, 2.8, 0.55, MOON);
      // Moonlit stream behind the arch.
      if (!view.wide) b.line(-3.6, -1.05, 4.2, -1.05, 1.05, STREAM);

      // Central Gingerbread House behind the arch with triangular gable, three square sugar panes and parting wafer roof leaves.
      const open = roofOpen(view);
      drawHouse(b, view.wide ? 9.2 : GABLE_AT[0], view.wide ? 8.2 : GABLE_AT[1] + 0.75, 1, open);

      // Father's cottage & glowing home lamp on the left bank.
      const home = homeSettle(view);
      drawFather(b, view.wide ? -9.2 : FATHER_AT[0], view.wide ? 7.6 : FATHER_AT[1] + 0.55, 1, home);

      // White duck gliding across the moonlit stream in front of the house.
      duckPose(view, duckAt);
      if (view.wide) b.line(7.0, 9.2, 11.45, 9.2, 0.95, STREAM);
      const duckX = view.wide ? 9.2 + 0.65 * duckAt[0] : duckAt[0];
      const duckZ = view.wide ? 9.2 + duckAt[1] - DUCK_BANK[1] : duckAt[1];
      move(b, duckX, duckZ, 0.95).poly(DUCK_BODY, DUCK_WHITE);
      b.disc(duckX - 0.48, duckZ - 0.1, 0.21, DUCK_WHITE);
      b.disc(duckX - 0.7, duckZ - 0.08, 0.11, BEAK);
    },
    ground: traced(forestFloor),
    things(b, view) {
      // Narrow uprights marking both lanes (`west` and `east`).
      for (const [px, pz] of LANE_POSTS) {
        b.disc(px, pz, 0.13, BARK);
        b.disc(px, pz, 0.07, HONEY);
      }
      // Lock 1: dark-ringed `house` cup (when open) and `crust` wafer-roof door with near-edge horizontal notch (when closed).
      if (view.on('house')) {
        b.disc(HOUSE[0], HOUSE[1], 0.74, HONEY);
        b.disc(HOUSE[0], HOUSE[1], 0.64, NIGHT);
      }
      if (view.on('crust')) {
        const door = move(b, CRUST_MID[0], CRUST_MID[1], 1, 1, -CRUST_ANGLE);
        door.poly(CRUST_BAR, WAFER);
        door.poly(CRUST_NOTCH, HONEY);
      }
      // Lock 2: dark-ringed `stall` cup (when open) and `bolt` iron cage gate with near-edge horizontal notch (when closed).
      if (view.on('stall')) {
        b.disc(STALL[0], STALL[1], 0.74, IRON_LIGHT);
        b.disc(STALL[0], STALL[1], 0.64, NIGHT);
      }
      const lift = cageLift(view);
      if (view.on('bolt') || (view.step >= 2 && lift < 1)) {
        const gate = move(b, BOLT_MID[0], BOLT_MID[1] - 0.85 * lift, 1, 1, -BOLT_ANGLE);
        gate.poly(BOLT_BAR, lift ? b.withAlpha(IRON, 1 - lift) : IRON);
        gate.poly(BOLT_NOTCH, lift ? b.withAlpha(HONEY, 1 - lift) : HONEY);
      }
      // Three hazelnut bumpers.
      for (let i = 0; i < NUTS.length; i++) {
        const [nx, nz] = NUT_PLACES[i];
        const hit = 1 + 0.12 * left(view.age(NUTS[i]), 0.18);
        b.disc(nx, nz, 0.56 * hit, HONEY);
        b.disc(nx, nz, 0.48 * hit, NUT_SHELL);
        b.disc(nx, nz, 0.26 * hit, NUT_CAP);
      }
      // Country bread loaf behind `crumb` target + songbird behind `bird` kickback plate.
      const breadKick = 0.1 * arch(view.age('crumb') / 0.24);
      b.disc(CRUMB[0], CRUMB[1] - breadKick, 0.36, WAFER);
      b.disc(CRUMB[0], CRUMB[1] - breadKick, 0.18, ICING);
      const flap = 0.2 * birdFlutter(view);
      b.disc(BIRD[0] + 0.1, BIRD[1] - 0.1, 0.34, BIRD_WING);
      b.disc(BIRD[0] - flap, BIRD[1] + flap, 0.2, ICING);
      b.disc(BIRD[0] - 0.18 - flap, BIRD[1] + 0.14 + flap, 0.08, BEAK);

      // Two duck-back crossing progress notches in the center medallion.
      for (const i of MARK_INDICES) {
        const [mx, mz] = STREAM_MARKS[i];
        if (childCrossed(view, i)) b.disc(mx, mz, 0.21, HONEY);
      }
    },
    // Everything higher than a floor ball: duck wooden climb bridge & return wire ending cleanly at LIP = 0.88.
    over(b, view) {
      const riding = Boolean(view.riding('duck'));
      drawPath(b, DUCK_WIRE, 0.68, riding ? SUGAR : HONEY);
      drawPath(b, DUCK_WIRE, 0.38, riding ? HONEY : CRUST);
      drawPath(b, DUCK_CLIMB, 1.16, BARK);
      drawPath(b, DUCK_CLIMB, 0.86, PATH);
    },
    // Outline the target. The shared floor lamp gives the direction of the shot.
    roofs(b, view) {
      const cue = wantedCue(view);
      if (!cue) return;
      const [x, gz] = CUES[cue].at;
      const gx = cue === 'crumb' ? x + 0.52 : x;
      const pulse = view.time > 0 ? 1 + 0.08 * Math.sin(view.time * 5.2) : 1;
      const ring = 0.82 * pulse;
      b.disc(gx, gz, ring, HONEY, 0.11);
    },
  };
}
