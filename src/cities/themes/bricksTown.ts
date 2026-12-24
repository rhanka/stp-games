/** Bricks of a town by day: lanterns and barriers. */
import { dim, hex, type Paint } from '../mason';
import { type Barrier, type Lamp, type Site } from '../street';

/** A cast iron post: one lantern (gas), or three. */
export const lantern = (heads: 1 | 3, iron: Paint, glow: number): Lamp => ({ m, detail, glows, at, edge }, s, side) => {
  const foot = side * (edge(s, side) + 0.9);
  const [x, y, z] = at(s, foot, 0.1);
  const tall = heads === 1 ? 3.9 : 6.2;
  m.base = [x, y, z];
  m.use('satin');
  m.turn(iron, [x, y, z], detail > 1 ? [[0.32, 0], [0.24, 0.3], [0.24, 0.8], [0.1, 1.2], [0.06, tall]] : [[0.14, 0], [0.07, tall]], detail > 1 ? 7 : 3);
  for (const u of heads === 1 ? [0] : [-0.75, 0, 0.75]) {
    const [hx, hy, hz] = at(s, foot + u, tall + (u ? -0.3 : 0.2));
    m.use('satin');
    if (u) m.bar(iron, [x, y + tall - 0.7, z], [hx, hy, hz], 0.07);
    m.use('enamel', glow);
    m.turn(hex(0xffeec8), [hx, hy, hz], [[0.12, 0], [0.22, 0.42]], detail > 1 ? 6 : 4);
    m.use('satin');
    m.turn(iron, [hx, hy + 0.42, hz], [[0.27, 0], [0, 0.28]], detail > 1 ? 6 : 4);
  }
  if (glow > 0.8 && detail > 0) glows.push({ at: at(s, foot, tall + 0.4), size: 2.6, paint: hex(0xffc060), strength: 0.4 });
};

/** One flat band along the barrier line, `shift` metres towards the road. */
export function band({ m, at, edge }: Site, paint: Paint, from: number, to: number, side: number, low: number, high: number, shift = 0): void {
  const [a, b] = [side * (edge(from, side) - shift), side * (edge(to, side) - shift)];
  const [inside, start] = [at(from, 0, 0.5), at(from, a, 0.5)];
  m.face(paint, [inside[0] - start[0], 0, inside[2] - start[2]], at(from, a, low), at(to, b, low), at(to, b, high), at(from, a, high));
}
/** Two rails on posts, with small flags near the eye. */
export const rails = (wood: Paint, flags: readonly Paint[]): Barrier => (site, from, to, side) => {
  const { m, detail, at, edge } = site;
  m.use('wood');
  for (const [low, high] of [[0.42, 0.56], [0.86, 1.02]]) band(site, wood, from, to, side, low, high);
  if (detail < 1) return;
  for (const s of detail > 1 ? [from, (from + to) / 2] : [from]) m.bar(dim(wood, 0.85), at(s, side * (edge(s, side) + 0.06), 0), at(s, side * (edge(s, side) + 0.06), 1.12), 0.13);
  if (detail < 2 || Math.floor(from / 24) % 2) return;
  m.use('cloth');
  for (let i = 0; i < 8; i++) {
    const s = from + ((to - from) * (i + 0.5)) / 8;
    const d = side * (edge(s, side) + 0.05);
    const [inside, spot] = [at(s, 0, 1), at(s, d, 1)];
    m.face(flags[i % flags.length], [inside[0] - spot[0], 0, inside[2] - spot[2]], at(s - 0.22, d, 1.9), at(s + 0.22, d, 1.9), at(s, d, 1.42));
  }
};
