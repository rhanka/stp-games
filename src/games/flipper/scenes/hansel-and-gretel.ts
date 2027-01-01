/**
 * Hansel and Gretel: deep fir woods by night, a warm gingerbread house with toasted wafer roof leaves that open 70° in 0.35 s, three square
 * sugar-pane windows, an iron cage that lifts 0.85 on the second lock, three woodland nut bumpers, crumbs and songbird on the sides, a white duck
 * carrying each child across the moonlit stream, and Father's cottage lamp glowing at homecoming. After Jacob and Wilhelm Grimm, 1857: no oven,
 * no harm, no film or brand elements.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { plate } from '../../../gl3d/shapes';
import type { Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import {
  clamp, cutOf, eyes, hex, hourOf, lantern, lerp, moodsOf, Painter, type Pen, sideAt, skyOf, stand, stars, wireRail,
} from '../kit';
import { arch, hour, left, squash, tilt, tremble } from '../motion';
import { curve, type World } from '../physics';
import type { Place } from '../tables/types';
import {
  BIRD, birdFlutter, BOLT_ANGLE, BOLT_LEN, BOLT_MID, cageLift, childCrossed, CRUMB, CRUST_ANGLE, CRUST_LEN, CRUST_MID, CUES, duckPose,
  FATHER_AT, GABLE_AT, homeSettle, HOUSE, MARK_INDICES, NUT_PLACES, NUTS, roofOpen, SKIES, STALL, STREAM_MARKS, wantedCue, wayOut,
} from './hansel-and-gretel.journey';
import {
  BARK, BEAK, BERRY, BIRD_WING, CRUST, DUCK_WHITE, FLOOR, forestFloor, GINGER, HONEY, ICING, IRON, IRON_LIGHT,
  MINT, MOON, MOSS, NIGHT, PATH, PINE, PINE_DARK, STREAM, SUGAR, WAFER,
} from './hansel-and-gretel.paint';
import type { Scenery } from './types';

// ---------------------------------------------------------------------------------------------------------------- light

const STEPS = 24;
const MOODS = moodsOf([
  // 0: Forest nightfall — moonlit firs with warm hint from the clearing.
  hourOf(SKIES[0], [-0.46, 0.72, -0.52], [2.05, 1.82, 1.52], [0.28, 0.44, 0.48], [0.81, 0.17], [0.22, 0.32, 0.49], 1.0, 0.24),
  // 1: Gingerbread house — warm toasted cinnamon & honey glow.
  hourOf(SKIES[1], [-0.48, 0.68, -0.55], [2.28, 1.78, 1.22], [0.34, 0.4, 0.38], [0.52, 0.22], [0.42, 0.25, 0.17], 0.98, 0.22),
  // 2: The bolt & cage — cooler midnight tension with golden rim.
  hourOf(SKIES[2], [-0.42, 0.74, -0.52], [1.85, 1.76, 1.66], [0.26, 0.38, 0.46], [0.36, 0.22], [0.76, 0.62, 0.42], 1.02, 0.26),
  // 3: Moonlit stream — crisp silvery blue-teal light on the white duck.
  hourOf(SKIES[3], [0.46, 0.72, -0.52], [2.0, 1.98, 1.86], [0.3, 0.48, 0.56], [0.8, 0.19], [0.24, 0.39, 0.55], 1.0, 0.22),
  // 4: Told — warm homecoming sunrise & Father's cottage lantern.
  hourOf(SKIES[4], [-0.52, 0.66, -0.52], [2.35, 2.02, 1.42], [0.38, 0.48, 0.44], [0.26, 0.18], [1.0, 0.78, 0.38], 0.96, 0.18),
], STEPS);

/** Dark theme: deep pine night, warm sugar-pane & Father's lantern light, golden rim on the steel ball. */
const EVENING: Mood = {
  ...hourOf(['061116', '0e2528', '243430'], [-0.46, 0.72, -0.52], [0.74, 0.88, 0.98], [0.18, 0.28, 0.32], [0.68, 0.22], [0.58, 0.52, 0.3], 0.82, 0.38),
  rim: { direction: [0.65, 0.36, -0.52], color: [2.2, 1.12, 0.36] },
};

const colors = {
  body: 'wood', wood: BARK, brass: hex('d9a74e'), shoulder: hex('5c3a28'), wall: hex('63402c'), sling: MOSS, rope: ICING,
  flipper: GINGER, band: ICING, apron: hex('4e3022'), quiet: hex('698582'), arrowGlow: 0.76,
} as const;

const BOTH = [-1, 1] as const;
const DUSK_WOOD = hex('122522');
const FAR_PINE = hex('182a30');

// ---------------------------------------------------------------------------------------------------------------- firs, gingerbread house & father's cottage

/** One layered storybook pine/fir tree standing at (x, y, z). */
function firTree(w: Pen, x: number, y: number, z: number, tall: number, wide: number, tone: Color, seed: number) {
  w.at(x, y, z, () => {
    w.use('wood', BARK, seed);
    w.cylinder(0, tall * 0.16, 0, wide * 0.18, tall * 0.34);
    w.use('leaf', tone, seed + 1);
    const tiers = w.cut > 1 ? 2 : 3;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      w.cone(0, tall * (0.38 + t * 0.26), 0, wide * (1 - t * 0.34), tall * (0.48 - t * 0.08));
    }
  });
}

/**
 * The central Gingerbread House behind the arch (`4.2` wide, `3.4` high, centered at `GABLE_AT`).
 * Bread walls, toasted-brown timber edges, cream icing trim, arched door, and three square sugar-pane windows.
 * The two wafer roof leaves are separate moving models so they hinge open 70° in 0.35 s! No oven, no chimney.
 */
