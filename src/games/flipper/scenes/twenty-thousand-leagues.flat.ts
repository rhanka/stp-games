/** Twenty Thousand Leagues Under the Seas seen from above: the chart of the depths, the ship beyond the arch, and what lives on the reef. */
import { mix, withAlpha } from '../../../gl/color';
import type { Color } from '../../../gl/types';
import type { Brush, FlatTable, FlatTools } from '../flat';
import { hex, RAD, times } from '../kit';
import { radians, sincos } from '../physics';
import type { Place } from '../tables/types';
import {
  BAND_C, BRASS, chart, CORALS, DEEP_SEA, depth, EYE_GLOW, FLIP_C, FOAM, GAUGE, GOLD,
  hullHalf, IRON, JELLIES, MARBLE, NACRE, needle, RED_NEEDLE, SHALLOW, SKIN, SLING_C, spiral, TRAIL_C, WHIRL,
} from './twenty-thousand-leagues.dive';

const at = (degrees: number, radius: number): Place => {
  const [s, c] = sincos(radians(degrees));
  return [c * radius, -s * radius];
};
/** The ship: its middle, then its way, bow to the right. */
const [SX, SZ, UX, UZ] = [0.2, -1.32, 0.963, 0.27];
const onShip = (along: number, across: number): Place => [SX + along * UX - across * UZ, SZ + along * UZ + across * UX];

