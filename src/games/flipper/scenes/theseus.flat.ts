/**
 * Theseus and the Minotaur seen from above: the same floor and the same marks as in 3D. Beyond the arch, or beside the table on a wide screen, the three
 * terraces of the maze are seen from the front with the walk of Theseus, the thread, the Minotaur who falls asleep and the ship. Makes nothing in a frame.
 */
import type { Color } from '../../../gl/types';
import type { Brush, FlatTable, FlatTools, FlatView } from '../flat';
import { hex, lerp } from '../kit';
import { hour, left } from '../motion';
import { curve } from '../physics';
import table from '../tables/theseus';
import type { Place, Point } from '../tables/types';
import {
  asleep, atSea, COLUMNS, createTail, CUES, DOLPHIN, HEART, INWARD, laid, leap, OARS, OUTWARD, rest, sailOpen, SKIES, SPOOL, spun, STUB, STUBS,
  THREAD_IN, THREAD_OUT, TIERS, WALK, walked, wanted, wound,
} from './theseus.journey';
import {
  AMBER, CLAY, CREAM, CYPRESS, DEEP, FOAM, GOLD, HIDE, HIDE_LIGHT, HORN, INK, mazeFloor, MUZZLE, OLIVE, RED, RED_DARK, SAND, SEA, SHADE, SKIN, STONE, STONE_DARK, STONE_LIGHT, WOOD,
} from './theseus.paint';

const BOTH = [-1, 1] as const;
const [PLANK, WAY] = ['c98d4e', '96703f'].map(hex);
const box = (x0: number, z0: number, x1: number, z1: number) => [x0, z0, x1, z0, x1, z1, x0, z1];
/** Height on the picture of a place of the maze: what is higher or further away is further up. */
const up = (y: number, z: number) => 0.35 * z - 1.09 * y + 0.03;
const TRAIL = WALK.map(([x, y, z]): Place => [x, up(y, z)]);
const TERRACES = TIERS.map(({ x0, x1 }, i) => {
  const top = [-1.22, -2.17, -3.12][i];
  return { wall: box(x0, top, x1, 1.2), way: box(x0, top, x1, top + 0.5), edge: box(x0 - 0.06, top + 0.5, x1 + 0.06, top + 0.6) };
});
const WALLS = STUBS.map(({ tier, x, z: deep }) => {
  const z = up(TIERS[tier].y, deep);
  return box(x - STUB[0] / 2, z - STUB[2] / 2, x + STUB[0] / 2, z + STUB[2] / 2);
});
const QUAY = box(1.5, -0.95, 3.35, 1.2);
const QUAY_TOP = box(1.5, -0.95, 3.35, -0.55);
const HALL = box(-4.1, -4.9, -0.2, -3.1);
const DARK = box(-3.7, -4.7, -0.6, -3.1);
const LINTEL = box(-4.3, -5.1, 0, -4.84);
const HORNS = [[-0.38, 0, 0, 0, -0.24, -0.16, -0.32, -0.48], [0, 0, 0.38, 0, 0.32, -0.48, 0.24, -0.16]];
const HORN_LEFT = [-0.34, -0.42, -0.5, -0.24, -0.98, -0.42, -1.04, -0.92, -0.82, -0.58];
const HORN_RIGHT = HORN_LEFT.map((v, i) => (i % 2 ? v : -v)).reduceRight<number[]>((out, _, i, all) => (i % 2 ? out : [...out, all[i], all[i + 1]]), []);
const BANDS = Array.from({ length: 13 }, (_, i) => box(-40, -7 + i * 0.5, 40, 1.2));
const WATER = box(-40, -1.5, 40, 1.4);
const TREES = [[-8.2, 5, 1.3], [-11.5, 7.2, 1.6], [-7.6, 10.6, 1.2], [-13.4, 12.5, 1.5], [-9.6, 15.6, 1.7]] as const;
const LAND = box(-40, 1.2, 40, 40);
const WIDE_SEA = box(5.2, 12.1, 40, 40);
const WIDE_SAND = box(5.2, 10.6, 40, 12.2);
const HULL = [-1.5, -0.5, 1.5, -0.5, 1.7, -0.95, 1.86, -0.9, 1.5, 0.05, 1.1, 0.32, -1.1, 0.32, -1.56, 0, -1.9, -0.86, -1.72, -0.96];
const BELT = [-1.48, -0.42, 1.52, -0.42, 1.48, -0.24, -1.5, -0.24];
const SAIL = [-0.95, 0, 0.95, 0, 1.12, 1, -1.12, 1];
const STRIPES = [[-0.68, 0, -0.4, 0, -0.46, 1, -0.8, 1], [-0.14, 0, 0.14, 0, 0.17, 1, -0.17, 1], [0.4, 0, 0.68, 0, 0.8, 1, 0.46, 1]];
const MARK = box(-0.82, -0.2, 0.82, 0.2);
const PLATE = box(-0.76, -0.14, 0.76, 0.14);
const PIP = [0, -0.13, 0.11, 0, 0, 0.13, -0.11, 0];
const ENDS = BOTH.map((s) => (s < 0 ? [-0.76, -0.14, -0.58, 0, -0.76, 0.14] : [0.76, -0.14, 0.76, 0.14, 0.58, 0]));
const BLADE = box(-0.46, -0.15, 0.46, 0.15);
const INSET = box(-0.34, -0.07, 0.34, 0.07);
const ISLAND = HEART.flat();
const ISLAND_TOP = HEART.map(([x, z]) => [-1.1 + (x + 1.1) * 0.74, 5.05 + (z - 5.05) * 0.74]).flat();
const FISH = [-0.44, 0.1, -0.2, -0.18, 0.16, -0.2, 0.46, 0.08, 0.16, 0.08, -0.2, 0.14];
const FIN = [-0.42, 0.08, -0.66, -0.1, -0.64, 0.28];
const sampled = (path: readonly Point[]): Place[] => curve(path, 0.34).map(([x, , z]): Place => [x, z]);
const PATH = table.parts.ship.path as readonly Point[];
const CLIMB = sampled(PATH.slice(0, 7));
const WIRE = sampled(PATH.slice(6).filter(([, y]) => y > 0.86));
const POSTS: readonly Place[] = [[-5, 6.4], [-4, 6.4], [3.2, 6.2], [4.2, 6.2]];

