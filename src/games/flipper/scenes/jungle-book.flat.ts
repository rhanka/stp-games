/**
 * The Jungle Book seen from above: beaten earth with footprints and river as in 3D, mossy ruins and four swinging monkeys beyond the arch,
 * Council Rock wolves, closing lotus bumpers, Kaa's turning head and twin return tracks in `over`, ordered Red Flower torches, and Shere Khan
 * stepping back by 0.5 per hit before leaping over the far wall. Zero frame allocations.
 */
import type { Color } from '../../../gl/types';
import type { Brush, FlatTable, FlatTools, FlatView } from '../flat';
import { hex, lerp } from '../kit';
import { arch, hour, left } from '../motion';
import { curve } from '../physics';
import table from '../tables/jungle-book';
import type { Place, Point } from '../tables/types';
import {
  ACROSS, BEAR, type Hands, hands, KAA_HEAD, KAA_LEFT_CUE, KAA_RIGHT_CUE, kaaAim, kaaExit, kaaRiding, LAIRS, lotusClose, LOTUSES, MONKEYS, POT, SKIES, TIGER,
  TIGER_BACK, tigerEmerge, tigerLeap, tigerStepBack, TORCH_PLACES, TORCHES, torchFlare, torchLight, wantedCue, WOLF_PLACES, wolfCheer, WOLVES,
} from './jungle-book.journey';
import {
  AMBER, BAMBOO, BEAR_FUR, CLAY, CREAM, EARTH, EMBER, KAA_GOLD, KAA_OLIVE, LEAF, LOTUS, MONKEY_FUR, MOSS, NIGHT, STONE, STRIPE, TEAK, TIGER_FUR,
  earth,
} from './jungle-book.paint';

const [GROUND_COLOR, RUIN_BACK, CANOPY, FACE, DIM_WIRE] = ['1d2f1c', '6e7460', '2b522c', 'c9b092', '6d5f3c'].map(hex);
const BANDS = [-40, -6.5, -3.5].map((z) => [-40, z, 40, z, 40, 6, -40, 6]);
const GROUND = [-40, 0.2, 40, 0.2, 40, 40, -40, 40];
const BLOCK = [-0.5, -1, 0.5, -1, 0.5, 0, -0.5, 0];
const BEACON_HEAD = [-0.52, -0.06, 0.52, -0.06, 0, 0.54];
const BEACON_STEM = [-0.21, -0.5, 0.21, -0.5, 0.21, -0.02, -0.21, -0.02];
const KAA_SNOUT = [-0.34, -0.3, 0.34, -0.3, 0.24, 0.52, -0.24, 0.52];
const KAA_MARK = [0, -0.22, 0.16, 0, 0, 0.22, -0.16, 0];
const TIGER_BODY = [-0.58, -0.32, 0.58, -0.32, 0.52, 0.32, -0.52, 0.32];
const BOTH = [-1, 1] as const;
const WOLF_FURS = ['7a8088', '9a8a78', '5f6470'].map(hex);
const RUIN_WALL: readonly Place[] = [[0.95, 6.3], [1, 5], [2, 4.1], [3.1, 4.9], [3.1, 8]];
const ARCH_XS = [-4.4, 0.2, 4.5] as const;

/** Pre-sampled 2D ribbon paths for Kaa's common WAY_IN climb and both return wires so `over` stays allocation-free and matches 3D wires. */
const sample2d = (path: readonly Point[]): Place[] => curve(path, 0.36).map(([x, , z]): Place => [x, z]);
const KAA_CLIMB = sample2d((table.parts.kaaL.path as readonly Point[]).slice(0, 4));
const KAA_LEFT = sample2d((table.parts.kaaL.path as readonly Point[]).slice(3));
const KAA_RIGHT = sample2d((table.parts.kaaR.path as readonly Point[]).slice(3));
const KAA_LEFT_2D: Place = [KAA_LEFT_CUE[0], KAA_LEFT_CUE[2]];
const KAA_RIGHT_2D: Place = [KAA_RIGHT_CUE[0], KAA_RIGHT_CUE[2]];
const POT_CUE_2D: Place = [POT[0] + 0.55, POT[1]];
const LOTUS_SPOTS = LOTUSES.map((id) => ({ id, x: table.parts[id].at[0], z: table.parts[id].at[1] }));

