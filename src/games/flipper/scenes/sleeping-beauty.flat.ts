/**
 * Sleeping Beauty seen from above (2D flat view): slate-blue castle courtyard with warm sandstone flagstones, pointed tower & opening shutters,
 * briar hedge blooming smoothly rose by rose, two full-segment one-way rose gates with large gold uphill arrows & 0.1 s fold, sleeping court
 * spots (hoof, collar, feather), rose-urn bumpers, stone tower stair climb & golden return wire. Makes no new renderer objects in a frame.
 */
import type { Color } from '../../../gl/types';
import type { FlatTable, FlatTools } from '../flat';
import { hex } from '../kit';
import { arch, hour, left } from '../motion';
import { curve } from '../physics';
import table from '../tables/sleeping-beauty';
import type { Place, Point } from '../tables/types';
import {
  CASTLE_AT, COURT_IDS, COURT_INDICES, COURT_MARKS, COURT_PLACES, courtFound, CUES, doveHeadLift, gateFold, HEDGE_ROSES, hedgeBloom,
  KEY, petalTip, SKIES, SPINDLE, spindleFade, THORN_L_ANGLE, THORN_L_LEN, THORN_L_MID, THORN_R_ANGLE, THORN_R_LEN, THORN_R_MID,
  URN_IDS, URN_PLACES, wakeReveal, wantedCue, WHEEL, wheelSpin,
} from './sleeping-beauty.journey';
import {
  APRON_CREAM, BRIAR, castleFloor, COPPER, CREAM, DOVE_WHITE, FLOOR, FLOOR_DARK, GOLD, HORSE_COAT, HOUND_COAT, IRON, IRON_LIGHT,
  LEAF, MOON, NIGHT, ROOF_SLATE, ROSE, ROSE_LIGHT, SHUTTER, STONE, STONE_LIGHT, WOOD,
} from './sleeping-beauty.paint';

const [GROUND_COLOR, SHOULDER, WALL_COLOR] = ['15232c', '594c52', '63575d'].map(hex);
const RAMP_TINT: Color = [0.78, 0.72, 0.66, 0.36];
const BANDS = Array.from({ length: 13 }, (_, i) => {
  const z = -7 + i * 0.62;
  return [-40, z, 40, z, 40, 3, -40, 3];
});
const GROUND = [-40, 1.4, 40, 1.4, 40, 40, -40, 40];
const HILLS = Array.from({ length: 25 }, (_, i) => {
  const x = -18 + i * 1.55 + 0.35 * Math.sin(i * 2.7);
  const top = -3.9 + Math.cos(i * 3.05) * 1.0 + Math.sin(i * 2.2) * 0.65;
  return [x, top, x + 1.6, 1.4, x - 1.6, 1.4];
});
const CASTLE_WINGS = [-3.6, -1.45, 3.6, -1.45, 3.6, 0.2, -3.6, 0.2];
const TOWER_BODY = [-1.08, -2.45, 1.08, -2.45, 1.08, 0.2, -1.08, 0.2];
const TOWER_SPIRE = [-1.36, -2.45, 0, -3.95, 1.36, -2.45];
const TOWER_SLIT = [-0.13, -2.3, 0.13, -2.3, 0.13, -1.68, -0.13, -1.68];
const TURRET_BODY = [-0.54, -1.9, 0.54, -1.9, 0.54, 0.2, -0.54, 0.2];
const TURRET_SPIRE = [-0.74, -1.9, 0, -3.0, 0.74, -1.9];
const DOORWAY = [-0.46, -0.78, 0.46, -0.78, 0.46, 0.2, -0.46, 0.2];
const SHUTTER_BOX = [-0.36, -0.36, 0.36, -0.36, 0.36, 0.36, -0.36, 0.36];
const SHUTTER_HALF = [-0.18, -0.36, 0.18, -0.36, 0.18, 0.36, -0.18, 0.36];
const WINDOW_XS = [-2.3, 0, 2.3] as const;
const WIDE_HORIZON = [-40, 12.15, 40, 12.15, 40, 40, -40, 40];
const WIDE_MOUND = [5.2, 12.15, 6.8, 11.2, 14.8, 11.2, 16.8, 12.15];
const TREE = [0, -1.65, 0.98, 0.52, 0, 0.72, -0.98, 0.52];
const LANE_POSTS: readonly Place[] = [[-5.0, 6.4], [-4.0, 6.4], [3.2, 6.2], [4.2, 6.2]];
const TREE_XS = [-6.0, -4.8, 4.8, 6.0] as const;
const WIDE_TREES: readonly [number, number, number][] = [
  [-8.4, 11.0, 1.35], [-10.8, 10.6, 1.55], [-13.4, 11.2, 1.4],
  [7.0, 10.4, 1.25], [14.8, 10.4, 1.3], [11.2, 7.4, 1.45], [17.0, 10.8, 1.35],
];

