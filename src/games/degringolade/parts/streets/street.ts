import { dim, hex, type V } from '../../../../cities/mason';
import type { Site } from '../../../../cities/street';
import type { Axis, Prop } from './layout';

const ink = hex(0x223746), cream = hex(0xfff1d4), curb = hex(0xc9c4b9), road = hex(0x777780);
const green = hex(0x456337), gold = hex(0xffb647), up: V = [0, 1, 0];

/** Draw the mapped segment, including the outer wedge at a change of bearing. */
export function street({ m, detail, from, room }: Site, a: Axis, b: Axis, c: Axis, crossings: boolean) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const [vx, vz] = [dx / length, dz / length];
  const at = (s: number, d: number, h: number): V =>
    [a[0] + s * vx - d * vz, a[3] + h + (b[3] - a[3]) * s / length, a[1] + s * vz + d * vx];
  const left = -a[4], right = a[2] + left;
  m.base = at(0, 0, 0);
  m.use('stone');
  m.face(road, up, at(0, left, 0), at(0, right, 0), at(length, right, 0), at(length, left, 0));
  const next = Math.hypot(c[0] - b[0], c[1] - b[1]);
  for (const sign of [-1, 1]) {
    const edge = sign < 0 ? left : right;
    const d = sign < 0 ? -b[4] : b[2] - b[4];
    const end: V = [b[0] - d * (c[1] - b[1]) / next, b[3], b[1] + d * (c[0] - b[0]) / next];
    m.face(road, up, at(length, 0, 0), at(length, edge, 0), end);
    const outer = edge + sign * 0.42;
    if (a[3] || b[3]) {
      // Carry the pavement up the grade, stopping at the next street.
      const limit = sign * Math.max(Math.abs(outer), room(from, sign));
      m.face(curb, up, at(0, edge, -0.04), at(length, edge, -0.04), at(length, limit, -0.04), at(0, limit, -0.04));
    }
    m.face(curb, up, at(0, edge, 0.03), at(length, edge, 0.03), at(length, outer, 0.03), at(0, outer, 0.03));
    m.face(cream, up, at(0, edge - sign * 0.46, 0.014), at(length, edge - sign * 0.46, 0.014), at(length, edge - sign * 0.3, 0.014), at(0, edge - sign * 0.3, 0.014));
  }
  if (crossings) for (let d = left + 0.55; d < right - 0.55; d += 1) {
    m.face(curb, up, at(-1.6, d, 0.018), at(1.6, d, 0.018), at(1.6, d + 0.45, 0.018), at(-1.6, d + 0.45, 0.018));
  }
  if (detail && a[2] > 8) for (let s = 1; s < length; s += 9) {
    const end = Math.min(s + 2.6, length);
    m.face(curb, up, at(s, -0.08, 0.01), at(end, -0.08, 0.01), at(end, 0.08, 0.01), at(s, 0.08, 0.01));
  }
}

export function prop({ m, detail }: Site, { at: [x, z], height, kind, angle }: Prop, y: number) {
  const base: V = [x, y - 0.1, z];
  m.base = base;
  const turn = -angle * Math.PI / 180;
  if (!kind) {
    const h = Math.min(19, Math.max(7, height || 11));
    const r = Math.min(3.8, h * 0.29);
    m.use('wood');
    m.box(hex(0x766656), [x, y + h * 0.26, z], [0.4, h * 0.56, 0.42]);
    m.use('leaf');
    const shade = dim(green, 1.1 + 0.21 * Math.sin(x * 45));
    m.round = [x, y + h * 0.59, z];
    m.turn((i, j) => dim(shade, 0.68 + i * 0.16 + (j % 3) * 0.05), base,
      [[0, h * 0.34], [r * 0.82, h * 0.42], [r, h * 0.72], [r * 0.72, h * 0.93], [0, h]], 4 + detail * 2);
    if (detail >= 2) for (let i = 0; i < (detail === 3 ? 7 : 3); i++) {
      const a = i * 2.4 + x;
      const centre: V = [x + Math.cos(a) * r * 0.77, y + h * (0.49 + 0.12 * (i % 4)), z + Math.sin(a) * r * 0.77];
      m.round = centre;
      m.turn(shade, centre, [[0, -r * 0.65], [r * 0.5, 0], [0, r * 0.67]], 5);
    }
    m.round = null;
    return;
  }
  m.use('matte');
  if (kind === 7) {
    for (let i = -2; i <= 2; i++) {
      const at = (h: number): V => [x + Math.cos(turn) * i * 1.3, y + h, z - Math.sin(turn) * i * 1.3];
      m.box(ink, at(0.43), [0.15, 1, 0.15], turn);
      m.box(i % 2 ? cream : gold, at(0.7), [1.31, 0.28, 0.16], turn);
    }
    return;
  }
  if (kind === 2 || kind === 6) {
    for (const h of [0.45, 0.83]) m.box(ink, [x, y + h, z], [1.7, 0.12, h < 0.5 ? 0.49 : 0.14], turn);
    m.box(ink, [x, y + 0.39, z], [0.16, 1, 0.16]);
    return;
  }
  const h = height || (kind === 1 ? 5.8 : kind === 3 ? 0.88 : 3.1);
  m.box(ink, [x, y + h / 2 - 0.1, z], [0.13, h, 0.13]);
  if (kind === 1) {
    m.turn(ink, base, [[0.26, 0], [0.18, 0.7], [0.09, 1.2]], 6);
    m.turn(cream, base, [[0.19, h], [0.34, h + 0.62]], 6);
    m.turn(ink, base, [[0.4, h + 0.62], [0, h + 1]], 6);
  } else m.box(ink, [x, y + h, z], [0.32, 0.52, 0.28]);
}
