/**
 * Sleeping Beauty: a fairytale stone castle asleep behind a thorny briar hedge that opens rose by rose, a pointed 4.9-high central tower with
 * a dark slit, three arched windows whose shutters open in 0.6 s on awakening, the sleeping court (cook, flies, horses, hound, and doves
 * lifting their heads 0.25 on told), two full-segment one-way rose hedge gates with a large gold uphill arrow whose petals tip back 50° for
 * 0.22 s on a crossing and lay flat in 0.1 s, and light shifting from blue century of sleep to radiant gold morning. After Jacob and Wilhelm
 * Grimm, Dornröschen (1857): no film, ballet, brand, dragon, or kiss.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { plate } from '../../../gl3d/shapes';
import type { Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import {
  clamp, cutOf, eyes, hex, hourOf, lantern, lerp, moodsOf, Painter, type Pen, sideAt, skyOf, stand, stars, wireRail,
} from '../kit';
import { hour, left, squash, tilt, tremble } from '../motion';
import { curve, type World } from '../physics';
import type { Place } from '../tables/types';
import {
  CASTLE_AT, COURT_IDS, COURT_INDICES, COURT_MARKS, COURT_PLACES, courtFound, CUES, doveHeadLift, gateFold, HEDGE_ROSES, HEDGE_Z,
  hedgeBloom, KEY, petalTip, SKIES, SPINDLE, spindleFade, THORN_L_ANGLE, THORN_L_LEN, THORN_L_MID, THORN_R_ANGLE, THORN_R_LEN,
  THORN_R_MID, URN_IDS, URN_PLACES, wakeReveal, wantedCue, WHEEL, wheelSpin,
} from './sleeping-beauty.journey';
import {
  BRIAR, castleFloor, COPPER, CREAM, DOVE_WHITE, FLOOR, FLOOR_DARK, GOLD, HORSE_COAT, HOUND_COAT, IRON,
  IRON_LIGHT, LEAF, MOON, NIGHT, ROOF_SLATE, ROSE, ROSE_LIGHT, SHUTTER, STONE, STONE_LIGHT, WOOD,
} from './sleeping-beauty.paint';
import type { Scenery } from './types';

// ---------------------------------------------------------------------------------------------------------------- light

const STEPS = 24;
const MOODS = moodsOf([
  // 0: Blue century of sleep — cool twilight slate-blue with soft silver moonlight.
  hourOf(SKIES[0], [-0.46, 0.72, -0.52], [1.78, 1.88, 2.08], [0.28, 0.4, 0.56], [0.8, 0.18], [0.24, 0.34, 0.56], 1.02, 0.24),
  // 1: Hedge in bloom — twilight warming with rose-crimson dusk along the briar.
  hourOf(SKIES[1], [-0.48, 0.68, -0.54], [2.12, 1.76, 1.72], [0.34, 0.36, 0.48], [0.58, 0.22], [0.58, 0.3, 0.38], 1.0, 0.22),
  // 2: Sleeping court — pale lavender-apricot pre-dawn as the courtyard stirs.
  hourOf(SKIES[2], [-0.42, 0.74, -0.52], [2.18, 1.92, 1.64], [0.34, 0.42, 0.5], [0.4, 0.22], [0.76, 0.52, 0.38], 1.0, 0.21),
  // 3: The tower — clear golden-apricot sunrise warming the battlements.
  hourOf(SKIES[3], [0.46, 0.72, -0.52], [2.32, 2.04, 1.54], [0.36, 0.46, 0.52], [0.28, 0.2], [0.92, 0.68, 0.38], 0.98, 0.19),
  // 4: Told — radiant gold morning over the awakened castle.
  hourOf(SKIES[4], [-0.52, 0.66, -0.52], [2.46, 2.16, 1.5], [0.42, 0.5, 0.48], [0.24, 0.18], [1.1, 0.84, 0.42], 0.96, 0.16),
], STEPS);

/** Dark theme: deep enchanted blue sleep night, warm golden castle lamps, warm golden rim on the steel ball. */
const EVENING: Mood = {
  ...hourOf(['07101c', '122134', '2c2638'], [-0.46, 0.72, -0.52], [0.74, 0.84, 1.02], [0.18, 0.24, 0.36], [0.72, 0.2], [0.58, 0.46, 0.32], 0.84, 0.36),
  rim: { direction: [0.65, 0.36, -0.52], color: [2.25, 1.15, 0.38] },
};

const colors = {
  body: 'stone', wood: hex('4d4248'), brass: GOLD, shoulder: hex('594c52'), wall: hex('63575d'), sling: BRIAR, rope: CREAM,
  flipper: ROSE, band: CREAM, apron: hex('443a40'), quiet: hex('6f808c'), arrowGlow: 0.76,
} as const;

const BOTH = [-1, 1] as const;
const GROUND_SLEEP = hex('15232c');
const FAR_HILL = hex('1a2c38');
const DARK_CYPRESS = hex('142a28');
const STONE_DARK = hex('6d676d');
const SHUTTER_XY: readonly [number, number, number][] = [[-3.0, 1.48, -1.68], [0, 2.26, -1.32], [3.0, 1.48, -1.68]];
const DOVE_PERCHES: readonly [number, number, number, number][] = [[-1.08, 3.38, -1.34, 0.22], [1.08, 3.38, -1.34, -0.22]];
const FLY_OFFSETS: readonly [number, number, number][] = [[-0.42, 0.16, 0.12], [-0.14, 0.34, 0.16], [0.16, 0.24, 0.14], [0.38, 0.38, 0.1], [0.02, 0.08, 0.18]];
const GATE_DEFS = [
  { id: 'thornL', side: 'L' as const, mid: THORN_L_MID, angle: THORN_L_ANGLE, len: THORN_L_LEN },
  { id: 'thornR', side: 'R' as const, mid: THORN_R_MID, angle: THORN_R_ANGLE, len: THORN_R_LEN },
] as const;

// ---------------------------------------------------------------------------------------------------------------- castle, briar hedge & distant woods

/** One slender storybook cypress/woodland tree standing at (x, y, z). */
function parkTree(w: Pen, x: number, y: number, z: number, tall: number, wide: number, tone: Color, seed: number) {
  w.at(x, y, z, () => {
    w.use('wood', WOOD, seed);
    w.cylinder(0, tall * 0.14, 0, wide * 0.16, tall * 0.3);
    w.use('leaf', tone, seed + 1);
    const tiers = w.cut > 1 ? 2 : 3;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      w.cone(0, tall * (0.36 + t * 0.25), 0, wide * (1 - t * 0.32), tall * (0.5 - t * 0.08));
    }
  });
}

/**
 * The Sleeping Castle behind the arch (`CASTLE_AT`, strictly outside the cabinet rim): grand warm-stone keep scaled large for upright phone
 * clarity, central pointed dark-slate spire with bold vertical slit, three large arched windows with opening shutters, dark central doorway
 * framing the cook, and twin forward side terraces holding the horse (left) and hound (right).
 */
