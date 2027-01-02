/**
 * The Jungle Book: the end of the day after the rain, with wet leaves, golden mist, mossy ruins and a living python ramp. Kaa turns his head after
 * each ride toward the next exit (left or right), four monkeys toss the ball across the ruins, the Red Flower lights three ordered torches, and
 * Shere Khan steps back unharmed before leaping over the far wall. From section 10.10 of docs/PINBALL.md, after Kipling (1894): no king of monkeys,
 * friendly Kaa, no songs, no protected film designs.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { plate } from '../../../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import {
  clamp, cutOf, dice, eyes, hex, hourOf, lerp, moodsOf, Painter, palm, type Pen, sideAt, skyOf, stand, TURN, wireRail,
} from '../kit';
import { arch, hour, left, smooth, squash, tilt } from '../motion';
import { type Ball, curve, LANE, type World } from '../physics';
import {
  ACROSS, BEAR, type Hands, hands, KAA_HEAD, KAA_LEFT_CUE, KAA_RIGHT_CUE, kaaAim, kaaExit, kaaRiding, LAIRS, lotusClose, LOTUSES, MONKEYS, POT, pressed, SHOULDER,
  SKIES, TIGER, TIGER_BACK, tigerEmerge, tigerHits, tigerHop, tigerLeap, tigerStepBack, TORCH_PLACES, TORCHES, torchFlare, torchLight, torchLit, wantedCue, WOLF_PLACES,
  wolfCheer, WOLVES,
} from './jungle-book.journey';
import {
  AMBER, BAMBOO, BEAR_FUR, CLAY, CREAM, EMBER, KAA_GOLD, KAA_OLIVE, LEAF, LEAF_BRIGHT, leafShape, LOTUS, lotusMark, MONKEY_FUR,
  MOSS, NIGHT, pawprint, STONE, STRIPE, TEAK, TIGER_FUR, earth,
} from './jungle-book.paint';
import type { Scenery, TableView } from './types';

// ---------------------------------------------------------------------------------------------------------------- light

const STEPS = 24;
const MOODS = moodsOf([
  hourOf(SKIES[0], [0.55, 0.66, -0.52], [2.15, 1.72, 1.05], [0.34, 0.46, 0.36], [0.72, 0.24], [0.78, 0.56, 0.22], 0.96, 0.22),
  hourOf(SKIES[1], [0.52, 0.68, -0.52], [2.25, 1.85, 1.15], [0.36, 0.48, 0.38], [0.68, 0.22], [0.85, 0.64, 0.26], 0.95, 0.2),
  hourOf(SKIES[2], [0.58, 0.6, -0.55], [2.05, 1.48, 0.88], [0.32, 0.38, 0.34], [0.75, 0.26], [0.95, 0.5, 0.2], 0.98, 0.24),
  hourOf(SKIES[3], [0.46, 0.72, -0.52], [1.65, 1.48, 1.25], [0.28, 0.38, 0.36], [0.62, 0.24], [0.72, 0.42, 0.22], 1.02, 0.26),
  hourOf(SKIES[4], [0.52, 0.68, -0.52], [2.35, 2.02, 1.32], [0.4, 0.52, 0.44], [0.66, 0.2], [0.95, 0.76, 0.34], 0.94, 0.18),
], STEPS);

/** Dark theme: post-rain twilight under the canopy, warm fire-pot glow, golden rim on the ball, and fireflies in the ruins. */
const EVENING: Mood = {
  ...hourOf(['081610', '162c1e', '344626'], [0.55, 0.66, -0.52], [0.76, 0.9, 0.96], [0.22, 0.31, 0.32], [0.72, 0.24], [0.55, 0.42, 0.18], 0.8, 0.38),
  rim: { direction: [-0.7, 0.35, -0.5], color: [2.2, 1.08, 0.34] },
};

const moodAt = (view: TableView) => (view.dark ? EVENING : MOODS[Math.round(STEPS * hour(view))]);

const colors = {
  body: 'wood', wood: TEAK, brass: BAMBOO, shoulder: hex('745232'), wall: hex('6c5337'), sling: MOSS, rope: hex('c9b27a'),
  flipper: hex('c85a24'), band: CREAM, apron: hex('664528'), quiet: hex('7f8675'),
} as const;

const BOTH = [-1, 1] as const;
const FERNS = [-4.6, 3.74] as const;
const WOLF_FURS = ['7a8088', '9a8a78', '5f6470'].map(hex);
const FACE = hex('e6c79c');

// ---------------------------------------------------------------------------------------------------------------- ruins, canopy & shoulders

/** A mossy ruined temple arch behind the playfield, with roots draping over the sandstone. */
function ruinArch(w: Pen, x: number, z: number, wide: number, tall: number, seed: number) {
  w.use('stone', '92927c', seed);
  for (const s of BOTH) {
    w.box(x + s * (wide / 2), tall / 2 - 0.2, z, 0.52, tall, 0.62, 0);
    w.box(x + s * (wide / 2), tall - 0.12, z, 0.66, 0.18, 0.74, 0);
  }
  w.box(x, tall + 0.04, z, wide + 0.62, 0.34, 0.68, 0);
  // Hanging vine root over the top lintel.
  w.use('leaf', LEAF, seed + 3);
  w.tube([[x - wide * 0.35, tall + 0.22, z + 0.32], [x - wide * 0.2, tall - 0.18, z + 0.36], [x - wide * 0.16, tall - 0.85, z + 0.32]], 0.055, 5);
}

