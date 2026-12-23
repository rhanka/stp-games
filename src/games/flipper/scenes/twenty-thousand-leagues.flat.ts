/** Twenty Thousand Leagues Under the Seas seen from above: the chart of the depths, the ship beyond the arch, and what lives on the reef. */
import { mix, withAlpha } from '../../../gl/color';
import type { Color } from '../../../gl/types';
import { type Brush, type FlatTable, PLAIN } from '../flat';
import { hex } from '../kit';
import { curve, radians, sincos } from '../physics';
import type { Place } from '../tables/types';

const at = (degrees: number, radius: number): Place => {
  const [s, c] = sincos(radians(degrees));
  return [c * radius, -s * radius];
};
const WHIRL: Place = [-0.5, 9.7];
const GAUGE: Place = [-0.4, 16.4];
/** The ship: its middle, then its way, bow to the right. */
const [SX, SZ, UX, UZ] = [0.2, -1.32, 0.963, 0.27];
const onShip = (along: number, across: number): Place => [SX + along * UX - across * UZ, SZ + along * UZ + across * UX];

/** Made once when a round opens. */
export function twentyThousandLeaguesFlat(): FlatTable {
  const [ink, shallow, water, deep, line, gold, foam, iron, light] = ['0a2430', '2a9296', '14697f', '0a2a50', '6cc4c4', 'e2b35a', 'dff6f2', '3f6b7a', 'ffc46a'].map(hex);
  const corals = ['ff6a5a', 'ffab45', 'ee5a9c', 'b57ae8'].map(hex);
  const sand = hex('cdb684');
  // Deeper and deeper, as on the floor in 3D.
  const depths = Array.from({ length: 7 }, (_, i) => ({
    color: i < 2 ? mix(shallow, water, (i + 1) / 2) : mix(water, deep, (i - 1) / 5),
    ring: Array.from({ length: 40 }, (__, k): Place => {
      const wave = (times: number, start: number) => sincos(radians(k * 9 * times + start))[0];
      const d = 1 + 0.16 * (wave(2, 57) * 0.6 + wave(3, 229) * 0.5 + wave(5, 115) * 0.3);
      const [x, z] = at(-k * 9, 1);
      return [Math.max(-4.96, Math.min(4.96, WHIRL[0] + x * (5.2 - i * 0.6) * d)), Math.min(21.3, WHIRL[1] + 0.8 + z * (9.2 - i * 1.15) * d)];
    }),
  }));
  const way = curve([[4, 0, 13.6], [2.9, 0, 13], [1.75, 0, 11.9], [1.9, 0, 10.2], [2.3, 0, 8.6], [1.5, 0, 7.4], [-0.2, 0, 7], [-1.7, 0, 7.6], [-2.8, 0, 9.1], [-3.1, 0, 10.6], [-2.3, 0, 12.2], [-0.6, 0, 12.75], [1, 0, 13.4]], 0.3);
  const hull = Array.from({ length: 15 }, (_, i) => {
    const share = -1 + i / 7;
    return [share * 4.7, 0.62 * Math.max(0, 1 - Math.abs(share) ** 2.5) ** 0.72] as const;
  });
  const spiral = (b: Brush, color: (arm: number) => Color, width: number) => {
    for (let arm = 0; arm < 6; arm++) for (let i = 0; i < 9; i++) {
      const place = (k: number) => at(-(arm * 60 + 34 * k ** 0.8), 0.45 + 0.17 * k);
      const [[x1, z1], [x2, z2]] = [place(i), place(i + 1)];
      b.line(WHIRL[0] + x1, WHIRL[1] + z1, WHIRL[0] + x2, WHIRL[1] + z2, width * (0.5 + 0.06 * i), color(arm));
    }
  };
  const fish = (b: Brush, x: number, z: number, s: number) => {
    b.poly([x - 0.5 * s, z, x, z - 0.2 * s, x + 0.5 * s, z, x, z + 0.2 * s], line);
    b.poly([x - 0.4 * s, z, x - 0.78 * s, z - 0.22 * s, x - 0.78 * s, z + 0.22 * s], line);
  };
  const branch = (b: Brush, x: number, z: number, size: number, color: Color) => {
    for (const degrees of [50, 90, 130]) {
      const [dx, dz] = at(degrees, size);
      b.line(x, z, x + dx, z + dz, size * 0.34, color);
      b.disc(x + dx, z + dz, size * 0.24, mix(color, foam, 0.55));
    }
  };

  return {
    ...PLAIN, far: hex('0f6076'), around: sand, floor: shallow, ink, frame: hex('12303c'), trim: hex('dba94e'), shoulder: hex('1b4354'), wall: hex('4c7a86'),
    target: hex('ff8a6a'), drop: hex('c4513f'), door: hex('e6c3a4'), bumper: hex('3f6b7a'), bumperTop: hex('9fbcc5'), sling: hex('c4513f'), flipper: hex('f06a1f'), band: hex('fff0d8'),
    ramp: hex('6f9fb0'), wire: hex('a5dfe6'), hole: hex('041220'), zone: hex('bfe9e4'), trail: hex('8fe8f2'),
    carries: { rail: 'salon', back: 1 },
    behind(b, view) {
      // The sand rises in dunes, with corals on it. Once the ship has gone down, all this is in the blue of the deep.
      for (let i = 0; i < 24; i++) b.disc(-26 + i * 2.2 + (i % 3) * 0.4, 6.95 + (i % 4) * 0.14, 2.6, sand);
      for (let i = 0; i < 12; i++) b.line(-25 + i * 4.4, 8 + (i % 5) * 2.7, -22.6 + i * 4.4, 8.2 + (i % 5) * 2.7, 0.07, mix(sand, ink, 0.16));
      for (const [x, z, size, k] of [[-6.6, 6.2, 0.9, 0], [6.7, 5.8, 1, 2], [-6.9, 13.2, 0.7, 3], [6.6, 14.6, 0.8, 1], [-9.6, 8, 1.2, 1], [10.4, 8.6, 1.2, 3], [-12.4, 14, 1.1, 2], [13, 15, 1.1, 0]] as const) branch(b, x, z, size, corals[k]);
      if (view.step > 0 && !view.told) b.poly([-40, -30, 40, -30, 40, 40, -40, 40], withAlpha(hex('0c3a5c'), 0.76));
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
      b.line(...onShip(-4.6, -0.55), ...onShip(-4.6, 0.55), 0.2, gold);
      body(0.07, ink);
      body(0, iron);
      b.line(...onShip(-2.2, 0), ...onShip(2.2, 0), 0.5, mix(iron, foam, 0.25));
      b.disc(...onShip(1.5, 0), 0.2, ink);
      b.disc(...onShip(-1.4, 0), 0.17, foam);
      // The windows of the salon, on both sides, brighter while the ball is inside.
      const on = view.carrier > 0 && view.carrier < 1 ? light : mix(light, iron, 0.45);
      for (const along of [-1, -0.33, 0.33, 1, 2.6, 3.2, -2.8]) b.disc(...onShip(along, 0.42), Math.abs(along) < 2 ? 0.14 : 0.08, on);
    },
    ground(b) {
      for (const { ring, color } of depths) {
        for (let i = 0; i < ring.length; i++) b.poly([...WHIRL, ...ring[i], ...ring[(i + 1) % ring.length]], color);
        for (let i = 0; i < ring.length; i++) b.line(...ring[i], ...ring[(i + 1) % ring.length], 0.035, mix(color, line, 0.45));
      }
      spiral(b, (arm) => mix(deep, arm % 2 ? foam : gold, arm % 2 ? 0.35 : 0.55), 0.2);
      b.disc(...WHIRL, 2.02, gold, 0.05);
      b.disc(...WHIRL, 0.46, gold, 0.05);
      for (const [x, , z] of way) b.disc(x, z, 0.05, gold);
      for (const [x, z, s] of [[1.7, 12.5, 0.55], [2.2, 12.8, 0.45], [-1.9, 13.4, 0.45], [-2.4, 13.65, 0.36], [-2.6, 19.7, 0.5], [2.2, 19.4, 0.5]]) fish(b, x, z, s);
      // The gauge of depth.
      b.disc(...GAUGE, 1.22, gold);
      b.disc(...GAUGE, 1.1, ink);
      b.disc(...GAUGE, 1.02, hex('efe4c8'));
      for (let i = 0; i <= 20; i++) {
        const [[x1, z1], [x2, z2]] = [at(225 - 13.5 * i, i % 4 ? 0.88 : 0.78), at(225 - 13.5 * i, 0.98)];
        b.line(GAUGE[0] + x1, GAUGE[1] + z1, GAUGE[0] + x2, GAUGE[1] + z2, i % 4 ? 0.04 : 0.08, mix(hex('3a9aa4'), deep, i / 20));
      }
      // Atlantis: two rows of columns beside its lane.
      for (const x of [-4.86, -4.12]) for (const z of [5.6, 6.4, 7.2]) b.disc(x, z, 0.11, hex('c9cbb4'));
    },
    things(b, view) {
      // The needle of the gauge, as in 3D: the lagoon, the deep of the wonders, then deeper.
      const [nx, nz] = at(225 - 270 * (view.told || view.step === 0 ? 0.12 : view.step === 1 ? 0.62 : 0.9), 0.85);
      b.line(...GAUGE, GAUGE[0] + nx, GAUGE[1] + nz, 0.12, hex('d8361f'));
      b.disc(...GAUGE, 0.13, gold);
      // The three jellyfish, then the dome that sailors took for a monster.
      for (const [id, x, z, color] of [['jelly1', 1, 2.75, 'ff4f9e'], ['jelly2', 2.45, 3.35, '6f82ff'], ['jelly3', 1.55, 4.85, '22d3e0']] as const) {
        const size = 0.56 + 0.05 * view.hit(id);
        b.disc(x, z, size, hex(color));
        for (let i = 0; i < 8; i++) {
          const [dx, dz] = at(i * 45, size);
          b.disc(x + dx * 0.92, z + dz * 0.92, 0.1, mix(hex(color), foam, 0.55));
        }
        b.disc(x - 0.16, z - 0.18, 0.13, mix(hex(color), foam, 0.8));
      }
      const [ex, ez] = [-0.25, 4.6];
      for (let i = 0; i < 6; i++) {
        const [dx, dz] = at(i * 60 + 30, 0.56);
        b.line(ex, ez, ex + dx, ez + dz, 0.05, ink);
        b.disc(ex + dx * 0.9, ez + dz * 0.9, 0.05, gold);
      }
      b.disc(ex, ez + 0.1, 0.3, gold);
      b.disc(ex, ez + 0.1, 0.22, mix(hex('ffe08a'), hex('ffffff'), view.hit('plates')));
      b.disc(ex, ez + 0.1, 0.09, ink);
      // The clam: ribs behind its door, and the pearl once it is open.
      if (view.on('clam')) for (const [wide, plain] of [[0.24, ink], [0.19, null]] as const) for (let i = -2; i <= 2; i++) {
        const [x, z, color] = [-3.23 + i * 0.29, 6.82 + i * 0.13 - 0.05 * i * i, plain ?? hex(i % 2 ? 'd3a98c' : 'f0cfae')];
        b.poly([-3.45, 5.95, -3.25, 5.95, x + wide, z, x - wide, z], color);
        b.disc(x, z, wide, color);
      }
      if (view.on('pearl')) {
        b.disc(-3.15, 6.35, 0.3, hex('fbf6ee'));
        b.disc(-3.24, 6.26, 0.1, hex('ffffff'));
      }
      for (let i = 0; i < 4; i++) {
        const x = -4.72 + i * 0.24;
        branch(b, x, 12.35 + 0.05 * i, 0.3 + 0.05 * view.hit('coral'), corals[i]);
      }
      for (let i = 0; i < 9; i++) {
        const [dx, dz] = at(i * 40, i ? 0.24 + 0.05 * view.hit('anemone') : 0);
        b.disc(3.72 + dx, 12 + dz, 0.1, i % 2 ? hex('b9e06a') : hex('8fcf5a'));
      }
      // The arms of the squid curl over their plates.
      for (const [id, x, z] of [['arm1', -2.62, 8], ['arm2', -1.2, 6.55], ['arm3', 0.8, 6.55], ['arm4', 1.62, 7.75]] as const) {
        if (!view.on(id)) continue;
        for (let i = 0; i < 7; i++) {
          const [dx, dz] = at(200 - i * 50, 0.32 - i * 0.03);
          b.disc(x + dx, z - 0.1 + dz, 0.15 - i * 0.013, i % 2 ? hex('d9695a') : hex('b5483f'));
        }
      }
      if (view.on('swirl')) spiral(b, (arm) => withAlpha(foam, arm % 2 ? 0.9 : 0.6), 0.3);
    },
  };
}