function castleKeep(w: Pen) {
  const [cx, cz] = CASTLE_AT;
  w.at(cx, -0.35, cz, () => {
    // Broad stone castle foundation & courtyard apron.
    w.use('stone', STONE_DARK, 1);
    w.box(0, 0.24, 0.42, 11.4, 0.48, 3.0, 0.05);

    // Flanking castle wings (left and right halls with large shuttered windows).
    w.use('stone', STONE_LIGHT, 2);
    w.box(-3.0, 1.56, 0.08, 3.8, 2.48, 1.9, 0.05);
    w.box(3.0, 1.56, 0.08, 3.8, 2.48, 1.9, 0.05);
    // Central castle keep hall behind the doorway.
    w.use('stone', CREAM, 3);
    w.box(0, 1.48, 0.28, 2.95, 2.34, 2.08, 0.05);

    // Bold dark arched castle doorway at front center so the white-aproned cook stands out starkly.
    w.use('stone', STONE, 9);
    w.box(0, 1.12, 1.32, 1.62, 1.82, 0.18, 0.03);
    w.use('matte', NIGHT, 0);
    w.box(0, 1.06, 1.38, 1.24, 1.58, 0.12, 0.02);

    // Battlement merlons along both wings.
    w.use('stone', STONE, 4);
    for (const s of BOTH) {
      w.box(s * 3.0, 2.84, 0.96, 3.84, 0.16, 0.24, 0.02);
      for (let i = -2; i <= 2; i++) w.box(s * 3.0 + i * 0.74, 3.08, 0.96, 0.42, 0.34, 0.24, 0.02);
    }

    // Twin side turrets with deep slate conical roofs framing the castle (cleanly unclipped in wide view).
    for (const s of BOTH) {
      w.use('stone', STONE_LIGHT, 5 + s);
      w.cylinder(s * 5.25, 1.68, -0.08, 0.94, 3.05);
      w.use('stone', STONE, 6);
      w.cylinder(s * 5.25, 3.24, -0.08, 1.06, 0.2);
      w.use('satin', ROOF_SLATE, 2 + s);
      w.cone(s * 5.25, 4.02, -0.08, 1.18, 1.48);
      w.use('brass', GOLD, 1);
      w.lump(s * 5.25, 4.78, -0.08, 0.11, 1, 6, 0);
    }

    // Central pointed tower with tall dark-slate spire (fits inside wide view with sky headroom while dominating portrait view).
    w.use('stone', CREAM, 7);
    w.cylinder(0, 1.92, 0, 1.38, 3.34);
    w.use('stone', STONE, 8);
    w.cylinder(0, 3.62, 0, 1.56, 0.2);
    // Projecting front stone corbels under the two large white doves so they sit cleanly in front of the dark spire without hiding the slit.
    for (const s of BOTH) w.box(s * 1.08, 3.6, 1.38, 0.62, 0.22, 0.56, 0.03);
    w.use('satin', ROOF_SLATE, 4);
    w.cone(0, 4.44, 0, 1.68, 1.54);
    w.use('brass', GOLD, 2);
    w.lump(0, 5.22, 0, 0.13, 2, 7, 0);

    // Bold black vertical slit window on the upper central tower face, cleanly between the two doves.
    w.use('stone', STONE_DARK, 3);
    w.box(0, 3.28, 1.34, 0.42, 0.78, 0.18, 0.02);
    w.use('matte', NIGHT, 0);
    w.box(0, 3.28, 1.43, 0.22, 0.62, 0.06, 0);

    // Large carved stone window frames for the three arched shutter windows.
    w.use('stone', STONE_DARK, 5);
    for (const [wx, wy, wz] of SHUTTER_XY) {
      const ly = wy + 0.35;
      const lz = wz - cz;
      w.box(wx, ly, lz, 1.18, 1.16, 0.14, 0.02);
      w.use('wood', WOOD, 2);
      w.box(wx, ly - 0.6, lz + 0.05, 1.32, 0.12, 0.2, 0.02);
      w.use('stone', STONE_DARK, 5);
    }

    // Two warm brass wall lanterns flanking the central doorway.
    for (const s of BOTH) {
      w.at(s * 1.12, 1.56, 1.46, () => w.scaled(1.15, 1.15, 1.15, () => lantern(w, 0, 0, 0, GOLD, CREAM)));
    }
  });

  // Twin forward pale-limestone side terraces hugging the outer arch shoulders (clear of cabinet & ball) for the horse and hound!
  for (const s of BOTH) {
    w.use('stone', STONE_DARK, 4 + s);
    w.cylinder(s * 4.85, -0.04, -0.15, 1.28, 0.62);
    w.use('stone', STONE_LIGHT, 2 + s);
    w.cylinder(s * 4.85, 0.27, -0.15, 1.24, 0.08);
  }
  // Static sleeping-court bodies baked into the castle: large chestnut horse on left terrace & two large white doves against the dark spire.
  w.at(-4.85, 0.31, -0.15, () => w.scaled(1.85, 1.85, 1.85, () => horseBodyModel(w)), 0.34);
  for (let i = 0; i < DOVE_PERCHES.length; i++) {
    const [dx, dy, dz, yaw] = DOVE_PERCHES[i];
    w.at(dx, dy, dz, () => w.scaled(1.9, 1.9, 1.9, () => doveBodyModel(w)), yaw);
  }
}

/** Dark sleeping window panes until awakening, then blazing warm gold windows & tower slit on `told`. */
function castlePanes(w: Pen, glow: number, awake: boolean) {
  w.use('matte', awake ? GOLD : NIGHT, 0, awake ? glow : 0);
  for (const [wx, wy, wz] of SHUTTER_XY) w.box(wx, wy, wz + 0.055, 0.98, 0.96, 0.04, 0);
  if (awake) {
    w.use('matte', GOLD, 0, glow * 0.95);
    w.box(CASTLE_AT[0], 2.93, CASTLE_AT[1] + 1.46, 0.2, 0.58, 0.04, 0);
  }
}

/** One large hinged castle wooden shutter leaf with rails & brass hinges on both faces (rotated 180° for the right leaf, never negative-scaled). */
function shutterLeafModel(w: Pen) {
  w.use('wood', SHUTTER, 1);
  w.box(0.25, 0, 0, 0.5, 1.0, 0.08, 0.02);
  for (const z of BOTH) {
    w.use('wood', WOOD, 3);
    w.box(0.25, 0.28, z * 0.036, 0.42, 0.08, 0.03, 0);
    w.box(0.25, -0.28, z * 0.036, 0.42, 0.08, 0.03, 0);
    w.use('brass', GOLD, 1);
    w.box(0.08, 0.28, z * 0.05, 0.14, 0.05, 0.025, 0);
    w.box(0.08, -0.28, z * 0.05, 0.14, 0.05, 0.025, 0);
  }
}

/**
 * Briar hedge of intertwined thorny branches curving along the front arch edge in front of the castle, distant rolling woodland hills &
 * cypresses breaking the horizon organically across upright and wide views, and a plain circular silver moon cleanly inside the wide frame.
 */