// Full-segment gate bar + ONE large glowing gold uphill arrow centred on each gate.
const gateBar = (len: number) => [-len / 2, -0.11, len / 2, -0.11, len / 2, 0.11, -len / 2, 0.11];
const GATE_ARROW_BACK = [0, -0.42, 0.42, 0.04, 0.18, 0.04, 0.18, 0.32, -0.18, 0.32, -0.18, 0.04, -0.42, 0.04];
const GATE_ARROW = [0, -0.34, 0.32, 0.0, 0.12, 0.0, 0.12, 0.24, -0.12, 0.24, -0.12, 0.0, -0.32, 0.0];
const GATES = [
  { id: 'thornL', side: 'L' as const, mid: THORN_L_MID, angle: THORN_L_ANGLE, len: THORN_L_LEN, bar: gateBar(THORN_L_LEN) },
  { id: 'thornR', side: 'R' as const, mid: THORN_R_MID, angle: THORN_R_ANGLE, len: THORN_R_LEN, bar: gateBar(THORN_R_LEN) },
] as const;

const sample2d = (path: readonly Point[]): Place[] => curve(path, 0.34).map(([x, , z]): Place => [x, z]);
const TOWER_CLIMB = sample2d((table.parts.tower.path as readonly Point[]).slice(0, 7));
const TOWER_WIRE = sample2d((table.parts.tower.path as readonly Point[]).slice(6).filter(([, y]) => y > 0.86));

