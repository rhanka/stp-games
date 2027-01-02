import { chance, dim, hex, mix, type Paint, type V } from '../../../../cities/mason';
import type { Site } from '../../../../cities/street';
import type { Axis, Prop } from './layout';
import { texture } from './surfaces';

const ink = hex(0x253331), cream = hex(0xefe8d9), curb = hex(0xbebbb2), road = hex(0x606164);
const gold = hex(0xe5a23c), up: V = [0, 1, 0];

/** Cut a kerb back where the next or previous road crosses it. This is a
 * clip of the decoration only. All the asphalt still reaches the junction. */
export function kerbEnds(road: Axis[], i: number, a: Axis, b: Axis) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const n = road.length - 1;
  return [-a[4], a[2] - a[4]].map(edge => {
    let start = 0, end = length;
    for (let step = -5; step <= 5; step++) {
      if (!step) continue;
      const index = (i + n + step) % n;
      const p = road[index], q = road[index + 1];
      const u = q[0] - p[0], v = q[1] - p[1], size = Math.hypot(u, v);
      const x = a[0] - dz * edge / length - p[0], z = a[1] + dx * edge / length - p[1];
      // Clip the interval on the line to the four sides of the other link.
      let low = 0, high = length;
      const clip = (value: number, slope: number, l: number, h: number) => {
        if (Math.abs(slope) < .00001) {
          if (value < l || value > h) high = -1;
        } else {
          const s = (l - value) / slope, t = (h - value) / slope;
          low = Math.max(low, Math.min(s, t));
          high = Math.min(high, Math.max(s, t));
        }
      };
      clip((x * u + z * v) / size, (dx * u + dz * v) / (length * size), 0, size);
      clip((z * u - x * v) / size, (dz * u - dx * v) / (length * size), -p[4], p[2] - p[4]);
      if (high - low > .001) {
        if (step < 0) start = Math.max(start, high);
        else end = Math.min(end, low);
      }
    }
    return [start, end];
  });
}

/** Draw the mapped segment, including the outer wedge at a change of bearing. */
export function street({ m, detail, room }: Site, a: Axis, b: Axis, c: Axis, crossing: boolean, station: number, bridge: boolean, kerbs: number[][]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const [vx, vz] = [dx / length, dz / length];
  const at = (s: number, d: number, h: number): V =>
    [a[0] + s * vx - d * vz, a[3] + h + (b[3] - a[3]) * s / length, a[1] + s * vz + d * vx];
  const strip = (paint: Paint, l: number, r: number, h: number, from = 0, to = length) =>
    m.face(paint, up, at(from, l, h), at(to, l, h), at(to, r, h), at(from, r, h));
  const left = -a[4], right = a[2] + left;
  m.base = at(0, 0, 0);
  // World-space felt grain has fine aggregate, unaffected by the link length.
  m.use('felt');
  strip(road, left, right, 0);
  const next = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const lanes = Math.max(1, Math.round(a[2] / 3.55));
  const lane = a[2] / lanes;
  for (let i = 0; i < lanes && detail; i++) {
    const x = left + lane * i;
    for (const side of [-.78, .78]) {
      const d = x + lane / 2 + side;
      strip(dim(road, .975), d - .22, d + .22, .004);
    }
    if (i && lane >= 3 && !crossing) {
      // Carry the stripe phase across survey vertices.
      for (let p = -((station - length / 2 + 9) % 9); p < length; p += 9) {
        if (p + 2.8 > 0) strip(dim(cream, .86), x - .062, x + .062, .013, Math.max(0, p), Math.min(length, p + 2.8));
      }
    }
  }
  for (const sign of [-1, 1]) {
    const [from, to] = kerbs[sign < 0 ? 0 : 1];
    const edge = sign < 0 ? left : right;
    const d = sign < 0 ? -b[4] : b[2] - b[4];
    const end: V = [b[0] - d * (c[1] - b[1]) / next, b[3], b[1] + d * (c[0] - b[0]) / next];
    const side: V = [sign * vz, 0, -sign * vx];
    const wall = (paint: Paint, x: number, y: number, h: number) =>
      m.face(paint, side, at(from, x, y), at(to, x, y), at(to, x, h), at(from, x, h));
    m.use('felt');
    m.face(road, up, at(length, 0, 0), at(length, edge, 0), end);
    const outer = edge + sign * .28;
    const limit = bridge ? edge + sign * 2.5 : sign * Math.max(Math.abs(outer) + 1, Math.min(room(station, sign), a[3] || b[3] ? 13 : Math.abs(edge) + 5));
    // Leave room for the intersecting carriageway under the pavement.
    strip(dim(curb, .86), edge, limit, -.035);
    if (to - from < .02) continue;
    strip(dim(road, .7), edge, edge - sign * .32, .008, from, to);
    if (detail) {
      strip(dim(curb, .71), edge, edge - sign * .18, .011, from, to);
      if (a[2] >= 7) strip(dim(cream, .84), edge - sign * .44, edge - sign * .34, .015, from, to);
    }
    m.use('stone');
    wall(dim(curb, .73), edge, -.06, .125);
    strip(curb, edge, outer, .125, from, to);
    // Shallow crossfall down to the foot of the building.
    const back = edge + sign * 1.5;
    m.use('felt');
    m.face(dim(curb, .87), up, at(from, outer, .124), at(to, outer, .124), at(to, back, -.033), at(from, back, -.033));
    if (detail > 1) {
      for (let s = from; s < to; s += 1.15) strip(dim(curb, .68), edge, outer, .13, s, Math.min(to, s + .024));
      if (from < 2 && to > 5 && chance(station, sign) < .35) {
        strip(ink, edge, edge - sign * .27, .016, 2, 2.55);
        for (let i = 2; i < 2.54; i += .065) strip(road, edge, edge - sign * .27, .02, i, i + .027);
      }
    }
    if (bridge) {
      wall(curb, limit, -.9, 1.03);
      strip(cream, limit - sign * .14, limit + sign * .24, 1.04, from, to);
      if (detail) wall(dim(curb, .72), limit - sign * .04, .82, .93);
    }
  }
  if (crossing) for (let d = left + .55; d < right - .55; d++) strip(cream, d, d + .45, .022, -1.6, 1.6);
}