function gingerbreadBase(w: Pen) {
  const [hx, hz] = GABLE_AT;
  w.at(hx, -0.35, hz, () => {
    // Stone & biscuit foundation slab.
    w.use('stone', hex('54473e'), 2);
    w.box(0, 0.14, 0, 4.34, 0.28, 2.34, 0.04);
    // Warm baked-bread body walls (4.04 wide, 1.82 tall).
    w.use('satin', GINGER, 3);
    w.box(0, 1.15, 0, 4.04, 1.82, 2.04, 0.05);
    // Smooth triangular gingerbread front & back gable pediments (rising cleanly to y = 3.24) + warm interior eaves walls.
    const gable = plate([[-2.02, 0], [2.02, 0], [0, 1.24]], 0.18, 0);
    w.use('satin', hex('a44d33'), 4);
    w.at(0, 2.04, 0.94, () => w.mesh(gable));
    w.at(0, 2.04, -0.94, () => w.mesh(gable));
    // Cozy warm attic floor & dark-toasted rafters seen inside when the two wafer roof leaves swing open 70°.
    w.use('wood', WAFER, 7);
    w.box(0, 2.06, 0, 3.84, 0.12, 1.82, 0);
    w.use('wood', CRUST, 5);
    w.box(0, 3.16, 0, 0.16, 0.16, 1.94, 0.02);
    for (const z of [-0.5, 0, 0.5]) {
      w.at(-0.96, 2.6, z, () => w.box(0, 0, 0, 2.1, 0.1, 0.1, 0), 0, 0, 0.56);
      w.at(0.96, 2.6, z, () => w.box(0, 0, 0, 2.1, 0.1, 0.1, 0), 0, 0, -0.56);
    }
    // Warm toasted-brown corner beams, belt course & door frame.
    w.use('wood', CRUST, 4);
    for (const s of BOTH) {
      w.box(s * 2.02, 1.15, 1.02, 0.18, 1.86, 0.14, 0.02);
      w.box(s * 2.02, 1.15, -1.02, 0.18, 1.86, 0.14, 0.02);
    }
    w.box(0, 2.06, 1.04, 4.18, 0.14, 0.14, 0.02);
    // Piped icing and sugared fruit along the facade.
    w.use('ceramic', ICING, 1);
    const piping = w.few(33, 17);
    w.tube(Array.from({ length: piping }, (_, i) => {
      const u = i / (piping - 1);
      return [3.78 * (u - 0.5), 2.03 - 0.18 * Math.abs(Math.sin(8 * Math.PI * u)), 1.17] as Vec3;
    }), 0.056, 6);
    for (const side of BOTH) {
      for (let i = 0; i < 3; i++) {
        const x = side * (1.66 + i * 0.08);
        const y = 0.66 + i * 0.4;
        w.use('enamel', i % 2 ? MINT : BERRY, i);
        w.lump(x, y, 1.08, 0.16, i, 9, 0);
        w.use('ceramic', ICING, 0);
        w.at(x, y, 1.21, () => w.box(0, 0, 0, 0.17, 0.05, 0.045, 0.015), 0, 0, side * 0.52);
      }
      w.at(side * 2.23, 0.85, 1.17, () => w.scaled(0.83, 0.83, 0.83, () => lantern(w, 0, 0, 0, HONEY, SUGAR)));
    }
    // Cozy baked-crust wooden door in the center.
    w.use('wood', hex('5b2d1c'), 5);
    w.box(0, 0.85, 1.04, 0.72, 1.14, 0.09, 0.03);
    w.use('brass', HONEY, 2);
    w.lump(0.22, 0.84, 1.11, 0.065, 1, 6, 0);
    // Mullion frames for the three square sugar-pane windows (two lower flanking the door, one in the gable).
    w.use('wood', CRUST, 6);
    for (const [wx, wy, s] of [[-1.18, 1.14, 0.64], [1.18, 1.14, 0.64], [0, 2.48, 0.54]] as const) {
      w.box(wx, wy, 1.04, s + 0.12, s + 0.12, 0.08, 0.02);
      w.box(wx, wy, 1.09, s + 0.02, 0.055, 0.05, 0);
      w.box(wx, wy, 1.09, 0.055, s + 0.02, 0.05, 0);
    }
  });
}

/** Three glowing square sugar-pane windows of the gingerbread house + warm golden attic glow when the roof opens. */
function sugarPanes(w: Pen, glow: number) {
  const [hx, hz] = GABLE_AT;
  w.at(hx, -0.35, hz, () => {
    w.use('matte', SUGAR, 0, glow);
    for (const [wx, wy, s] of [[-1.18, 1.14, 0.58], [1.18, 1.14, 0.58], [0, 2.48, 0.48]] as const) {
      w.box(wx, wy, 1.07, s, s, 0.03, 0);
    }
    // Warm golden attic heart seen inside when the two wafer roof leaves swing open.
    w.use('matte', HONEY, 0, glow * 0.85);
    w.box(0, 2.34, 0, 2.4, 0.42, 1.44, 0);
  });
}

/**
 * One hinged wafer-cake roof leaf (side = -1 left leaf, +1 right leaf) pivoted at its outer eave so rotating around Z swings it outward 70°.
 * Layered toasted wafer strips edged in dark toasted brown (`CRUST`) with scalloped cream icing along the lower lip.
 */