/** Ruined jungle city behind the arch: sandstone arches, a broken mossy dome, creeping roots and misty canopy silhouettes. */
function ruinsBackdrop(w: Pen) {
  ruinArch(w, -4.4, -2.5, 2.1, 2.6, 1);
  ruinArch(w, 0.2, -2.9, 2.7, 3.2, 2);
  ruinArch(w, 4.5, -2.5, 2.2, 2.7, 3);
  // Broken temple dome crowning the central ruins (kept under y = 4.5 so it frames cleanly).
  w.use('stone', '878772', 5);
  w.lathe(0.2, 3.05, -3.1, [[1.15, 0], [1.22, 0.38], [0.98, 0.82], [0.56, 1.12], [0.22, 1.24]], 14);
  w.use('stone', '6e7460', 6);
  for (const [x, z, wide, tall] of [[-7.6, -4.4, 3.4, 2.9], [-2.5, -5.2, 3.8, 3.6], [2.8, -5.1, 3.8, 3.5], [7.8, -4.5, 3.4, 2.8]] as const) {
    w.box(x, tall / 2 - 0.3, z, wide, tall, 1.4, 0);
  }
  // The broken columns of the four monkeys, round: they stand clear of the frame rim.
  w.use('stone', STONE, 4);
  for (const { x, y, z } of MONKEYS) {
    w.lathe(x, -0.6, z, [[0.36, 0], [0.34, y + 0.38], [0.44, y + 0.44], [0.44, y + 0.6], [0, y + 0.6]], 12);
  }
  // Distant rainforest canopy domes behind the ruins.
  const chance = dice(11);
  for (let i = 0; i < w.few(12, 6); i++) {
    const x = -11 + (i * 22) / Math.max(1, w.few(12, 6) - 1);
    w.use('leaf', i % 2 ? '264d2c' : '345e32', i);
    w.lump(x, chance(1.5, 2.6), -6.8 - (i % 3) * 0.9, chance(1.4, 2.0), i + 2, 8, 0.22);
  }
}

/** Glowing fireflies and temple embers behind the arch (boosted in evening across all quality levels). */
function fireflies(w: Pen, glow: number) {
  w.use('matte', AMBER, 0, glow);
  const count = w.few(18, 10);
  for (let i = 0; i < count; i++) {
    const x = -6.2 + ((i * 29) % 41) * 0.31;
    const y = 0.85 + ((i * 17) % 19) * 0.14;
    const z = -1.6 - (i % 4) * 0.9;
    w.lump(x, y, z, 0.075, i, 6, 0);
  }
}

/** Dark rainforest clearing ground outside the cabinet (`room = true`). */
function jungleGround(w: Pen) {
  const p = new Painter(w.cut);
  p.fill([[-60, -14], [60, -14], [60, 40], [-60, 40]], hex('1d2f1c'));
  p.rise(1);
  for (const s of BOTH) p.fill([[s * 5.6, -2], [s * 14, -2], [s * 14, 24], [s * 5.6, 24]], hex('283d24'));
  p.rise(1);
  const chance = dice(17);
  for (let i = 0; i < 24; i++) {
    leafShape(p, (i % 2 ? 1 : -1) * chance(6.5, 13), chance(0, 22), chance(0.9, 1.5), chance(0.35, 0.6), chance(0, TURN), i % 2 ? MOSS : LEAF);
  }
  w.at(0, -0.58, 0, () => p.draw(w, 'satin', 0.01));
}