function castleGrounds(w: Pen) {
  // Low stone parapet & lush curved bramble hedge bank hugging the outer arch edge (r >= 5.75 from [0, 5]).
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.56;
    const z = HEDGE_Z + 0.045 * x * x;
    const h = 0.48 + 0.12 * Math.cos(i * 1.3);
    w.use('leaf', i % 2 ? BRIAR : LEAF, i + 10);
    w.lump(x, h * 0.56 - 0.1, z, 0.48, i + 5, 9, 0.16);
  }
  // Intertwined dark thorny vine branches arching across the hedge.
  w.use('wood', WOOD, 4);
  const archPts = w.few(19, 9);
  for (const offset of [-0.14, 0.14]) {
    w.tube(Array.from({ length: archPts }, (_, i) => {
      const u = i / (archPts - 1);
      const x = -3.9 + u * 7.8;
      const z = HEDGE_Z + 0.045 * x * x + 0.16;
      const y = 0.36 + offset + 0.22 * Math.sin(u * Math.PI * 5 + offset * 8);
      return [x, y, z] as Vec3;
    }), 0.05, 5);
  }

  // Framing woodland cypresses flanking the outer castle turrets (strictly behind the arch).
  const nearTrees: readonly [number, number, number, number, Color][] = [
    [-7.4, -2.8, 4.0, 1.15, BRIAR], [-6.6, -4.6, 4.4, 1.22, DARK_CYPRESS],
    [6.6, -4.5, 4.3, 1.2, DARK_CYPRESS], [7.5, -2.9, 3.9, 1.12, BRIAR],
    [-8.8, -5.2, 4.5, 1.3, DARK_CYPRESS], [8.9, -5.1, 4.4, 1.28, DARK_CYPRESS],
  ];
  nearTrees.forEach(([x, z, tall, wide, tone], i) => parkTree(w, x, -0.35, z, tall, wide, tone, i + 1));

  // Continuous overlapping distant rolling woodland hills & tree crowns along z ≈ -12 so no straight horizon line or sky sliver ever appears.
  for (let i = -14; i <= 14; i++) {
    const x = i * 3.1 + 0.6 * Math.sin(i * 1.9);
    const dip = Math.abs(x - 7.4) < 2.8 ? 0.55 : 1;
    const tall = (2.3 + 0.68 * Math.cos(i * 1.7) + 0.4 * Math.sin(i * 2.9)) * dip;
    w.use('leaf', i % 2 ? FAR_HILL : DARK_CYPRESS, i + 80);
    w.cone(x, tall * 0.42 - 0.55, -13.0, 3.6 + 0.5 * Math.sin(i * 2.1), tall);
  }
  for (let i = -20; i <= 20; i++) {
    const x = i * 2.15 + 0.45 * Math.sin(i * 2.3);
    const dip = Math.abs(x - 7.4) < 2.8 ? 0.42 : 1;
    const tall = (3.65 + 1.15 * Math.cos(i * 1.47) + 0.58 * Math.sin(i * 2.7)) * dip;
    const depth = -12.0 + 0.64 * Math.cos(i * 1.9);
    parkTree(w, x, -0.5, depth, tall, 2.0 + 0.42 * Math.cos(i * 2.1), i % 3 ? FAR_HILL : DARK_CYPRESS, i + 40);
    if (i % 2 === 0) parkTree(w, x + 0.8, -0.54, depth + 2.0, tall * 0.55, 1.2, DARK_CYPRESS, i + 64);
  }

  // Plain circular silver-cream moon disc, cleanly clear of the right turret and well inside the top edge in wide view.
  w.at(7.4, 2.55, -10.2, () => {
    w.use('matte', MOON, 0, 1.15);
    w.lathe(0, 0, 0, [[0.56, -0.02], [0.56, 0.02], [0, 0.02]], 28);
  }, 0, 1.08);
}

/** Deep twilight castle-park ground outside the cabinet (`room = true`). */
function parkGround(w: Pen) {
  const p = new Painter(w.cut);
  p.fill([[-60, -13], [60, -13], [60, 40], [-60, 40]], GROUND_SLEEP);
  w.at(0, -0.58, 0, () => p.draw(w, 'matte', 0.01));
}

/** Layered sculpted briar rose blossom (unfurled from bud to full crimson-blush bloom by scale). */
function roseBlossomModel(w: Pen) {
  w.use('leaf', LEAF, 2);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    w.at(Math.cos(a) * 0.22, 0.02, Math.sin(a) * 0.22, () => w.box(0, 0, 0, 0.26, 0.05, 0.14, 0.015), a);
  }
  w.use('satin', ROSE, 3);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    w.lump(Math.cos(a) * 0.15, 0.1, Math.sin(a) * 0.15, 0.16, i + 1, 8, 0.05);
  }
  w.use('satin', ROSE_LIGHT, 4);
  w.lump(0, 0.16, 0, 0.16, 6, 9, 0.06);
  w.use('matte', GOLD, 0, 0.75);
  w.lump(0, 0.24, 0, 0.075, 2, 6, 0);
}

// ---------------------------------------------------------------------------------------------------------------- sleeping court figures (behind the arch)

/** Sculpted chestnut horse on the left side terrace (body static; arched neck & head lift high when `told`). */
function horseBodyModel(w: Pen) {
  w.use('fur', HORSE_COAT, 2);
  w.scaled(1.42, 0.88, 0.78, () => w.lump(0, 0.58, 0, 0.34, 2, 10, 0.04));
  for (const [lx, lz] of [[-0.28, 0.13], [-0.28, -0.13], [0.28, 0.13], [0.28, -0.13]] as const) {
    w.cylinder(lx, 0.24, lz, 0.068, 0.48);
    w.use('wood', NIGHT, 1);
    w.cylinder(lx, 0.04, lz, 0.075, 0.08);
    w.use('fur', HORSE_COAT, 2);
  }
  w.use('fur', WOOD, 3);
  w.at(-0.52, 0.46, 0, () => w.cone(0, 0, 0, 0.11, 0.46), 0, 0, 0.48);
}

function horseHeadModel(w: Pen) {
  w.use('fur', HORSE_COAT, 3);
  // Long arched neck + sculpted muzzle + twin pointed ears + dark mane + pale cream blaze.
  w.at(0.16, 0.16, 0, () => w.box(0, 0, 0, 0.42, 0.2, 0.18, 0.05), 0, 0, 0.48);
  w.at(0.36, 0.28, 0, () => w.box(0, 0, 0, 0.3, 0.17, 0.17, 0.05), 0, 0, -0.35);
  w.use('satin', CREAM, 1);
  w.lump(0.49, 0.22, 0, 0.075, 2, 7, 0.01);
  w.use('fur', HORSE_COAT, 4);
  for (const s of BOTH) w.at(0.28, 0.42, s * 0.07, () => w.cone(0, 0, 0, 0.045, 0.14), 0, 0, -0.15);
  w.use('fur', WOOD, 2);
  w.at(0.08, 0.26, 0, () => w.box(0, 0, 0, 0.34, 0.1, 0.13, 0.02), 0, 0, 0.55);
}