/** Made once when a round opens. */
export function sleepingBeautyFlat({ placing, traced }: FlatTools): Partial<FlatTable> {
  const move = placing();
  const skies = SKIES.map((tones) => tones.map(hex));

  const drawPath = (b: Parameters<NonNullable<FlatTable['over']>>[0], pts: readonly Place[], width: number, color: Color) => {
    for (let i = 0; i + 1 < pts.length; i++) b.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], width, color);
  };

  const drawCastle = (
    b: Parameters<NonNullable<FlatTable['behind']>>[0], cx: number, cz: number, scale: number,
    wake: number, liftDove: number, view: Parameters<NonNullable<FlatTable['behind']>>[1],
  ) => {
    move(b, cx, cz, scale).poly(CASTLE_WINGS, STONE_LIGHT);
    move(b, cx - 3.7 * scale, cz, scale).poly(TURRET_BODY, STONE);
    move(b, cx + 3.7 * scale, cz, scale).poly(TURRET_BODY, STONE);
    move(b, cx - 3.7 * scale, cz, scale).poly(TURRET_SPIRE, ROOF_SLATE);
    move(b, cx + 3.7 * scale, cz, scale).poly(TURRET_SPIRE, ROOF_SLATE);
    move(b, cx, cz, scale).poly(TOWER_BODY, CREAM);
    move(b, cx, cz, scale).poly(TOWER_SPIRE, ROOF_SLATE);
    move(b, cx, cz, scale).poly(DOORWAY, NIGHT);
    move(b, cx, cz, scale).poly(TOWER_SLIT, b.mix(NIGHT, GOLD, wake));

    // Three arched windows with hinged shutters sliding open smoothly and window colour mixing with wake.
    const paneCol = b.mix(FLOOR_DARK, GOLD, wake);
    for (let i = 0; i < WINDOW_XS.length; i++) {
      const wx = cx + WINDOW_XS[i] * scale;
      const wz = cz - (i === 1 ? 1.22 : 0.78) * scale;
      move(b, wx, wz, scale).poly(SHUTTER_BOX, paneCol);
      const slide = 0.3 * wake * scale;
      move(b, wx - 0.18 * scale - slide, wz, scale).poly(SHUTTER_HALF, SHUTTER);
      move(b, wx + 0.18 * scale + slide, wz, scale).poly(SHUTTER_HALF, SHUTTER);
    }

    // Two large snow-white doves perched against the dark slate spire; heads lift with wake.
    for (const s of [-1, 1] as const) {
      const dx = cx + s * 0.76 * scale;
      const dz = cz - 2.58 * scale;
      b.disc(dx, dz, 0.24 * scale, DOVE_WHITE);
      b.disc(dx + s * 0.12 * scale, dz - (0.12 + liftDove * 0.9) * scale, 0.16 * scale, DOVE_WHITE);
      b.disc(dx + s * 0.28 * scale, dz - (0.12 + liftDove * 0.9) * scale, 0.065 * scale, GOLD);
    }

    // Sleeping court silhouettes along the side terraces & doorway (horse left, cook center, hound right) waking visibly on `told`.
    b.disc(cx - 2.85 * scale, cz + 0.12 * scale, 0.32 * scale, HORSE_COAT);
    b.disc(cx - 2.5 * scale, cz - (0.04 + 0.26 * wake) * scale, 0.18 * scale, HORSE_COAT);
    b.disc(cx - 0.05 * scale, cz - 0.1 * scale, 0.24 * scale, DOVE_WHITE);
    b.disc(cx - 0.05 * scale, cz - (0.38 + 0.1 * wake) * scale, 0.18 * scale, APRON_CREAM);
    b.disc(cx + 0.34 * scale, cz + 0.04 * scale, 0.16 * scale, COPPER);
    b.disc(cx + 2.75 * scale, cz + 0.12 * scale, 0.28 * scale, HOUND_COAT);
    b.disc(cx + 2.48 * scale, cz - (0.04 + 0.22 * wake) * scale, 0.17 * scale, HOUND_COAT);

    // Briar hedge & seven opening roses across the castle base.
    b.line(cx - 4.0 * scale, cz + 0.48 * scale, cx + 4.0 * scale, cz + 0.48 * scale, 0.42 * scale, BRIAR);
    for (let i = 0; i < HEDGE_ROSES.length; i++) {
      const bloom = hedgeBloom(view, i);
      const rx = cx + HEDGE_ROSES[i][0] * 0.96 * scale;
      const rz = cz + 0.48 * scale;
      const r = (0.12 + 0.24 * bloom) * scale;
      b.disc(rx, rz, r * 1.15, LEAF);
      b.disc(rx, rz, r, ROSE);
      if (bloom > 0.35) b.disc(rx, rz, r * 0.52, ROSE_LIGHT);
      if (bloom > 0.7) b.disc(rx, rz, r * 0.24, GOLD);
    }
  };

  return {
    far: hex(SKIES[0][0]), around: GROUND_COLOR, floor: FLOOR, ink: NIGHT, frame: hex('4d4248'), trim: GOLD, shoulder: SHOULDER, wall: WALL_COLOR,
    target: ROSE, drop: IRON, door: ROSE, bumper: ROSE, bumperTop: GOLD, sling: BRIAR, flipper: ROSE, band: CREAM,
    ramp: RAMP_TINT, wire: GOLD, hole: NIGHT, spot: GOLD, trail: GOLD,
    behind(b, view) {
      const { time } = view;
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      const top = b.mix(skies[from][0], skies[from + 1][0], now - from);
      for (let i = 0; i < BANDS.length; i++) {
        b.poly(BANDS[i], b.mix(top, GROUND_COLOR, i / (BANDS.length - 1)));
      }
      // Circular silver moon & stars in the twilight sky.
      if (!view.wide) b.disc(4.8, -5.2, 0.54, MOON);
      for (let i = 0; i < 10; i++) {
        const sx = -5.6 + ((i * 29) % 37) * 0.31;
        const sz = -4.8 + (i % 3) * 0.72;
        b.disc(sx, sz, 0.068, b.withAlpha(GOLD, 0.45 + 0.45 * Math.sin(time * 2 + i * 1.7)));
      }
      if (!view.wide) {
        for (let i = 0; i < HILLS.length; i++) b.poly(HILLS[i], i % 3 ? FLOOR_DARK : GROUND_COLOR);
      }
      b.poly(GROUND, GROUND_COLOR);
      for (let i = 0; i < TREE_XS.length; i++) move(b, TREE_XS[i], -2.5 - (i % 2) * 0.6, 1.05).poly(TREE, i % 2 ? FLOOR_DARK : BRIAR);
      if (view.wide) {
        b.poly(WIDE_HORIZON, FLOOR_DARK);
        b.poly(WIDE_MOUND, BRIAR);
        for (let i = 0; i < WIDE_TREES.length; i++) {
          const [x, z, radius] = WIDE_TREES[i];
          move(b, x, z, radius).poly(TREE, i % 2 ? FLOOR_DARK : BRIAR);
        }
        b.disc(12.2, 3.6, 0.54, MOON);
      }

      const wake = wakeReveal(view);
      const liftDove = doveHeadLift(view);
      // One castle only: grounded firmly on the full woodland horizon & grassy hill in wide mode (never floating), above the arch in portrait!
      if (view.wide) {
        drawCastle(b, 10.8, 11.4, 1.08, wake, liftDove, view);
      } else {
        drawCastle(b, CASTLE_AT[0], CASTLE_AT[1] + 1.05, 1.05, wake, liftDove, view);
      }
    },
    ground: traced(castleFloor),
    things(b, view) {
      // Narrow uprights marking both lanes (`west` and `east`).
      for (const [px, pz] of LANE_POSTS) {
        b.disc(px, pz, 0.13, STONE);
        b.disc(px, pz, 0.07, GOLD);
      }

      // Floor spindle spot (fades smoothly when step 2 turns it off).
      const sFade = spindleFade(view);
      if (view.on('spindle') || (view.step === 2 && sFade < 1)) {
        const s = 1 - sFade;
        if (s > 0.02) {
          b.disc(SPINDLE[0], SPINDLE[1], 0.6 * s, STONE_LIGHT);
          b.disc(SPINDLE[0], SPINDLE[1], 0.48 * s, FLOOR_DARK);
          b.line(SPINDLE[0] - 0.34 * s, SPINDLE[1] + 0.2 * s, SPINDLE[0] + 0.34 * s, SPINDLE[1] - 0.2 * s, 0.08 * s, WOOD);
          b.disc(SPINDLE[0], SPINDLE[1], 0.16 * s, CREAM);
        }
      }

      // Two full-segment one-way rose hedge gates with ONE large gold uphill arrow; petals tip on crossing, lay flat in 0.1 s.
      for (let i = 0; i < GATES.length; i++) {
        const g = GATES[i];
        const fold = gateFold(view, g.side);
        if (!view.on(g.id) && !(view.step === 2 && fold < 0.99)) continue;
        const tip = petalTip(view, g.side);
        const alpha = 1 - fold;
        const shift = -0.26 * tip - 0.35 * fold;
        const gate = move(b, g.mid[0], g.mid[1] + shift, 1, Math.max(0.15, alpha), -g.angle);
        const briarCol = fold ? b.withAlpha(BRIAR, alpha) : BRIAR;
        const nightCol = fold ? b.withAlpha(NIGHT, alpha) : NIGHT;
        const goldCol = fold ? b.withAlpha(GOLD, alpha) : GOLD;
        const roseCol = fold ? b.withAlpha(ROSE_LIGHT, alpha) : ROSE_LIGHT;
        gate.poly(g.bar, briarCol);
        gate.poly(GATE_ARROW_BACK, nightCol);
        gate.poly(GATE_ARROW, goldCol);
        b.disc(g.mid[0] - Math.cos(g.angle) * (g.len * 0.38), g.mid[1] + Math.sin(g.angle) * (g.len * 0.38) + shift, 0.14 * alpha, roseCol);
        b.disc(g.mid[0] + Math.cos(g.angle) * (g.len * 0.38), g.mid[1] - Math.sin(g.angle) * (g.len * 0.38) + shift, 0.14 * alpha, roseCol);
      }

      // Three sleeping-court spots (`horse`, `hound`, `dove`) active in step 2 (`court`).
      for (let i = 0; i < COURT_IDS.length; i++) {
        const id = COURT_IDS[i];
        if (!view.on(id)) continue;
        const [sx, sz] = COURT_PLACES[id];
        const found = courtFound(view, id);
        b.disc(sx, sz, 0.62, found ? GOLD : ROSE_LIGHT);
        b.disc(sx, sz, 0.5, FLOOR_DARK);
        if (i === 0) {
          // Hoof / horseshoe.
          b.disc(sx, sz - 0.04, 0.28, GOLD);
          b.disc(sx, sz + 0.06, 0.17, FLOOR_DARK);
        } else if (i === 1) {
          // Collar & gold tag.
          b.disc(sx, sz - 0.04, 0.26, ROSE_LIGHT);
          b.disc(sx, sz - 0.04, 0.15, FLOOR_DARK);
          b.disc(sx, sz + 0.24, 0.09, GOLD);
        } else {
          // White dove feather.
          b.line(sx - 0.24, sz + 0.22, sx + 0.24, sz - 0.22, 0.08, GOLD);
          b.disc(sx, sz, 0.22, DOVE_WHITE);
        }
      }

      // Three rose-urn bumpers.
      for (let i = 0; i < URN_IDS.length; i++) {
        const [ux, uz] = URN_PLACES[i];
        const hit = 1 + 0.12 * left(view.age(URN_IDS[i]), 0.18);
        b.disc(ux, uz, 0.56 * hit, GOLD);
        b.disc(ux, uz, 0.48 * hit, BRIAR);
        b.disc(ux, uz, 0.34 * hit, ROSE);
        b.disc(ux, uz, 0.18 * hit, ROSE_LIGHT);
      }

      // Left dark iron key + right wooden spinning wheel.
      const keyKick = 0.1 * arch(view.age('key') / 0.24);
      b.disc(KEY[0], KEY[1] - keyKick, 0.32, IRON);
      b.disc(KEY[0], KEY[1] - keyKick, 0.16, IRON_LIGHT);
      const spin = wheelSpin(view);
      b.disc(WHEEL[0], WHEEL[1], 0.36, GOLD);
      b.disc(WHEEL[0], WHEEL[1], 0.28, WOOD);
      b.line(WHEEL[0] - Math.cos(spin) * 0.26, WHEEL[1] - Math.sin(spin) * 0.26, WHEEL[0] + Math.cos(spin) * 0.26, WHEEL[1] + Math.sin(spin) * 0.26, 0.06, GOLD);

      // Three court-awakening progress sockets inside the lower castle crest.
      for (let i = 0; i < COURT_INDICES.length; i++) {
        const [mx, mz] = COURT_MARKS[i];
        if (courtFound(view, COURT_IDS[i])) b.disc(mx, mz, 0.17, GOLD);
      }
    },
    // Everything higher than a floor ball: stone tower stair climb & golden return wire ending cleanly at LIP = 0.88.
    over(b, view) {
      const riding = Boolean(view.riding('tower'));
      drawPath(b, TOWER_WIRE, 0.68, riding ? CREAM : GOLD);
      drawPath(b, TOWER_WIRE, 0.38, riding ? GOLD : WOOD);
      drawPath(b, TOWER_CLIMB, 1.16, STONE);
      drawPath(b, TOWER_CLIMB, 0.86, STONE_LIGHT);
    },
    // Outline the active target cleanly (the shared floor arrow gives the shot direction — no opposing arrows!).
    roofs(b, view) {
      const cue = wantedCue(view);
      if (!cue) return;
      const [x, gz] = CUES[cue].at;
      const gx = cue === 'key' ? x + 0.52 : x;
      const pulse = view.time > 0 ? 1 + 0.08 * Math.sin(view.time * 5.2) : 1;
      b.disc(gx, gz, 0.82 * pulse, GOLD, 0.11);
    },
  };
}