/** Tidy fern tuft standing on each shoulder, kept low so balls rolling to the flippers stay fully in view. */
function shoulderFern(w: Pen, x: number, z: number, out: number) {
  w.at(x, 0.44, z, () => {
    w.use('stone', STONE, 2);
    w.lump(0, 0.05, 0, 0.18, 1, 7, 0.12);
    for (let i = 0; i < 6; i++) {
      const a = (i * TURN) / 6 + out * 0.4;
      w.use('leaf', i % 2 ? LEAF : LEAF_BRIGHT, i);
      w.at(0, 0.08, 0, () => w.box(0.22, 0.1, 0, 0.42, 0.035, 0.12, 0), a, 0, 0.36);
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------- fixed playfield structures

/** Kaa's climbing ramp body along WAY_IN: golden-ochre scales with olive diamonds and two raised ridges cradling the ball. */
function kaaRamp(w: Pen, points: readonly Vec3[]) {
  const from = points[0];
  const widthAt = ([x, y, z]: Vec3) => lerp(1.75, 1.1, clamp(Math.hypot(x - from[0], y - from[1], z - from[2]) / 1.2));
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const flat = Math.hypot(dx, dz);
    const wide = widthAt(p);
    w.use('satin', i % 2 ? KAA_GOLD : hex('9e7a2c'), i);
    w.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, () => {
      w.box(0, -0.044, 0, wide, 0.08, Math.hypot(flat, dy) * 0.96, 0);
      if (i % 2 === 0) {
        w.use('satin', KAA_OLIVE, i + 1);
        w.box(0, 0.002, 0, wide * 0.46, 0.014, Math.hypot(flat, dy) * 0.56, 0);
      }
    }, Math.atan2(dx, dz), -Math.atan2(dy, flat));
  }
  // Two scaly side ridges along the back of the python.
  for (const side of BOTH) {
    const edge = points.map((place, i): Vec3 => {
      const [nx, nz] = sideAt(points, i);
      const out = side * (widthAt(place) / 2 - 0.04);
      return [place[0] + nx * out, place[1] + 0.09, place[2] + nz * out];
    });
    w.use('satin', KAA_OLIVE, 2);
    w.tube(w.thin(edge), 0.072, 6);
  }
  // Small bridge bed at the crest connecting WAY_IN into both wire exits.
  w.use('satin', KAA_GOLD, 3);
  w.sheet((u, v) => [lerp(-3, -1.9, u) + v * lerp(-0.34, 0.36, u),
    lerp(1.23, lerp(1.48, 1.55, u), v), lerp(4.01, 2.04, v)], 6, 8);
}

/** Weathered mossy stone wall & low ruin arch framing the monkeys' well (`lairs`) along the ruined-city wall chain. */
function lairsRuins(w: Pen) {
  const posts: readonly Vec3[] = [[1.0, 0.65, 5.0], [2.0, 0.95, 4.1], [3.08, 0.68, 4.9]];
  w.use('stone', STONE, 3);
  for (const [x, h, z] of posts) w.box(x, h / 2, z, 0.22, h, 0.22, 0);
  // High stone arch lintel over the back corner (y > 1.05, completely clear of floor balls).
  w.box(2.0, 1.05, 4.15, 1.35, 0.22, 0.24, 0);
  w.use('leaf', LEAF, 4);
  w.tube([[1.42, 1.12, 4.24], [1.95, 1.0, 4.12], [2.62, 1.1, 4.25]], 0.055, 5);
  // Low Council Rock stone ledge tucked right against the Council Rock wall.
  w.use('stone', '7e8070', 2);
  w.box(-1.74, 0.26, 6.01, 0.54, 0.52, 0.18, 0);
}

// ---------------------------------------------------------------------------------------------------------------- moving props

/** Kaa's friendly python head & curved neck: golden-olive scales, diamond crown, warm amber eyes. Faces +z in local space. */
function kaaHeadModel(w: Pen) {
  w.use('satin', KAA_GOLD, 2);
  // Curved neck rising from the crest platform.
  w.tube([[0, -0.18, -0.25], [0, 0.04, -0.1], [0, 0.18, 0.08]], (t) => 0.24 - 0.04 * t, 10);
  // Broad gentle python snout.
  w.scaled(1.05, 0.68, 1.48, () => w.lump(0, 0.2, 0.34, 0.32, 3, 12, 0.04));
  // Olive diamond crown mark on top of his head.
  w.use('satin', KAA_OLIVE, 1);
  w.at(0, 0.43, 0.28, () => w.box(0, 0, 0, 0.22, 0.04, 0.22, 0), Math.PI / 4);
  w.at(0, 0.34, -0.02, () => w.box(0, 0, 0, 0.18, 0.04, 0.18, 0), Math.PI / 4);
  // Warm friendly amber eyes looking where Kaa will send the next ball.
  eyes(w, 0.19, 0.29, 0.44, 0.085, AMBER, NIGHT);
}

/** Bold downward-pointing amber beacon hovering over the wanted target (large enough on a 26° wide low screen). */
function goalBeacon(w: Pen) {
  w.use('matte', NIGHT, 0);
  w.mesh(plate([[0, 0], [0.84, 0.78], [0.38, 0.78], [0.38, 1.38], [-0.38, 1.38], [-0.38, 0.78], [-0.84, 0.78]], 0.14, 0));
  w.use('matte', AMBER, 0, 1.6);
  w.at(0, 0, 0.09, () =>
    w.mesh(plate([[0, 0.14], [0.64, 0.74], [0.25, 0.74], [0.25, 1.26], [-0.25, 1.26], [-0.25, 0.74], [-0.64, 0.74]], 0.06, 0)));
}

/** One wolf standing on its Council Rock drop plate (0.44 wide, 0.72 high), with pointed ears and amber eyes. */
function wolfModel(w: Pen, fur: Color) {
  w.use('fur', fur, 2);
  w.box(0, 0.22, -0.01, 0.36, 0.42, 0.12, 0.03);
  w.lump(0, 0.54, 0, 0.15, 3, 10, 0.03);
  // Compact snout and two pointed ears tucked neatly over the drop plate.
  w.box(0, 0.52, 0.1, 0.11, 0.09, 0.1, 0.02);
  for (const s of BOTH) w.cone(s * 0.1, 0.7, 0, 0.05, 0.15);
  // Glowing amber eyes that stay faintly visible when the wolf bows down.
  w.use('matte', AMBER, 0, 0.9);
  for (const s of BOTH) w.lump(s * 0.065, 0.57, 0.12, 0.035, 1, 6, 0);
}

/** One wild jungle monkey that sits on its column (1.33 high, no crown or costume), without its arms. */
function monkeyBody(w: Pen) {
  w.use('fur', MONKEY_FUR, 2);
  w.scaled(0.92, 1.12, 0.86, () => w.lump(0, 0.4, 0, 0.4, 2, 12, 0.04));
  w.lump(0, 1.02, 0.04, 0.31, 3, 12, 0);
  for (const s of BOTH) {
    w.lump(s * 0.31, 1.06, 0, 0.11, 4, 8, 0);
    w.tube([[s * 0.2, 0.26, 0.1], [s * 0.36, 0.36, 0.36], [s * 0.27, 0.05, 0.42]], 0.09, 6);
  }
  w.tube([[0, 0.22, -0.3], [0.08, 0.5, -0.66], [0.28, 1, -0.6], [0.14, 1.2, -0.42]], 0.055, 6);
  w.use('fur', FACE, 1);
  w.scaled(1, 0.9, 0.62, () => w.lump(0, 1.06, 0.34, 0.22, 1, 10, 0));
  w.scaled(1, 1.1, 0.6, () => w.lump(0, 0.4, 0.34, 0.26, 2, 10, 0));
  for (const s of BOTH) w.lump(s * 0.27, 0.05, 0.47, 0.1, 5, 7, 0);
  eyes(w, 0.1, 1.06, 0.29, 0.055, CREAM, NIGHT);
}

/** One piece of an arm, along z: one model for the upper arm, and for the forearm that hides the end of the other one and ends in a hand. */
const ARM = 0.62;
function monkeyLimb(w: Pen) {
  w.use('fur', MONKEY_FUR, 3);
  w.tube([[0, 0, 0], [0, 0, 1]], 0.07, 7);
  w.scaled(1, 1, 1 / ARM, () => w.lump(0, 0, 0, 0.085, 2, 8, 0));
  w.use('fur', FACE, 2);
  w.scaled(1, 1, 1 / ARM, () => w.lump(0, 0, ARM, 0.08, 3, 8, 0));
}
/** Puts a piece of an arm between two places. */
function limb(r: Renderer3D, show: (r: Renderer3D) => void, x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  const flat = Math.hypot(dx, dz);
  r.push();
  r.translate(x, y, z);
  r.rotateY(Math.atan2(dx, dz));
  r.rotateX(-Math.atan2(dy, flat));
  r.scale(1, 1, Math.hypot(flat, dy));
  show(r);
  r.pop();
}

/** Green lily pad & golden stamen heart of a lotus bumper (`r = 0.62`). */
function lotusBase(w: Pen) {
  w.use('leaf', '38723a', 2);
  w.lathe(0, 0, 0, [[0.58, 0], [0.62, 0.09], [0.56, 0.16], [0, 0.17]], 16);
  w.use('satin', AMBER, 1);
  w.lump(0, 0.34, 0, 0.2, 2, 10, 0.04);
}

/** Ring of six pink lotus petals that close inward when the bumper is struck. */
function lotusPetals(w: Pen) {
  w.use('ceramic', LOTUS, 3);
  for (let i = 0; i < 6; i++) {
    const a = (i * TURN) / 6;
    w.at(Math.cos(a) * 0.28, 0.26, Math.sin(a) * 0.28, () => w.box(0, 0.18, 0, 0.32, 0.42, 0.1, 0.04), -a + Math.PI / 2, 0.48);
  }
}

/** Terracotta clay fire pot behind the left target, brimming with glowing red-flower embers. */
function firePot(w: Pen) {
  w.use('ceramic', CLAY, 2);
  w.lathe(0, 0, 0, [[0.28, 0], [0.44, 0.22], [0.46, 0.48], [0.34, 0.68], [0.38, 0.78], [0.3, 0.78], [0.28, 0.62]], 14);
  w.use('matte', EMBER, 0, 1.45);
  w.lump(0, 0.74, 0, 0.24, 3, 10, 0.14);
  w.use('matte', AMBER, 0, 1.6);
  w.lump(0.05, 0.84, 0.04, 0.13, 4, 8, 0.1);
}

/** Carved low bamboo-and-clay fire brazier seated directly on each Red Flower spot (y <= 0.105 so balls roll cleanly across it). */
function bambooTorch(w: Pen) {
  w.use('wood', BAMBOO, 2);
  w.lathe(0, 0, 0, [[0.62, 0], [0.64, 0.05], [0.58, 0.105], [0.46, 0.105], [0.42, 0.05], [0.36, 0.04], [0, 0.04]], 14);
  w.use('fur', TEAK, 1);
  w.lathe(0, 0.055, 0, [[0.635, 0], [0.645, 0.032]], 14);
  w.use('ceramic', CLAY, 2);
  w.lathe(0, 0.04, 0, [[0.38, 0], [0.34, 0.045], [0, 0.055]], 10);
}

/** Three dancing cones of flame rising straight out of a lit Red Flower torch spot. */
function torchFlames(w: Pen) {
  w.use('matte', EMBER, 0, 1.6);
  w.cone(0, 0.3, 0, 0.22, 0.6);
  w.use('matte', AMBER, 0, 1.75);
  w.cone(-0.12, 0.23, 0.06, 0.14, 0.46);
  w.cone(0.13, 0.21, -0.05, 0.13, 0.42);
}

/** Baloo the brown bear sitting behind the right kickback plate, pushing the ball back with his paw. */
function balooProp(w: Pen) {
  w.use('fur', BEAR_FUR, 3);
  w.scaled(1.05, 1.08, 0.95, () => w.lump(0, 0.42, 0, 0.42, 2, 12, 0.05));
  w.lump(0, 0.92, 0.06, 0.28, 3, 12, 0.03);
  for (const s of BOTH) w.lump(s * 0.24, 1.14, 0.02, 0.09, 4, 8, 0);
  w.use('fur', hex('9e7e5c'), 1);
  w.scaled(1, 0.8, 0.9, () => w.lump(0, 0.88, 0.28, 0.15, 1, 8, 0));
  w.use('ceramic', NIGHT, 1);
  w.lump(0, 0.91, 0.4, 0.065, 1, 6, 0);
  eyes(w, 0.11, 0.98, 0.26, 0.045, CREAM, NIGHT);
  // Broad paw held forward toward the right kickback plate.
  w.use('fur', BEAR_FUR, 4);
  w.tube([[-0.32, 0.58, 0.08], [-0.3, 0.52, 0.34], [-0.22, 0.48, 0.52]], 0.11, 7);
}

/** Low bamboo-and-leaf fire barrier seated directly on Shere Khan's solid target line `[[-0.4, 8.1], [0.9, 8.45]]`. */
function tigerBarrier(w: Pen) {
  w.use('wood', BAMBOO, 2);
  w.box(0, 0.16, 0, 1.36, 0.32, 0.12, 0.03);
  w.use('matte', EMBER, 0, 1.1);
  for (let i = -2; i <= 2; i++) w.lump(i * 0.26, 0.34, 0, 0.075, i + 3, 6, 0.1);
}

/** Shere Khan crouching low on his paws (1.4 wide), orange fur and dark stripes, growling without teeth and retreating unharmed. */
function tigerModel(w: Pen) {
  // Crouching broad shoulders and back.
  w.use('fur', TIGER_FUR, 2);
  w.scaled(1.45, 0.72, 1.1, () => w.lump(0, 0.44, -0.18, 0.44, 2, 12, 0.05));
  // Large low head facing +z.
  w.scaled(1.12, 0.92, 1.05, () => w.lump(0, 0.58, 0.36, 0.3, 3, 12, 0.03));
  for (const s of BOTH) {
    w.lump(s * 0.24, 0.82, 0.28, 0.095, 4, 8, 0);
    // Low front paws braced forward.
    w.tube([[s * 0.36, 0.32, 0.08], [s * 0.38, 0.14, 0.42], [s * 0.34, 0.1, 0.62]], 0.1, 6);
  }
  // Curved striped tail.
  w.tube([[0, 0.34, -0.62], [0.16, 0.48, -0.92], [0.34, 0.72, -0.98]], 0.06, 5);
  // White cheeks & muzzle (no teeth).
  w.use('fur', CREAM, 1);
  w.scaled(1.2, 0.7, 0.75, () => w.lump(0, 0.5, 0.58, 0.18, 1, 8, 0));
  // Bold dark Bengal stripes across back, shoulders and cheeks.
  w.use('fur', STRIPE, 1);
  for (const z of [-0.46, -0.22, 0.02]) w.box(0, 0.52, z, 1.16, 0.18, 0.09, 0.02);
  for (const s of BOTH) w.box(s * 0.26, 0.58, 0.48, 0.16, 0.06, 0.06, 0);
  w.lump(0, 0.55, 0.7, 0.068, 1, 6, 0);
  // Glowing golden-amber eyes.
  eyes(w, 0.13, 0.66, 0.58, 0.06, AMBER, NIGHT);
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const FIRE_HALO: [number, number, number, number] = [1, 0.54, 0.16, 0];
const AMBER_HALO: [number, number, number, number] = [1, 0.8, 0.3, 0];
const SMOKE_HALO: [number, number, number, number] = [0.76, 0.78, 0.74, 0];
const [POT_DAY, POT_NIGHT]: readonly Vec3[] = [[0.85, 0.42, 0.14], [2.35, 1.12, 0.34]];
const TORCH_LIGHT: Vec3 = [1.4, 0.65, 0.18];
const SHADE: [number, number, number, number] = [0.02, 0.02, 0, 0];

/** What can catch the shadow of the ball in the air, by the distance from the middle line of the arch: the floor, the frame, the clearing. */
const BELOW = [[0.05, 0, 5.02], [0.88, 5.02, 5.6], [-0.56, 5.6, 99]] as const;
/** The shadow of the ball that flies, along the light and on what is really there: smaller and darker as the ball comes down. */
function shade(r: Renderer3D, { x, y, z, r: radius }: Ball, [kx, ky, kz]: Vec3) {
  for (const [ground, near, far] of BELOW) {
    const high = y + radius - ground;
    const [sx, sz] = [x - (kx / ky) * high, z - (kz / ky) * high];
    const out = Math.hypot(sx, Math.min(0, sz - 5));
    if (out < near || out >= far) continue;
    // Near the floor, the view gives the ball the shadow of every ball.
    SHADE[3] = clamp((y - ground) / 0.5) * 1.8 / (0.8 + 0.5 * high);
    return r.halo(sx, ground, sz, 1 + 0.16 * high, SHADE, true);
  }
}

export function jungleBook(world: World): Scenery {
  const { byId } = world;
  const climb = curve(byId.kaaL.def.path!.slice(0, 4), 0.3);
  const wolves = WOLVES.map((id, i) => {
    const [a, b] = byId[id].def.p!;
    return { id, i, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, turn: Math.atan2(a[1] - b[1], b[0] - a[0]) };
  });
  const lotuses = LOTUSES.map((id) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1], scale: (byId[id].def.r ?? 0.62) / 0.62 }));
  const tigerAngle = Math.atan2(8.1 - 8.45, 0.9 - -0.4);
  // Two point lamps: fire pot on the left (boosted in evening at high/medium) + Red Flower torches glow from step 3.
  const potLamp = { at: [-4.2, 0.85, 12.2] as Vec3, color: [...POT_DAY] as [number, number, number], reach: 1.6 };
  const fireLamp = { at: [0.35, 0.95, 9.2] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 1.5 };

  const grip: Hands = { turn: 0, bent: 0, x: 0, y: 0, z: 0, wide: 0 };
  let flyGlow = 0.85;
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones)]))));
  const show = models({
    ruins: ruinsBackdrop,
    fireflies: (w) => fireflies(w, flyGlow),
    kaaHead: kaaHeadModel,
    beacon: goalBeacon,
    wolf0: (w) => wolfModel(w, WOLF_FURS[0]),
    wolf1: (w) => wolfModel(w, WOLF_FURS[1]),
    wolf2: (w) => wolfModel(w, WOLF_FURS[2]),
    monkey: monkeyBody,
    monkeyLimb,
    lotusBase,
    lotusPetals,
    pot: firePot,
    torch: bambooTorch,
    flame: torchFlames,
    baloo: balooProp,
    tigerBarrier,
    tiger: tigerModel,
  });
  const wolfModels = [show.wolf0, show.wolf1, show.wolf2] as const;

  return {
    mood: MOODS[0],
    moodAt,
    lamps: [potLamp, fireLamp],
    trail: hex('ff9a3a'),
    colors,
    parts: Object.keys(world.table.parts).concat('pot', 'bear'),
    open: ['toss'],
    floor: earth,
    shoulders(w) {
      shoulderFern(w, FERNS[0], 14.1, -1);
      shoulderFern(w, FERNS[1], 14.1, 1);
    },
    still(w, room = true) {
      // Bamboo lashing rings inlaid along the top of the carved teak frame.
      const lash = new Painter(w.cut);
      const count = [12, 8, 5][w.cut];
      for (const s of BOTH) for (let i = 0; i < count; i++) {
        const z = 6 + (i * 14.4) / (count - 1);
        lash.fill([[s * 5.08, z - 0.08], [s * 5.54, z - 0.08], [s * 5.54, z + 0.08], [s * 5.08, z + 0.08]], BAMBOO);
      }
      w.at(0, 0.862, 0, () => lash.draw(w, 'satin', 0.001));

      plainWalls(w, world, { colors });
      if (room) jungleGround(w);
      lairsRuins(w);
      // Left and right side target strike plates; clay fire pot and Baloo stand behind them.
      w.use('wood', BAMBOO, 2);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
      // Kaa's climbing python ramp along the four common WAY_IN points + both left & right return wires from the fork.
      kaaRamp(w, climb);
      wireRail(w, byId.kaaL.def.path!.slice(3), BAMBOO, [0.34, 0.62, 0.87], { x: -5, height: 0.85 }, undefined, 8);
      wireRail(w, byId.kaaR.def.path!.slice(3), BAMBOO, [0.58, 0.74, 0.88], { x: LANE, height: 0.55 }, undefined, 8); // where the lane has its wall
    },
    // Five rainforest trunks with creepers and canopy leaves kept strictly outside |x| > 5.6.
    around(w) {
      const chance = dice(23);
      for (const [x, z, turn] of [[-8.8, 4.8, 0.4], [9.2, 5.0, -0.5], [-9.6, 11.2, 0.9], [10.0, 11.8, -0.8], [-11.5, 16.5, 0.2]] as const) {
        palm(w, chance, x, -0.55, z, 2.5, 0.22, turn, 1.05, 7);
      }
      // Creeping vines hanging between the outer trunks (all at |x| >= 7.8).
      w.use('leaf', LEAF, 5);
      for (const s of BOTH) {
        w.tube([[s * 8.6, 1.8, 4.9], [s * 8.9, 1.1, 8.0], [s * 9.3, 1.9, 11.2]], 0.06, 5);
      }
    },
    far: {
      state(view) {
        flyGlow = view.dark ? 1.95 : 0.85;
        return Math.round(STEPS * hour(view)) + (view.dark ? 100 : 0);
      },
      draw(r, view) {
        const now = hour(view);
        flyGlow = view.dark ? 1.95 : 0.85;
        if (r.level === 'plain') stand(r, skies[view.dark ? 0 : Math.min(4, Math.round(now))], 0, -5, 0);
        r.push();
        show.ruins(r);
        show.fireflies(r, flyGlow);
        r.pop();
        // Warm golden firefly halos strictly behind the arch (z < -1) in the evening.
        if (view.dark) {
          AMBER_HALO[3] = 0.48;
          for (const [fx, fy, fz] of [[-4.4, 2.1, -2.1], [0.2, 2.4, -2.5], [4.5, 2.1, -2.1]] as const) r.halo(fx, fy, fz, 1.4, AMBER_HALO);
        }
      },
    },
    draw(r, view) {
      const { time } = view;
      // 1. Kaa's turning head at the crest: aims left (-0.95 rad) or right (+1.05 rad), turning in 600 ms after each ride.
      const exit = kaaExit(view);
      const aim = kaaAim(view);
      const ride = kaaRiding(view);
      const kaaTurn = lerp(-0.95, 1.05, (aim + 1) / 2);
      const kaaGlow = ride ? 0.6 : 0.25 * left(view.age(exit === 'kaaL' ? 'kaaR' : 'kaaL'), 0.6);
      stand(r, show.kaaHead, KAA_HEAD[0], KAA_HEAD[1], KAA_HEAD[2], kaaTurn, 0, 0, 1, kaaGlow);
      // Soft amber glow lying flat along Kaa's currently chosen exit so the direction is unmistakable even before shooting.
      AMBER_HALO[3] = ride ? 0.62 : 0.34;
      if (exit === 'kaaL') r.halo(KAA_LEFT_CUE[0], 1.65, KAA_LEFT_CUE[2], 1.35, AMBER_HALO, true);
      else r.halo(KAA_RIGHT_CUE[0], 1.82, KAA_RIGHT_CUE[2], 1.35, AMBER_HALO, true);

      // 2. Bold wanted-target beacon across all four steps (current wolf, lairs/Kaa live exit, pot/torches, tiger plate), legible on 26° wide low screens.
      const cue = wantedCue(view);
      if (cue) {
        const bob = time > 0 ? 0.08 * Math.sin(time * 4.5) : 0;
        const wi = WOLVES.indexOf(cue as (typeof WOLVES)[number]);
        const [bx, by, bz] = wi >= 0 ? [WOLF_PLACES[wi][0], 1.12, WOLF_PLACES[wi][1]]
          : cue === 'lairs' ? [LAIRS[0], 1.75, LAIRS[1]]
          : cue === 'kaaL' ? [KAA_LEFT_CUE[0], KAA_LEFT_CUE[1] + 0.45, KAA_LEFT_CUE[2]]
          : cue === 'kaaR' ? [KAA_RIGHT_CUE[0], KAA_RIGHT_CUE[1] + 0.45, KAA_RIGHT_CUE[2]]
          : cue === 'pot' ? [POT[0] + 0.45, 1.95, POT[1]]
          : cue === 'tiger' ? [TIGER[0], 1.2, TIGER[1]]
          : (() => {
            const idx = TORCHES.indexOf(cue as (typeof TORCHES)[number]);
            return [TORCH_PLACES[idx][0], 1.15, TORCH_PLACES[idx][1]] as const;
          })();
        const boost = wi >= 0 || cue === 'lairs' || cue === 'kaaL' || cue === 'kaaR' || cue === 'tiger';
        stand(r, show.beacon, bx, by + bob, bz, 0, 0, 0, boost ? 1.0 : 0.72);
        AMBER_HALO[3] = boost ? 0.64 : 0.46;
        r.halo(bx, by + 0.45 + bob, bz, boost ? 2.2 : 1.45, AMBER_HALO);
      }

      // 3. Council Rock wolves: bow and lie flat when struck, half in the ground, eyes staying lit, so low that a ball rolls over them; lift heads when told.
      const cheer = wolfCheer(view);
      for (const { id, i, x, z, turn } of wolves) {
        const up = view.up(id);
        const bow = -1.57 * (1 - up) + 0.32 * cheer;
        stand(r, wolfModels[i], x, 0.02 - 0.05 * (1 - up), z, turn, bow, 0, 1, 0.25 * left(view.age(id), 0.3));
      }

      // 4. Four wild monkeys on their columns: both hands of each one reach the ball, give with its weight and throw it on.
      if (!view.arcade) for (let i = 0; i < MONKEYS.length; i++) {
        const m = MONKEYS[i];
        const { turn, bent, x, y, z, wide } = hands(view, i, grip);
        const tall = 1 - 0.14 * bent;
        r.push();
        r.translate(m.x, m.y, m.z);
        r.rotateY(turn);
        r.scale(1 + 0.05 * bent, tall, 1 + 0.05 * bent);
        show.monkey(r);
        r.pop();
        const [rx, rz] = [Math.cos(turn), -Math.sin(turn)];
        for (const s of BOTH) {
          const [sx, sy, sz] = [m.x + s * ACROSS * rx, m.y + SHOULDER * tall, m.z + s * ACROSS * rz];
          let [dx, dy, dz] = [x + s * wide * rx - sx, y - sy, z + s * wide * rz - sz];
          const far = Math.hypot(dx, dy, dz);
          const reach = Math.min(1, (2 * ARM) / far);
          dx *= reach;
          dy *= reach;
          dz *= reach;
          // The elbow goes down and out, across the arm, as far as the two pieces need.
          const side = (s * (rx * dx + rz * dz) - dy) / (dx * dx + dy * dy + dz * dz);
          const [ox, oy, oz] = [s * rx - side * dx, -1 - side * dy, s * rz - side * dz];
          const fold = Math.sqrt(Math.max(0, ARM * ARM - (far * far * reach * reach) / 4)) / Math.hypot(ox, oy, oz);
          const [ex, ey, ez] = [dx / 2 + fold * ox, dy / 2 + fold * oy, dz / 2 + fold * oz];
          limb(r, show.monkeyLimb, sx, sy, sz, ex, ey, ez);
          limb(r, show.monkeyLimb, sx + ex, sy + ey, sz + ez, dx - ex, dy - ey, dz - ez);
        }
      }
      const thrown = view.riding('toss');
      if (thrown) shade(r, thrown, moodAt(view).key.direction);

      // 5. Three pink lotus bumpers: squash and close petals inward when struck.
      for (const { id, x, z, scale } of lotuses) {
        const age = view.age(id);
        const tall = squash(age);
        const close = lotusClose(age);
        r.push();
        r.translate(x, 0, z);
        r.scale((1.5 - tall / 2) * scale, tall * scale, (1.5 - tall / 2) * scale);
        r.glow(0.32 * left(age, 0.25));
        show.lotusBase(r);
        r.push();
        r.scale(1 - 0.32 * close, 1 + 0.28 * close, 1 - 0.32 * close);
        show.lotusPetals(r);
        r.pop();
        r.pop();
      }

      // 6. Clay fire pot behind the left target: rocks 6° and hops glowing embers on hit.
      const potHit = view.age('pot');
      stand(r, show.pot, POT[0], 0.12, POT[1], 0.65, 0, 0.78 * tilt(potHit), 1, 0.45 * left(potHit, 0.4));
      const jump = left(potHit, 0.55);
      if (jump > 0.02) {
        FIRE_HALO[3] = 0.72 * jump;
        for (let i = 0; i < 3; i++) {
          const u = 1 - jump;
          r.halo(POT[0] + 0.2 * (i - 1) * u, 0.92 + 0.95 * arch(u) + i * 0.12, POT[1] - 0.15 * u, 0.28, FIRE_HALO);
        }
      }

      // 7. Three Red Flower torches: bamboo braziers, flames and unlit smoke all seated right at each Red Flower spot.
      const flare = torchFlare(view);
      let litCount = 0;
      for (let i = 0; i < TORCHES.length; i++) {
        const [tx, tz] = TORCH_PLACES[i];
        stand(r, show.torch, tx, 0, tz);
        const lit = torchLight(view, i);
        if (lit > 0.02) {
          litCount++;
          const dance = time > 0 ? 1 + 0.12 * Math.sin(time * 11 + i * 2.1) : 1;
          const low = pressed(view, i); // a ball rolls over it
          const size = lit * (1 + 0.45 * flare) * dance * (1 - 0.95 * low);
          stand(r, show.flame, tx, 0.08, tz, time * 1.2 + i, 0, 0, size);
          FIRE_HALO[3] = (0.5 + 0.3 * flare) * lit * (1 - 0.6 * low);
          r.halo(tx, 0.14, tz, (1.1 + 0.45 * flare) * lit, FIRE_HALO, true);
          r.halo(tx, 0.48 - 0.34 * low, tz, (1.15 + 0.45 * flare) * lit, FIRE_HALO);
        } else if (view.step === 2 && view.told < 0) {
          // Unlit torches gently smoke right at their spots during step 3.
          for (let k = 0; k < 2; k++) {
            const u = (time * 0.4 + k * 0.5 + i * 0.3) % 1;
            SMOKE_HALO[3] = 0.38 * Math.sin(Math.PI * u);
            r.halo(tx + 0.1 * Math.sin(time * 3 + i), 0.24 + u * 0.85, tz, 0.25 + 0.22 * u, SMOKE_HALO);
          }
        }
      }

      // 8. Baloo behind the right kickback plate: swings forward to swat the ball back.
      const swat = left(view.age('bear'), 0.4);
      stand(r, show.baloo, BEAR[0] - 0.16 * arch(swat), 0.14, BEAR[1], -0.72, 0.22 * arch(swat), 0, 0.86);

      // 9. Step 4: Shere Khan emerges in 500 ms, steps back while staying close behind his fixed flame-barrier plate, leaps over a ball that rolls where he stands, and over the far wall in 700 ms when told.
      const up = view.up('tiger');
      if (up > 0 || view.told >= 0) {
        if (up > 0) {
          stand(r, show.tigerBarrier, TIGER[0], 0.01 - 0.35 * (1 - up), TIGER[1], tigerAngle, 0, 0, 1, 0.35 * flare);
          if (view.told < 0) {
            FIRE_HALO[3] = (0.42 + 0.3 * flare) * up;
            r.halo(TIGER[0], 0.14, TIGER[1], 1.15 + 0.35 * flare, FIRE_HALO, true);
          }
        }
        const emerge = tigerEmerge(view);
        const back = tigerStepBack(view);
        const leap = tigerLeap(view);
        const growl = left(view.age('tiger'), 0.3) * Math.sin(view.age('tiger') * 34) * 0.09;
        const baseX = TIGER[0] + TIGER_BACK[0] * (0.58 + back);
        const baseZ = TIGER[1] + TIGER_BACK[1] * (0.58 + back);
        const px = lerp(baseX, 0.1, leap);
        const pz = lerp(baseZ, -2.6, leap);
        const hop = tigerHop(view);
        const py = lerp(lerp(-0.55, 0.02, emerge), 0.8, hop) + 3.2 * arch(leap);
        const turn = tigerAngle + Math.PI * smooth(leap * 2.2);
        const visible = leap < 0.99;
        if (visible) {
          stand(r, show.tiger, px, py, pz, turn, -0.35 * arch(leap) - 0.12 * hop, growl, 0.85 + 0.15 * emerge, 0.25 * flare);
        }
      }

      // Point lamps: fire pot boosts in evening at high/medium only; torch fire lamp grows as torches light.
      // Keep steady flicker under FluidRenderer's FAINT (0.12) threshold so the still picture stays cached.
      const nightBoost = view.dark && !cutOf(r.level);
      const pulse = 0.97 + 0.03 * Math.sin(time * 7) + (r.keeps ? 0.05 : 0.25) * left(potHit, 0.35);
      const torchShare = litCount / 3;
      for (let i = 0; i < 3; i++) {
        potLamp.color[i] = (nightBoost ? POT_NIGHT[i] : POT_DAY[i]) * pulse;
        fireLamp.color[i] = TORCH_LIGHT[i] * torchShare * (1 + (r.keeps ? 0.05 : 0.25) * flare);
      }
    },
    icon(w, step) {
      w.use('enamel', MOSS, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      if (step === 0) {
        pawprint(p, 0, 0.04, 0.36, -Math.PI / 2, CREAM);
      } else if (step === 1) {
        p.circle(-0.1, 0.04, 0.24, KAA_GOLD, 14);
        p.rise(1);
        p.circle(-0.1, 0.04, 0.12, MOSS, 10);
        p.circle(0.18, -0.06, 0.11, KAA_OLIVE, 10);
      } else if (step === 2) {
        lotusMark(p, 0, 0.04, 0.28, EMBER);
        p.rise(1);
        p.circle(0, 0.04, 0.12, AMBER, 10);
      } else {
        p.circle(0, 0.04, 0.26, TIGER_FUR, 16);
        p.rise(1);
        p.line(-0.18, -0.06, 0.18, -0.06, 0.06, STRIPE);
        p.line(-0.16, 0.08, 0.16, 0.08, 0.06, STRIPE);
      }
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled(view) {
      const kaa = view.on('kaaL') ? 1 : 0;
      const wolvesMask = WOLVES.reduce((mask, id, i) => mask | (+view.on(id) << i), 0);
      const torchesMask = TORCHES.reduce((mask, _id, i) => mask | (+torchLit(view, i) << i), 0);
      const hits = Math.min(4, tigerHits(view));
      return kaa + 2 * wolvesMask + 16 * torchesMask + 128 * view.step + 512 * hits + (view.told > 0.75 ? 4096 : 0) + (view.riding('toss') ? 8192 : 0);
    },
  };
}