/** Sculpted castle cook in snow-white toque & apron standing beside a gleaming copper pot at the dark castle doorway. */
function cookModel(w: Pen) {
  // Gleaming copper kitchen pot right beside him.
  w.use('brass', COPPER, 2);
  w.lathe(0.46, 0, 0.12, [[0.22, 0], [0.3, 0.18], [0.25, 0.38], [0.29, 0.43], [0.2, 0.43]], 12);
  w.use('matte', GOLD, 0, 0.65);
  w.cylinder(0.46, 0.39, 0.12, 0.21, 0.03);
  // Crisp snow-white apron & tall puffy chef toque contrasting against the dark doorway behind.
  w.use('ceramic', DOVE_WHITE, 1);
  w.lathe(0, 0, 0, [[0.26, 0], [0.28, 0.38], [0.22, 0.64], [0, 0.68]], 12);
  w.use('wood', WOOD, 2);
  w.at(0.26, 0.46, 0.14, () => w.box(0, 0, 0, 0.44, 0.055, 0.055, 0.015), 0, 0, -0.32);
  w.use('skin', hex('ecc8ac'), 2);
  w.lump(0, 0.8, 0.04, 0.18, 3, 9, 0.02);
  eyes(w, 0.065, 0.82, 0.19, 0.03, NIGHT, NIGHT);
  w.use('ceramic', DOVE_WHITE, 2);
  w.cylinder(0, 1.0, 0, 0.18, 0.2);
  w.lump(0, 1.15, 0, 0.24, 4, 9, 0.04);
}

/** Sculpted tawny-brown castle hound on the right side terrace: 4 legs, cream chest, floppy dark ears, red collar, snout & wagging tail. */
function houndModel(w: Pen) {
  w.use('fur', HOUND_COAT, 2);
  // Long hound torso + pale cream chest + four distinct legs & paws.
  w.scaled(1.45, 0.72, 0.78, () => w.lump(0, 0.36, 0, 0.28, 2, 10, 0.04));
  w.use('fur', CREAM, 1);
  w.lump(-0.26, 0.3, 0, 0.16, 2, 8, 0.02);
  w.use('fur', HOUND_COAT, 3);
  for (const [lx, lz] of [[-0.28, 0.13], [-0.28, -0.13], [0.24, 0.13], [0.24, -0.13]] as const) {
    w.cylinder(lx, 0.16, lz, 0.06, 0.32);
    w.box(lx - 0.04, 0.04, lz, 0.14, 0.07, 0.09, 0.02);
  }
  // Slender curved dog tail at back.
  w.at(0.44, 0.44, 0, () => w.cylinder(0, 0.14, 0, 0.042, 0.32), 0, 0, -0.62);
  // Bright crimson collar & gleaming gold tag.
  w.use('enamel', ROSE, 1);
  w.at(-0.26, 0.46, 0, () => w.cylinder(0, 0, 0, 0.14, 0.075), 0, 0, 0.35);
  w.use('brass', GOLD, 2);
  w.lump(-0.37, 0.39, 0.1, 0.065, 1, 6, 0);
  // Distinct dog head, elongated muzzle, black nose & two long dark-brown floppy hound ears.
  w.use('fur', HOUND_COAT, 4);
  w.lump(-0.34, 0.62, 0, 0.17, 3, 9, 0.03);
  w.box(-0.54, 0.56, 0, 0.24, 0.12, 0.13, 0.03);
  w.use('matte', NIGHT, 0);
  w.lump(-0.66, 0.59, 0, 0.052, 1, 6, 0);
  w.use('fur', WOOD, 3);
  for (const s of BOTH) w.at(-0.29, 0.54, s * 0.17, () => w.box(0, 0, 0, 0.13, 0.28, 0.06, 0.02), 0, 0, 0.15);
}

/** Snow-white dove perched against the dark slate spire; its head lifts 0.25 in 0.6 s on `told`. */
function doveBodyModel(w: Pen) {
  w.use('ceramic', DOVE_WHITE, 1);
  w.scaled(0.95, 0.82, 1.44, () => w.lump(0, 0.2, 0, 0.22, 2, 10, 0.03));
  w.at(0, 0.24, -0.28, () => w.box(0, 0, 0, 0.22, 0.06, 0.28, 0.02), 0, -0.32);
}

function doveHeadModel(w: Pen) {
  w.use('ceramic', DOVE_WHITE, 2);
  w.lump(0, 0, 0, 0.15, 3, 9, 0.02);
  w.use('enamel', GOLD, 1);
  w.at(0, -0.01, 0.17, () => w.cone(0, 0, 0, 0.052, 0.16), 0, Math.PI / 2);
  eyes(w, 0.085, 0.035, 0.09, 0.034, NIGHT, NIGHT);
}

/** Tiny golden-glinting sleeping fly resting above the cook until awakened on `told`. */
function flyModel(w: Pen) {
  w.use('matte', GOLD, 0, 1.0);
  w.lump(0, 0, 0, 0.072, 1, 6, 0);
}

// ---------------------------------------------------------------------------------------------------------------- playfield structures & toys

/** Carved stone castle turret stair ramp along the climbing part of `tower` (`path.slice(0, 6)`), joining the open wire return. */
function towerStairRamp(w: Pen, points: readonly Vec3[]) {
  const from = points[0];
  const widthAt = ([x, y, z]: Vec3) => lerp(1.72, 1.1, clamp(Math.hypot(x - from[0], y - from[1], z - from[2]) / 1.2));
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const flat = Math.hypot(dx, dz);
    const wide = widthAt(p);
    w.use('stone', i % 2 ? STONE_LIGHT : STONE, i + 1);
    w.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, () => {
      w.box(0, -0.044, 0, wide, 0.08, Math.hypot(flat, dy) * 1.04, 0);
    }, Math.atan2(dx, dz), -Math.atan2(dy, flat));
  }
  // Stone parapet landing at crest [0, 1.7, 1].
  w.use('stone', STONE_LIGHT, 4);
  w.box(0, 1.64, 1.0, 1.12, 0.09, 0.68, 0);
  for (const side of BOTH) {
    const edge = points.map((place, i): Vec3 => {
      const [nx, nz] = sideAt(points, i);
      const out = side * (widthAt(place) / 2 - 0.04);
      return [place[0] + nx * out, place[1] + 0.1, place[2] + nz * out];
    });
    w.use('stone', STONE_DARK, 3);
    w.tube(w.thin(edge), 0.064, 6);
  }
}

/** Narrow upright stone-and-gold posts marking both lane crossings (`west` and `east`) on the walls. */
function laneUprights(w: Pen) {
  const posts: readonly Place[] = [[-5.0, 6.4], [-4.0, 6.4], [3.2, 6.2], [4.2, 6.2]];
  for (const [x, z] of posts) {
    w.use('stone', STONE_DARK, 2);
    w.cylinder(x, 0.56, z, 0.07, 0.44);
    w.use('matte', GOLD, 0, 0.9);
    w.lump(x, 0.82, z, 0.08, 1, 7, 0);
  }
}