function path(b: Brush, points: readonly Place[], width: number, color: Color) {
  for (let i = 0; i + 1 < points.length; i++) b.line(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], width, color);
}
function piece(b: Brush, [ax, az]: Place, [bx, bz]: Place, share: number) {
  if (share > 0.01) b.line(ax, az, lerp(ax, bx, share), lerp(az, bz, share), 0.13, RED);
}

/** Made once when a round opens. */
export function theseusFlat({ placing, traced }: FlatTools): Partial<FlatTable> {
  const move = placing();
  const tail = createTail();
  const skies = SKIES.map((tones) => tones.map(hex));

  const person = (b: Brush, x: number, z: number, size: number, dress: Color, hair: Color) => {
    b.disc(x, z, 0.17 * size, dress);
    b.disc(x, z - 0.14 * size, 0.12 * size, dress);
    b.disc(x, z - 0.34 * size, 0.15 * size, hair);
    b.disc(x, z - 0.3 * size, 0.11 * size, SKIN);
  };
  const maze = (b: Brush, view: FlatView, x: number, z: number, k: number) => {
    const at = move(b, x, z, k);
    at.poly(HALL, CLAY);
    at.poly(DARK, RED_DARK);
    at.poly(LINTEL, STONE_LIGHT);
    for (const s of BOTH) for (const horn of HORNS) move(b, x + (-2.15 + s * 1.7) * k, z - 5.08 * k, k).poly(horn, HORN);

    // The Minotaur: his head comes down on his shoulder when he sleeps.
    const sleep = asleep(view);
    const [mx, mz] = [x + (-2.15 + 0.12 * sleep) * k, z + (-4.15 + 0.3 * sleep) * k];
    b.disc(x - 2.15 * k, z - 3.25 * k, 0.72 * k, HIDE);
    b.disc(x - 2.15 * k, z - 3.2 * k, 0.46 * k, HIDE_LIGHT);
    const head = move(b, mx, mz, 0.9 * k, 0.9 * k, 0.3 * sleep);
    head.poly(HORN_LEFT, HORN);
    head.poly(HORN_RIGHT, HORN);
    b.disc(mx, mz, 0.5 * k, HIDE);
    b.disc(mx, mz + 0.24 * k, 0.32 * k, MUZZLE);
    for (const s of BOTH) {
      b.disc(mx + 0.12 * s * k, mz + 0.2 * k, 0.05 * k, INK);
      const [ex, ez] = [mx + 0.2 * s * k, mz - 0.14 * k];
      if (sleep > 0.5) b.line(ex - 0.11 * k, ez, ex + 0.11 * k, ez, 0.06 * k, INK);
      else {
        b.disc(ex, ez, 0.12 * k, CREAM);
        b.disc(ex, ez, 0.06 * k, INK);
      }
    }
    move(b, x, z, k).poly(QUAY, STONE);
    move(b, x, z, k).poly(QUAY_TOP, WAY);
    for (let i = TERRACES.length - 1; i >= 0; i--) {
      const tier = move(b, x, z, k);
      tier.poly(TERRACES[i].wall, i % 2 ? STONE : SAND);
      tier.poly(TERRACES[i].way, WAY);
      tier.poly(TERRACES[i].edge, i === 1 ? CLAY : STONE_DARK);
    }
    for (let i = 0; i < WALLS.length; i++) move(b, x, z, k).poly(WALLS[i], STONE_LIGHT);

    const walk = walked(view);
    const far = walk * (TRAIL.length - 1);
    const near = Math.min(TRAIL.length - 2, Math.floor(far));
    for (let i = 0; walk > 0 && i <= near; i++) {
      const [[ax, az], [bx, bz]] = [TRAIL[i], TRAIL[i + 1]];
      const share = Math.min(1, far - i);
      b.line(x + ax * k, z + az * k, x + lerp(ax, bx, share) * k, z + lerp(az, bz, share) * k, 0.1 * k, RED);
    }
    if (view.step === 3 || view.told >= 0) return;
    const [[ax, az], [bx, bz]] = [TRAIL[near], TRAIL[near + 1]];
    person(b, x + lerp(ax, bx, far - near) * k, z + (lerp(az, bz, far - near) - 0.08) * k, 1.15 * k, DEEP, WOOD);
    person(b, x + 3 * k, z - 0.85 * k, 1.15 * k, CREAM, INK);
  };
  const ship = (b: Brush, view: FlatView, x: number, z: number, k: number) => {
    const sea = atSea(view);
    const open = sailOpen(view);
    const [sx, sz] = [x + 0.9 * sea * k, z + (0.05 * Math.sin(view.time * 1.2) - 0.35 * sea) * k];
    b.line(sx, sz - 0.4 * k, sx, sz - 3 * k, 0.12 * k, WOOD);
    const cloth = move(b, sx, sz - 2.8 * k, k, lerp(0.16, 1.7, open) * k);
    cloth.poly(SAIL, CREAM);
    for (let i = 0; i < 3; i++) cloth.poly(STRIPES[i], RED);
    b.line(sx - 1.15 * k, sz - 2.82 * k, sx + 1.15 * k, sz - 2.82 * k, 0.1 * k, WOOD);
    if (view.step === 3 || view.told >= 0) {
      person(b, sx - 0.85 * k, sz - 0.62 * k, k, CREAM, INK);
      person(b, sx + 0.95 * k, sz - 0.62 * k, k, DEEP, WOOD);
    }
    const body = move(b, sx, sz, k);
    body.poly(HULL, DEEP);
    body.poly(BELT, GOLD);
    b.disc(sx + 1.14 * k, sz - 0.08 * k, 0.12 * k, CREAM);
    b.disc(sx + 1.17 * k, sz - 0.08 * k, 0.05 * k, INK);
  };

  return {
    far: hex(SKIES[0][0]), around: hex('b98a52'), floor: SAND, ink: INK, frame: hex('7c4c2e'), trim: GOLD, shoulder: hex('a8764a'), wall: hex('8d5f36'),
    target: RED, drop: SEA, door: RED, bumper: RED, bumperTop: GOLD, sling: DEEP, flipper: hex('1f6f8e'), band: CREAM,
    ramp: [0.72, 0.5, 0.28, 0.36], wire: GOLD, hole: INK, spot: GOLD, trail: GOLD,
    behind(b, view) {
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      const top = b.mix(skies[from][0], skies[from + 1][0], now - from);
      const foot = b.mix(skies[from][2], skies[from + 1][2], now - from);
      for (let i = 0; i < BANDS.length; i++) b.poly(BANDS[i], b.mix(top, foot, i / (BANDS.length - 1)));
      b.poly(WATER, SEA);
      b.poly(LAND, SHADE);
      if (view.wide) {
        b.poly(WIDE_SAND, SAND);
        for (const [x, z, k] of TREES) {
          b.line(x, z, x, z + 1.3 * k, 0.24 * k, WOOD);
          b.disc(x, z - 0.35 * k, 0.75 * k, CYPRESS);
          b.disc(x - 0.55 * k, z, 0.6 * k, OLIVE);
          b.disc(x + 0.55 * k, z + 0.05 * k, 0.6 * k, OLIVE);
        }
        b.poly(WIDE_SEA, SEA);
        for (let i = 0; i < 9; i++) b.line(6 + (i % 3) * 3.4, 15.2 + i * 0.62, 7.2 + (i % 3) * 3.4, 15.2 + i * 0.62, 0.08, FOAM);
        maze(b, view, 12.4, 10.6, 1.15);
        ship(b, view, 12.6, 15.6, 1.25);
        return;
      }
      for (let i = 0; i < 6; i++) b.line(1.8 + i * 0.8, -0.3 - (i % 3) * 0.4, 2.3 + i * 0.8, -0.3 - (i % 3) * 0.4, 0.07, FOAM);
      for (const s of [-6.5, -7]) b.line(s, 0.6, s, -2.4, 0.5, CYPRESS);
      maze(b, view, 0, 0, 1);
      ship(b, view, 4.95, 0.15, 0.82);
    },
    ground: traced(mazeFloor),
    things(b, view) {
      for (const [x, z] of POSTS) {
        b.disc(x, z, 0.13, INK);
        b.disc(x, z, 0.08, RED);
      }
      b.poly(ISLAND, STONE_DARK);
      b.poly(ISLAND_TOP, STONE_LIGHT);
      for (const horn of HORNS) move(b, -1.1, 5.25, 0.9).poly(horn, CLAY);

      for (let i = 0; i < 3; i++) {
        piece(b, THREAD_IN[i], THREAD_IN[i + 1], laid(view, i));
        piece(b, THREAD_OUT[i + 1], THREAD_OUT[i], rest(view, i));
      }
      const count = tail.see(view);
      for (let i = 0; i + 1 < count; i++) b.line(tail.places[i].x, tail.places[i].z, tail.places[i + 1].x, tail.places[i + 1].z, 0.1 * (1 - i / count) + 0.03, RED);
      if (view.told < 0 && (view.step === 1 || view.step === 2)) {
        const way = view.step === 1 ? INWARD : OUTWARD;
        let next = true;
        for (let i = 0; i < 3; i++) {
          const { id, at: [x, z] } = way[i];
          if (view.left(id) > 0) {
            move(b, x, z).poly(MARK, INK);
            move(b, x, z).poly(PLATE, next ? AMBER : STONE_DARK);
            for (const end of ENDS) move(b, x, z).poly(end, INK);
            for (let k = 0; k <= i; k++) move(b, x + (k - i / 2) * 0.3, z).poly(PIP, RED_DARK);
            next = false;
          } else if (view.step === 1) {
            b.disc(x - 0.16, z, 0.15, RED, 0.08);
            b.disc(x + 0.16, z, 0.15, RED, 0.08);
          }
        }
      }
      for (const { id, at: [x, z], turn } of OARS) {
        if (!view.on(id)) continue;
        move(b, x, z, 1, 1, -turn).poly(BLADE, INK);
        move(b, x, z, 0.92, 0.8, -turn).poly(BLADE, SEA);
        move(b, x, z, 1, 1, -turn).poly(INSET, CREAM);
      }
      for (const { id, at: [x, z] } of COLUMNS) {
        const k = 1 + 0.12 * left(view.age(id), 0.18);
        b.disc(x, z, 0.56 * k, INK);
        b.disc(x, z, 0.47 * k, RED);
        b.disc(x, z, 0.3 * k, GOLD);
        b.disc(x, z, 0.24 * k, STONE_LIGHT);
      }
      const size = 0.44 * wound(view);
      const turn = spun(view);
      b.disc(SPOOL[0], SPOOL[1], size + 0.05, RED_DARK);
      b.disc(SPOOL[0], SPOOL[1], size, RED);
      for (let i = -1; i < 2; i++) {
        const [s, c] = [Math.sin(0.5 + turn), Math.cos(0.5 + turn)];
        const long = size * (i ? 0.66 : 0.86);
        const [x, z] = [SPOOL[0] - s * i * 0.18, SPOOL[1] + c * i * 0.18];
        b.line(x - c * long, z - s * long, x + c * long, z + s * long, 0.05, CREAM);
      }
      const jump = leap(view);
      b.disc(DOLPHIN[0], DOLPHIN[1], 0.46, FOAM);
      b.disc(DOLPHIN[0], DOLPHIN[1], 0.4, SEA);
      const fish = move(b, DOLPHIN[0], DOLPHIN[1] - 0.24 * jump, 0.85, 0.85, 0.2 * jump);
      fish.poly(FISH, DEEP);
      fish.poly(FIN, DEEP);
    },
    over(b, view) {
      const riding = Boolean(view.riding('ship'));
      path(b, WIRE, 0.68, riding ? CREAM : GOLD);
      path(b, WIRE, 0.38, riding ? GOLD : WOOD);
      path(b, CLIMB, 1.16, WOOD);
      path(b, CLIMB, 0.86, PLANK);
    },
    // A ring around the next target; the arrow of the floor already gives the way.
    roofs(b, view) {
      const cue = wanted(view);
      if (!cue) return;
      const [x, , z] = CUES[cue];
      b.disc(cue === 'spool' ? SPOOL[0] + 0.1 : x, z, 0.84 + 0.06 * Math.sin(view.time * 5.2), GOLD, 0.11);
    },
  };
}