/** Made once when a round opens. */
export function jungleBookFlat({ placing, traced }: FlatTools): Partial<FlatTable> {
  const move = placing();
  const skies = SKIES.map((tones) => tones.map(hex));

  const drawPath = (b: Parameters<NonNullable<FlatTable['over']>>[0], pts: readonly Place[], width: number, color: Color) => {
    for (let i = 0; i + 1 < pts.length; i++) b.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], width, color);
  };

  const grip: Hands = { turn: 0, bent: 0, x: 0, y: 0, z: 0, wide: 0 };
  /** Seen from above: a round back, a head that looks at the ball, and two arms up to the hands. */
  const monkey = (b: Brush, { x, z }: { x: number; z: number }, { turn, x: hx, z: hz, wide }: Hands) => {
    const [fx, fz] = [Math.sin(turn), Math.cos(turn)];
    b.disc(x - 0.1 * fx, z - 0.1 * fz, 0.36, MONKEY_FUR);
    for (const s of BOTH) {
      const [sx, sz] = [x + s * ACROSS * fz, z - s * ACROSS * fx];
      const [tx, tz] = [hx + s * wide * fz, hz - s * wide * fx];
      const [ex, ez] = [(sx + tx) / 2 + 0.12 * s * fz, (sz + tz) / 2 - 0.12 * s * fx];
      b.line(sx, sz, ex, ez, 0.16, MONKEY_FUR);
      b.line(ex, ez, tx, tz, 0.15, MONKEY_FUR);
      b.disc(tx, tz, 0.1, FACE);
    }
    for (const s of BOTH) b.disc(x + 0.12 * fx + s * 0.27 * fz, z + 0.12 * fz - s * 0.27 * fx, 0.1, MONKEY_FUR);
    b.disc(x + 0.12 * fx, z + 0.12 * fz, 0.28, MONKEY_FUR);
    b.disc(x + 0.24 * fx, z + 0.24 * fz, 0.18, FACE);
    for (const s of BOTH) b.disc(x + 0.3 * fx + s * 0.08 * fz, z + 0.3 * fz - s * 0.08 * fx, 0.04, NIGHT);
  };
  /** The sign over what is wanted now. On the floor the ball goes over it: the current wolf, the lairs, a torch, the tiger plate. Or it is over a wire: the live exit of Kaa, the pot. */
  const sign = (b: Brush, view: FlatView, wire: boolean) => {
    const cue = wantedCue(view);
    const high = cue === 'kaaL' ? KAA_LEFT_2D : cue === 'kaaR' ? KAA_RIGHT_2D : cue === 'pot' ? POT_CUE_2D : null;
    if (!cue || wire !== (high !== null)) return;
    const wolf = WOLVES.indexOf(cue as (typeof WOLVES)[number]);
    const torch = TORCHES.indexOf(cue as (typeof TORCHES)[number]);
    const [x, z] = high ?? (wolf >= 0 ? WOLF_PLACES[wolf] : torch >= 0 ? TORCH_PLACES[torch] : cue === 'lairs' ? LAIRS : TIGER);
    const big = torch < 0 && cue !== 'pot';
    const pulse = view.time > 0 ? (big ? 1 + 0.1 * Math.sin(view.time * 5.5) : 0.94 + 0.08 * Math.sin(view.time * 3.5)) : 1;
    const ring = (big ? 0.92 : 0.68) * pulse;
    b.disc(x, z, ring, b.withAlpha(AMBER, big ? 0.36 : 0.24));
    b.disc(x, z, ring, AMBER, big ? 0.12 : 0.09);
    b.disc(x, z, big ? 0.64 : 0.48, NIGHT);
    const brush = move(b, x, z, big ? 1 : 0.78);
    brush.poly(BEACON_HEAD, AMBER);
    brush.poly(BEACON_STEM, AMBER);
  };
  return {
    far: hex(SKIES[0][0]), around: GROUND_COLOR, floor: EARTH, ink: NIGHT, frame: TEAK, trim: BAMBOO, shoulder: hex('745232'), wall: hex('6c5337'),
    target: BAMBOO, drop: STONE, door: STONE, bumper: LOTUS, bumperTop: AMBER, sling: MOSS, flipper: hex('c85a24'), band: CREAM,
    ramp: KAA_GOLD, wire: BAMBOO, hole: NIGHT, spot: EMBER, trail: AMBER,
    behind(b, view) {
      const { time } = view;
      const now = hour(view);
      const from = Math.min(3, Math.floor(now));
      for (let i = 0; i < 3; i++) b.poly(BANDS[i], b.mix(skies[from][i], skies[from + 1][i], now - from));
      // Canopy silhouettes & ruined temple arches beyond the arch.
      for (let i = -5; i <= 5; i++) b.disc(i * 2.1, -3.2 - (Math.abs(i) % 2) * 0.6, 1.45, CANOPY);
      for (const ax of ARCH_XS) {
        move(b, ax, -0.4, 2.3, 2.2).poly(BLOCK, RUIN_BACK);
        b.disc(ax, -2.5, 0.72, RUIN_BACK);
      }
      b.disc(0.2, -2.8, 1.1, STONE);
      // Warm glowing fireflies in the misty ruins.
      for (let i = 0; i < 12; i++) {
        const fx = -5.5 + ((i * 29) % 37) * 0.31;
        const fz = -4.2 + (i % 4) * 0.75;
        b.disc(fx, fz, 0.08, b.withAlpha(AMBER, 0.45 + 0.45 * Math.sin(time * 2.2 + i * 1.9)));
      }
      b.poly(GROUND, GROUND_COLOR);
      for (const { x, z } of MONKEYS) b.disc(x, z, 0.5, STONE);
    },
    ground: traced(earth),
    things(b, view) {
      const { time } = view;
      // Ruined city stone walls hugging the monkey well.
      for (let i = 0; i + 1 < RUIN_WALL.length; i++) {
        b.line(RUIN_WALL[i][0], RUIN_WALL[i][1], RUIN_WALL[i + 1][0], RUIN_WALL[i + 1][1], 0.24, STONE);
      }
      // Council Rock wolves: bow down when hit while their amber eyes stay lit; lift heads when told.
      const cheer = wolfCheer(view);
      for (let i = 0; i < WOLVES.length; i++) {
        const [x, z] = WOLF_PLACES[i];
        const up = view.on(WOLVES[i]);
        const shift = up ? -0.06 * cheer : 0.14;
        b.disc(x, z - shift, up ? 0.24 : 0.18, WOLF_FURS[i]);
        for (const s of BOTH) b.disc(x + s * 0.07, z - shift + 0.08, 0.04, AMBER);
      }
      // Three lotus bumpers: pink petals close inward on hit.
      for (let i = 0; i < LOTUS_SPOTS.length; i++) {
        const { id, x, z } = LOTUS_SPOTS[i];
        const close = lotusClose(view.age(id));
        const r = 0.56 * (1 - 0.28 * close);
        b.disc(x, z, 0.62, LEAF);
        b.disc(x, z, r, LOTUS);
        b.disc(x, z, 0.2, AMBER);
      }
      // Clay fire pot + hopping embers on the left.
      const potShake = 0.12 * arch(view.age('pot') / 0.24);
      b.disc(POT[0], POT[1] - potShake, 0.36, CLAY);
      b.disc(POT[0], POT[1] - potShake, 0.22, EMBER);
      b.disc(POT[0] + 0.05, POT[1] - potShake, 0.1, AMBER);
      // Baloo seated behind the right kickback plate, paw swinging forward on hit.
      const swat = 0.22 * arch(left(view.age('bear'), 0.4));
      b.disc(BEAR[0] + 0.14, BEAR[1] - 0.12, 0.38, BEAR_FUR);
      b.disc(BEAR[0] - swat, BEAR[1] + swat, 0.22, BEAR_FUR);
      b.disc(BEAR[0] - 0.05, BEAR[1] + 0.05, 0.12, FACE);
      // Three Red Flower torches: bamboo braziers, flames and unlit smoke all seated right at TORCH_PLACES.
      const flare = torchFlare(view);
      for (let i = 0; i < TORCHES.length; i++) {
        const [tx, tz] = TORCH_PLACES[i];
        b.disc(tx, tz, 0.62, BAMBOO, 0.11);
        const lit = torchLight(view, i);
        if (lit > 0.02) {
          const pulse = time > 0 ? 1 + 0.1 * Math.sin(time * 11 + i * 2.1) : 1;
          const r = (0.38 + 0.18 * flare) * lit * pulse;
          b.disc(tx, tz, r + 0.16, b.withAlpha(EMBER, 0.44 * lit));
          b.disc(tx, tz, r, EMBER);
          b.disc(tx, tz, r * 0.56, AMBER);
        } else if (view.step === 2 && view.told < 0) {
          b.disc(tx, tz, 0.28, b.withAlpha(CREAM, 0.38));
        }
      }
      // Step 4: flame barrier seated directly on the tiger plate, with Shere Khan crouching close behind it.
      if (view.on('tiger') && view.told < 0) {
        const emerge = tigerEmerge(view);
        const back = tigerStepBack(view);
        const growl = 0.1 * left(view.age('tiger'), 0.3) * Math.sin(view.age('tiger') * 34);
        b.line(-0.4, 8.1, 0.9, 8.45, 0.28, BAMBOO);
        b.line(-0.32, 8.12, 0.82, 8.43, 0.14, EMBER);
        const tx = TIGER[0] + TIGER_BACK[0] * (0.58 + back);
        const tz = TIGER[1] + TIGER_BACK[1] * (0.58 + back);
        const brush = move(b, tx, tz, emerge, emerge, 0.26 + growl);
        brush.poly(TIGER_BODY, TIGER_FUR);
        b.line(tx - 0.38, tz - 0.14, tx + 0.38, tz - 0.04, 0.1, STRIPE);
        b.line(tx - 0.34, tz + 0.06, tx + 0.34, tz + 0.14, 0.1, STRIPE);
        for (const s of BOTH) b.disc(tx + s * 0.14, tz + 0.24, 0.065, AMBER);
      }
      sign(b, view, false);
    },
    // The four monkeys of the toss lean over the rim: under a ball on its rail, over all the rest. So is the sign over a wire.
    carriers(b, view) {
      for (let i = 0; i < MONKEYS.length; i++) monkey(b, MONKEYS[i], hands(view, i, grip));
      sign(b, view, true);
    },
    // Everything higher than a ball on the floor: Kaa's climbing ramp body, BOTH return wires, and Kaa's turning head!
    over(b, view) {
      const exit = kaaExit(view);
      const aim = kaaAim(view);
      const ride = kaaRiding(view);
      // Both wire return tracks always drawn (active side bright gold, inactive dimmed) so 2D matches 3D wires everywhere.
      drawPath(b, KAA_LEFT, 0.72, exit === 'kaaL' ? (ride === 1 ? AMBER : BAMBOO) : DIM_WIRE);
      drawPath(b, KAA_LEFT, 0.42, exit === 'kaaL' ? KAA_GOLD : NIGHT);
      drawPath(b, KAA_RIGHT, 0.72, exit === 'kaaR' ? (ride === 2 ? AMBER : BAMBOO) : DIM_WIRE);
      drawPath(b, KAA_RIGHT, 0.42, exit === 'kaaR' ? KAA_GOLD : NIGHT);
      // Kaa's climbing python back along WAY_IN and crest bridge.
      drawPath(b, KAA_CLIMB, 1.18, KAA_OLIVE);
      drawPath(b, KAA_CLIMB, 0.88, KAA_GOLD);
      b.disc(-2.35, 2.25, 0.65, KAA_GOLD);
      for (let i = 1; i < KAA_CLIMB.length; i += 2) b.disc(KAA_CLIMB[i][0], KAA_CLIMB[i][1], 0.22, KAA_OLIVE);
      // Kaa's turning head at the crest: turns smoothly in 600 ms between left (-0.95) and right (+1.05).
      const headAngle = lerp(-0.95, 1.05, (aim + 1) / 2);
      const head = move(b, KAA_HEAD[0], KAA_HEAD[2], 1, 1, -headAngle);
      head.poly(KAA_SNOUT, KAA_GOLD);
      head.poly(KAA_MARK, KAA_OLIVE);
      const eyeFwd = 0.28;
      const [s, c] = [Math.sin(-headAngle), Math.cos(-headAngle)];
      for (const side of BOTH) {
        const ex = KAA_HEAD[0] + side * 0.17 * c - eyeFwd * s;
        const ez = KAA_HEAD[2] + side * 0.17 * s + eyeFwd * c;
        b.disc(ex, ez, 0.085, AMBER);
        b.disc(ex, ez, 0.04, NIGHT);
      }
    },
    roofs(b, view) {
      // Told: Shere Khan turns and leaps over the far wall unharmed in 700 ms.
      const leap = tigerLeap(view);
      if (leap > 0 && leap < 0.99) {
        const back = tigerStepBack(view);
        const startX = TIGER[0] + TIGER_BACK[0] * (0.58 + back);
        const startZ = TIGER[1] + TIGER_BACK[1] * (0.58 + back);
        const tx = lerp(startX, 0.1, leap);
        const tz = lerp(startZ, -2.6, leap);
        const scale = 1 + 0.45 * arch(leap);
        const brush = move(b, tx, tz, scale, scale, Math.PI);
        brush.poly(TIGER_BODY, TIGER_FUR);
      }
    },
  };
}