/**
 * Full-segment one-way rose hedge gate base spanning the entire segment with sturdy end posts, bright gold uphill lip, and ONE large bold
 * glowing gold uphill arrow standing proud at ball height so both upright phone and wide views read the allowed shot direction at once.
 */
function roseGateFrame(w: Pen, len: number) {
  const half = len / 2;
  // Continuous briar hedge sill spanning the entire gate segment.
  w.use('leaf', BRIAR, 2);
  w.box(0, 0.15, 0, len, 0.28, 0.18, 0.03);
  // Bright gold uphill entry lip along the near (+z) face.
  w.use('matte', GOLD, 0, 1.05);
  w.box(0, 0.2, 0.105, len * 0.88, 0.09, 0.03, 0);
  // Sturdy wooden end posts with gold finial balls at both ends of the segment.
  for (const s of BOTH) {
    w.use('wood', WOOD, 3);
    w.cylinder(s * (half - 0.05), 0.34, 0, 0.078, 0.66);
    w.use('matte', GOLD, 0, 1.15);
    w.lump(s * (half - 0.05), 0.7, 0, 0.095, 1, 7, 0);
  }
  // ONE LARGE glowing gold arrow pointing cleanly uphill (-z) right above the centre of the gate, backed by dark iron for instant phone clarity!
  w.at(0, 0.5, 0.02, () => {
    w.use('matte', NIGHT, 0);
    w.mesh(plate([[0, 0.52], [0.46, 0.02], [0.2, 0.02], [0.2, -0.34], [-0.2, -0.34], [-0.2, 0.02], [-0.46, 0.02]], 0.1, 0));
    w.use('matte', GOLD, 0, 1.6);
    w.at(0, 0, 0.065, () =>
      w.mesh(plate([[0, 0.42], [0.35, 0.07], [0.13, 0.07], [0.13, -0.25], [-0.13, -0.25], [-0.13, 0.07], [-0.35, 0.07]], 0.055, 0)));
  }, 0, -0.96);
}

/** Lush rose clusters flanking the central gold arrow across the full gate segment, hinged to tip back 50° (`-0.873 rad`) on crossing. */
function roseGatePetals(w: Pen, len: number) {
  const half = len / 2;
  for (const u of [-0.82, -0.5, 0.5, 0.82]) {
    const x = u * (half - 0.06);
    w.use('leaf', LEAF, 1);
    w.box(x, 0.06, 0, 0.26, 0.08, 0.18, 0.02);
    w.use('satin', ROSE, 2);
    w.lump(x, 0.16, 0, 0.15, 3, 8, 0.05);
    w.use('satin', ROSE_LIGHT, 3);
    w.lump(x, 0.22, 0.02, 0.1, 4, 7, 0.04);
    w.use('matte', GOLD, 0, 0.75);
    w.lump(x, 0.27, 0.03, 0.045, 1, 6, 0);
  }
}

/** Flat inlaid floor spindle disc (`y <= 0.06` so balls roll over cleanly): dark slate ring, tapered wooden spindle, cream flax thread. */
function spindleSpotModel(w: Pen) {
  w.use('stone', STONE_LIGHT, 1);
  w.lathe(0, 0.006, 0, [[0.62, 0], [0.64, 0.02], [0.64, 0.045], [0.54, 0.045]], 18);
  w.use('matte', FLOOR_DARK, 0);
  w.cylinder(0, 0.015, 0, 0.54, 0.025);
  // Tapered wooden spindle & cream wound yarn lying flat at y = 0.038.
  w.at(0, 0.038, 0, () => {
    w.use('wood', WOOD, 2);
    w.bar([-0.42, 0], [0.42, 0], -0.015, 0.03, 0.045);
    w.use('ceramic', CREAM, 1);
    w.scaled(1.5, 0.32, 0.95, () => w.lump(0, 0.006, 0, 0.15, 2, 10, 0.03));
    w.use('brass', GOLD, 1);
    w.cylinder(0.24, 0.005, 0, 0.075, 0.025);
  }, 0.55);
}

/** Flat inlaid sleeping-court floor spot (`y <= 0.06`): hoof (`horse`), collar (`hound`), or feather (`dove`). */
function courtSpotModel(w: Pen, kind: 'horse' | 'hound' | 'dove') {
  w.use('brass', GOLD, 2);
  w.lathe(0, 0.006, 0, [[0.6, 0], [0.64, 0.02], [0.64, 0.045], [0.53, 0.045]], 18);
  w.use('matte', FLOOR_DARK, 0);
  w.cylinder(0, 0.015, 0, 0.53, 0.025);
  const p = new Painter(w.cut);
  if (kind === 'horse') {
    // Hoof / horseshoe U-outline in warm gold.
    p.path([[-0.22, 0.24], [-0.28, 0.02], [-0.22, -0.2], [0, -0.3], [0.22, -0.2], [0.28, 0.02], [0.22, 0.24]], 0.11, GOLD);
  } else if (kind === 'hound') {
    // Rose-leather collar ring & gleaming gold tag.
    p.circle(0, -0.04, 0.28, ROSE_LIGHT, 14);
    p.circle(0, -0.04, 0.17, FLOOR_DARK, 14);
    p.circle(0, 0.25, 0.1, GOLD, 10);
  } else {
    // Curved snow-white dove feather / wing outline.
    p.path([[-0.26, 0.24], [-0.08, 0.04], [0.1, -0.14], [0.26, -0.26]], 0.08, GOLD);
    p.fill([[-0.22, 0.12], [-0.14, -0.18], [0.26, -0.24], [0.16, 0.14], [-0.04, 0.22]], DOVE_WHITE);
  }
  w.at(0, 0.036, 0, () => p.draw(w, 'satin', 0.002));
}

/** Sculpted castle rose-bush stone urn bumper (`r = 0.56`): limestone plinth, dark briar leaves, blooming crimson rose crown & gold rim. */
function roseUrnBumper(w: Pen) {
  w.use('brass', GOLD, 2);
  w.lathe(0, 0, 0, [[0.54, 0], [0.56, 0.09], [0.51, 0.15]], 16);
  w.use('stone', STONE_LIGHT, 3);
  w.lathe(0, 0.11, 0, [[0.46, 0], [0.4, 0.18], [0.52, 0.44], [0.48, 0.54], [0, 0.54]], 16);
  w.use('leaf', BRIAR, 2);
  w.lathe(0, 0.5, 0, [[0.48, 0], [0.52, 0.1], [0.4, 0.22], [0, 0.26]], 14);
  w.use('satin', ROSE, 4);
  w.lump(0, 0.72, 0, 0.32, 3, 12, 0.08);
  w.use('satin', ROSE_LIGHT, 5);
  w.lump(0, 0.84, 0, 0.18, 5, 10, 0.06);
  w.use('matte', GOLD, 0, 0.75);
  w.lathe(0, 0.53, 0, [[0.49, 0], [0.52, 0.04], [0.49, 0.06]], 16);
}