/** Made once when a round opens. */
export function twentyThousandLeaguesFlat({ traced }: FlatTools): Partial<FlatTable> {
  const [
    ink, foam, iron, light, sand, far, shoulder, wall, target, door, bTop, ramp, wire, hole,
    white, clamA, clamB, anA, anB, armA,
  ] = [
    '0a2430', 'dff6f2', '3f6b7a', 'ffc46a', 'cdb684', '0f6076', '1b4354', '4c7a86', 'ff8a6a', 'e6c3a4', '9fbcc5', '6f9fb0', 'a5dfe6', '041220',
    'ffffff', 'd3a98c', 'f0cfae', 'b9e06a', '8fcf5a', 'd9695a',
  ].map(hex);
  const jellyColors = JELLIES.map(([, , , c]) => hex(c));
  const base = traced(chart);
  const swirl = traced((p) => {
    for (let arm = 0; arm < 6; arm++) spiral(p, WHIRL, arm, withAlpha(foam, arm % 2 ? 0.9 : 0.6));
  });
  const hull = times(15, (i) => {
    const share = -1 + i / 7;
    return [share * 4.7, 0.62 * hullHalf(share)] as const;
  });
  const branch = (b: Brush, x: number, z: number, size: number, color: Color) => {
    for (const degrees of [50, 90, 130]) {
      const [dx, dz] = at(degrees, size);
      b.line(x, z, x + dx, z + dz, size * 0.34, color);
      b.disc(x + dx, z + dz, size * 0.24, mix(color, foam, 0.55));
    }
  };

  return {
    far, around: sand, floor: SHALLOW, ink, frame: IRON, trim: BRASS, shoulder, wall,
    target, drop: SLING_C, door, bumper: iron, bumperTop: bTop, sling: SLING_C, flipper: FLIP_C, band: BAND_C,
    ramp, wire, hole, zone: FOAM, trail: TRAIL_C,
    carries: { rail: 'salon', back: 1 }, inside: 'salon',
    behind(b, view) {
      // The sand rises in dunes, with corals on it. All this goes into the blue of the deep with the ship.
      for (let i = 0; i < 24; i++) b.disc(-26 + i * 2.2 + (i % 3) * 0.4, 6.95 + (i % 4) * 0.14, 2.6, sand);
      for (let i = 0; i < 12; i++) b.line(-25 + i * 4.4, 8 + (i % 5) * 2.7, -22.6 + i * 4.4, 8.2 + (i % 5) * 2.7, 0.07, mix(sand, ink, 0.16));
      for (const [x, z, size, k] of [[-6.6, 6.2, 0.9, 0], [6.7, 5.8, 1, 2], [-6.9, 13.2, 0.7, 3], [6.6, 14.6, 0.8, 1], [-9.6, 8, 1.2, 1], [10.4, 8.6, 1.2, 3], [-12.4, 14, 1.1, 2], [13, 15, 1.1, 0]] as const) branch(b, x, z, size, CORALS[k]);
      const deep = depth(view);
      if (deep > 0) b.poly([-40, -30, 40, -30, 40, 40, -40, 40], withAlpha(DEEP_SEA, 0.76 * deep));
      for (let i = 0; i < 7; i++) {
        const x = -6.6 + i * 2.2;
        b.poly([x, -3, x + 0.7, -3, x + 1.9, 4.8, x + 0.6, 4.8], withAlpha(foam, 0.07));
      }
      const body = (grow: number, color: Color) => {
        for (let i = 0; i + 1 < hull.length; i++) {
          const [[a, p], [c, q]] = [hull[i], hull[i + 1]];
          b.poly([...onShip(a, -p - grow), ...onShip(c, -q - grow), ...onShip(c, q + grow), ...onShip(a, p + grow)], color);
        }
      };
      b.line(...onShip(4.5, 0), ...onShip(5.4, 0), 0.12, ink);
      b.line(...onShip(-4.6, -0.55), ...onShip(-4.6, 0.55), 0.2, GOLD);
      body(0.07, ink);
      body(0, iron);
      b.line(...onShip(-2.2, 0), ...onShip(2.2, 0), 0.5, mix(iron, foam, 0.25));
      b.disc(...onShip(1.5, 0), 0.2, ink);
      b.disc(...onShip(-1.4, 0), 0.17, foam);
      // The windows of the salon, on both sides, brighter while the ball is inside: it shines through the one that it passes.
      const aboard = !!view.riding('salon');
      const on = aboard ? light : mix(light, iron, 0.45);
      const ball = 3.5 - 7 * view.carrier;
      for (const along of [-1, -0.33, 0.33, 1, 2.6, 3.2, -2.8]) {
        const near = aboard ? Math.max(0, 1 - Math.abs(along - ball) / 0.6) : 0;
        b.disc(...onShip(along, 0.42), (Math.abs(along) < 2 ? 0.14 : 0.08) + 0.08 * near, near > 0 ? b.mix(light, white, near) : on);
      }
    },
    ground(b) {
      base(b);
      // Atlantis: two rows of columns beside its lane.
      for (const x of [-4.86, -4.12]) for (const z of [5.6, 6.4, 7.2]) b.disc(x, z, 0.11, MARBLE);
    },
    things(b, view) {
      const [nx, nz] = at(needle(view) / RAD, 0.85);
      b.line(...GAUGE, GAUGE[0] + nx, GAUGE[1] + nz, 0.12, RED_NEEDLE);
      b.disc(...GAUGE, 0.13, GOLD);
      // The three jellyfish, then the dome that sailors took for a monster.
      JELLIES.forEach(([id, x, z], n) => {
        const size = 0.56 + 0.05 * view.hit(id);
        const c = jellyColors[n];
        b.disc(x, z, size, c);
        for (let i = 0; i < 8; i++) {
          const [dx, dz] = at(i * 45, size);
          b.disc(x + dx * 0.92, z + dz * 0.92, 0.1, mix(c, foam, 0.55));
        }
        b.disc(x - 0.16, z - 0.18, 0.13, mix(c, foam, 0.8));
      });
      const [ex, ez] = [-0.25, 4.6];
      for (let i = 0; i < 6; i++) {
        const [dx, dz] = at(i * 60 + 30, 0.56);
        b.line(ex, ez, ex + dx, ez + dz, 0.05, ink);
        b.disc(ex + dx * 0.9, ez + dz * 0.9, 0.05, GOLD);
      }
      b.disc(ex, ez + 0.1, 0.3, GOLD);
      b.disc(ex, ez + 0.1, 0.22, mix(EYE_GLOW, white, view.hit('plates')));
      b.disc(ex, ez + 0.1, 0.09, ink);
      // The clam: ribs behind its door, and the pearl once it is open.
      if (view.on('clam')) for (const [wide, plain] of [[0.24, ink], [0.19, null]] as const) for (let i = -2; i <= 2; i++) {
        const [x, z, color] = [-3.23 + i * 0.29, 6.82 + i * 0.13 - 0.05 * i * i, plain ?? (i % 2 ? clamA : clamB)];
        b.poly([-3.45, 5.95, -3.25, 5.95, x + wide, z, x - wide, z], color);
        b.disc(x, z, wide, color);
      }
      if (view.on('pearl')) {
        b.disc(-3.15, 6.35, 0.3, NACRE);
        b.disc(-3.24, 6.26, 0.1, white);
      }
      for (let i = 0; i < 4; i++) {
        const x = -4.72 + i * 0.24;
        branch(b, x, 12.35 + 0.05 * i, 0.3 + 0.05 * view.hit('coral'), CORALS[i]);
      }
      for (let i = 0; i < 9; i++) {
        const [dx, dz] = at(i * 40, i ? 0.24 + 0.05 * view.hit('anemone') : 0);
        b.disc(3.72 + dx, 12 + dz, 0.1, i % 2 ? anA : anB);
      }
      // The arms of the squid curl over their plates.
      for (const [id, x, z] of [['arm1', -2.62, 8], ['arm2', -1.2, 6.55], ['arm3', 0.8, 6.55], ['arm4', 1.62, 7.75]] as const) {
        if (!view.on(id)) continue;
        for (let i = 0; i < 7; i++) {
          const [dx, dz] = at(200 - i * 50, 0.32 - i * 0.03);
          b.disc(x + dx, z - 0.1 + dz, 0.15 - i * 0.013, i % 2 ? armA : SKIN);
        }
      }
      if (view.on('swirl')) swirl(b);
    },
  };
}