function roofLeafModel(w: Pen, side: -1 | 1) {
  const slope = -side * 0.54;
  w.at(0, 0, 0, () => {
    const reach = 2.44;
    const cx = -side * (reach / 2);
    // Main wafer slab edged in toasted brown.
    w.use('wood', CRUST, 2);
    w.box(cx, 0.04, 0, reach + 0.1, 0.13, 2.44, 0.02);
    // Three overlapping toasted wafer layers.
    const layers = [WAFER, hex('d89b52'), WAFER] as const;
    for (let i = 0; i < 3; i++) {
      const lx = -side * (0.42 + i * 0.78);
      w.use('satin', layers[i], i + 1);
      w.box(lx, 0.12 + i * 0.015, 0, 0.72, 0.075, 2.34, 0.02);
      w.use('wood', CRUST, i + 4);
      w.box(lx + side * 0.34, 0.13 + i * 0.015, 0, 0.085, 0.085, 2.36, 0);
    }
    // Cream icing piping along the outer eave and front vergeboard.
    w.use('ceramic', ICING, 2);
    w.box(-side * 0.06, 0.15, 1.2, 0.17, 0.09, 0.13, 0.03);
    w.box(cx, 0.15, 1.2, reach, 0.075, 0.095, 0.02);
    // Golden sugar-drop studs on the front wafer face.
    w.use('enamel', HONEY, 3);
    for (const u of [0.5, 1.24, 1.96]) w.lump(-side * u, 0.17, 1.14, 0.085, 2, 7, 0);
  }, 0, 0, slope);
}

/** Father's woodcutter cottage on the left clearing bank (`FATHER_AT`), with closed timber gables and a prominent hanging storm lantern. */
function fatherCottage(w: Pen) {
  const [fx, fz] = FATHER_AT;
  w.at(fx, -0.35, fz, () => {
    w.use('wood', BARK, 3);
    w.box(0, 0.9, 0, 1.88, 1.56, 1.52, 0.04);
    // Closed triangular wooden gable pediments front and back.
    const tri = plate([[-0.94, 0], [0.94, 0], [0, 0.78]], 0.14, 0);
    w.at(0, 1.66, 0.69, () => w.mesh(tri));
    w.at(0, 1.66, -0.69, () => w.mesh(tri));
    // Steep dark-wood shingle roof.
    w.use('wood', hex('3b2419'), 4);
    for (const s of BOTH) {
      w.at(s * 0.58, 2.02, 0, () => w.box(0, 0, 0, 1.42, 0.14, 1.78, 0.02), 0, 0, -s * 0.64);
    }
    // Door, window frame and wooden doorstep where the two footprints settle on told.
    w.use('wood', CRUST, 2);
    w.box(-0.36, 0.68, 0.77, 0.46, 0.92, 0.06, 0.02);
    w.box(0.36, 0.98, 0.77, 0.58, 0.58, 0.07, 0.02);
    w.use('stone', hex('54473e'), 1);
    w.box(0, 0.14, 1.04, 1.68, 0.22, 0.56, 0.03);
    // Prominent hanging brass lamp post right in front of the cottage (Father's lamp).
    w.use('wood', BARK, 1);
    w.cylinder(1.06, 0.92, 0.82, 0.06, 1.82);
    w.bar([1.06, 0.82], [0.68, 0.82], 1.72, 0.075, 0.075);
    w.at(0.68, 1.02, 0.82, () => w.scaled(1.25, 1.25, 1.25, () => lantern(w, 0, 0, 0, HONEY, SUGAR)));
  }, 0.26);
}

/** Father's lit home window (brightens strongly on `told` and in evening). */
function fatherWindow(w: Pen, glow: number) {
  const [fx, fz] = FATHER_AT;
  w.at(fx, -0.35, fz, () => {
    w.use('matte', SUGAR, 0, glow);
    w.box(0.36, 0.98, 0.8, 0.48, 0.48, 0.03, 0);
  }, 0.26);
}

/** Dark forest of firs by night and the moonlit river bank behind the arch. */
function nightForest(w: Pen) {
  // Moonlit stream basin running cleanly in front of the gingerbread house (`z = -0.82`) where the white duck carries each child across.
  w.use('satin', STREAM, 2);
  w.box(0.35, -0.22, -0.88, 9.0, 0.22, 1.38, 0);
  // Subtle moonlit foam ripples along the stream edge.
  w.use('matte', hex('8cc2cf'), 1, 0.25);
  for (const x of [-2.4, -0.8, 0.9, 2.5]) w.box(x, -0.1, -0.78, 0.65, 0.02, 0.08, 0);
  // Layered evergreen fir silhouettes framing the gingerbread house and Father's cottage.
  const firs: readonly [number, number, number, number, Color][] = [
    [-6.6, -2.5, 3.6, 1.15, PINE], [-5.5, -3.7, 4.1, 1.25, PINE_DARK], [-2.8, -3.6, 3.9, 1.2, PINE],
    [2.7, -3.4, 3.8, 1.18, PINE], [4.4, -2.4, 3.5, 1.12, PINE], [5.8, -3.6, 4.1, 1.25, PINE_DARK],
    [7.2, -2.8, 3.5, 1.15, PINE], [-8.4, -4.5, 4.2, 1.35, PINE_DARK], [8.5, -4.6, 4.0, 1.3, PINE_DARK],
    [-1.2, -5.4, 4.3, 1.35, PINE_DARK], [1.4, -5.2, 4.2, 1.32, PINE_DARK],
  ];
  firs.forEach(([x, z, tall, wide, tone], i) => firTree(w, x, -0.35, z, tall, wide, tone, i + 1));
  // Crowns overlap along the far bank, leaving an irregular silhouette across the ground's back edge.
  for (let i = -16; i <= 16; i++) {
    const x = i * 2.48 + 0.57 * Math.sin(i * 2.4);
    const tall = 3.85 + 1.37 * Math.cos(i * 1.53) + 0.72 * Math.sin(i * 2.8);
    const depth = -12.15 + 0.66 * Math.cos(i * 2);
    firTree(w, x, -0.5, depth, tall, 1.78 + 0.42 * Math.cos(i * 2.25), i % 3 ? FAR_PINE : PINE_DARK, i + 46);
    if (i % 2 === 0) firTree(w, x + 0.85, -0.53, depth + 2, tall * 0.57, 1.15, PINE_DARK, i + 67);
  }
  // A circular silver disc angled towards the seats, with two soft lunar markings.
  w.at(5.45, 4.6, -10.2, () => {
    w.use('matte', MOON, 0, 1.15);
    w.lathe(0, 0, 0, [[0.73, -0.02], [0.73, 0.02], [0, 0.02]], 32);
    w.use('matte', hex('b4c7d4'), 0, 0.85);
    w.cylinder(-0.18, 0.023, -0.14, 0.19, 0.005);
    w.cylinder(0.18, 0.023, 0.24, 0.12, 0.005);
  }, 0, 1.08);
}