/** Ornate dark wrought-iron tower key hanging on a stone bracket behind the left `key` target. */
function towerKeyProp(w: Pen) {
  w.use('stone', STONE_DARK, 1);
  w.cylinder(0, 0.22, 0, 0.24, 0.44);
  w.use('steel', IRON, 2);
  // Trefoil bow + shaft + notched bit.
  w.lathe(0, 0.82, 0, [[0.24, -0.05], [0.24, 0.05], [0.14, 0.05], [0.14, -0.05]], 12);
  w.cylinder(0, 0.62, 0, 0.065, 0.68);
  w.box(0.14, 0.44, 0, 0.22, 0.1, 0.05, 0.01);
  w.box(0.12, 0.3, 0, 0.16, 0.08, 0.05, 0.01);
  w.use('brass', GOLD, 1);
  w.lump(0, 0.98, 0, 0.085, 2, 7, 0);
}

/** Turned-wood spinning wheel stand behind the right `wheel` kickback (gentle wooden wheel prop, zero sharp/harm imagery). */
function wheelStandModel(w: Pen) {
  w.use('wood', WOOD, 2);
  w.box(0, 0.14, 0, 0.48, 0.28, 0.54, 0.03);
  w.cylinder(0, 0.46, 0, 0.06, 0.54);
}

function wheelRimModel(w: Pen) {
  w.use('wood', WOOD, 3);
  // Six wooden spokes inside a turned rim.
  for (let i = 0; i < 6; i++) w.at(0, 0, 0, () => w.box(0, 0, 0, 0.045, 0.68, 0.045, 0.01), 0, 0, (i * Math.PI) / 6);
  w.use('brass', GOLD, 2);
  w.at(0, 0, 0, () => w.lathe(0, 0, 0, [[0.36, -0.04], [0.36, 0.04], [0.3, 0.04], [0.3, -0.04]], 16), 0, Math.PI / 2);
  w.lump(0, 0, 0, 0.08, 1, 7, 0);
}

/** Bold downward-pointing golden wanted-target beacon over the active goal so every step reads at once in portrait and wide views. */
function goalBeacon(w: Pen) {
  w.use('matte', NIGHT, 0);
  w.mesh(plate([[0, 0], [0.74, 0.7], [0.32, 0.7], [0.32, 1.22], [-0.32, 1.22], [-0.32, 0.7], [-0.74, 0.7]], 0.12, 0));
  w.use('matte', GOLD, 0, 1.55);
  w.at(0, 0, 0.08, () =>
    w.mesh(plate([[0, 0.12], [0.56, 0.66], [0.2, 0.66], [0.2, 1.1], [-0.2, 1.1], [-0.2, 0.66], [-0.56, 0.66]], 0.06, 0)));
}

