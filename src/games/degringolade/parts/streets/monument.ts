import { cap, dim, hex, type V } from '../../../../cities/mason';
import type { Site } from '../../../../cities/street';
import type { Pack, Point, Structure } from './layout';

/** Join the isolated, measured elevations without covering their windows
 * or closing the arches beneath the gallery. Keep every mapped recess. */
export function returnsBetween({ m }: Pick<Site, 'm'>, rings: Point[][], fronts: Pack[10][number], parts: Structure[], y: number) {
  const [, , code, [, , , levels]] = fronts[0];
  const colour = hex(code), h = levels.at(-1)!;
  const edges = fronts.map(f => f[3][0]);
  const first = Math.min(...edges), last = Math.max(...edges);
  const arches = parts.filter(([kind]) => kind === 'arch');
  m.use('felt');
  for (const ring of rings) ring.forEach(([x, z], i) => {
    if (ring === rings[0] && edges.includes(i)) return;
    const [u, v] = ring[(i + 1) % ring.length];
    // Only lift the wall in front of the recessed arches. One of the
    // photographed edges continues around the corner beyond the arcade.
    let foot = y;
    if (ring === rings[0] && i > first && i < last) {
      for (const [, a, b, w, , height, base, angle] of arches) {
        const t = angle * Math.PI / 180;
        const along = ((x + u) / 2 - a) * Math.cos(t) + ((z + v) / 2 - b) * Math.sin(t);
        if (Math.abs(along) <= w / 2) foot = y + base + height;
      }
    }
    m.face(colour, [v - z, 0, x - u], [x, foot, z], [u, foot, v], [u, y + h, v], [x, y + h, z]);
  });
  cap(m, rings, y + h, colour);
}

/** A landmark is a list of ordinary solids, with an open barrel through each arch. */
export function piece({ m, detail }: Site, [kind, x, z, w, d, h, y, angle, code, opening, rise]: Structure, ground: number) {
  const turn = -angle * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn);
  const at = (u: number, v: number, t: number): V => [x + u * c + t * s, ground + y + v, z - u * s + t * c];
  const paint = hex(code);
  m.use('stone');
  if (kind === 'box') return m.box(paint, at(0, h / 2, 0), [w, h, d], turn, 'lrudfb');
  const n = detail > 1 ? 24 : 12;
  if (kind !== 'arch') {
    const radius = w / 2;
    m.turn(paint, at(0, 0, 0), kind === 'dome' ?
      Array.from({ length: 7 }, (_, i) => [radius * Math.cos(i * Math.PI / 12), h * Math.sin(i * Math.PI / 12)] as const)
      : [[radius, 0], [kind === 'cone' ? 0 : radius, h], [0, h]], n);
    return;
  }
  const r = opening / 2, spring = Math.max(0, rise - r), half = d / 2;
  const curve = (i: number, t: number, offset = 0) => at((r + offset) * Math.cos(i * Math.PI / n), spring + (rise - spring + offset) * Math.sin(i * Math.PI / n), t);
  const dark = dim(paint, 0.74);
  for (const sign of [-1, 1]) {
    if (w > opening) m.box(paint, at(sign * (w + opening) / 4, h / 2, 0), [(w - opening) / 2, h, d], turn, 'lrudfb');
    const out: V = [sign * s, 0, sign * c], t = sign * half;
    for (let i = 0; i < n; i++) {
      const a = curve(i, t), b = curve(i + 1, t);
      m.face(paint, out, a, b, [b[0], ground + y + h, b[2]], [a[0], ground + y + h, a[2]]);
      const front = t + sign * 0.06;
      m.face(i % 2 ? paint : dark, out, curve(i, front), curve(i + 1, front), curve(i + 1, front, 0.65), curve(i, front, 0.65));
      if (sign > 0) m.face(dark, [0, -1, 0], a, b, curve(i + 1, -t), curve(i, -t));
    }
  }
  m.face(paint, [0, 1, 0], at(-r, h, -half), at(r, h, -half), at(r, h, half), at(-r, h, half));
}