function tree({ m, detail }: Site, base: V, h: number) {
  const [x, y, z] = base, random = (i: number) => chance(x, z, i);
  const r = Math.min(4, h * (.25 + random(1) * .09));
  const bark = dim(hex(0x776e5c), .79 + .36 * random(2));
  m.use('wood');
  m.turn(bark, base, detail ? [[.29, 0], [.19, .85], [.14, h * .4]] : [[.22, 0], [.14, h * .52]], 4 + detail);
  if (detail) for (let i = 0; i < 3; i++) {
    const a = x + i * 2.1;
    m.bar(bark, [x, y + h * (.22 + i * .037), z],
      [x + Math.cos(a) * r * .56, y + h * .56, z + Math.sin(a) * r * .56], .16);
  }
  const shade = mix(hex(0x465630), hex(0x93a656), random(3) * .74);
  m.use('leaf');
  m.round = [x, y + h * .61, z];
  // Spend the distant crown's triangles on cutouts. Even at the lowest
  // setting, no solid polyhedron should show through the foliage.
  if (detail > 1) m.turn((i, j) => dim(shade, .54 + i * .19 + random(j) * .14), base,
    [[0, h * .39], [r * .72, h * .51], [r * .81, h * .72], [r * .57, h * .89], [0, h * .97]], 4 + detail);
  // Overlapping sprays on the outside of the crown. Radial normals keep
  // sunlight continuous between the woody volume and its irregular fringe.
  const count = [18, 31, 32, 54][detail];
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + x, t = (i + .5) / count, size = r * (detail > 1 ? .59 : .81);
    const shell = detail > 1 ? .77 : i % 3 ? .62 : .12;
    const d = r * (shell + random(i) * .27) * Math.sqrt(4 * t * (1 - t));
    const at = (u: number, v: number): V => [
      x + Math.cos(a) * d - Math.sin(a) * u * size, y + h * (.4 + t * .52) + v * size, z + Math.sin(a) * d + Math.cos(a) * u * size,
    ];
    m.face(dim(shade, 1.16 + .52 * t), [Math.cos(a), 0, Math.sin(a)], at(-1, -1), at(1, -1), at(1, 1), at(-1, 1));
    texture(m, (i % 4) * 256 + 1, 769, 254, 254);
  }
  m.round = null;
}

export function prop(site: Site, { at: [x, z], height, kind, angle }: Prop, y: number) {
  const { m, detail } = site;
  const base: V = [x, y - .1, z];
  m.base = base;
  const turn = -angle * Math.PI / 180;
  if (!kind) return tree(site, base, Math.min(19, Math.max(7, height || 11)));
  m.use('matte');
  if (kind === 7) {
    for (let i = -2; i <= 2; i++) {
      const at = (h: number): V => [x + Math.cos(turn) * i * 1.3, y + h, z - Math.sin(turn) * i * 1.3];
      if (i % 2) m.box(ink, at(.43), [.15, 1, .15], turn);
      m.box(i % 2 ? cream : gold, at(.7), [1.31, .28, .16], turn);
    }
    return;
  }
  if (kind === 2 || kind === 6) {
    for (const h of [.45, .83]) m.box(ink, [x, y + h, z], [1.7, .12, h < .5 ? .49 : .14], turn);
    for (const i of [-.6, .6]) m.box(ink, [x + Math.cos(turn) * i, y + .36, z - Math.sin(turn) * i], [.12, 1, .14], turn);
    return;
  }
  const h = height || (kind === 1 ? 5.8 : kind === 3 ? .88 : 3.1);
  m.use('satin');
  if (kind === 1) {
    const n = detail > 1 ? 7 : 4;
    m.turn(ink, base, detail > 1 ? [[.24, 0], [.2, .6], [.13, .84], [.08, 1.2], [.057, h - .34], [.13, h - .28], [.1, h], [.23, h]] :
      [[.16, 0], [.06, h], [.22, h]], n);
    m.turn(cream, base, [[.18, h], [.31, h + .54]], n);
    m.turn(ink, base, [[.36, h + .54], [.36, h + .63], [0, h + .88]], n);
    if (detail > 1) for (let i = 0; i < n; i++) {
      const a = i * 6.283 / n;
      const at = (r: number, u: number): V => [x + Math.sin(a) * r, base[1] + h + u, z + Math.cos(a) * r];
      m.bar(ink, at(.18, 0), at(.31, .55), .03);
    }
  } else {
    m.box(ink, [x, y + h / 2 - .1, z], [.13, h, .13]);
    m.box(ink, [x, y + h, z], [.24, .36, .24]);
  }
}
