import { chance, dim, hex, type Mason, type V } from '../mason';
import type { Theme } from '../theme';

/** A visible fork supports overlapping foliage clusters, with gaps below the crown. */
export function drawTree(m: Mason, theme: Theme, base: V, height: number, seed: number, near: boolean) {
  const [x, y, z] = base;
  const bark = hex(theme.night ? 0x52444a : 0x776451);
  const leaf = hex(theme.night ? 0x426255 : theme.year === 1900 ? 0x667f49 : 0x54764b);
  const sides = near ? 8 : 6;
  m.base = base;
  m.use('matte');
  const cream = hex(theme.night ? 0x867e77 : 0xc5b9a1);
  m.turn((band, side) => chance(seed, band, side, 17) > 0.61 ? cream : bark, base,
    [[0.23, 0], [0.18, 0.35], [0.15, height * 0.24], [0.12, height * 0.46], [0.065, height * 0.8]], 6);
  const clusters = near ? 5 : 3;
  const rotation = chance(seed, 8) * 2 * Math.PI;
  for (let i = 0; i < clusters; i++) {
    const angle = rotation + i * 2 * Math.PI / clusters;
    const reach = 0.95 + 0.46 * chance(seed, i, 3);
    const dx = Math.sin(angle) * reach, dz = Math.cos(angle) * reach;
    const high = height * (0.53 + 0.18 * chance(seed, i, 4));
    m.use('matte');
    if (near || i < 2) m.bar(bark, [x, y + height * 0.38, z], [x + dx * 0.83, y + high + 0.24, z + dz * 0.83], 0.12);
    m.use('leaf');
    const radius = 1.1 + 0.25 * chance(seed, i, 5);
    const color = dim(leaf, 0.83 + 0.26 * chance(seed, i, 6));
    m.turn(color, [x + dx, y + high, z + dz],
      [[0, -0.91], [radius * 0.75, -0.55], [radius, 0.13], [radius * 0.85, 0.78], [radius * 0.46, 1.21], [0, 1.39]], sides);
  }
  m.use('leaf');
  m.turn(leaf, [x - 0.28, y + height - 1.45, z + 0.18],
    [[0, -1.15], [1.25, -0.69], [1.49, 0.08], [1.13, 0.91], [0.51, 1.37], [0, 1.55]], sides);
}
