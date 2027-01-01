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
  BIRD, birdFlutter, BOLT_ANGLE, BOLT_LEN, BOLT_MID, cageLift, childCrossed, CRUMB, CRUST_ANGLE, CRUST_LEN, CRUST_MID, DUCK_MOUTH, duckPose,
  EAST_LANE, FATHER_AT, GABLE_AT, homeSettle, HOUSE, NUT_PLACES, NUTS, roofOpen, SKIES, STALL, STREAM_MARKS, wantedCue, WEST_LANE,
} from './hansel-and-gretel.journey';
import {
  BARK, BEAK, BIRD_WING, CRUST, DUCK_WHITE, FLOOR, forestFloor, GINGER, HONEY, ICING, IRON, IRON_LIGHT, MOSS, NIGHT, PATH, PINE, PINE_DARK,
  STREAM, SUGAR, WAFER,
} from './hansel-and-gretel.paint';

const [GROUND_COLOR, NUT_SHELL, NUT_CAP, SHOULDER] = ['0f2524', '8c522c', '54301a', '5c3a28'].map(hex);
const BANDS = [-40, -6.5, -3.5].map((z) => [-40, z, 40, z, 40, 6, -40, 6]);
const GROUND = [-40, 0.2, 40, 0.2, 40, 40, -40, 40];
const HOUSE_BODY = [-2.02, -2.0, 2.02, -2.0, 2.02, 0.1, -2.02, 0.1];
const ROOF_LEFT = [-2.18, -2.05, 0, -2.05, 0, 0.15, -2.18, 0.15];
const ROOF_RIGHT = [0, -2.05, 2.18, -2.05, 2.18, 0.15, 0, 0.15];
const FATHER_BODY = [-0.9, -1.5, 0.9, -1.5, 0.9, 0.1, -0.9, 0.1];
const BEACON_HEAD = [-0.48, -0.05, 0.48, -0.05, 0, 0.48];
const BEACON_STEM = [-0.19, -0.45, 0.19, -0.45, 0.19, -0.02, -0.19, -0.02];
const CRUST_BAR = [-CRUST_LEN / 2, -0.1, CRUST_LEN / 2, -0.1, CRUST_LEN / 2, 0.1, -CRUST_LEN / 2, 0.1];
const CRUST_NOTCH = [-CRUST_LEN * 0.36, 0.04, CRUST_LEN * 0.36, 0.04, CRUST_LEN * 0.36, 0.14, -CRUST_LEN * 0.36, 0.14];
const BOLT_BAR = [-BOLT_LEN / 2, -0.09, BOLT_LEN / 2, -0.09, BOLT_LEN / 2, 0.09, -BOLT_LEN / 2, 0.09];
const BOLT_NOTCH = [-BOLT_LEN * 0.34, 0.03, BOLT_LEN * 0.34, 0.03, BOLT_LEN * 0.34, 0.13, -BOLT_LEN * 0.34, 0.13];
const DUCK_BODY = [-0.52, -0.34, 0.52, -0.34, 0.46, 0.34, -0.46, 0.34];
const LANE_POSTS: readonly Place[] = [[-5.0, 6.4], [-4.0, 6.4], [3.2, 6.2], [4.2, 6.2]];
const FIR_XS = [-6.2, -5.0, -2.7, 2.7, 4.4, 5.8] as const;

const sample2d = (path: readonly Point[]): Place[] => curve(path, 0.34).map(([x, , z]): Place => [x, z]);
const DUCK_CLIMB = sample2d((table.parts.duck.path as readonly Point[]).slice(0, 4));
const DUCK_WIRE = sample2d((table.parts.duck.path as readonly Point[]).slice(3).filter(([, y]) => y > 0.86));
const CRUMB_CUE_2D: Place = [CRUMB[0] + 0.52, CRUMB[1]];