/** Woodland night ground outside the cabinet (`room = true`). */
function forestGround(w: Pen) {
  const p = new Painter(w.cut);
  p.fill([[-60, -13], [60, -13], [60, 40], [-60, 40]], DUSK_WOOD);
  w.at(0, -0.58, 0, () => p.draw(w, 'matte', 0.01));
}

// ---------------------------------------------------------------------------------------------------------------- playfield structures & toys

/** Wooden footbridge ramp along the climbing part of `duck` (`path.slice(0, 6)`), leading into the open wire return rail. */
function duckBridge(w: Pen, points: readonly Vec3[]) {
  const from = points[0];
  const widthAt = ([x, y, z]: Vec3) => lerp(1.72, 1.1, clamp(Math.hypot(x - from[0], y - from[1], z - from[2]) / 1.2));
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const flat = Math.hypot(dx, dz);
    const wide = widthAt(p);
    w.use('wood', i % 2 ? PATH : hex('795a3d'), i + 1);
    w.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, () => {
      w.box(0, -0.044, 0, wide, 0.08, Math.hypot(flat, dy) * 1.04, 0);
    }, Math.atan2(dx, dz), -Math.atan2(dy, flat));
  }
  // Wooden landing deck at the crest [0, 1.7, 1] joining cleanly into the brass wire return.
  w.use('wood', PATH, 4);
  w.box(-0.13, 1.64, 1.0, 1.48, 0.09, 0.68, 0);
  for (const side of BOTH) {
    const edge = points.map((place, i): Vec3 => {
      const [nx, nz] = sideAt(points, i);
      const out = side * (widthAt(place) / 2 - 0.04);
      return [place[0] + nx * out, place[1] + 0.1, place[2] + nz * out];
    });
    w.use('wood', BARK, 3);
    w.tube(w.thin(edge), 0.062, 6);
  }
}

/** Narrow upright posts marking both lane crossings (`west` and `east`) seated squarely on the walls (zero intrusion into the ball corridor). */
function laneUprights(w: Pen) {
  const posts: readonly Place[] = [[-5.0, 6.4], [-4.0, 6.4], [3.2, 6.2], [4.2, 6.2]];
  for (const [x, z] of posts) {
    w.use('wood', BARK, 2);
    w.cylinder(x, 0.56, z, 0.07, 0.44);
    w.use('matte', HONEY, 0, 0.9);
    w.lump(x, 0.82, z, 0.08, 1, 7, 0);
  }
}

/** One half of the Lock 1 wafer-crust gate on the playfield (`side = -1` left leaf, `+1` right leaf, pivoted at its outer end). */
function crustGateLeaf(w: Pen, side: -1 | 1) {
  const half = CRUST_LEN / 2;
  const cx = -side * (half / 2);
  w.use('satin', WAFER, 2);
  w.box(cx, 0.34, 0, half - 0.03, 0.64, 0.14, 0.03);
  w.use('wood', CRUST, 3);
  w.box(cx, 0.67, 0, half, 0.1, 0.18, 0.02);
  // Bright horizontal notch along the near face (+z) so the lock reads cleanly even in 26° wide view!
  w.use('matte', HONEY, 0, 0.85);
  w.box(cx, 0.4, 0.085, half * 0.76, 0.14, 0.035, 0);
  w.use('ceramic', ICING, 1);
  w.box(cx, 0.64, 0.09, half * 0.84, 0.06, 0.03, 0);
}

/** Lock 2 iron-barred cage gate on the playfield (`bolt`, lifts 0.85 when unlocked), with a horizontal near-edge notch for wide-screen clarity. */
function boltCageGate(w: Pen) {
  // Top and bottom iron crossbeams.
  w.use('steel', IRON, 2);
  w.box(0, 0.68, 0, BOLT_LEN, 0.1, 0.12, 0.02);
  w.box(0, 0.1, 0, BOLT_LEN, 0.09, 0.12, 0.02);
  // Five vertical iron cage bars.
  for (let i = -2; i <= 2; i++) w.cylinder(i * 0.42, 0.39, 0, 0.048, 0.58);
  // Gleaming brass sliding bolt + bright horizontal notch on the near face (+z).
  w.use('matte', HONEY, 0, 0.9);
  w.box(0, 0.4, 0.085, BOLT_LEN * 0.72, 0.14, 0.05, 0.01);
  w.use('brass', HONEY, 3);
  w.lump(0.55, 0.4, 0.06, 0.09, 2, 7, 0);
}