/** Golden morning dust & briar fireflies behind the arch (`z < -1.4`, boosted in evening). */
function briarSparks(w: Pen, glow: number) {
  w.use('matte', GOLD, 0, glow);
  const count = w.few(14, 7);
  for (let i = 0; i < count; i++) {
    const x = -5.6 + ((i * 29) % 37) * 0.31;
    const y = 0.72 + ((i * 17) % 19) * 0.15;
    const z = -1.55 - (i % 4) * 0.8;
    w.lump(x, y, z, 0.064, i, 6, 0);
  }
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const WARM_HALO: [number, number, number, number] = [1, 0.82, 0.54, 0];
const ROSE_HALO: [number, number, number, number] = [0.95, 0.52, 0.62, 0];
const [CASTLE_DAY, CASTLE_NIGHT]: readonly Vec3[] = [[0.72, 0.42, 0.18], [2.2, 1.22, 0.42]];
const COURT_DAY: Vec3 = [0.45, 0.28, 0.14];
const COURT_WAKE: Vec3 = [1.8, 1.12, 0.42];

export function sleepingBeauty(world: World): Scenery {
  const { byId } = world;
  const climb = curve(byId.tower.def.path!.slice(0, 7), 0.3);
  const urns = URN_IDS.map((id, i) => ({ id, x: URN_PLACES[i][0], z: URN_PLACES[i][1] }));

  // Two point lamps: central castle tower/window lamp (boosted in evening at high/medium) + waking courtyard lamp.
  const castleLamp = { at: [0, 1.75, -1.25] as Vec3, color: [...CASTLE_DAY] as [number, number, number], reach: 2.1 };
  const courtLamp = { at: [-1.45, 0.95, 8.2] as Vec3, color: [...COURT_DAY] as [number, number, number], reach: 1.4 };

  let paneGlow = 0.95;
  let awakePanes = false;
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones)]))));
  const show = models({
    grounds: castleGrounds,
    castle: castleKeep,
    panes: (w) => castlePanes(w, paneGlow, awakePanes),
    sparks: (w) => briarSparks(w, paneGlow),
    shutter: shutterLeafModel,
    rose: roseBlossomModel,
    horseHead: horseHeadModel,
    cook: cookModel,
    hound: houndModel,
    doveHead: doveHeadModel,
    fly: flyModel,
    gateFrame: (w) => roseGateFrame(w, THORN_L_LEN),
    gatePetals: (w) => roseGatePetals(w, THORN_L_LEN),
    spindle: spindleSpotModel,
    horseSpot: (w) => courtSpotModel(w, 'horse'),
    houndSpot: (w) => courtSpotModel(w, 'hound'),
    doveSpot: (w) => courtSpotModel(w, 'dove'),
    urn: roseUrnBumper,
    keyProp: towerKeyProp,
    wheelRim: wheelRimModel,
    beacon: goalBeacon,
    mark: (w) => { w.use('matte', GOLD, 0, 1.35); w.cylinder(0, 0.02, 0, 0.17, 0.03); },
  });

  return {
    mood: MOODS[0],
    floorRGB: [5, 8, 9],
    moodAt(view, cut) {
      if (view.dark) return EVENING;
      const now = hour(view);
      return MOODS[cut ? STEPS * Math.round(now) : Math.round(STEPS * now)];
    },
    lamps: [castleLamp, courtLamp],
    trail: GOLD,
    colors,
    parts: Object.keys(world.table.parts).concat('key', 'wheel'),
    floor: castleFloor,
    still(w, room = true) {
      // Rose-and-gold inlaid castle battlements along the stone frame top.
      const trim = new Painter(w.cut);
      const count = [12, 8, 5][w.cut];
      for (const s of BOTH) for (let i = 0; i < count; i++) {
        const z = 6 + (i * 14.4) / (count - 1);
        trim.fill([[s * 5.08, z - 0.08], [s * 5.54, z - 0.08], [s * 5.54, z + 0.08], [s * 5.08, z + 0.08]], ROSE);
      }
      w.at(0, 0.862, 0, () => trim.draw(w, 'satin', 0.001));

      plainWalls(w, world, { colors });
      if (room) parkGround(w);
      else castleKeep(w);
      laneUprights(w);
      // Left (`key`) and right (`wheel`) side strike plates + static spinning-wheel stand.
      w.use('stone', STONE_LIGHT, 2);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
      w.at(WHEEL[0], 0.08, WHEEL[1], () => w.scaled(0.9, 0.9, 0.9, () => wheelStandModel(w)), -0.72);
      // Stone turret stair climb + gleaming golden wire return rail back to the left flipper (ending at LIP = 0.88).
      towerStairRamp(w, climb);
      // From an earlier point than it shows, so that its curve is the one that the ball follows.
      wireRail(w, byId.tower.def.path!.slice(4), GOLD, [0.546, 0.765, 0.922], { x: -5, height: 0.85 }, undefined, 15);
    },
    around(w) {
      // Wide-view woodland trees strictly behind the cabinet arch line (z <= -1.2), never oversized cones beside the flippers.
      const outer: readonly [number, number, number, number, Color][] = [
        [-9.2, -1.4, 3.8, 1.15, BRIAR], [9.4, -1.5, 3.7, 1.12, BRIAR],
        [-11.8, -3.6, 4.4, 1.32, DARK_CYPRESS], [12.0, -3.5, 4.3, 1.3, DARK_CYPRESS],
        [-14.6, -6.2, 4.8, 1.45, BRIAR], [14.8, -6.0, 4.7, 1.42, BRIAR],
      ];
      outer.forEach(([x, z, tall, wide, tone], i) => parkTree(w, x, -0.55, z, tall, wide, tone, i + 20));
    },
    far: {
      state(view) {
        return (view.dark ? 8 : Math.round(hour(view))) + (view.step >= 1 ? 16 : 0) + (view.told >= 0 ? 32 : 0);
      },
      draw(r, view) {
        const now = hour(view);
        awakePanes = view.told >= 0;
        paneGlow = view.dark ? 2.15 : awakePanes ? 2.0 : view.step >= 1 ? 1.25 : 0.85;
        if (r.level === 'plain') stand(r, skies[view.dark ? 0 : Math.min(4, Math.round(now))], 0, -5, 0);
        r.push();
        show.grounds(r);
        show.castle(r);
        show.panes(r, paneGlow + (awakePanes ? 10 : 0));
        show.sparks(r, paneGlow);
        r.pop();
        stars(r, view.dark ? 0.95 : view.told >= 0 ? 0.08 : 0.55 * (1 - now * 0.2), view.time);
        // Warm halos strictly behind the arch (z <= -1.3) for the castle windows and tower lantern.
        WARM_HALO[3] = view.told >= 0 ? 0.78 : view.dark ? 0.58 : 0.26;
        r.halo(CASTLE_AT[0], 1.75, CASTLE_AT[1] + 1.05, view.told >= 0 ? 2.8 : 1.9, WARM_HALO);
      },
    },
    draw(r, view) {
      const { time } = view;
      const wake = wakeReveal(view);
      const liftDove = doveHeadLift(view);
      const sFade = spindleFade(view);

      // 1. Three large arched castle shutters (both leaves fully shut in sleep via positive-winding π rotation, swinging open 75° on told).
      const swing = 1.31 * wake;
      for (let i = 0; i < SHUTTER_XY.length; i++) {
        const [wx, wy, wz] = SHUTTER_XY[i];
        stand(r, show.shutter, wx - 0.5, wy, wz + 0.08, -swing);
        stand(r, show.shutter, wx + 0.5, wy, wz + 0.08, Math.PI + swing);
      }

      // 2. Briar hedge blooming smoothly rose by rose along the arch edge.
      for (let i = 0; i < HEDGE_ROSES.length; i++) {
        const [rx, ry, rz] = HEDGE_ROSES[i];
        const bloom = hedgeBloom(view, i);
        const size = lerp(0.34, 1.48, bloom);
        stand(r, show.rose, rx, ry, rz, i * 0.7, 0.24, 0, size, bloom > 0.8 ? 0.24 : 0);
      }

      // 3. The sleeping court — large & unmistakable on a phone, clearly asleep until told, then waking vividly!
      // 3a. Horse on left side terrace: bowed neck lifts high & proud on `told`.
      const horseGlow = courtFound(view, 'horse') ? 0.34 : 0;
      const horseNod = wake > 0.5 ? 0.08 * Math.sin(time * 4.2) : 0;
      stand(r, show.horseHead, -4.18, 1.18 + 0.48 * wake, -0.02, 0.34, 0, lerp(-0.76, 0.3, wake) + horseNod, 1.85, horseGlow);
      // 3b. Cook & flies in front of the dark central castle doorway: nodding sideways asleep, snaps upright stirring on `told`.
      const cookGlow = wake > 0 ? 0.34 : view.step >= 2 ? 0.14 : 0;
      const stir = wake > 0.2 ? 0.09 * Math.sin(time * 5.0) * wake : 0;
      stand(r, show.cook, -0.1, 0.12, -1.04, 0.1 + stir, lerp(0.22, -0.05, wake), lerp(0.28, 0, wake), 1.72, cookGlow);
      for (let i = 0; i < FLY_OFFSETS.length; i++) {
        const [fx, fy, fz] = FLY_OFFSETS[i];
        const hover = wake > 0.02 ? wake * (0.42 + 0.14 * Math.sin(time * 7 + i * 1.9)) : 0;
        const drift = wake > 0.02 ? wake * 0.24 * Math.cos(time * 5.2 + i * 2.1) : 0;
        stand(r, show.fly, -0.05 + fx + drift, 1.78 + fy + hover, -1.0 + fz);
      }
      // 3c. Tawny hound on right side terrace: lying low asleep, rises alert on its 4 legs & wags happily on `told`.
      const houndGlow = courtFound(view, 'hound') ? 0.34 : 0;
      const wag = wake > 0.2 ? 0.12 * Math.sin(time * 8.5) * wake : 0;
      stand(r, show.hound, 4.78, 0.14 + 0.22 * wake, -0.12, -0.35 + wag, lerp(0.28, -0.16, wake), 0, 1.85, houndGlow);
      // 3d. Two large snow-white doves silhouetted against the dark slate spire: tucked in sleep, lifting exact 0.25 in 0.6 s on `told`!
      const doveGlow = courtFound(view, 'dove') ? 0.34 : 0;
      for (let i = 0; i < DOVE_PERCHES.length; i++) {
        const [dx, dy, dz, yaw] = DOVE_PERCHES[i];
        stand(r, show.doveHead, dx + Math.sin(yaw) * 0.3, dy + 0.34 + liftDove, dz + Math.cos(yaw) * 0.3, yaw, lerp(0.55, -0.28, wake), 0, 1.9, doveGlow);
      }

      // 4. Floor spindle spot (`spindle`, fades smoothly when step 2 turns it off).
      if (view.on('spindle') || (view.step === 2 && sFade < 1)) {
        const scale = 1 - sFade;
        if (scale > 0.02) stand(r, show.spindle, SPINDLE[0], 0, SPINDLE[1], 0, 0, 0, scale, view.left('spindle') > 0 ? 0.25 : 0);
      }

      // 5. Two one-way rose hedge gates (`thornL`, `thornR`): petals tip back 50° (0.873 rad) for 0.22 s on crossing, lay flat in 0.1 s!
      for (let i = 0; i < GATE_DEFS.length; i++) {
        const g = GATE_DEFS[i];
        const gFold = gateFold(view, g.side);
        if (!view.on(g.id) && !(view.step === 2 && gFold < 0.99)) continue;
        const tip = petalTip(view, g.side);
        const shake = tremble(view.age(g.id));
        const scaleY = 1 - gFold;
        const scaleX = g.len / THORN_L_LEN;
        const foldTilt = 1.55 * gFold;
        r.push();
        r.translate(g.mid[0], -0.04 * gFold, g.mid[1]);
        r.rotateY(g.angle);
        if (foldTilt) r.rotateX(-foldTilt);
        r.scale(scaleX, Math.max(0.04, scaleY), 1);
        r.glow(0.32 * tip);
        show.gateFrame(r);
        r.push();
        r.translate(0, 0.24, 0);
        // Tip petals back 50° (-0.873 rad toward -z) on crossing!
        r.rotateX(-0.873 * tip + shake);
        show.gatePetals(r);
        r.pop();
        r.pop();
      }

      // 6. Three sleeping-court floor spots (`horse`, `hound`, `dove`) active during step 2 (`court`).
      for (let i = 0; i < COURT_IDS.length; i++) {
        const id = COURT_IDS[i];
        if (!view.on(id)) continue;
        const [sx, sz] = COURT_PLACES[id];
        const found = courtFound(view, id);
        const model = i === 0 ? show.horseSpot : i === 1 ? show.houndSpot : show.doveSpot;
        stand(r, model, sx, 0, sz, 0, 0, 0, 1, found ? 0.55 : 0.14);
        if (found) {
          WARM_HALO[3] = 0.34;
          r.halo(sx, 0.08, sz, 0.88, WARM_HALO, true);
        } else {
          ROSE_HALO[3] = 0.22;
          r.halo(sx, 0.08, sz, 0.78, ROSE_HALO, true);
        }
      }

      // 7. Three rose-urn bumpers (`a`, `b`, `c`) squashing briskly on hit.
      for (let i = 0; i < urns.length; i++) {
        const { id, x, z } = urns[i];
        const age = view.age(id);
        const tall = squash(age);
        r.push();
        r.translate(x, 0, z);
        r.scale(1.5 - tall / 2, tall, 1.5 - tall / 2);
        r.glow(0.32 * left(age, 0.25));
        show.urn(r);
        r.pop();
      }

      // 8. Dark iron tower key behind left `key` target + wooden spinning wheel behind right `wheel` kickback.
      const keyHit = view.age('key');
      stand(r, show.keyProp, KEY[0], 0.08, KEY[1], 0.65, 0, 0.72 * tilt(keyHit), 0.94, 0.4 * left(keyHit, 0.35));
      stand(r, show.wheelRim, WHEEL[0], 0.72, WHEEL[1], -0.72, 0, wheelSpin(view), 0.9);

      // 9. Three sleeping-court progress sockets inside the lower castle crest between the slings.
      for (let i = 0; i < COURT_INDICES.length; i++) {
        if (courtFound(view, COURT_IDS[i])) stand(r, show.mark, COURT_MARKS[i][0], 0.01, COURT_MARKS[i][1]);
      }

      // 10. Bold golden wanted-target beacon over the active goal so every chapter reads at once.
      const cue = wantedCue(view);
      if (cue) {
        const cueBob = time > 0 ? 0.08 * Math.sin(time * 4.5) : 0;
        const { at: [x, bz], lift: by } = CUES[cue];
        const bx = cue === 'key' ? x + 0.45 : x;
        stand(r, show.beacon, bx, by + cueBob, bz, 0, 0, 0, 0.92);
        WARM_HALO[3] = 0.46;
        r.halo(bx, by + 0.42 + cueBob, bz, 1.15, WARM_HALO);
      }

      // Point lamps: castle lamp boosts warmly in evening at high/medium only; court lamp warms as morning rises.
      const nightBoost = view.dark && !cutOf(r.level);
      const pulse = 0.97 + 0.03 * Math.sin(time * 6.2);
      const wakeShare = view.told >= 0 ? 1 : view.dark && !cutOf(r.level) ? 0.45 : 0.25;
      for (let i = 0; i < 3; i++) {
        castleLamp.color[i] = (nightBoost ? CASTLE_NIGHT[i] : CASTLE_DAY[i]) * pulse;
        courtLamp.color[i] = lerp(COURT_DAY[i], COURT_WAKE[i], wakeShare);
      }
    },
    icon(w, step) {
      w.use('enamel', FLOOR, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      if (step === 0) {
        // Key: dark iron tower key with gold highlight.
        p.circle(-0.14, 0, 0.14, IRON_LIGHT, 12);
        p.circle(-0.14, 0, 0.07, FLOOR, 10);
        p.line(-0.02, 0, 0.28, 0, 0.07, IRON_LIGHT);
        p.line(0.16, 0, 0.16, 0.14, 0.06, GOLD);
        p.line(0.25, 0, 0.25, 0.12, 0.06, GOLD);
      } else if (step === 1) {
        // Rose: blooming crimson rose with dark leaves & gold center.
        p.circle(0, 0, 0.24, LEAF, 12);
        p.rise(1);
        p.circle(0, 0, 0.19, ROSE, 12);
        p.circle(0, 0, 0.12, ROSE_LIGHT, 10);
        p.circle(0, 0, 0.06, GOLD, 8);
      } else if (step === 2) {
        // Dove: snow-white dove silhouette & golden beak.
        p.fill([[-0.24, 0.14], [-0.04, -0.18], [0.22, -0.02], [0.06, 0.22]], DOVE_WHITE);
        p.rise(1);
        p.circle(0.16, -0.12, 0.09, DOVE_WHITE, 10);
        p.circle(0.27, -0.12, 0.05, GOLD, 8);
      } else {
        // Turret: pointed castle tower & black slit.
        p.fill([[-0.16, 0.26], [0.16, 0.26], [0.16, -0.04], [-0.16, -0.04]], CREAM);
        p.fill([[-0.22, -0.04], [0.22, -0.04], [0, -0.32]], ROOF_SLATE);
        p.rise(1);
        p.fill([[-0.04, 0.16], [0.04, 0.16], [0.04, 0.02], [-0.04, 0.02]], NIGHT);
      }
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled(view) {
      const folded = gateFold(view) > 0.99 ? 1 : 0;
      const awake = wakeReveal(view) > 0.99 ? 1 : 0;
      return (+view.on('thornL')) + 2 * (+view.on('thornR')) + 4 * (+view.on('spindle')) + 8 * (+view.on('horse'))
        + 16 * folded + 32 * awake + 64 * view.step;
    },
  };
}