/** Made once when a round opens. */
export function hanselAndGretelFlat({ placing, traced }: FlatTools): Partial<FlatTable> {
  const move = placing();
  const skies = SKIES.map((tones) => tones.map(hex));
  const duckAt: [number, number, number] = [0, 0, 0];

  const drawPath = (b: Parameters<NonNullable<FlatTable['over']>>[0], pts: readonly Place[], width: number, color: Color) => {
    for (let i = 0; i + 1 < pts.length; i++) b.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], width, color);
  };

  return {
    far: hex(SKIES[0][0]), around: GROUND_COLOR, floor: FLOOR, ink: NIGHT, frame: BARK, trim: HONEY, shoulder: SHOULDER, wall: hex('63402c'),
    target: WAFER, drop: IRON, door: WAFER, bumper: NUT_SHELL, bumperTop: HONEY, sling: MOSS, flipper: GINGER, band: ICING,
    ramp: PATH, wire: HONEY, hole: NIGHT, spot: HONEY, trail: HONEY,
    behind(b, view) {
      const { time } = view;
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      for (let i = 0; i < 3; i++) b.poly(BANDS[i], b.mix(skies[from][i], skies[from + 1][i], now - from));
      // Moon & stars in the woodland night sky.
      b.disc(4.8, -4.6, 0.52, ICING);
      for (let i = 0; i < 10; i++) {
        const sx = -5.6 + ((i * 29) % 37) * 0.31;
        const sz = -4.8 + (i % 3) * 0.72;
        b.disc(sx, sz, 0.07, b.withAlpha(HONEY, 0.45 + 0.45 * Math.sin(time * 2 + i * 1.7)));
      }
      b.poly(GROUND, GROUND_COLOR);
      // Night fir crowns flanking the clearing behind the arch.
      for (let i = 0; i < FIR_XS.length; i++) b.disc(FIR_XS[i], -2.6 - (i % 2) * 0.6, 1.05, i % 2 ? PINE_DARK : PINE);
      // Moonlit stream behind the arch.
      b.line(-3.6, -1.05, 4.2, -1.05, 1.05, STREAM);

      // Central Gingerbread House emblem behind the arch with opening wafer roof leaves and three square sugar panes.
      const open = roofOpen(view);
      move(b, GABLE_AT[0], GABLE_AT[1] + 0.5).poly(HOUSE_BODY, GINGER);
      // Warm interior & three square sugar panes visible when roof opens.
      b.disc(GABLE_AT[0], GABLE_AT[1] - 0.55, 0.95, b.withAlpha(SUGAR, 0.45 + 0.4 * open));
      for (const [wx, wz] of [[-1.15, -0.35], [1.15, -0.35], [0, -1.1]] as const) {
        b.disc(GABLE_AT[0] + wx, GABLE_AT[1] + wz, 0.24, SUGAR);
      }
      // Two wafer roof leaves parting outward as `roofOpen` goes 0 -> 1.
      const spread = 1.05 * open;
      move(b, GABLE_AT[0] - spread, GABLE_AT[1] + 0.5, 1 - 0.25 * open, 1, -0.22 * open).poly(ROOF_LEFT, WAFER);
      move(b, GABLE_AT[0] + spread, GABLE_AT[1] + 0.5, 1 - 0.25 * open, 1, 0.22 * open).poly(ROOF_RIGHT, WAFER);

      // Father's cottage & glowing home lamp on the left bank.
      const home = homeSettle(view);
      move(b, FATHER_AT[0], FATHER_AT[1] + 0.4).poly(FATHER_BODY, BARK);
      b.disc(FATHER_AT[0] + 0.32, FATHER_AT[1] - 0.25, 0.26, SUGAR);
      b.disc(FATHER_AT[0] + 0.72, FATHER_AT[1] + 0.12, 0.22 + 0.28 * home, b.withAlpha(HONEY, 0.55 + 0.4 * home));
      b.disc(FATHER_AT[0] + 0.72, FATHER_AT[1] + 0.12, 0.16, SUGAR);
      // Two homecoming footprints settling side by side under Father's window on `told`.
      if (home > 0.02) {
        b.disc(FATHER_AT[0] - 0.14, FATHER_AT[1] + 0.62, 0.11, HONEY);
        b.disc(FATHER_AT[0] + 0.18, FATHER_AT[1] + 0.62 + 0.4 * (1 - home), 0.11 * home, HONEY);
      }

      // White duck gliding across the moonlit stream behind the arch.
      duckPose(view, duckAt);
      const duck = move(b, duckAt[0], duckAt[1], 0.95, 0.95, -duckAt[2] - Math.PI / 2);
      duck.poly(DUCK_BODY, DUCK_WHITE);
      b.disc(duckAt[0] - 0.44, duckAt[1], 0.22, DUCK_WHITE);
      b.disc(duckAt[0] - 0.64, duckAt[1], 0.11, BEAK);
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
      if (view.on('bolt')) {
        const lift = cageLift(view);
        const gate = move(b, BOLT_MID[0], BOLT_MID[1] - 0.2 * lift, 1, 1, -BOLT_ANGLE);
        gate.poly(BOLT_BAR, IRON);
        gate.poly(BOLT_NOTCH, HONEY);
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
      for (const i of [0, 1] as const) {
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
    // Bold amber beacon over the active goal across all four steps.
    roofs(b, view) {
      const cue = wantedCue(view);
      if (!cue) return;
      const [gx, gz] = cue === 'crumb' ? CRUMB_CUE_2D
        : cue === 'east' ? EAST_LANE
        : cue === 'crust' ? CRUST_MID
        : cue === 'house' ? HOUSE
        : cue === 'bolt' ? BOLT_MID
        : cue === 'stall' ? STALL
        : cue === 'west' ? WEST_LANE
        : DUCK_MOUTH;
      const pulse = view.time > 0 ? 1 + 0.08 * Math.sin(view.time * 5.2) : 1;
      const ring = 0.82 * pulse;
      b.disc(gx, gz, ring, b.withAlpha(HONEY, 0.32));
      b.disc(gx, gz, ring, HONEY, 0.11);
      b.disc(gx, gz, 0.56, NIGHT);
      const brush = move(b, gx, gz, 0.92);
      brush.poly(BEACON_HEAD, HONEY);
      brush.poly(BEACON_STEM, HONEY);
    },
  };
}
