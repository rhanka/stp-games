import { chance } from '../../../core/random';
import { Sculptor } from '../sculptor';
import { ground, type Tree } from './course';

/** A bent trunk with staggered boughs. Snow forms a cap on the upper faces of each bough. */
export function drawSpruce(o: Sculptor, { x, s, size, tone }: Tree, close: boolean) {
  const height = 5.4 + tone * 1.65;
  const seed = Math.round(s * 413 + x * 7);
  const bend = (tone - .41) * 1.42;
  const wind = (chance(seed, 1, 31) - .34) * .72;
  const trunk = (h: number) => [bend * h * h, wind * h * h] as const;
  o.at(x, ground(x, s) - .18, -s, tone * 6.28, size);
  o.paint(0x46443f, 'matte');
  let previous = 0;
  for (let j = 0; j <= 5; j++) {
    const h = j / 5;
    const [cx, cz] = trunk(h);
    const row = o.vertices;
    for (let i = 0; i < 6; i++) {
      const angle = i / 6 * 2 * Math.PI;
      const r = .13 * (1 - h) + .017;
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      o.vertex(cx + r * dx, h * height, cz + r * dz, dx, 0, dz);
    }
    if (j) for (let i = 0; i < 6; i++) {
      const n = (i + 1) % 6;
      o.triangle(previous + i, row + i, row + n);
      o.triangle(previous + i, row + n, previous + n);
    }
    previous = row;
  }
  const tiers = close ? 8 : 5;
  const sections = close ? [[0.04, .40, .06], [.51, 1, -.37], [.82, .56, -.86], [1.07, .02, -1]]
    : [[.06, .41, .06], [.57, 1, -.46], [1.06, .02, -1]];
  const facets = close ? 5 : 4;
  for (let tier = 0; tier < tiers; tier++) {
    const level = .16 + tier * .82 / tiers + .023 * chance(seed, tier, 17);
    const [cx, cz] = trunk(level);
    const branches = close ? (tier < 5 ? 5 : 4) : 3;
    for (let k = 0; k < branches; k++) {
      const uneven = chance(seed + tier, k, 101);
      const angle = 2 * Math.PI * k / branches + tier * 1.04 + uneven * .39;
      const reach = (1 - level) ** 1.16 * (1.35 + uneven * .81);
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
      const y = level * height + .16 * (uneven - .5);
      const width = reach * (.33 + .11 * uneven);
      const droop = reach * (.26 + .26 * chance(seed, k + 7 * tier, 41));
      const low = uneven > .52 ? 0x254656 : 0x193a4b;
      const snow = uneven > .48 ? 0xe8f1f9 : 0xcadbea;
      const root = o.vertices;
      for (const [along, spread, drop] of sections) {
        for (let i = 0; i < facets; i++) {
          const a = (i + .20) * Math.PI * 2 / facets;
          const side = Math.cos(a);
          const up = Math.sin(a);
          const radial = width * spread * side;
          o.paint(up > (close ? .65 : .25) ? snow : low, 'matte');
          o.vertex(cx + reach * along * dx - radial * dz,
            y + drop * droop + up * spread * reach * .22, cz + reach * along * dz + radial * dx,
            -.22 * dx - side * dz, up, -.22 * dz + side * dx);
        }
      }
      for (let row = 0; row < sections.length - 1; row++) for (let i = 0; i < facets; i++) {
        const a = root + row * facets + i;
        const b = root + row * facets + (i + 1) % facets;
        o.triangle(a, b + facets, b);
        o.triangle(a, a + facets, b + facets);
      }
    }
  }
}
