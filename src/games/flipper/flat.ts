/**
 * What a table adds to the flat view: its colours, the picture of its floor and what moves on it. A table without an entry gets the plain one, so
 * that it can be played before anybody draws it. Places in units of the table. See section 3.3 of docs/PINBALL.md.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { curve, radians, sincos } from './physics';
import type { TableName } from './tables';
import type { Place } from './tables/types';

export const hex = (value: string): Color => {
  const n = parseInt(value, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
};

/** Draws in units of the table. */
export interface Brush {
  disc(x: number, z: number, radius: number, color: Color, stroke?: number): void;
  line(x1: number, z1: number, x2: number, z2: number, width: number, color: Color): void;
  /** Convex. */
  poly(points: readonly number[], color: Color): void;
}
/** What moves in the picture of a table. */
export interface FlatView {
  /** 1 when the part has just been hit, then down to 0. */
  hit(id: string): number;
  /** Whether the part is there. */
  on(id: string): boolean;
  /** Place of the thing that carries the ball, from 0 at the start of its rail to 1 at its end. */
  carrier: number;
}
export interface FlatTable {
  /** Beyond the arch, around the cabinet, floor. */
  far: Color;
  around: Color;
  floor: Color;
  /** Dark line around the flat shapes. */
  ink: Color;
  frame: Color;
  trim: Color;
  shoulder: Color;
  wall: Color;
  target: Color;
  drop: Color;
  door: Color;
  bumper: Color;
  bumperTop: Color;
  sling: Color;
  flipper: Color;
  band: Color;
  ramp: Color;
  wire: Color;
  hole: Color;
  spot: Color;
  zone: Color;
  trail: Color;
  /** A ride whose place `carrier` follows, and the seconds that the thing needs to come back empty. */
  carries?: { readonly rail: string; readonly back: number };
  /** Beyond the arch: never over the floor. */
  behind?(b: Brush, view: FlatView): void;
  /** Painted on the floor. */
  ground?(b: Brush): void;
  /** Over the parts, under the ball. */
  things?(b: Brush, view: FlatView): void;
}

const PLAIN: FlatTable = {
  far: hex('5f8fa8'), around: hex('cfd6d8'), floor: hex('f1e7cf'), ink: hex('2b2118'), frame: hex('4f3a2c'), trim: hex('dba94e'), shoulder: hex('7a5a44'),
  wall: hex('8a6042'), target: hex('d98f2a'), drop: hex('a86f1c'), door: hex('8c49a3'), bumper: hex('c75a34'), bumperTop: hex('f7d9a8'), sling: hex('1f6f78'),
  flipper: hex('2f63b8'), band: hex('fff4dc'), ramp: hex('3f86bd'), wire: hex('b8862f'), hole: hex('16202c'), spot: hex('f0cf62'), zone: hex('8fcfda'), trail: hex('ffb347'),
};

const at = (degrees: number, radius: number): Place => {
  const [s, c] = sincos(radians(degrees));
  return [c * radius, -s * radius];
};