/** Dark-ringed cup collar around `house` or `stall` (flat `y <= 0.07` so rolling balls never clip it). */
function lockCup(w: Pen, rim: Color) {
  w.use('matte', NIGHT, 0);
  w.cylinder(0, 0.02, 0, 0.64, 0.035);
  w.use('enamel', rim, 1, 0.75);
  w.lathe(0, 0.015, 0, [[0.65, 0], [0.74, 0.02], [0.74, 0.06], [0.64, 0.06]], 18);
}

/** Woodland hazelnut bumper (`r = 0.56`): glossy brown nut shell, textured cap, golden rim ring so it pops on the dark forest floor. */
function nutBumper(w: Pen) {
  w.use('brass', HONEY, 2);
  w.lathe(0, 0, 0, [[0.54, 0], [0.56, 0.1], [0.52, 0.16]], 16);
  w.use('varnish', hex('8c522c'), 3);
  w.lathe(0, 0.12, 0, [[0.5, 0], [0.54, 0.22], [0.46, 0.52], [0.24, 0.68], [0, 0.74]], 16);
  // Textured nut cap & small stem.
  w.use('wood', hex('54301a'), 4);
  w.lathe(0, 0.56, 0, [[0.47, 0], [0.49, 0.12], [0.34, 0.28], [0.06, 0.34], [0, 0.44]], 14);
  w.use('matte', HONEY, 0, 0.7);
  w.lathe(0, 0.54, 0, [[0.47, 0], [0.5, 0.04], [0.47, 0.06]], 16);
}

/** Warm country bread loaf & scattered golden crumbs behind the left `crumb` target. */
function breadLoaf(w: Pen) {
  w.use('wood', BARK, 2);
  w.cylinder(0, 0.16, 0, 0.46, 0.32);
  w.use('satin', WAFER, 3);
  w.scaled(1.22, 0.68, 0.92, () => w.lump(0, 0.52, 0, 0.42, 2, 12, 0.05));
  // Scored cream bread slashes & small golden crumbs.
  w.use('ceramic', ICING, 1);
  for (const x of [-0.16, 0, 0.16]) w.at(x, 0.78, 0.05, () => w.box(0, 0, 0, 0.06, 0.05, 0.36, 0.01), 0.35);
  w.use('matte', HONEY, 0, 0.55);
  for (const [cx, cz] of [[-0.25, 0.36], [0.2, 0.4], [0.38, 0.18]] as const) w.lump(cx, 0.36, cz, 0.065, 1, 6, 0);
}

/** Plump woodland songbird perched behind the right `bird` kickback plate (pecking breadcrumbs). */
function songbirdProp(w: Pen) {
  w.use('wood', BARK, 2);
  w.cylinder(0, 0.24, 0, 0.2, 0.48);
  // Plump cream breast & warm russet wings.
  w.use('fur', ICING, 1);
  w.scaled(0.88, 0.85, 1.15, () => w.lump(0, 0.66, 0, 0.32, 2, 12, 0.04));
  w.use('fur', BIRD_WING, 3);
  for (const s of BOTH) w.scaled(0.55, 0.72, 1.1, () => w.lump(s * 0.24, 0.68, -0.04, 0.24, 3, 10, 0.04));
  w.lump(0, 0.96, 0.14, 0.21, 4, 10, 0.02);
  // Neat tail feathers & bright golden beak.
  w.at(0, 0.64, -0.38, () => w.box(0, 0, 0, 0.24, 0.07, 0.36, 0.02), 0, -0.32);
  w.use('enamel', BEAK, 1);
  w.at(0, 0.94, 0.38, () => w.cone(0, 0, 0, 0.07, 0.22), 0, Math.PI / 2);
  eyes(w, 0.1, 1.0, 0.26, 0.045, ICING, NIGHT);
}

/** Storybook White Duck gliding on the moonlit stream in front of the house: snow-white plumage, arched neck, bold bright-orange bill. */
function whiteDuckModel(w: Pen) {
  // Subtle pale water ripple collar around the floating duck.
  w.use('matte', hex('a9d6df'), 1, 0.25);
  w.cylinder(0, 0.04, 0, 0.66, 0.02);
  // Plump buoyant snow-white body.
  w.use('ceramic', DUCK_WHITE, 2);
  w.scaled(1.16, 0.8, 1.52, () => w.lump(0, 0.36, 0, 0.44, 2, 14, 0.04));
  // Raised folded wings along both sides.
  w.use('satin', hex('e5dfd3'), 3);
  for (const s of BOTH) w.scaled(0.54, 0.7, 1.28, () => w.lump(s * 0.38, 0.48, -0.04, 0.31, 3, 10, 0.03));
  // Up-tilted tail tuft & graceful S-curved neck + head.
  w.use('ceramic', DUCK_WHITE, 1);
  w.at(0, 0.58, -0.58, () => w.cone(0, 0, 0, 0.19, 0.36), 0, -0.78);
  w.tube([[0, 0.46, 0.38], [0, 0.84, 0.56], [0, 1.12, 0.54]], (t) => 0.17 - 0.03 * t, 9);
  w.lump(0, 1.18, 0.56, 0.23, 4, 12, 0.02);
  // Bold, unmistakable warm orange duck bill projecting clearly forward.
  w.use('enamel', BEAK, 2);
  w.scaled(1.05, 0.52, 1.75, () => w.lump(0, 1.13, 0.88, 0.16, 1, 8, 0.02));
  eyes(w, 0.13, 1.23, 0.68, 0.048, NIGHT, NIGHT);
}

