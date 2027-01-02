import { hex, type V } from '../../../cities/mason';
import type { Site } from '../../../cities/street';
import { frame, row, sides } from '../parts/streets/architecture';
import type { Building, Point } from '../parts/streets/layout';
import { texture } from '../parts/streets/surfaces';

// 31 avenue George-V, G31, G31b and G31c. The ground storey closes
// the parcel. The recess above it stops short of the mapped inner court.
export function court(site: Site, b: Building, y: number, edge: number, bays: number[], levels: number[]): Building {
  const { m } = site, close = site.detail === 3;
  const ring = b.rings[0], [x, z] = ring[(edge + 1) % ring.length], [a, c] = ring[edge];
  const span = Math.hypot(a - x, c - z), centre = span / 2, width = span * .39, depth = 16;
  const foot = levels[1], left = centre - width / 2, right = centre + width / 2;
  const { box, at, out, bar } = frame(site, x, y, z, Math.atan2(c - z, a - x) * 180 / Math.PI);
  const point = (u: number, d: number): Point => { const [a, , b] = at(u, 0, d); return [a, b] };
  // Walk the shell in the original order, right to left as seen from the street.
  const front = ring.slice();
  front.splice(edge + 1, 0, point(right, 0), point(right, -depth), point(left, -depth), point(left, 0));
  const stone = hex(0xe3dbca), dark = hex(0x28292b), ledge = hex(0xf6f3e9), gold = hex(0xc1975a);
  box(stone, centre, foot / 2, -depth / 2, width, foot, depth);
  box(ledge, centre, foot + .09, .12, span, .28, .67);
  box(ledge, centre, foot - .45, 1.56, width + 1.24, .38, 3.56);
  box(dark, centre, foot - .72, 1.56, width + 1.02, .16, 3.43);
  box(hex(0x324c34), centre, foot + .52, -.52, width - 1.28, .93, .96);
  const gate = (u: number, r: number, central: boolean) => {
    const spring = foot - r - (central ? 1.33 : .53);
    box(dark, u, spring / 2, .08, 2 * r, spring, .14, 'f');
    const p = (i: number, radius: number, d: number) =>
      at(u + radius * Math.cos(i * Math.PI / 10), spring + radius * Math.sin(i * Math.PI / 10), d);
    for (let i = 0; i < 10; i++) {
      m.face(dark, out, at(u, spring, .16), p(i, r, .16), p(i + 1, r, .16));
      m.face(stone, out, p(i, r, .37), p(i + 1, r, .37), p(i + 1, r + .16, .37), p(i, r + .16, .37));
      m.face(hex(0xa09484), [0,-1,0], p(i, r, .16), p(i + 1, r, .16), p(i + 1, r, .37), p(i, r, .37));
      if (close && central) m.bar(gold, at(u, spring, .25), p(i, r * .87, .25), .044);
    }
    for (const k of sides) {
      box(stone, u + k * (r + .12), spring / 2, .22, .27, spring, .34, 'lrf');
      if (close) box(gold, u + k * .11, 1.21, .24, .06, .68, .09);
    }
    box(hex(0x495460), u, spring * .48, .16, r * 1.81, spring * .95, .06, 'f');
    bar(dark, u, 0, .21, u, spring, .21, .1);
  };
  row(3, width * .93, u => gate(centre + u, 1.45, true));
  for (const k of sides) row(3, left, u => gate(centre + k * (left + width) / 2 + u, 1.22, false));

  const wall = (x: number, z: number, du: number, dz: number, length: number, n: number, street: boolean) => {
    const normal: V = [out[0] * du - out[2] * dz, 0, out[2] * du + out[0] * dz];
    const corner = (u: number, v: number, d: number) => at(x + du * u - dz * d, v, z + dz * u + du * d);
    const panel = (u: number, low: number, high: number, w: number, d: number, rail = false) => {
      m.face(rail ? dark : ledge, normal, corner(u - w, low, d), corner(u + w, low, d),
        corner(u + w, high, d), corner(u - w, high, d));
    };
    row(n, length, (u, i) => {
      for (let j = 1; j < levels.length - 1; j++) {
        const low = levels[j] + .38, high = levels[j + 1] - .49;
        panel(u, low, high, .87, .045);
        texture(m, 35 + i % 3 * 128, 22 + j % 6 * 128, 56, 85);
        if (street || j < 5) panel(u, low + .21, low + .47, .95, .29, true);
        if (street && close) box(stone, x + u, low, .24, 2.06, .14, .55, 'fud');
      }
    });
  };
  for (const k of sides) {
    const x = centre + k * (left + width) / 2;
    wall(x, 0, 1, 0, left, Math.floor((bays.length - 3) / 2), true);
    wall(centre + k * width / 2, -depth / 2, 0, k, depth, 5, false);
    for (const v of [levels[5], levels[7], b.height]) box(ledge, x, v, .25, left, .32, 1.14, 'lrufd');
    for (const t of sides) box(stone, x + t * (left / 2 - .35), 14, .11, .65, 16, .51, 'lrf');
    if (close) {
      const p = at(centre + k * width * .45, .06, 1.07);
      m.turn(dark, p, [[.36, 0], [.54, .83]], 7);
      m.turn(hex(0x29462f), p, [[.55, .83], [.64, 1.38], [.42, 2.37], [0, 2.96]], 7);
    }
  }
  wall(centre, -depth, 1, 0, width, 5, false);
  return { ...b, rings: [front, ...b.rings.slice(1)] };
}