function treasureIsland(): FlatTable {
  const ink = hex('5a3418');
  const sea = hex('a9c8bd');
  const paper = hex('eed09a');
  const red = hex('b0281e');
  const green = hex('7f8f4a');
  const light = hex('f0dfb8');
  /** Around (-0.4, 8.6), as on the floor of docs/design/pinball/pictures/treasure-island.mjs. */
  const [cx, cz] = [-0.4, 8.6];
  const coast = Array.from({ length: 60 }, (_, i): Place => {
    const a = i * 6;
    const wave = (times: number, start: number) => sincos(radians(a * times + start))[0];
    const d = 1 + 0.1 * (wave(2, 210) * 0.6 + wave(3, 40) * 0.5 + wave(5, 120) * 0.35 + wave(9, 0) * 0.18);
    const [x, z] = at(a, 1);
    return [x * d, z * d];
  });
  const shore = (more: number) => coast.map(([x, z]): Place => [cx + x * (3.75 + more), cz + z * (5.9 + more)]);
  const land = shore(0);
  const waves = [0.2, 0.4].map(shore);
  const way = curve([[-4.1, 0, 12.6], [-3, 0, 12.6], [-2.2, 0, 11.3], [-1.2, 0, 11.9], [-0.7, 0, 11.35]], 0.15);
  const rose: Place = [-0.4, 16.4];
  const star = (b: Brush, radius: number, waist: number, color: Color, turn: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = turn + (i * 360) / count;
      const [tx, tz] = at(angle, radius);
      for (const side of [-1, 1]) {
        const [wx, wz] = at(angle + (side * 180) / count, waist);
        b.poly([rose[0], rose[1], rose[0] + wx, rose[1] + wz, rose[0] + tx, rose[1] + tz], side < 0 ? color : mix(color, light, 0.55));
      }
    }
  };
  const palm = (b: Brush, x: number, z: number, size: number) => {
    b.disc(x, z, size * 0.2, hex('7a4b2a'));
    for (let i = 0; i < 7; i++) {
      const [dx, dz] = at(i * 51.4 + x * 40, size);
      b.line(x, z, x + dx, z + dz, size * 0.24, i % 2 ? hex('7f9c3c') : hex('97b34a'));
    }
    b.disc(x, z, size * 0.16, hex('5f7a2c'));
  };
  return {
    ...PLAIN, far: hex('2a8f98'), around: hex('ecca8e'), floor: sea, ink: hex('3a2112'), frame: hex('4a2b1e'), trim: hex('dba94e'), shoulder: hex('6b3f28'), wall: hex('8f5c34'),
    target: hex('c98a3a'), drop: hex('a8743f'), bumper: hex('a8692f'), bumperTop: hex('6b3f1e'), sling: hex('1f5560'), flipper: hex('b52f24'), band: hex('f3e6cc'),
    ramp: hex('9a6236'), wire: hex('c8922e'), hole: hex('120a08'), trail: hex('ff8a2a'),
    carries: { rail: 'crossing', back: 4 },
    behind(b, view) {
      for (let i = 0; i < 9; i++) {
        const [x, z] = [-6.2 + ((i * 37) % 13), -2.1 + ((i * 17) % 34) / 10];
        b.line(x, z, x + 0.5, z, 0.05, withAlpha(light, 0.5));
      }
      // The schooner, seen from above: hull, deck, two masts with their sails.
      const x = -1.55 + 4.3 * view.carrier;
      const z = -1.52;
      const hull = (grow: number, color: Color) => b.poly([
        x - 2.2 - grow, z - 0.42 - grow, x + 1, z - 0.62 - grow, x + 1.9, z - 0.34 - grow, x + 2.5 + grow, z, x + 1.9, z + 0.34 + grow, x + 1, z + 0.62 + grow, x - 2.2 - grow, z + 0.42 + grow,
      ], color);
      hull(0.1, hex('3a2112'));
      hull(0, hex('b9824c'));
      for (const mast of [-0.9, 0.7]) {
        b.poly([x + mast, z - 1, x + mast + 0.42, z - 0.55, x + mast + 0.42, z + 0.4, x + mast, z + 0.7], hex('f4e6c4'));
        b.line(x + mast, z - 1, x + mast, z + 0.7, 0.09, ink);
        b.disc(x + mast, z, 0.12, hex('dba94e'));
      }
    },
    ground(b) {
      for (const ring of waves) for (let i = 0; i < ring.length; i += 3) b.line(ring[i][0], ring[i][1], ring[(i + 1) % ring.length][0], ring[(i + 1) % ring.length][1], 0.035, withAlpha(ink, 0.4));
      for (let i = 0; i < land.length; i++) {
        const [p, q] = [land[i], land[(i + 1) % land.length]];
        b.poly([cx, cz, p[0], p[1], q[0], q[1]], paper);
      }
      for (let i = 0; i < land.length; i++) b.line(...land[i], ...land[(i + 1) % land.length], 0.08, ink);
      for (const [x, z, size] of [[-1.9, 12.7, 0.75], [1.35, 12.2, 0.7], [1, 9.2, 0.55], [-2.35, 10.3, 0.5]] as const) {
        b.poly([x - 0.5 * size, z, x, z - 0.74 * size, x + 0.5 * size, z], hex('cfa868'));
        b.line(x - 0.5 * size, z, x, z - 0.74 * size, 0.05, ink);
        b.line(x, z - 0.74 * size, x + 0.5 * size, z, 0.05, ink);
      }
      for (const [x, z] of [[-0.9, 8.1], [-0.55, 8.35], [1.9, 11.2], [2.2, 11.45], [0.9, 13.1], [-1.7, 9.4]] as const) {
        b.line(x, z, x, z - 0.24, 0.05, ink);
        b.disc(x, z - 0.33, 0.15, green);
      }
      for (let i = 0; i + 2 < way.length; i += 4) b.line(way[i][0], way[i][2], way[i + 2][0], way[i + 2][2], 0.1, red);
      b.disc(...rose, 1.12, hex('ead2a0'));
      b.disc(...rose, 1.12, ink, 0.06);
      star(b, 1, 0.3, hex('b98a3c'), 22.5, 8);
      star(b, 1.05, 0.34, hex('2f5a5c'), 45, 4);
      star(b, 1.3, 0.34, hex('7a4a2a'), 0, 4);
      b.disc(...rose, 0.16, hex('e8c25a'));
      // Spy-glass Hill, and the glow of its cave.
      b.disc(1.9, 4.4, 1.25, hex('a3907a'));
      b.disc(1.7, 4.1, 0.85, hex('b5a48c'));
      b.disc(1.75, 5.9, 0.72, hex('e39a34'));
      for (const side of [-1, 1]) b.line(-0.4 - 0.4, 10.9 - 0.4 * side, -0.4 + 0.4, 10.9 + 0.4 * side, 0.2, red);
    },
    things(b, view) {
      for (const [id, x, z] of [['barrel1', -1.3, 2.9], ['barrel2', 0.05, 2.35], ['barrel3', -0.55, 4.3]] as const) {
        const spread = 0.2 + 0.05 * view.hit(id);
        for (let i = 0; i < 5; i++) {
          const [dx, dz] = at(i * 72 + 18, spread);
          b.disc(x + dx, z + dz, 0.13, i % 2 ? hex('b7c94a') : hex('8aa63a'));
        }
      }
      palm(b, 1.55, 3.75, 0.62);
      palm(b, 2.35, 4.25, 0.5);
      // The chest behind its plate, its lid lifted by each hit.
      const lift = 0.22 * view.hit('chest');
      b.poly([-5, 11.72, -4.14, 11.72, -4.14, 12.22, -5, 12.22], ink);
      b.poly([-4.95, 11.76, -4.19, 11.76, -4.19, 12.17, -4.95, 12.17], hex('b5682f'));
      b.poly([-5, 11.76 - lift, -5, 11.5 - lift, -4.84, 11.32 - lift, -4.3, 11.32 - lift, -4.14, 11.5 - lift, -4.14, 11.76 - lift], ink);
      b.poly([-4.95, 11.71 - lift, -4.95, 11.52 - lift, -4.82, 11.37 - lift, -4.32, 11.37 - lift, -4.19, 11.52 - lift, -4.19, 11.71 - lift], hex('cf8240'));
      for (const x of [-4.8, -4.34]) {
        b.line(x, 11.4 - lift, x, 11.7 - lift, 0.09, hex('f0cf62'));
        b.line(x, 11.8, x, 12.15, 0.09, hex('f0cf62'));
      }
      b.disc(-4.57, 11.8, 0.11, hex('f0cf62'));
      // The goat behind the other one: horns, ears, face, eyes, beard.
      const [gx, gz] = [3.72, 11.98 - 0.14 * view.hit('goat')];
      for (const side of [-1, 1]) {
        b.line(gx + 0.1 * side, gz - 0.24, gx + 0.2 * side, gz - 0.5, 0.11, ink);
        b.line(gx + 0.2 * side, gz - 0.5, gx + 0.36 * side, gz - 0.58, 0.08, ink);
        b.line(gx + 0.2 * side, gz - 0.12, gx + 0.44 * side, gz - 0.02, 0.15, hex('d9c9ae'));
      }
      b.poly([gx - 0.09, gz + 0.3, gx + 0.09, gz + 0.3, gx, gz + 0.56], hex('d9c9ae'));
      b.disc(gx, gz - 0.06, 0.29, hex('fffaf0'));
      b.disc(gx, gz + 0.2, 0.19, hex('fffaf0'));
      b.disc(gx, gz + 0.24, 0.08, ink);
      for (const side of [-1, 1]) b.disc(gx + 0.12 * side, gz - 0.06, 0.055, ink);
    },
  };
}

/** The look of a table, made once when a round opens. */
export const flatTable = (name: TableName): FlatTable => (name === 'treasure-island' ? treasureIsland() : PLAIN);