/** Bold downward-pointing amber beacon over the active goal so both locks and crossings read at once in portrait and wide views. */
function goalBeacon(w: Pen) {
  w.use('matte', NIGHT, 0);
  w.mesh(plate([[0, 0], [0.76, 0.72], [0.34, 0.72], [0.34, 1.26], [-0.34, 1.26], [-0.34, 0.72], [-0.76, 0.72]], 0.13, 0));
  w.use('matte', HONEY, 0, 1.55);
  w.at(0, 0, 0.085, () =>
    w.mesh(plate([[0, 0.12], [0.58, 0.68], [0.22, 0.68], [0.22, 1.14], [-0.22, 1.14], [-0.22, 0.68], [-0.58, 0.68]], 0.06, 0)));
}

/** Two tiny golden footprints settling side by side on Father's doorstep when `told >= 0`. */
function homeFootprint(w: Pen) {
  w.use('matte', HONEY, 0, 1.25);
  w.cylinder(0, 0.02, 0.06, 0.09, 0.03);
  w.cylinder(0, 0.02, -0.07, 0.07, 0.03);
}

/** Glowing fireflies & woodland sparks behind the arch (`z < -1.4`, boosted in evening). */
function fireflies(w: Pen, glow: number) {
  w.use('matte', HONEY, 0, glow);
  const count = w.few(16, 8);
  for (let i = 0; i < count; i++) {
    const x = -5.8 + ((i * 29) % 37) * 0.32;
    const y = 0.75 + ((i * 17) % 19) * 0.15;
    const z = -1.6 - (i % 4) * 0.85;
    w.lump(x, y, z, 0.068, i, 6, 0);
  }
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const WARM_HALO: [number, number, number, number] = [1, 0.82, 0.44, 0];
const CRUMB_HALO: [number, number, number, number] = [0.98, 0.84, 0.52, 0];
const [HOUSE_DAY, HOUSE_NIGHT]: readonly Vec3[] = [[0.82, 0.46, 0.16], [2.25, 1.18, 0.38]];
const FATHER_LIGHT: Vec3 = [1.85, 1.05, 0.32];

export function hanselAndGretel(world: World): Scenery {
  const { byId } = world;
  const climb = curve(byId.duck.def.path!.slice(0, 6), 0.3);
  const nuts = NUTS.map((id, i) => ({ id, x: NUT_PLACES[i][0], z: NUT_PLACES[i][1] }));
  const duckAt: [number, number, number] = [0, 0, 0];
  const crustOut = wayOut(CRUST_MID, CRUST_ANGLE, CRUST_LEN);
  const boltOut = wayOut(BOLT_MID, BOLT_ANGLE, BOLT_LEN);

  // Two point lamps: gingerbread sugar-pane lamp (boosted in evening at high/medium) + Father's homecoming lantern.
  const houseLamp = { at: [-1.97, 0.9, 8.2] as Vec3, color: [...HOUSE_DAY] as [number, number, number], reach: 1.55 };
  const fatherLamp = { at: [-3.4, 1.45, -1.1] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 2.2 };

  let paneGlow = 1.15;
  let homeGlow = 0.85;
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones)]))));
  const show = models({
    forest: nightForest,
    gingerbread: gingerbreadBase,
    father: fatherCottage,
    panes: (w) => sugarPanes(w, paneGlow),
    fatherWin: (w) => fatherWindow(w, homeGlow),
    fireflies: (w) => fireflies(w, paneGlow),
    roofL: (w) => roofLeafModel(w, -1),
    roofR: (w) => roofLeafModel(w, 1),
    crustL: (w) => crustGateLeaf(w, -1),
    crustR: (w) => crustGateLeaf(w, 1),
    boltGate: boltCageGate,
    houseCup: (w) => lockCup(w, HONEY),
    stallCup: (w) => lockCup(w, IRON_LIGHT),
    nut: nutBumper,
    bread: breadLoaf,
    bird: songbirdProp,
    duck: whiteDuckModel,
    beacon: goalBeacon,
    mark: (w) => { w.use('matte', HONEY, 0, 1.35); w.cylinder(0, 0.02, 0, 0.2, 0.03); },
    stepPrint: homeFootprint,
  });

  return {
    mood: MOODS[0],
    floorRGB: [4, 9, 9],
    moodAt(view, cut) {
      if (view.dark) return EVENING;
      const now = hour(view);
      // The still picture at low quality can blend two complete pictures itself.
      return MOODS[cut ? STEPS * Math.round(now) : Math.round(STEPS * now)];
    },
    lamps: [houseLamp, fatherLamp],
    trail: HONEY,
    colors,
    parts: Object.keys(world.table.parts).concat('crumb', 'bird'),
    floor: forestFloor,
    // Keep classic warm lanterns on both shoulders to echo Father's forest lamp and frame the lower third cleanly.
    still(w, room = true) {
      // Toasted gingerbread & brass inlaid dashes along the wooden frame top.
      const trim = new Painter(w.cut);
      const count = [12, 8, 5][w.cut];
      for (const s of BOTH) for (let i = 0; i < count; i++) {
        const z = 6 + (i * 14.4) / (count - 1);
        trim.fill([[s * 5.08, z - 0.08], [s * 5.54, z - 0.08], [s * 5.54, z + 0.08], [s * 5.08, z + 0.08]], GINGER);
      }
      w.at(0, 0.862, 0, () => trim.draw(w, 'satin', 0.001));

      plainWalls(w, world, { colors });
      if (room) forestGround(w);
      laneUprights(w);
      // Left (`crumb`) and right (`bird`) side strike plates.
      w.use('satin', WAFER, 2);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
      // Wooden footbridge ramp up to the crest + gleaming wire return rail back to the left flipper (stopping at LIP = 0.88).
      // All three support legs sit along the outer left wall (`x <= -4.05`, within 1.2 of `x = -5`) so the floor corridor stays completely clear.
      duckBridge(w, climb);
      wireRail(w, byId.duck.def.path!.slice(4), colors.brass, [0.5, 0.74, 0.91], { x: -5, height: 0.85 }, undefined, 11);
    },
    // Tall night firs standing outside the cabinet on both sides (strictly |x| >= 7.2, never obstructing lanes or wide cameras).
    around(w) {
      const outer: readonly [number, number, number, number, Color][] = [
        [-8.2, 4.4, 3.6, 1.15, PINE], [8.5, 4.8, 3.5, 1.12, PINE],
        [-9.0, 10.6, 3.8, 1.2, PINE_DARK], [9.2, 11.0, 3.7, 1.18, PINE_DARK],
        [-9.8, 16.2, 3.4, 1.1, PINE], [10.0, 16.6, 3.3, 1.08, PINE],
      ];
      outer.forEach(([x, z, tall, wide, tone], i) => firTree(w, x, -0.55, z, tall, wide, tone, i + 20));
    },
    far: {
      state(view) {
        // The baked geometry only changes with the plain sky and the two sets of panes.
        return (view.dark ? 8 : Math.round(hour(view))) + (view.step >= 1 ? 16 : 0) + (view.told >= 0 ? 32 : 0);
      },
      draw(r, view) {
        const now = hour(view);
        paneGlow = view.dark ? 2.1 : view.step >= 1 ? 1.4 : 1.05;
        homeGlow = view.told >= 0 ? 2.2 : view.dark ? 1.85 : 0.8;
        if (r.level === 'plain') stand(r, skies[view.dark ? 0 : Math.min(4, Math.round(now))], 0, -5, 0);
        r.push();
        show.forest(r);
        show.gingerbread(r);
        show.father(r);
        show.panes(r, paneGlow);
        show.fatherWin(r, homeGlow);
        show.fireflies(r, paneGlow);
        r.pop();
        stars(r, view.dark ? 0.95 : 0.55, view.time);
        // Warm halos strictly behind the arch (z < -1.1) for the gingerbread panes and Father's cottage lantern.
        WARM_HALO[3] = view.dark ? 0.58 : 0.3;
        r.halo(GABLE_AT[0], 1.65, GABLE_AT[1] + 0.8, 2.2, WARM_HALO);
        WARM_HALO[3] = view.told >= 0 ? 0.82 : view.dark ? 0.58 : 0.28;
        r.halo(FATHER_AT[0] + 0.72, 1.08, FATHER_AT[1] + 0.65, view.told >= 0 ? 2.5 : 1.45, WARM_HALO);
      },
    },
    draw(r, view) {
      const { time } = view;
      const lift = cageLift(view);

      if (!view.arcade) {
        // 1. Hero gingerbread house wafer roof leaves behind the arch: swing outward 70° (1.22 rad) in 0.35 s when `crust` opens!
        const swing = 1.22 * roofOpen(view);
        stand(r, show.roofL, GABLE_AT[0] - 2.12, 1.72, GABLE_AT[1], 0, 0, swing);
        stand(r, show.roofR, GABLE_AT[0] + 2.12, 1.72, GABLE_AT[1], 0, 0, -swing);

        // 2. White Duck gliding across the moonlit stream in front of the house (`z <= -0.82`, clear of all rails & floor balls).
        duckPose(view, duckAt);
        const bob = time > 0 ? 0.04 * Math.sin(time * 3.1) : 0;
        const crossing = view.step === 3 && view.told < 0;
        const rideGlow = crossing && view.left('duck') > 0 && view.riding('duck') ? 0.45 : crossing ? 0.2 : 0;
        stand(r, show.duck, duckAt[0], 0.04 + bob, duckAt[1], duckAt[2], 0, 0, 0.96, rideGlow);

        // 3. Homecoming footprints settling beside each other under Father's lit window in 0.6 s on `told`.
        const home = homeSettle(view);
        if (home > 0.02) {
          stand(r, show.stepPrint, FATHER_AT[0] - 0.14, 0.04, FATHER_AT[1] + 0.95, 0.26);
          stand(r, show.stepPrint, FATHER_AT[0] + 0.18, lerp(0.55, 0.04, home), FATHER_AT[1] + 0.95, 0.26, 0, 0, 0.5 + 0.5 * home);
        }
      }

      // 4. Lock 1 on the playfield: `crust` wafer-roof gate (two leaves open 70° and fold away when solid disappears) + dark-ringed `house` cup.
      if (view.on('house')) {
        stand(r, show.houseCup, HOUSE[0], 0, HOUSE[1]);
        WARM_HALO[3] = 0.36;
        r.halo(HOUSE[0], 0.09, HOUSE[1], 0.92, WARM_HALO, true);
      }
      if (view.on('crust')) {
        const shake = tremble(view.age('crust'));
        const half = CRUST_LEN / 2;
        const yields = 1.6 * crustOut(view);
        const ca = Math.cos(CRUST_ANGLE);
        const sa = Math.sin(CRUST_ANGLE);
        const glow = 0.35 * left(view.age('crust'), 0.3);
        stand(r, show.crustL, CRUST_MID[0] - ca * half, 0, CRUST_MID[1] + sa * half, CRUST_ANGLE - yields, shake, 0, 1, glow);
        stand(r, show.crustR, CRUST_MID[0] + ca * half, 0, CRUST_MID[1] - sa * half, CRUST_ANGLE + yields, shake, 0, 1, glow);
      }

      // 5. Lock 2 on the playfield: `bolt` iron cage gate (lifts 0.85 and folds away when solid disappears) + dark-ringed `stall` cup.
      if (view.on('stall')) {
        stand(r, show.stallCup, STALL[0], 0, STALL[1]);
        WARM_HALO[3] = 0.34;
        r.halo(STALL[0], 0.09, STALL[1], 0.92, WARM_HALO, true);
      }
      if (view.on('bolt') || (view.step >= 2 && lift < 1)) {
        const shake = tremble(view.age('bolt'));
        stand(r, show.boltGate, BOLT_MID[0], 0.85 * Math.max(lift, boltOut(view)), BOLT_MID[1], BOLT_ANGLE, shake, 0, 1, 0.35 * left(view.age('bolt'), 0.3));
      }

      // 6. Three hazelnut bumpers (`a`, `b`, `c`) squashing briskly on hit.
      for (const { id, x, z } of nuts) {
        const age = view.age(id);
        const tall = squash(age);
        r.push();
        r.translate(x, 0, z);
        r.scale(1.5 - tall / 2, tall, 1.5 - tall / 2);
        r.glow(0.32 * left(age, 0.25));
        show.nut(r);
        r.pop();
      }

      // 7. Country bread loaf behind `crumb` target (rocks and hops golden crumbs on hit) + woodland songbird behind `bird` kickback.
      const crumbHit = view.age('crumb');
      stand(r, show.bread, CRUMB[0], 0.08, CRUMB[1], 0.65, 0, 0.72 * tilt(crumbHit), 0.94, 0.4 * left(crumbHit, 0.35));
      const hop = left(crumbHit, 0.5);
      if (hop > 0.02) {
        CRUMB_HALO[3] = 0.75 * hop;
        for (let i = 0; i < 3; i++) {
          const u = 1 - hop;
          r.halo(CRUMB[0] + 0.18 * (i - 1) * u, 0.85 + 0.8 * arch(u) + i * 0.1, CRUMB[1] - 0.12 * u, 0.22, CRUMB_HALO);
        }
      }
      const flap = birdFlutter(view);
      stand(r, show.bird, BIRD[0] - 0.14 * flap, 0.08, BIRD[1], -0.72, 0.26 * flap, 0, 0.88);

      // 8. Two duck-back crossing notches inside the center medallion between the slings (fill one by one during step 4).
      for (const i of MARK_INDICES) {
        if (childCrossed(view, i)) stand(r, show.mark, STREAM_MARKS[i][0], 0.01, STREAM_MARKS[i][1]);
      }

      // 9. Bold amber wanted-target beacon over the active goal so every chapter and both stacked locks read immediately.
      const cue = wantedCue(view);
      if (cue) {
        const cueBob = time > 0 ? 0.08 * Math.sin(time * 4.5) : 0;
        const { at: [x, bz], lift } = CUES[cue];
        const by = lift + (cue === 'west' ? 0.95 : cue === 'crumb' ? 0.36 : 0);
        const bx = cue === 'crumb' ? x + 0.45 : x;
        stand(r, show.beacon, bx, by + cueBob, bz, 0, 0, 0, 0.92);
        WARM_HALO[3] = 0.46;
        r.halo(bx, by + 0.42 + cueBob, bz, 1.15, WARM_HALO);
      }

      // Point lamps: gingerbread lamp boosts in evening at high/medium only; Father's cottage lamp glows brighter on told.
      const nightBoost = view.dark && !cutOf(r.level);
      const pulse = 0.97 + 0.03 * Math.sin(time * 6.5);
      const homeShare = view.told >= 0 ? 1 : view.dark && !cutOf(r.level) ? 0.65 : 0.15;
      for (let i = 0; i < 3; i++) {
        houseLamp.color[i] = (nightBoost ? HOUSE_NIGHT[i] : HOUSE_DAY[i]) * pulse;
        fatherLamp.color[i] = FATHER_LIGHT[i] * homeShare;
      }
    },
    icon(w, step) {
      w.use('enamel', FLOOR, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      if (step === 0) {
        // Crumb: scored golden bread loaf & three crumb dots.
        p.circle(0, 0.04, 0.24, WAFER, 14);
        p.rise(1);
        for (const [cx, cz] of [[-0.22, -0.18], [0.22, -0.16], [0.06, -0.24]] as const) p.circle(cx, cz, 0.06, HONEY, 6);
      } else if (step === 1) {
        // Gable: gingerbread house & square sugar pane.
        p.fill([[-0.24, 0.22], [0.24, 0.22], [0.24, -0.04], [-0.24, -0.04]], GINGER);
        p.fill([[-0.3, -0.02], [0.3, -0.02], [0, -0.3]], WAFER);
        p.rise(1);
        p.fill([[-0.1, 0.14], [0.1, 0.14], [0.1, -0.02], [-0.1, -0.02]], SUGAR);
      } else if (step === 2) {
        // Bolt: cage bars & gleaming gold latch bar.
        for (const x of [-0.18, 0, 0.18]) p.line(x, -0.24, x, 0.24, 0.06, IRON_LIGHT);
        p.rise(1);
        p.line(-0.26, 0, 0.26, 0, 0.1, HONEY);
      } else {
        // Duck: snow-white duck over blue stream.
        p.circle(0, 0.14, 0.22, STREAM, 12);
        p.rise(1);
        p.circle(-0.04, 0.04, 0.18, DUCK_WHITE, 12);
        p.circle(0.14, -0.12, 0.1, DUCK_WHITE, 10);
        p.circle(0.26, -0.12, 0.06, BEAK, 8);
      }
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled(view) {
      const open = roofOpen(view) > 0.99 ? 1 : 0;
      const lifted = cageLift(view) > 0.99 ? 1 : 0;
      return (+view.on('crust')) + 2 * (+view.on('house')) + 4 * (+view.on('bolt')) + 8 * (+view.on('stall'))
        + 16 * open + 32 * lifted + 64 * view.step + (view.told > 0.65 ? 512 : 0);
    },
  };
}
